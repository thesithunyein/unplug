<p align="center">
  <a href="https://unplug.bond/">
    <img src="public/unplug.svg" width="88" height="88" alt="Unplug logo">
  </a>
</p>

<h1 align="center">Unplug</h1>

<p align="center">SOL prediction markets that can settle even if the creator goes offline.</p>

<p align="center">
  <a href="https://unplug.bond/"><img alt="Live app at unplug.bond" src="https://img.shields.io/badge/Live%20app-unplug.bond-2658eb?style=flat-square"></a>
  <a href="https://explorer.solana.com/address/H3jmVyTX9FLjr4nMbagrMFtzb6BYsPQMQhDHTqJtG4xG?cluster=devnet"><img alt="Solana devnet" src="https://img.shields.io/badge/Solana-Devnet-081435?style=flat-square"></a>
  <a href="https://predict-pm-amm.dev/"><img alt="PREDICT pm-AMM" src="https://img.shields.io/badge/PREDICT-pm--AMM-2658eb?style=flat-square"></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-081435?style=flat-square"></a>
</p>

<p align="center">
  <a href="#videos">Videos</a> ·
  <a href="#verify-the-68-payout">Verify the $68 payout</a> ·
  <a href="#try-the-6750-market">Try a trade</a> ·
  <a href="#project-deck">Project deck</a> ·
  <a href="https://unplug.bond/#docs">Docs</a> ·
  <a href="#on-chain-evidence">On-chain evidence</a> ·
  <a href="#run-locally">Run locally</a>
</p>

> **Solana devnet.** Trades and payouts use test mUSDC.

Unplug is for SOL traders who want to know how a market will settle before buying shares. Each market commits to a strike, cutoff, and Pyth price rule on-chain. Traders use the web app to buy Bull or Bear, inspect the result, and claim. Market creators use the devnet CLI to open and seed binary SOL/USD markets.

## Videos

