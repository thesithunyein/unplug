# Unplug

[Open Unplug](https://unplug.bond/) · [Docs](https://unplug.bond/#docs)

Unplug lets SOL traders buy a binary price outcome and claim a payout even if the market creator goes offline. A market commits to a SOL/USD strike and observation time. An independent caller can submit a verified Pyth update after that time. The resolver derives the result and signs the resolution transaction to PREDICT.

The app connects to the [Unplug resolver on Solana devnet](https://explorer.solana.com/address/H3jmVyTX9FLjr4nMbagrMFtzb6BYsPQMQhDHTqJtG4xG?cluster=devnet) by default. The first [PREDICT market](https://explorer.solana.com/address/2kpok9omyL8Gk5JZotaBHG6UF217fBxunpooHgAk4wnL?cluster=devnet) was [created and seeded through the resolver](https://explorer.solana.com/tx/3apVLBKZaRxmeyWSY9or1dxRWxXh3cDoUt2o5MQd9FrUEwjuHRc9RBtmjcjerME5NYWfebWJwmqusVN3J7ghaDZB?cluster=devnet).

An isolated trader confirmed both a [No swap](https://explorer.solana.com/tx/5Xz1pyEU5BPKXiQAQXeFweVrY7a93ptCt95NhhB5zGkdL2hRcsa6j7PsFx6ZMPbX6NxcQfSHc7CyQg4XtV1rwtSy?cluster=devnet) and a [Yes swap](https://explorer.solana.com/tx/pytvEnewZE3KjQT5ewPQ884nFqwH87QyJUsdMJx23i5cU9EzhW3h79GFMFAEVpUd2W1S56vAnAGVD9cVkzHZYZG?cluster=devnet) using test mUSDC. Oracle settlement and winning-share redemption still need a signed historical report and a verified transaction run.

The [SOL reference panel](https://unplug.bond/#markets) reads the [sponsored Pyth account on Solana mainnet](https://explorer.solana.com/address/7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE). It shows a current reference independently from the historical update that determines a devnet market payout. The Solana mark identifies the underlying asset and is reproduced unaltered from the [official Solana repository](https://github.com/solana-foundation/solana-com/blob/main/apps/web/public/src/img/branding/solanaLogoMark.svg). See the [Solana brand guidelines](https://solana.com/branding).

The subsequent [SOL $73 market](https://explorer.solana.com/address/8fnjcaD8TC6uCjidFc8b9cufMk29WBXe9hcu4peszexo?cluster=devnet) recorded real [Yes](https://explorer.solana.com/tx/59xUfrQ84irWmPMCBDBMrcjWANipadppqReUr3UA5SA6akFXKULWqr6aAJ5Jav5FyTuND2erymmkoWNMPK29cDQG?cluster=devnet) and [No](https://explorer.solana.com/tx/CPeRZQX6DniTkyenSQm4r1Zq2X4wN26AytFBcef3vqmsamwRpBWi3bHm5mQAoYpD96NUHifc45egNgGVxvfpAYn?cluster=devnet) trades. The [SOL $73.50 market](https://explorer.solana.com/address/5UrJxE9G4mqPTAwMmKqwCgLena5ofyzKuBwTEZWXgEb6?cluster=devnet) provides a longer test trading window.

The Bull/Bear ticket maps to PREDICT's Yes/No outcome tokens. Bull wins at or above the strike and Bear wins below it. The new [SOL $71 market](https://explorer.solana.com/address/9Nx8r4rJZgQ3AE27NH6CioAhqnRjzintnqKAcKpCbhRo?cluster=devnet) has a confirmed [Bull trade](https://explorer.solana.com/tx/sZeD5CXovkE7Fs6MV7uaotce4taXFT2DxT6v1saauxUuwYpnKQREdVVhwv7RtmCbwqfuMCNHSveJfVtnLMJdJ1p?cluster=devnet) and [Bear trade](https://explorer.solana.com/tx/2T1QN6GW7zsC3r1pa5oXXaxq8yR29pdpYp1QMS4X9xsVrPc6r99gc2Laj1769SQmRnBfreZffVsDXDbHQ8iVAWJG?cluster=devnet). The [TradingView chart](https://www.tradingview.com/symbols/SOLUSD/?exchange=KRAKEN) displays Kraken spot data. Unplug settles from the committed Pyth observation.

## Run the app

Use Node 24. Run `npm ci` and `npm run dev`. Copy `.env.example` to `.env.local` if you want to override the default RPC or program. Use Phantom or Solflare with Solana devnet enabled and test mUSDC. Never put secrets or a privileged RPC credential in a `VITE_*` variable.

```sh
npm ci
npm test
npm run build
```

The app discovers rule accounts from the configured resolver and checks that each rule matches the related PREDICT market, authority and collateral mint. It shows the swap estimate and minimum output before the wallet prompt, reads outcome token balances directly, then links to confirmed transactions. The production frontend uses no practice wallet, generated prices, or simulated receipts.

## Build the settlement program

```sh
cargo test --manifest-path resolver/Cargo.toml --locked
cd resolver
cargo build-sbf -- --locked
solana program deploy --url devnet target/deploy/unplug_resolver.so
```

The program is devnet-only by design. It creates a PREDICT binary market through a program-derived authority, and the rule account records the strike in USD micro-units, trading cutoff, observation timestamp and maximum delay. Only the rule and authority PDAs for that market can settle it. The resolver checks the Pyth Receiver account owner, discriminator, full verification, fixed SOL/USD feed, and the price update’s current and previous publication timestamps. It uses integer arithmetic for the strike comparison and writes the result and price in the same transaction as PREDICT settlement.

## Reproduce one market

Use disposable devnet wallets outside the repository. Fund the creator and trader with devnet SOL and the [PREDICT mUSDC faucet](https://predict-pm-amm.dev/hackathon.md). Supply a cutoff at least 315 seconds in the future and an observation time after cutoff. The second wallet used for settlement needs test SOL and can be unrelated to the creator.

```sh
node ops/devnet.cjs create /path/to/builder-keypair.json PROGRAM_ID 100.00 CUTOFF_UNIX OBSERVATION_UNIX 20
node ops/devnet.cjs buy /path/to/trader-keypair.json MARKET_ADDRESS yes 1
# After the observation time, from a different wallet with PYTH_API_KEY in its environment:
node ops/devnet.cjs settle /path/to/other-keypair.json PROGRAM_ID MARKET_ADDRESS
# If the trader holds the winning side:
node ops/devnet.cjs claim /path/to/trader-keypair.json MARKET_ADDRESS
```

The [historical Hermes endpoint](https://docs.pyth.network/api-reference/hermes/price-updates-at-time) requires a Pyth API key. Set `PYTH_API_KEY` only in the CLI environment, or append the path to a signed Hermes response JSON as the final settlement argument. You can also submit an existing fully verified Pyth update account from the market receipt panel. A missing qualifying update leaves the market pending. The PREDICT binary market path has no buyer refund in this implementation. The resolver upgrade authority is another trust dependency until it is removed or explicitly governed. Complete a devnet proof and review the settlement failure path before considering a real-money deployment.

## Project dependencies

- [PREDICT devnet kit](https://predict-pm-amm.dev/hackathon.md) and [program reference](https://github.com/sparkfun-labs/pm-amm/blob/main/doc/api-reference.md)
- [Pyth price updates on Solana](https://docs.pyth.network/pro/use-prices-on-blockchain/solana) and [Pyth Core update schema](https://github.com/solana-foundation/surfpool/blob/main/crates/core/src/scenarios/protocols/pyth/v2/idl.json)
- [Solana PDA signing](https://solana.com/developers/docs/core/cpi/cpi-with-pda)

The PREDICT quote helper in `src/predict-quotes.ts` is from the PREDICT developer kit. Its upstream MIT notice is in `THIRD_PARTY_LICENSE.txt`.
