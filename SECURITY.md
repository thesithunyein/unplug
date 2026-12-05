# Security policy

## Supported deployment

Reports are welcome for the current `main` branch, [unplug.bond](https://unplug.bond/), and both Solana devnet resolvers. Test with disposable devnet wallets and test mUSDC. [Pyth Core resolver](https://explorer.solana.com/address/H3jmVyTX9FLjr4nMbagrMFtzb6BYsPQMQhDHTqJtG4xG?cluster=devnet) · [Pyth Pro resolver](https://explorer.solana.com/address/8fPVMxFugpK52FaUNFmaXVDdacTiwDW5UjWMex5uBFeu?cluster=devnet)

## Report a vulnerability

Use the [private GitHub advisory form](https://github.com/thesithunyein/unplug/security/advisories/new). Include the affected commit or deployment, steps to reproduce, expected and observed behavior, and impact. Public account addresses and devnet transaction signatures help establish what happened. Keep seed phrases, signing keys, access tokens, and personal data out of the report.

Give the maintainer time to reproduce and address the issue before publishing technical details. Avoid activity that affects another trader's wallet, funds, or access. File ordinary bugs in [GitHub Issues](https://github.com/thesithunyein/unplug/issues).

## Current limits

- Settlement requires a verified Pyth report that meets the committed rule. Pyth Core markets use their committed observation window. Pyth Pro markets require a fresh report at the exact observation time. If the report is unavailable, the market stays pending. The current PREDICT integration has no buyer refund path.
- The resolver's upgrade authority remains a trust dependency. The application targets Solana devnet and test collateral.
- The $68 Pyth Pro market has finalized settlement and redemption receipts from distinct project-controlled devnet wallets. [Completed payout evidence](README.md#verify-the-68-payout)
