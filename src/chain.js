import { PmAmmClient } from "@pm-amm/sdk";
import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
  unpackAccount,
} from "@solana/spl-token";
import { marketState, quoteSwap } from "./predict-quotes";
import { proSettlementInstructions } from "./pyth-pro.js";

export const PREDICT = new PublicKey(
  "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y",
);
export const COLLATERAL = new PublicKey(
  "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ",
);
const DAO = new PublicKey("4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph");
const FRAME = "UNPLUG01";
const PRO_FRAME = "UNPLUG02";
// PREDICT's Anchor discriminator for claim_winnings.
const CLAIM_WINNINGS = [161, 215, 24, 59, 14, 236, 242, 221];
const CLAIM_HISTORY_LIMIT = 24;
const utf8 = new TextEncoder();
const commitment = "confirmed";
const explorer = "https://explorer.solana.com";

export const txUrl = (signature) =>
  `${explorer}/tx/${encodeURIComponent(signature)}?cluster=devnet`;
export const accountUrl = (address) =>
  `${explorer}/address/${encodeURIComponent(address)}?cluster=devnet`;
export const sideName = (winner) =>
  winner === 1 ? "yes" : winner === 2 ? "no" : null;
export const now = () => Math.floor(Date.now() / 1000);

export function addresses(program, market) {
  const derive = (prefix) =>
    PublicKey.findProgramAddressSync(
      [utf8.encode(prefix), market.toBytes()],
      program,
    )[0];
  return { rule: derive("rule"), authority: derive("authority") };
}

export function decodeRule(data) {
  if (data.length !== 87 || data[66] > 2) return null;
  const version = new TextDecoder().decode(data.subarray(0, 8));
  if (version !== FRAME && version !== PRO_FRAME) return null;
  return {
    market: new PublicKey(data.subarray(8, 40)),
    strike: data.readBigUInt64LE(40),
    cutoff: Number(data.readBigInt64LE(48)),
    observation: Number(data.readBigInt64LE(56)),
    delay: data.readUInt16LE(64),
    pro: version === PRO_FRAME,
    winner: sideName(data[66]),
    price: data.readBigInt64LE(67),
    exponent: data.readInt32LE(75),
    published: Number(data.readBigInt64LE(79)),
  };
}

