use solana_program::{
    account_info::AccountInfo,
    clock::Clock,
    entrypoint,
    entrypoint::ProgramResult,
    instruction::{AccountMeta, Instruction},
    program::{invoke, invoke_signed},
    program_error::ProgramError,
    pubkey,
    pubkey::Pubkey,
    rent::Rent,
    system_instruction, system_program,
    sysvar::Sysvar,
};

const PREDICT: Pubkey = pubkey!("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const RECEIVER: Pubkey = pubkey!("rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ");
const COLLATERAL: Pubkey = pubkey!("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const FEED: [u8; 32] = [
    239, 13, 139, 111, 218, 44, 235, 164, 29, 161, 93, 64, 149, 209, 218, 57, 42, 13, 47, 142, 208,
    198, 199, 188, 15, 76, 250, 200, 194, 128, 181, 109,
];
const INITIALIZE: [u8; 8] = [35, 35, 189, 193, 155, 48, 170, 203];
const RESOLVE: [u8; 8] = [155, 23, 80, 173, 46, 74, 23, 239];
const MARKET: [u8; 8] = [219, 190, 213, 55, 0, 227, 198, 154];
const PRICE_UPDATE: [u8; 8] = [34, 241, 35, 99, 157, 126, 244, 205];
const RULE: &[u8; 8] = b"UNPLUG01";
const PRO_RULE: &[u8; 8] = b"UNPLUG02";
const RULE_LEN: usize = 87;
mod pyth_pro;

entrypoint!(process_instruction);

fn read<const N: usize>(data: &[u8], offset: usize) -> Result<[u8; N], ProgramError> {
    data.get(offset..offset + N)
        .and_then(|value| value.try_into().ok())
        .ok_or(ProgramError::InvalidAccountData)
}

pub fn process_instruction(
    program: &Pubkey,
    accounts: &[AccountInfo],
    data: &[u8],
) -> ProgramResult {
    match data.split_first() {
        Some((0, input)) => create(program, accounts, input, RULE),
        Some((1, [])) => settle(program, accounts),
        Some((2, input)) => create(program, accounts, input, PRO_RULE),
        Some((3, report)) => pyth_pro::settle(program, accounts, report),
        _ => Err(ProgramError::InvalidInstructionData),
    }
}

fn create(program: &Pubkey, accounts: &[AccountInfo], data: &[u8], version: &[u8; 8]) -> ProgramResult {
    let [payer, rule, predict, cpi @ ..] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    let [authority, market, mint, _, _, _, _, _, _, system, _, _] = cpi else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    if !payer.is_signer
        || predict.key != &PREDICT
        || !predict.executable
        || mint.key != &COLLATERAL
        || system.key != &system_program::id()
        || authority.owner != &system_program::id()
    {
        return Err(ProgramError::InvalidArgument);
    }
    let strike = u64::from_le_bytes(read(data, 0)?);
    let observation = i64::from_le_bytes(read(data, 8)?);
    let delay = u16::from_le_bytes(read(data, 16)?);
    let funding = u64::from_le_bytes(read(data, 18)?);
    let init = &data[26..];
    let cutoff = i64::from_le_bytes(read(init, 16)?);
    let valid_delay = if version == PRO_RULE {
        delay == 0
    } else {
        (1..=300).contains(&delay)
    };
    if read::<8>(init, 0)? != INITIALIZE
        || strike == 0
        || cutoff >= observation
        || !matches!(observation.checked_sub(cutoff), Some(1..=3600))
        || !valid_delay
        || observation.checked_add(i64::from(delay)).is_none()
    {
        return Err(ProgramError::InvalidInstructionData);
    }

    let (expected_rule, rule_bump) =
        Pubkey::find_program_address(&[b"rule", market.key.as_ref()], program);
    let (expected_authority, authority_bump) =
        Pubkey::find_program_address(&[b"authority", market.key.as_ref()], program);
    if rule.key != &expected_rule
        || authority.key != &expected_authority
        || rule.owner != &system_program::id()
        || !rule.data_is_empty()
    {
        return Err(ProgramError::InvalidSeeds);
    }
    let rule_seeds: &[&[u8]] = &[b"rule", market.key.as_ref(), &[rule_bump]];
    let authority_seeds: &[&[u8]] = &[b"authority", market.key.as_ref(), &[authority_bump]];
    let rent = Rent::get()?.minimum_balance(RULE_LEN);
    let top_up = rent.saturating_sub(rule.lamports());
    if top_up > 0 {
        invoke(
            &system_instruction::transfer(payer.key, rule.key, top_up),
            &[payer.clone(), rule.clone(), system.clone()],
        )?;
    }
    invoke_signed(
        &system_instruction::allocate(rule.key, RULE_LEN as u64),
        &[rule.clone(), system.clone()],
        &[rule_seeds],
    )?;
    invoke_signed(
        &system_instruction::assign(rule.key, program),
        &[rule.clone(), system.clone()],
        &[rule_seeds],
    )?;
    invoke(
        &system_instruction::transfer(payer.key, authority.key, funding),
        &[payer.clone(), authority.clone(), system.clone()],
    )?;
    let metas = cpi
        .iter()
        .enumerate()
        .map(|(index, a)| {
            if index <= 1 || (3..=7).contains(&index) {
                AccountMeta::new(*a.key, index == 0)
            } else {
                AccountMeta::new_readonly(*a.key, false)
            }
        })
        .collect();
    let mut infos = cpi.to_vec();
    infos.push(predict.clone());
    invoke_signed(
        &Instruction {
            program_id: PREDICT,
            accounts: metas,
            data: init.to_vec(),
        },
        &infos,
        &[authority_seeds],
    )?;

    let mut terms = rule.try_borrow_mut_data()?;
    terms[..8].copy_from_slice(version);
    terms[8..40].copy_from_slice(market.key.as_ref());
    terms[40..48].copy_from_slice(&strike.to_le_bytes());
    terms[48..56].copy_from_slice(&cutoff.to_le_bytes());
    terms[56..64].copy_from_slice(&observation.to_le_bytes());
    terms[64..66].copy_from_slice(&delay.to_le_bytes());
    Ok(())
}

fn settle(program: &Pubkey, accounts: &[AccountInfo]) -> ProgramResult {
    let [rule, authority, market, update, predict] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    if update.owner != &RECEIVER {
        return Err(ProgramError::IncorrectProgramId);
    }
    let (strike, observation, delay, bump) = settlement_terms(program, rule, authority, market, predict, RULE)?;
    let price = update.try_borrow_data()?;
    // Anchor discriminator, 32-byte write authority, Borsh Full variant 1, then PriceFeedMessage.
    if read::<8>(&price, 0)? != PRICE_UPDATE
        || read::<1>(&price, 40)? != [1]
        || read::<32>(&price, 41)? != FEED
    {
        return Err(ProgramError::InvalidAccountData);
    }
    let value = i64::from_le_bytes(read(&price, 73)?);
    let exponent = i32::from_le_bytes(read(&price, 89)?);
    let published = i64::from_le_bytes(read(&price, 93)?);
    let previous = i64::from_le_bytes(read(&price, 101)?);
    let now = Clock::get()?.unix_timestamp;
    if !eligible(previous, published, observation, i64::from(delay), now) {
        return Err(ProgramError::InvalidArgument);
    }
    drop(price);
    resolve(rule, authority, market, predict, bump, value, exponent, published, strike)
}

fn settlement_terms(
    program: &Pubkey, rule: &AccountInfo, authority: &AccountInfo, market: &AccountInfo,
    predict: &AccountInfo, version: &[u8; 8],
) -> Result<(u64, i64, u16, u8), ProgramError> {
    if rule.owner != program
        || market.owner != &PREDICT
        || predict.key != &PREDICT
        || !predict.executable
    {
        return Err(ProgramError::IncorrectProgramId);
    }
    let (expected_rule, _) = Pubkey::find_program_address(&[b"rule", market.key.as_ref()], program);
    let (expected_authority, bump) =
        Pubkey::find_program_address(&[b"authority", market.key.as_ref()], program);
    if rule.key != &expected_rule || authority.key != &expected_authority {
        return Err(ProgramError::InvalidSeeds);
    }
    let market_data = market.try_borrow_data()?;
    if read::<8>(&market_data, 0)? != MARKET
        || read::<32>(&market_data, 8)? != authority.key.to_bytes()
    {
        return Err(ProgramError::InvalidAccountData);
    }
    drop(market_data);
    let terms = rule.try_borrow_data()?;
    if terms.len() != RULE_LEN
        || &terms[..8] != version
        || &terms[8..40] != market.key.as_ref()
        || terms[66] != 0
    {
        return Err(ProgramError::InvalidAccountData);
    }
    Ok((
        u64::from_le_bytes(read(&terms, 40)?),
        i64::from_le_bytes(read(&terms, 56)?),
        u16::from_le_bytes(read(&terms, 64)?),
        bump,
    ))
}

fn resolve<'a>(
    rule: &AccountInfo<'a>, authority: &AccountInfo<'a>, market: &AccountInfo<'a>,
    predict: &AccountInfo<'a>, bump: u8, value: i64, exponent: i32, published: i64, strike: u64,
) -> ProgramResult {
    let yes = at_or_above(value, exponent, strike)?;
    let seeds: &[&[u8]] = &[b"authority", market.key.as_ref(), &[bump]];
    let mut data = RESOLVE.to_vec();
    data.push(if yes { 0 } else { 1 });
    let ix = Instruction {
        program_id: PREDICT,
        accounts: vec![
            AccountMeta::new_readonly(*authority.key, true),
            AccountMeta::new(*market.key, false),
        ],
        data,
    };
    invoke_signed(
        &ix,
        &[authority.clone(), market.clone(), predict.clone()],
        &[seeds],
    )?;
    let mut terms = rule.try_borrow_mut_data()?;
    terms[66] = if yes { 1 } else { 2 };
    terms[67..75].copy_from_slice(&value.to_le_bytes());
    terms[75..79].copy_from_slice(&exponent.to_le_bytes());
    terms[79..87].copy_from_slice(&published.to_le_bytes());
    Ok(())
}

