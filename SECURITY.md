# Security policy

## Supported deployment

Reports are welcome for the current `main` branch, [unplug.bond](https://unplug.bond/), and the [Unplug resolver on Solana devnet](https://explorer.solana.com/address/H3jmVyTX9FLjr4nMbagrMFtzb6BYsPQMQhDHTqJtG4xG?cluster=devnet). Test with disposable devnet wallets and test mUSDC.

## Report a vulnerability

Use the [private GitHub advisory form](https://github.com/thesithunyein/unplug/security/advisories/new). Include the affected commit or deployment, steps to reproduce, expected and observed behavior, and impact. Public account addresses and devnet transaction signatures help establish what happened. Keep seed phrases, signing keys, access tokens, and personal data out of the report.

Give the maintainer time to reproduce and address the issue before publishing technical details. Avoid activity that affects another trader's wallet, funds, or access. File ordinary bugs in [GitHub Issues](https://github.com/thesithunyein/unplug/issues).

## Current limits

- Settlement requires a fully verified Pyth update that meets the committed observation window. If that update is unavailable, the market stays pending. The current PREDICT integration has no buyer refund path.
- The resolver's upgrade authority remains a trust dependency. The application targets Solana devnet and test collateral.
- Settlement and winning-share redemption still need an end-to-end devnet proof. See [on-chain evidence](README.md#on-chain-evidence) for the transactions verified so far.