export function createChain(rpc, resolverAddress, proResolverAddress) {
  const connection = new Connection(rpc, commitment);
  const program = new PublicKey(resolverAddress);
  const proProgram = proResolverAddress && proResolverAddress !== resolverAddress ? new PublicKey(proResolverAddress) : null;
  const predict = PmAmmClient.readOnly(connection, PREDICT, COLLATERAL);
  let networkCheck;

  function requireDevnet() {
    networkCheck ??= connection
      .getGenesisHash()
      .then((hash) => {
        if (hash !== "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG")
          throw new Error("This RPC is not connected to Solana devnet.");
      })
      .catch((error) => {
        networkCheck = null;
        throw error;
      });
    return networkCheck;
  }

  async function loadMarkets() {
    await requireDevnet();
    async function loadRules(resolver) {
      const deployment = await connection.getAccountInfo(resolver, commitment);
      if (!deployment?.executable) throw new Error("The Unplug resolver is not deployed at this address.");
      const rules = await connection.getProgramAccounts(resolver, { commitment, filters: [{ dataSize: 87 }] });
      return rules.flatMap(({ pubkey, account }) => {
        const terms = decodeRule(account.data);
        if (!terms) return [];
        const expected = addresses(resolver, terms.market);
        return expected.rule.equals(pubkey) ? [{ ...terms, ...expected, resolver }] : [];
      });
    }
    const [primary, secondary] = await Promise.all([
      loadRules(program), proProgram ? loadRules(proProgram).catch(() => []) : [],
    ]);
    const verified = [...primary, ...secondary];
    const entries = [];
    for (let i = 0; i < verified.length; i += 90) {
      const group = verified.slice(i, i + 90);
      const infos = await connection.getMultipleAccountsInfo(
        group.map((entry) => entry.market),
        commitment,
      );
      for (const [index, info] of infos.entries()) {
        const terms = group[index];
        if (!info?.owner.equals(PREDICT)) continue;
        const account = predict.program.coder.accounts.decode(
          "market",
          info.data,
        );
        if (
          !account.authority.equals(terms.authority) ||
          !account.collateralMint.equals(COLLATERAL) ||
          Number(account.endTs.toString()) !== terms.cutoff ||
          sideName(account.winningSide) !== terms.winner
        )
          continue;
        entries.push({ ...terms, account, id: terms.market.toBase58() });
      }
    }
    return entries.sort(
      (a, b) =>
        Number(Boolean(a.winner || a.cutoff <= now())) -
          Number(Boolean(b.winner || b.cutoff <= now())) || a.cutoff - b.cutoff,
    );
  }

  async function indicativePrices(market) {
    const account = await predict.fetchMarket(market.market);
    if (
      !account?.authority.equals(market.authority) ||
      account.resolved ||
      now() >= market.cutoff
    )
      return null;
    const state = marketState(account);
    if (state.lEff <= 0 || !Number.isFinite(state.price)) return null;
    return { yes: state.price, no: 1 - state.price };
  }

  async function review(market, side, amount) {
    const current = await predict.fetchMarket(market.market);
    if (
      !current?.authority.equals(market.authority) ||
      current.resolved ||
      now() >= market.cutoff
    )
      throw new Error("Trading is closed.");
    const output = quoteSwap(
      current,
      side === "yes" ? "usdcToYes" : "usdcToNo",
      Number(amount),
    );
    const minimum = Math.floor(output.out * 0.99);
    if (!Number.isSafeInteger(output.out) || minimum <= 0)
      throw new Error("A quote is unavailable for this amount.");
    return {
      marketId: market.id,
      side,
      amount,
      minimum: BigInt(minimum),
      payout: BigInt(output.out),
      fee: BigInt(output.fee),
      expires: Math.min(now() + 20, market.cutoff),
    };
  }

  async function send(wallet, instructions, notify) {
    await requireDevnet();
    const owner = new PublicKey(wallet.publicKey.toString());
    const block = await connection.getLatestBlockhash(commitment);
    const tx = new Transaction({
      feePayer: owner,
      blockhash: block.blockhash,
      lastValidBlockHeight: block.lastValidBlockHeight,
    }).add(...instructions);
    notify("Confirm in your wallet.");
    const signed = await wallet.signTransaction(tx);
    const signature = await connection.sendRawTransaction(signed.serialize(), {
      preflightCommitment: commitment,
    });
    notify("Transaction submitted. Waiting for confirmation.", signature);
    let result;
    try {
      result = await connection.confirmTransaction(
        { signature, ...block },
        commitment,
      );
    } catch {
      throw new Error(
        "Confirmation is still unknown. Check the transaction before retrying.",
      );
    }
    if (result.value.err)
      throw new Error(
        "The transaction failed on Solana. Check the receipt before retrying.",
      );
    return signature;
  }

  function ata(payer, owner, mint) {
    return createAssociatedTokenAccountIdempotentInstruction(
      payer,
      getAssociatedTokenAddressSync(mint, owner, true),
      owner,
      mint,
    );
  }

  async function buy(market, quote, wallet, notify) {
    if (
      quote.marketId !== market.id ||
      now() >= quote.expires ||
      now() >= market.cutoff
    )
      throw new Error("This quote expired. Review a fresh order.");
    const owner = new PublicKey(wallet.publicKey.toString());
    const address = getAssociatedTokenAddressSync(COLLATERAL, owner);
    const info = await connection.getAccountInfo(address, commitment);
    if (!info || unpackAccount(address, info).amount < quote.amount)
      throw new Error("Insufficient mUSDC balance.");
    const swap = await predict.ix.swap({
      signer: owner,
      market: market.market,
      direction: quote.side === "yes" ? "usdcToYes" : "usdcToNo",
      amountIn: quote.amount,
      minOutput: quote.minimum,
      creatorAuthority: market.authority,
    });
    if (now() >= quote.expires)
      throw new Error("This quote expired. Review a fresh order.");
    return send(
      wallet,
      [
        ComputeBudgetProgram.setComputeUnitLimit({ units: 450_000 }),
        ata(owner, owner, market.account.yesMint),
        ata(owner, owner, market.account.noMint),
        ata(owner, DAO, COLLATERAL),
        ata(owner, market.authority, COLLATERAL),
        swap,
      ],
      notify,
    );
  }

  async function positions(wallet, markets) {
    const owner = new PublicKey(wallet.publicKey.toString());
    const result = [];
    for (let i = 0; i < markets.length; i += 45) {
      const group = markets.slice(i, i + 45);
      const tokens = group.flatMap((market) =>
        [market.account.yesMint, market.account.noMint].map((mint) =>
          getAssociatedTokenAddressSync(mint, owner),
        ),
      );
      const balances = await connection.getMultipleAccountsInfo(
        tokens,
        commitment,
      );
      group.forEach((market, index) =>
        ["yes", "no"].forEach((side, offset) => {
          const idx = index * 2 + offset;
          const amount = balances[idx]
            ? unpackAccount(tokens[idx], balances[idx]).amount
            : 0n;
          if (amount) result.push({ market, side, amount });
        }),
      );
    }
    return result;
  }

  async function claim(market, wallet, notify) {
    const owner = new PublicKey(wallet.publicKey.toString());
    const ix = await predict.ix.claimWinnings({
      signer: owner,
      market: market.market,
    });
    return send(
      wallet,
      [
        ComputeBudgetProgram.setComputeUnitLimit({ units: 350_000 }),
        ata(owner, owner, market.account.yesMint),
        ata(owner, owner, market.account.noMint),
        ata(owner, owner, COLLATERAL),
        ix,
      ],
      notify,
    );
  }

  async function settle(market, priceAccount, wallet, notify) {
    if (market.winner || now() < market.observation)
      throw new Error("This market is not ready to settle.");
    if (market.pro) {
      await requireDevnet();
      const payer = new PublicKey(wallet.publicKey.toString());
      const instructions = await proSettlementInstructions(connection, market.resolver, PREDICT, market, payer, priceAccount);
      return send(wallet, instructions, notify);
    }
    const ix = new TransactionInstruction({
      programId: market.resolver,
      keys: [
        { pubkey: market.rule, isWritable: true, isSigner: false },
        { pubkey: market.authority, isWritable: false, isSigner: false },
        { pubkey: market.market, isWritable: true, isSigner: false },
        {
          pubkey: new PublicKey(priceAccount),
          isWritable: false,
          isSigner: false,
        },
        { pubkey: PREDICT, isWritable: false, isSigner: false },
      ],
      data: Buffer.from([1]),
    });
    return send(
      wallet,
      [ComputeBudgetProgram.setComputeUnitLimit({ units: 350_000 }), ix],
      notify,
    );
  }

  async function findReceipt(account, limit, matchInstruction) {
    const signatures = await connection.getSignaturesForAddress(account, { limit }, commitment);
    for (const { signature, err } of signatures) {
      if (err) continue;
      const tx = await connection.getTransaction(signature, {
        commitment,
        maxSupportedTransactionVersion: 0,
      });
      const message = tx?.transaction.message;
      if (!message || tx.meta?.err) continue;
      const keys = message.getAccountKeys({
        accountKeysFromLookups: tx.meta?.loadedAddresses,
      });
      for (const ix of message.compiledInstructions) {
        const evidence = matchInstruction(ix, keys, tx.meta);
        if (evidence) return { signature, ...evidence };
      }
    }
    return null;
  }

  function creationEvidence(market) {
    return findReceipt(market.rule, 15, (ix, keys) => {
      if (
        !keys.get(ix.programIdIndex)?.equals(market.resolver) ||
        ix.data.length <= 1 ||
        ix.data[0] !== (market.pro ? 2 : 0) ||
        !keys.get(ix.accountKeyIndexes[1])?.equals(market.rule)
      ) return null;
      return { wallet: keys.get(ix.accountKeyIndexes[0])?.toBase58() };
    });
  }

  function settlementEvidence(market) {
    return findReceipt(market.rule, 15, (ix, keys) => {
      const ruleIndex = market.pro ? 1 : 0;
      if (
        !keys.get(ix.programIdIndex)?.equals(market.resolver) ||
        ix.data.length !== (market.pro ? 153 : 1) ||
        ix.data[0] !== (market.pro ? 3 : 1) ||
        !keys.get(ix.accountKeyIndexes[ruleIndex])?.equals(market.rule)
      ) return null;
      return {
        wallet: keys.get(0)?.toBase58(),
        priceAccount: market.pro ? undefined : keys.get(ix.accountKeyIndexes[3])?.toBase58(),
      };
    });
  }

  function claimEvidence(market) {
    return findReceipt(market.market, CLAIM_HISTORY_LIMIT, (ix, keys, meta) => {
      if (
        !keys.get(ix.programIdIndex)?.equals(PREDICT) ||
        !CLAIM_WINNINGS.every((byte, index) => ix.data[index] === byte) ||
        !keys.get(ix.accountKeyIndexes[1])?.equals(market.market)
      ) return null;
      const collateralIndex = ix.accountKeyIndexes[8];
      const findBalance = (balances) => balances?.find(
        (balance) => balance.accountIndex === collateralIndex && balance.mint === COLLATERAL.toBase58(),
      )?.uiTokenAmount.amount;
      const after = findBalance(meta?.postTokenBalances);
      if (after === undefined) return null;
      const paid = BigInt(after) - BigInt(findBalance(meta?.preTokenBalances) ?? 0);
      return paid > 0n ? { wallet: keys.get(ix.accountKeyIndexes[0])?.toBase58(), paid } : null;
    });
  }

  async function settlementReceipt(market) {
    return (await settlementEvidence(market))?.signature ?? null;
  }

  return {
    loadMarkets,
    review,
    indicativePrices,
    buy,
    positions,
    claim,
    settle,
    settlementReceipt,
    creationEvidence,
    settlementEvidence,
    claimEvidence,
  };
}
