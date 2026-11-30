# Maxflow Codes: demo code

Code from the [Maxflow Codes YouTube channel](https://www.youtube.com/@maxflowcodes): practical software engineering for African developers, mostly payments and fintech.

Every demo runs in **test mode only**, comes with tests, and is small enough to read in one sitting.

| # | Demo | What it shows | Needs |
|---|---|---|---|
| 01 | [paystack-webhook-signature](01-paystack-webhook-signature/) | Verifying Paystack's new `Paystack-Signature` header (and the legacy `x-paystack-signature`), replay protection, safe migration | Node 24, `npm install` |
| 02 | [verify-before-you-deliver](02-verify-before-you-deliver/) | Why the callback URL proves nothing, and the four checks before you deliver an order. Includes an offline Paystack mock | Node 24, `npm install` |
| 03 | [money-in-databases](03-money-in-databases/) | Why floats break money, integer kobo, Decimal, splitting amounts that add up | Node 24, Python 3 |
| 04 | [idempotency](04-idempotency/) | Reproducing the "fulfilled twice" race, and fixing it with a unique insert and idempotency keys | Node 24 |
| 06 | [reconciliation](06-reconciliation/) | Comparing your orders with Paystack's records, catching missed webhooks safely | Python 3.10+ |
| 07 | [wallet-ledger](07-wallet-ledger/) | Double-entry ledger for store credit: no overspending under concurrency, idempotent posts, reversals | Python 3.10+ |

Each folder has its own README with exact steps (PowerShell commands, but they work the same in any terminal).

## Rules these demos follow

- **Test keys only.** Several scripts refuse `sk_live_` keys outright.
- **Secrets live in `.env.local`**, which is git-ignored. Copy `.env.example` to start.
- **Check the provider's docs** before shipping anything. Payment APIs change; each README says when it was last checked.

This is engineering content, not financial advice.

## About

Made by Ayomide ([Maxflow Codes](https://maxflow-portfolio.vercel.app)). I build online stores and payment integrations for Nigerian businesses. Business enquiries: maxflowcodes@gmail.com
