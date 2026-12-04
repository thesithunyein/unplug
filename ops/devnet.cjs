const { readFileSync } = require("node:fs");
const { randomBytes } = require("node:crypto");
const {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} = require("@solana/web3.js");
const {
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} = require("@solana/spl-token");
const { PmAmmClient } = require("@pm-amm/sdk");

const PREDICT = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const COLLATERAL = new PublicKey(
  "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ",
);
const DAO = new PublicKey("4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph");
const FEED = "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d";
const connection = new Connection(
  process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com",
  "confirmed",
);
const predict = PmAmmClient.readOnly(connection, PREDICT, COLLATERAL);
const now = () => Math.floor(Date.now() / 1000);
const meta = (pubkey, isWritable = false, isSigner = false) => ({
  pubkey,
  isWritable,
  isSigner,
});
const describe = (signature) =>
  `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
const walletAt = (path) =>
  Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))),
  );

function addresses(program, market) {
  const find = (name) =>
    PublicKey.findProgramAddressSync(
      [Buffer.from(name), market.toBuffer()],
      program,
    )[0];
  return { rule: find("rule"), authority: find("authority") };
}

function send(wallet, ...instructions) {
  const tx = new Transaction().add(
    ComputeBudgetProgram.setComputeUnitLimit({ units: 750_000 }),
    ...instructions,
  );
  return sendAndConfirmTransaction(connection, tx, [wallet], {
    commitment: "confirmed",
  });
}

function ata(payer, owner, mint) {
  return createAssociatedTokenAccountIdempotentInstruction(
    payer,
    getAssociatedTokenAddressSync(mint, owner, true),
    owner,
    mint,
  );
}

async function createMarket(
  wallet,
  program,
  strikeText,
  cutoffSeconds,
  observationSeconds,
  seedText,
  pro,
) {
  const { parseAmount } = await import("../src/amounts.js");
  const cutoff = Number(cutoffSeconds);
  const observation = Number(observationSeconds);
  if (
    !Number.isSafeInteger(cutoff) ||
    cutoff < now() + 315 ||
    !Number.isSafeInteger(observation) ||
    observation <= cutoff ||
    observation > cutoff + 3600
  ) {
    throw new Error(
      "Use Unix seconds, a cutoff more than 315 seconds ahead, and an observation up to one hour after cutoff.",
    );
  }
  const strike = parseAmount(strikeText);
  const seed = parseAmount(seedText);
  const marketId = randomBytes(6).readUIntLE(0, 6);
  const market = predict.marketPda(marketId);
  const { rule, authority } = addresses(program, market);
  const init = await predict.ix.initializeMarket({
    authority,
    marketId,
    endTs: cutoff,
    name: "Unplug SOL price",
    initialPriceBps: 5000,
  });
  const data = Buffer.alloc(27);
  data[0] = pro ? 2 : 0;
  data.writeBigUInt64LE(strike, 1);
  data.writeBigInt64LE(BigInt(observation), 9);
  data.writeUInt16LE(pro ? 0 : 60, 17);
  // Covers rent for the market, mint, vault and Metaplex accounts in the CPI.
  data.writeBigUInt64LE(60_000_000n, 19);
  const createIx = new TransactionInstruction({
    programId: program,
    keys: [
      meta(wallet.publicKey, true, true),
      meta(rule, true),
      meta(PREDICT),
      ...init.keys.map((key) => meta(key.pubkey, key.isWritable)),
    ],
    data: Buffer.concat([data, init.data]),
  });
  const seedIx = await predict.ix.depositLiquidity({
    signer: wallet.publicKey,
    market,
    amount: seed,
  });
  const created = await send(
    wallet,
    createIx,
    ata(wallet.publicKey, authority, COLLATERAL),
    seedIx,
  );
  console.log(
    JSON.stringify(
      {
        market: market.toBase58(),
        rule: rule.toBase58(),
        authority: authority.toBase58(),
        cutoff,
        observation,
        created,
        explorer: describe(created),
      },
      null,
      2,
    ),
  );
}

async function buy(wallet, market, side, amountText) {
  if (!["yes", "no"].includes(side)) throw new Error("Use yes or no.");
  const { parseAmount } = await import("../src/amounts.js");
  const { quoteSwap } = await import("../src/predict-quotes.ts");
  const amount = parseAmount(amountText);
  const account = await predict.fetchMarket(market);
  if (!account || !account.collateralMint.equals(COLLATERAL))
    throw new Error("No valid devnet market found.");
  const direction = side === "yes" ? "usdcToYes" : "usdcToNo";
  const quote = quoteSwap(account, direction, Number(amount));
  const minimum = Math.floor(quote.out * 0.99);
  if (!Number.isSafeInteger(quote.out) || minimum <= 0)
    throw new Error("No executable quote for this amount.");
  const owner = wallet.publicKey;
  const swap = await predict.ix.swap({
    signer: owner,
    market,
    direction,
    amountIn: amount,
    minOutput: BigInt(minimum),
    creatorAuthority: account.authority,
  });
  const signature = await send(
    wallet,
    ata(owner, owner, account.yesMint),
    ata(owner, owner, account.noMint),
    ata(owner, DAO, COLLATERAL),
    ata(owner, account.authority, COLLATERAL),
    swap,
  );
  console.log(describe(signature));
}

async function settle(wallet, program, market, signedUpdateFile) {
  const { rule, authority } = addresses(program, market);
  const terms = await connection.getAccountInfo(rule);
  if (
    !terms?.owner.equals(program) ||
    terms.data.subarray(0, 8).toString() !== "UNPLUG01" ||
    terms.data[66] !== 0
  )
    throw new Error("No outstanding Unplug market at this address.");
  const observation = Number(terms.data.readBigInt64LE(56));
  if (observation > now())
    throw new Error("Wait until the market observation time.");
  let payload;
  if (signedUpdateFile) {
    payload = JSON.parse(readFileSync(signedUpdateFile, "utf8"));
  } else {
    const key = process.env.PYTH_API_KEY;
    if (!key) throw new Error("Set PYTH_API_KEY or provide a signed Hermes update JSON file after the market address.");
    const url = new URL(`https://pyth.dourolabs.app/hermes/v2/updates/price/${observation}`);
    url.searchParams.append("ids[]", FEED);
    url.searchParams.set("encoding", "base64");
    const response = await fetch(url, { headers: { Authorization: `Bearer ${key}` } });
    if (!response.ok) throw new Error(`Pyth price request failed (${response.status}).`);
    payload = await response.json();
  }
  if (!payload.binary?.data?.length)
    throw new Error("Pyth returned no signed update for this observation.");
  const { PythSolanaReceiver } = require("@pythnetwork/pyth-solana-receiver");
  const receiver = new PythSolanaReceiver({
    connection,
    wallet: {
      publicKey: wallet.publicKey,
      async signTransaction(tx) {
        tx.sign([wallet]);
        return tx;
      },
      async signAllTransactions(txs) {
        for (const tx of txs) tx.sign([wallet]);
        return txs;
      },
    },
  });
  const builder = receiver.newTransactionBuilder({ closeUpdateAccounts: true });
  await builder.addPostPriceUpdates(payload.binary.data);
  await builder.addPriceConsumerInstructions(async (getPriceUpdateAccount) => [
    {
      instruction: new TransactionInstruction({
        programId: program,
        data: Buffer.from([1]),
        keys: [
          meta(rule, true),
          meta(authority),
          meta(market, true),
          meta(getPriceUpdateAccount(`0x${FEED}`)),
          meta(PREDICT),
        ],
      }),
      signers: [],
      computeUnits: 300_000,
    },
  ]);
  // The VAA must be finalized first. Sending each transaction in order also makes the receipts clearer.
  const txs = await builder.buildVersionedTransactions({
    computeUnitPriceMicroLamports: 1000,
  });
  for (const { tx, signers } of txs)
    console.log(
      describe(
        await receiver.provider.sendAndConfirm(tx, signers, {
          commitment: "confirmed",
        }),
      ),
    );
}