fn eligible(previous: i64, published: i64, observation: i64, delay: i64, now: i64) -> bool {
    previous < observation
        && observation <= published
        && published <= now
        && observation
            .checked_add(delay)
            .is_some_and(|latest| published <= latest)
}

fn at_or_above(price: i64, exponent: i32, strike: u64) -> Result<bool, ProgramError> {
    if price <= 0 || !(-18..=12).contains(&exponent) {
        return Err(ProgramError::InvalidArgument);
    }
    let shift = exponent + 6;
    let factor = 10_i128.pow(shift.unsigned_abs());
    let price = i128::from(price);
    let strike = i128::from(strike);
    Ok(if shift >= 0 {
        price * factor >= strike
    } else {
        price >= strike * factor
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_cherry_picked_late_and_future_updates() {
        assert!(eligible(99, 100, 100, 4, 100));
        assert!(eligible(99, 104, 100, 4, 104));
        assert!(!eligible(100, 101, 100, 4, 101));
        assert!(!eligible(99, 105, 100, 4, 105));
        assert!(!eligible(99, 101, 100, 4, 100));
    }

    #[test]
    fn compares_prices_without_rounding() {
        assert_eq!(at_or_above(10_000_000_000, -8, 100_000_000), Ok(true));
        assert_eq!(at_or_above(9_999_999_999, -8, 100_000_000), Ok(false));
        assert_eq!(at_or_above(10_000_000_001, -8, 100_000_000), Ok(true));
        assert_eq!(at_or_above(1, 2, 100_000_000), Ok(true));
        assert!(at_or_above(-1, -8, 1).is_err());
    }
}