- [Pitch (1:18)](https://drive.google.com/file/d/1FUFEPdBKJNJV6mPzMAOf6jtHcdTo-M4k/view) — Why Unplug exists and how the $68 round proved the payout flow.
- [Technical demo (1:35)](https://drive.google.com/file/d/1bheraeYMg-c72V85Q9W1SilxA9FpDiOE/view) — The locked rule, signed Pyth price, on-chain receipts, and live order review.

## Project deck

Seven slides show how a trade reaches settlement, why Bear won the $68 round, and what comes next. The settlement and payout receipts are clickable in the PDF.

[Open the deck (PDF)](https://unplug.bond/deck.pdf) · [Repository copy](public/deck.pdf)

## Verify the $68 payout

At **09:00:41 UTC on Dec 4, 2026**, Pyth Pro signed a SOL/USD price of **$67.03490853**. Bear won the $68 market, and the trader claimed **1.972073 test mUSDC**. The settlement wallet was the only signer. The creator, settlement caller, and trader were three distinct project-controlled devnet wallets. Open the [completed market on Verify](https://unplug.bond/#verify/H39eYPTempMWDAV2TnHF9WdogLi5xt9Why83tBackrH6) without a wallet. [GitHub Pages mirror](https://thesithunyein.github.io/unplug/#verify/H39eYPTempMWDAV2TnHF9WdogLi5xt9Why83tBackrH6)

| Step | Wallet | Finalized devnet receipt |
| --- | --- | --- |
| Market creation | `FTyF…CxJt` | [Committed rule and initial liquidity](https://explorer.solana.com/tx/oqwys4mXsk8SMuuQ8KgnzTCxzxGaYt6Py4m8yePWx6MJTjtEuFSaLM5t1tevCdZeWntrK8BfybWotBk7P2GPsGZ?cluster=devnet) |
| Trades | `9gC6…QWM8` | [Bull buy](https://explorer.solana.com/tx/x4mCB9Lhzv9oRkDD7M6wsEbVgenEh1N3sBAYWfJws99uyQLekMQ4xRRU7MsBHxpeLitcuVu9PamkAERVCWqPhYM?cluster=devnet) · [Bear buy](https://explorer.solana.com/tx/4y9oGEknpzEUyXVaK4RAYCprh6nDHoLpx1WHGzDJH7sLb6hHhtMPM9dirfkdCnb3YgnGUDVGnWFwuVwQ49jmPVPk?cluster=devnet) |
| Settlement | `2e8N…6MRz` | [Pyth verification and market resolution](https://explorer.solana.com/tx/5T5vxSLjavnvrVWEtN5Ce1o8qUD5UMwLDvyfDQ18F4EnS92jidniAh8QbFir6eg1EtzaoCwsUVDdnTfii4W3E7tV?cluster=devnet) |
| Payout | `9gC6…QWM8` | [Winning trader’s claim](https://explorer.solana.com/tx/4ddtn5GBAwksfeUpwm3Xmr6Dx1T4YUaq2P2XyBU8RouQxRTFb3AJiCNpt38AkiovCaNRuCpPzqFcuSwYSw2yCXuh?cluster=devnet) |

## Verify the $71 Pyth Core round

The original Pyth Core round observed SOL/USD at **03:17:46 UTC on Dec 4, 2026**. A signed historical report returned **$68.26989034** for that time. A separate project wallet settled the market on Dec 5, and the winning trader redeemed Bear shares for **1.972080 test mUSDC**.

[Verify the $71 round](https://unplug.bond/#verify/9Nx8r4rJZgQ3AE27NH6CioAhqnRjzintnqKAcKpCbhRo) · [Finalized settlement](https://explorer.solana.com/tx/66sC4ZWub2vSx5giQFAfNij4NbaPbAXZpekywCgRVMxtA6sH6w7yQJLFJ7ehQpuKQkFnUxfDwPG53ZZo7u4Lm4S5?cluster=devnet) · [Finalized claim](https://explorer.solana.com/tx/2UpY59kQ2e64s7CaDmPg8LxZ1ficCVk1s5cShPw6apZKPoQC6ERYabm3dKi4o1VBFan7tTq2SN1imcjhDgooDD1P?cluster=devnet)

## Try the $67.50 market

Open [Markets](https://unplug.bond/#markets) and select the **$67.50** strike. Trading closes on **Dec 16, 2026 at 05:30 UTC**, after the judging window. To place a Bull or Bear order, connect Phantom or Solflare and use devnet SOL for fees and test mUSDC for the order. Get collateral from the [PREDICT devnet faucet](https://pm-amm-devnet.vercel.app/). See the [committed rule and creation transaction](https://unplug.bond/#verify/6q2Nrn51LMehcHGjQfWKFAJFBoGsuvD7wLmMpybafpU5).

![Unplug Markets on Solana devnet showing the open $67.50 SOL round, the spot chart, and the Bull or Bear order panel](docs/images/markets-devnet.png)

## The problem

A prediction market can accept trades while still relying on a designated authority to publish the result. If that authority stops responding, traders can hold winning shares with no confirmed outcome to claim against.

## What we built during the hackathon

Unplug adds the rule accounts, permissionless resolver, trading and claim interface, market creation CLI, and public Verify page. The [repository history](https://github.com/thesithunyein/unplug/commits/main/) tracks that work. PREDICT pm-AMM supplies the pools, swaps, outcome tokens, and redemption. Pyth supplies signed SOL/USD prices.

**Why PREDICT pm-AMM.** A seeded pool can quote both outcomes from the first trade without a matching order. PREDICT handles share minting and redemption in the same market, so Unplug can bind a verifiable result to the actual payout path. [PREDICT devnet kit](https://predict-pm-amm.dev/hackathon.md)

**Why Solana.** Unplug derives the PREDICT market’s settlement authority from the resolver program. The resolver can verify the report, record the winning side, and authorize PREDICT settlement in a single Solana transaction. Any wallet can pay the transaction fee and supply a valid report. [Program-derived addresses and CPI](https://solana.com/developers/docs/core/cpi/cpi-with-pda)

## How it works

1. **Pick a side.** Open [Markets](https://unplug.bond/#markets) and select Bull or Bear. Bull wins at or above the strike. Bear wins below it.
2. **Review and trade.** Enter test mUSDC to see the fee, minimum shares, and estimated gross payout. Connect a funded devnet wallet and sign to buy.
3. **Settle.** After observation, an independent wallet can submit the verified Pyth update in the settlement receipt. The resolver records the verified price and result in the same transaction that settles the PREDICT market.
4. **Claim.** After settlement, a wallet holding the winning side can claim through [Positions](https://unplug.bond/#positions). Each winning share pays 1 test mUSDC.

The [Kraken spot chart](https://www.tradingview.com/symbols/SOLUSD/?exchange=KRAKEN) and the [Pyth mainnet reference](https://explorer.solana.com/address/7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE) help traders track SOL. The verified historical Pyth update for the market's observation time determines payout.

## On-chain evidence

| Evidence | Verification |
| --- | --- |
| Resolvers | [Pyth Core program](https://explorer.solana.com/address/H3jmVyTX9FLjr4nMbagrMFtzb6BYsPQMQhDHTqJtG4xG?cluster=devnet) · [Separate Pyth Pro program](https://explorer.solana.com/address/8fPVMxFugpK52FaUNFmaXVDdacTiwDW5UjWMex5uBFeu?cluster=devnet) |
| SOL $100 strike | [Market](https://explorer.solana.com/address/2kpok9omyL8Gk5JZotaBHG6UF217fBxunpooHgAk4wnL?cluster=devnet) · [Creation and liquidity](https://explorer.solana.com/tx/3apVLBKZaRxmeyWSY9or1dxRWxXh3cDoUt2o5MQd9FrUEwjuHRc9RBtmjcjerME5NYWfebWJwmqusVN3J7ghaDZB?cluster=devnet) · [Bull](https://explorer.solana.com/tx/pytvEnewZE3KjQT5ewPQ884nFqwH87QyJUsdMJx23i5cU9EzhW3h79GFMFAEVpUd2W1S56vAnAGVD9cVkzHZYZG?cluster=devnet) · [Bear](https://explorer.solana.com/tx/5Xz1pyEU5BPKXiQAQXeFweVrY7a93ptCt95NhhB5zGkdL2hRcsa6j7PsFx6ZMPbX6NxcQfSHc7CyQg4XtV1rwtSy?cluster=devnet) |
| SOL $73 strike | [Market](https://explorer.solana.com/address/8fnjcaD8TC6uCjidFc8b9cufMk29WBXe9hcu4peszexo?cluster=devnet) · [Bull](https://explorer.solana.com/tx/59xUfrQ84irWmPMCBDBMrcjWANipadppqReUr3UA5SA6akFXKULWqr6aAJ5Jav5FyTuND2erymmkoWNMPK29cDQG?cluster=devnet) · [Bear](https://explorer.solana.com/tx/CPeRZQX6DniTkyenSQm4r1Zq2X4wN26AytFBcef3vqmsamwRpBWi3bHm5mQAoYpD96NUHifc45egNgGVxvfpAYn?cluster=devnet) |
| SOL $73.50 strike | [Market](https://explorer.solana.com/address/5UrJxE9G4mqPTAwMmKqwCgLena5ofyzKuBwTEZWXgEb6?cluster=devnet) |
| SOL $71 settled and paid | [Settlement and payout](#verify-the-71-pyth-core-round) · [Finalized Bull trade](https://explorer.solana.com/tx/sZeD5CXovkE7Fs6MV7uaotce4taXFT2DxT6v1saauxUuwYpnKQREdVVhwv7RtmCbwqfuMCNHSveJfVtnLMJdJ1p?cluster=devnet) · [Finalized Bear trade](https://explorer.solana.com/tx/2T1QN6GW7zsC3r1pa5oXXaxq8yR29pdpYp1QMS4X9xsVrPc6r99gc2Laj1769SQmRnBfreZffVsDXDbHQ8iVAWJG?cluster=devnet) |
| SOL $68 settled and paid | [Complete evidence and wallet roles](#verify-the-68-payout) |

### Devnet activity on Dec 5, 2026

A scan of all six markets found **8 finalized project test buys**, with **8 test mUSDC** in gross buy volume, and **0 finalized swaps from wallets outside the project**. The count covers successful PREDICT swap instructions. Liquidity deposits and payout claims are excluded.

### Verify a market without a wallet

Open [Verify](https://unplug.bond/#verify) and select a market. Compare the strike, cutoff, and observation time with the rule account in Explorer. The page links the creation, then shows the verified price and timestamp, settlement fee payer, and a recent successful payout when those receipts exist.

Other market rules and receipts are available for [SOL $100](https://unplug.bond/#verify/2kpok9omyL8Gk5JZotaBHG6UF217fBxunpooHgAk4wnL), [SOL $73](https://unplug.bond/#verify/8fnjcaD8TC6uCjidFc8b9cufMk29WBXe9hcu4peszexo), and [SOL $73.50](https://unplug.bond/#verify/5UrJxE9G4mqPTAwMmKqwCgLena5ofyzKuBwTEZWXgEb6).

Verify identifies the creator, settlement fee payer, and payout recipient from the transactions. A payout receipt requires a successful PREDICT claim with a positive mUSDC balance change.

## Architecture

```mermaid
flowchart LR
  subgraph Client["Browser and wallet"]
    UI["Unplug frontend"]
    Wallet["Phantom or Solflare"]
    UI -->|"Request signature"| Wallet
  end

  subgraph Live["Reference data"]
    Kraken["Kraken spot chart"]
    Feed["Pyth mainnet reference"]
  end

  subgraph Devnet["Solana devnet"]
    Pool["PREDICT pm-AMM"]
    Rule["Unplug rule PDA"]
    Resolver["Unplug resolver"]
    Receipt["Settlement state"]
    Receiver["Pyth Core verified update account"]
    ProVerifier["Pyth Pro signature verifier"]
    Resolver -->|"Read committed rule"| Rule
    Resolver -->|"Check SOL/USD update"| Receiver
    Resolver -->|"Verify exact-time report"| ProVerifier
    Resolver -->|"Resolve with authority PDA"| Pool
    Resolver -->|"Record price and winner in the rule PDA"| Receipt
  end

  Kraken -.->|"Chart"| UI
  Feed -.->|"Reference price"| UI
  UI -->|"Read market, quotes, and shares"| Pool
  Wallet -->|"Sign trade or claim"| Pool
  Caller["Settlement caller"] -->|"Submit update account or signed report"| Resolver
  Hermes["Pyth Hermes historical report"] -->|"Verify and post via Pyth Receiver"| Receiver
  Receipt -->|"Read result"| UI
```

### Settlement sequence for the $68 market

```mermaid
sequenceDiagram
  participant C as Market creator
  participant U as Unplug resolver
  participant M as PREDICT pm-AMM
  participant T as Trader
  participant S as Independent caller
  participant P as Pyth Pro verifier

  C->>U: Commit strike, cutoff, and exact Pyth Pro observation time
  U->>M: Create market with PDA as settlement authority
  T->>M: Buy Bull or Bear before cutoff
  Note over C,S: The creator can go offline once the market exists
  S->>U: Submit signed SOL/USD report in a settlement transaction
  U->>P: Verify the report’s signature
  alt Signature, feed, and timestamps match the committed rule
    U->>M: Resolve the winner using the authority PDA
    Note over U,M: Resolution and receipt are written atomically
    T->>M: Claim with the winning shares
  else Update is missing or ineligible
    Note over U,T: Market stays pending until a qualifying update is supplied
  end
```

Pyth Core markets check update-account ownership, feed identity, full verification, and publication boundaries. An eligible update satisfies `previous_publish_time < observation <= publish_time <= observation + window` and cannot be future-dated. The strike comparison uses integer arithmetic.

New markets can commit to a Pyth Pro rule at creation. This rule verifies the signed one-second SOL/USD report through Pyth's Solana program. The report timestamp and the timestamp when SOL/USD was generated must both equal the committed observation time. Verify identifies the oracle used by each market. The original Pyth Core markets retain their committed window rule.

## Current scope

Unplug supports binary SOL/USD strike markets on Solana devnet. The web app supports trading, inspection, and claims. Market creation runs through the CLI. Each deployed resolver is upgradeable. A market stays pending if its committed feed report is unavailable, and this pm-AMM integration has no buyer refund path. See the [security policy](SECURITY.md) for reporting and deployment scope.

## Run locally

Use Node.js 24 or later and npm.

```sh
git clone https://github.com/thesithunyein/unplug.git
cd unplug
npm ci
npm run dev
```

The default configuration uses the public Solana devnet RPC and both deployed Unplug resolvers. Copy [`.env.example`](.env.example) to `.env.local` to override the RPC or resolver addresses. Frontend `VITE_*` values are public.

```sh
npm test
npm run build
cargo test --manifest-path resolver/Cargo.toml --locked
```

### Reproduce a devnet market

Use distinct devnet wallets for the creator, trader, and settlement caller. Fund them with devnet SOL for fees and get test mUSDC for seed liquidity and trading from the [PREDICT devnet app](https://pm-amm-devnet.vercel.app/). Keep keypair files outside the repository.

Supply timestamps in Unix seconds. Set the cutoff at least 315 seconds ahead and observation 1–3,600 seconds after cutoff. Use the market address returned by `create`.

```sh
node ops/devnet.cjs create /path/to/creator.json PROGRAM_ID 71.00 CUTOFF_UNIX OBSERVATION_UNIX 20
node ops/devnet.cjs buy /path/to/trader.json MARKET_ADDRESS yes 1
# After observation, using a wallet unrelated to the creator
node ops/devnet.cjs settle /path/to/caller.json PROGRAM_ID MARKET_ADDRESS
# From a wallet with winning shares after settlement
node ops/devnet.cjs claim /path/to/trader.json MARKET_ADDRESS
```

For the settlement command, supply `PYTH_API_KEY` in the CLI environment for the [historical Hermes API](https://docs.pyth.network/api-reference/hermes/price-updates-at-time), or append a signed Hermes response JSON path as the final argument for `settle`. The web app accepts an existing, fully verified Pyth update account in the settlement receipt.

Use `create-pro` to commit a new round to Pyth Pro. After observation, request a [signed SOL/USD report](https://docs.pyth.network/api-reference/on-chain-updates/signed-price) with channel `fixed_rate@1000ms`, format `solana`, base64 encoding, and properties `price`, `exponent`, `confidence`, and `feedUpdateTimestamp` in that order. Send `OBSERVATION_UNIX × 1000000` as the request timestamp. Save the JSON and run `node ops/devnet.cjs settle-pro /path/to/caller.json PROGRAM_ID MARKET_ADDRESS /path/to/signed-report.json`, or paste `solana.data` into the market's settlement form.

To build a separate resolver, run `cargo build-sbf --arch v3 --tools-version v1.56 -- --locked` from `resolver/`. Deploy `target/deploy/unplug_resolver.so` to devnet with an [SBFv3-capable Solana CLI](https://solana.com/upgrades/sbpfv3-programs). Set `VITE_RESOLVER_PROGRAM` for a standalone deployment or `VITE_PRO_RESOLVER_PROGRAM` to add it alongside an existing resolver.

## Project structure

```text
unplug/
├── index.html                Markets, trade ticket, Positions, Verify, and Docs
├── src/
│   ├── main.js               Market, order, wallet, Positions, and Verify UI
│   ├── chain.js              Market discovery and Solana transactions
│   ├── pyth-pro.js           Builds signed-price settlement instructions
│   ├── amounts.js            Amount parsing and price formatting
│   ├── predict-quotes.ts     PREDICT swap quote helper
│   ├── reference.js          Pyth mainnet reference price
│   └── style.css             Workspace styles
├── resolver/
│   ├── src/lib.rs            Market creation, Core verification, resolution
│   ├── src/pyth_pro.rs       Exact-time Pyth Pro verification
│   ├── Cargo.toml
│   └── Cargo.lock
├── ops/devnet.cjs             Devnet create, buy, settle, and claim commands
├── test/amounts.test.js       Frontend amount and price precision tests
├── public/
│   ├── unplug.svg            Unplug mark and favicon
│   ├── unplug-og.jpg         Social share image
│   ├── solana-mark.svg        Solana asset mark
│   ├── phantom.svg            Phantom wallet mark
│   ├── solflare.svg           Solflare wallet mark
│   ├── x-logo.svg             X brand asset
│   ├── glass-bars.jpg         Test funds illustration
│   └── glass-shares.jpg       Empty Positions illustration
├── .env.example              Public frontend configuration
├── .gitignore
├── vite.config.js
├── package.json
├── package-lock.json
├── brand.md
├── README.md
├── SECURITY.md
├── CODE_OF_CONDUCT.md
├── LICENSE
└── THIRD_PARTY_LICENSE.txt
```

## Security and contributions

Report vulnerabilities through GitHub's [private advisory form](https://github.com/thesithunyein/unplug/security/advisories/new). See the [security policy](SECURITY.md) for scope and current limitations. Use [GitHub Issues](https://github.com/thesithunyein/unplug/issues) for ordinary bugs and feature requests.

For a pull request, describe the behavior change and include the checks you ran. Devnet changes benefit from Explorer links that let reviewers verify the result. Follow the [code of conduct](CODE_OF_CONDUCT.md).

## License and credits

Unplug's original source code and documentation are under the [MIT License](LICENSE). The PREDICT quote helper retains its [upstream MIT notice](THIRD_PARTY_LICENSE.txt). Logos and other visual assets are outside the software license. See [brand notes](brand.md) for asset sources.

- [PREDICT pm-AMM devnet kit](https://predict-pm-amm.dev/hackathon.md) and [program reference](https://github.com/sparkfun-labs/pm-amm/blob/main/doc/api-reference.md)
- [Pyth price updates on Solana](https://docs.pyth.network/pro/use-prices-on-blockchain/solana)
- [Solana PDA signing](https://solana.com/developers/docs/core/cpi/cpi-with-pda)
- [Official X mark](https://about.x.com/en/who-we-are/brand-toolkit)
