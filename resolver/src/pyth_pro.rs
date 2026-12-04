use super::{read, resolve, settlement_terms, PRO_RULE};
use solana_program::{
    account_info::AccountInfo, clock::Clock, entrypoint::ProgramResult,
    instruction::{AccountMeta, Instruction}, program::invoke, program_error::ProgramError,
    pubkey, pubkey::Pubkey, system_program, sysvar::{instructions, Sysvar},
};

const PYTH_PRO: Pubkey = pubkey!("pytd2yyk641x7ak7mkaasSJVXh6YYZnC7wTmtgAyxPt");
const STORAGE: Pubkey = pubkey!("3rdJbqfnagQ4yx9HXJViD4zc4xpiSqmFsKpPuSCQVyQL");
const VERIFY_MESSAGE: [u8; 8] = [180, 193, 120, 55, 189, 135, 203, 83];
const PAYLOAD_MAGIC: u32 = 2479346549;
const FIXED_RATE_1000_MS: u8 = 4;
const SOL_USD: u32 = 6;
const ENVELOPE_SIZE: usize = 102;
const PAYLOAD_SIZE: usize = 50;

// Pyth Lazer standard payload, one feed, with price, exponent, confidence,
// and nonempty feedUpdateTimestamp in their API request order.
fn signed_price(report: &[u8], observation: i64) -> Result<(i64, i32), ProgramError> {
    let expected = u64::try_from(observation).ok().and_then(|s| s.checked_mul(1_000_000))
        .ok_or(ProgramError::InvalidArgument)?;
    if report.len() != ENVELOPE_SIZE + PAYLOAD_SIZE
        || usize::from(u16::from_le_bytes(read(report, 100)?)) != PAYLOAD_SIZE
    {
        return Err(ProgramError::InvalidInstructionData);
    }
    let data = &report[ENVELOPE_SIZE..];
    let observed = u64::from_le_bytes(read(data, 4)?);
    let generated = u64::from_le_bytes(read(data, 42)?);
    if u32::from_le_bytes(read(data, 0)?) != PAYLOAD_MAGIC
        || observed != expected
        || data[12..14] != [FIXED_RATE_1000_MS, 1]
        || u32::from_le_bytes(read(data, 14)?) != SOL_USD
        || data[18..20] != [4, 0] // Property count and price tag.
        || data[28] != 4 // Exponent.
        || data[31] != 5 // Confidence.
        || data[40..42] != [12, 1] // A present feedUpdateTimestamp.
        || generated != expected
    {
        return Err(ProgramError::InvalidInstructionData);
    }
    Ok((i64::from_le_bytes(read(data, 20)?), i16::from_le_bytes(read(data, 29)?).into()))
}

pub(crate) fn settle(program: &Pubkey, accounts: &[AccountInfo], report: &[u8]) -> ProgramResult {
    let [payer, rule, authority, market, predict, verifier, storage, treasury, system, sysvar] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    if !payer.is_signer || verifier.key != &PYTH_PRO || !verifier.executable
        || storage.key != &STORAGE || system.key != &system_program::id()
        || sysvar.key != &instructions::id()
    {
        return Err(ProgramError::InvalidArgument);
    }
    let (strike, observation, delay, bump) = settlement_terms(program, rule, authority, market, predict, PRO_RULE)?;
    if delay != 0 || Clock::get()?.unix_timestamp < observation {
        return Err(ProgramError::InvalidArgument);
    }
    let (price, exponent) = signed_price(report, observation)?;
    // Pyth authenticates the exact envelope bytes against Ed25519 instruction 0.
    let mut input = VERIFY_MESSAGE.to_vec();
    input.extend_from_slice(&(report.len() as u32).to_le_bytes());
    input.extend_from_slice(report);
    input.extend_from_slice(&[0, 0, 0]); // u16 Ed25519 instruction index, u8 signature index.
    invoke(&Instruction {
        program_id: PYTH_PRO,
        accounts: vec![
            AccountMeta::new(*payer.key, true),
            AccountMeta::new_readonly(*storage.key, false),
            AccountMeta::new(*treasury.key, false),
            AccountMeta::new_readonly(*system.key, false),
            AccountMeta::new_readonly(*sysvar.key, false),
        ],
        data: input,
    }, &[payer.clone(), storage.clone(), treasury.clone(), system.clone(), sysvar.clone(), verifier.clone()])?;
    resolve(rule, authority, market, predict, bump, price, exponent, observation, strike)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verifies_exact_channel_feed_and_freshness() {
        let observation = 1796354266;
        let mut report = [0; ENVELOPE_SIZE + PAYLOAD_SIZE];
        report[100..102].copy_from_slice(&(PAYLOAD_SIZE as u16).to_le_bytes());
        let payload = [0x75, 0xd3, 0xc7, 0x93, 0x80, 0x6a, 0xea, 0x51, 0xc6, 0x61, 0x06, 0x00,
            0x04, 0x01, 0x06, 0x00, 0x00, 0x00, 0x04, 0x00, 0xea, 0x95, 0xeb, 0x96, 0x01,
            0x00, 0x00, 0x00, 0x04, 0xf8, 0xff, 0x05, 0x0b, 0x64, 0x2b, 0x00, 0x00, 0x00,
            0x00, 0x00, 0x0c, 0x01, 0x80, 0x6a, 0xea, 0x51, 0xc6, 0x61, 0x06, 0x00];
        report[ENVELOPE_SIZE..].copy_from_slice(&payload);
        assert_eq!(signed_price(&report, observation), Ok((6826989034, -8)));
        assert!(signed_price(&report, observation + 1).is_err());
        for offset in [12, 14, 41, 42] {
            let mut altered = report;
            altered[ENVELOPE_SIZE + offset] ^= 1;
            assert!(signed_price(&altered, observation).is_err());
        }
    }
}