async function settlePro(wallet, program, market, reportPath) {
  const { rule, authority } = addresses(program, market);
  const terms = await connection.getAccountInfo(rule);
  if (!terms?.owner.equals(program) || terms.data.subarray(0, 8).toString() !== "UNPLUG02" || terms.data[66] !== 0)
    throw new Error("No outstanding Pyth Pro market at this address.");
  const observation = Number(terms.data.readBigInt64LE(56));
  if (observation > now()) throw new Error("Wait until the market observation time.");
  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  if (report.solana?.encoding !== "base64" || typeof report.solana.data !== "string")
    throw new Error("Expected a signed Pyth Pro Solana report.");
  const { proSettlementInstructions } = await import("../src/pyth-pro.js");
  const instructions = await proSettlementInstructions(connection, program, PREDICT, { rule, authority, market }, wallet.publicKey, report.solana.data);
  console.log(describe(await sendAndConfirmTransaction(connection, new Transaction().add(...instructions), [wallet], { commitment: "confirmed" })));
}

async function claim(wallet, market) {
  const owner = wallet.publicKey;
  const account = await predict.fetchMarket(market);
  if (!account?.resolved || !account.collateralMint.equals(COLLATERAL))
    throw new Error("Market has no settled payout.");
  const ix = await predict.ix.claimWinnings({ signer: owner, market });
  console.log(
    describe(
      await send(
        wallet,
        ata(owner, owner, account.yesMint),
        ata(owner, owner, account.noMint),
        ata(owner, owner, COLLATERAL),
        ix,
      ),
    ),
  );
}

async function main() {
  const [command, walletPath, ...args] = process.argv.slice(2);
  if (!walletPath)
    throw new Error(
      "Usage: node ops/devnet.cjs <create|create-pro|buy|settle|settle-pro|claim> <devnet keypair file> ...",
    );
  if (
    (await connection.getGenesisHash()) !==
    "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG"
  )
    throw new Error("Devnet only.");
  const wallet = walletAt(walletPath);
  switch (command) {
    case "create":
    case "create-pro":
      return createMarket(wallet, new PublicKey(args[0]), args[1], args[2], args[3], args[4], command === "create-pro");
    case "buy":
      return buy(wallet, new PublicKey(args[0]), ...args.slice(1));
    case "settle":
      return settle(wallet, new PublicKey(args[0]), new PublicKey(args[1]), args[2]);
    case "settle-pro":
      return settlePro(wallet, new PublicKey(args[0]), new PublicKey(args[1]), args[2]);
    case "claim":
      return claim(wallet, new PublicKey(args[0]));
    default:
      throw new Error("Unknown command.");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
