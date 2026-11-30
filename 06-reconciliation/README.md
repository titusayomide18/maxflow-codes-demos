# Demo 06: Reconciliation (catch the payments your webhook missed)

Companion code for the Maxflow Codes video **"Your webhook missed a payment. Would you even know?"**. Python 3.10+, **standard library only**, nothing to install.

| File | What it does |
|---|---|
| `reconcile.py` | Fetches successful Paystack transactions for a date range (all pages), compares them with your orders, prints three buckets, and with `--fix` re-verifies and marks missed orders as paid |
| `test_reconcile.py` | 7 tests: buckets, pagination, `--fix` is safe to run twice, `--fix` leaves orders alone if verify disagrees |
| `seed_db.py` | Creates `orders.db` with one example of every case |
| `sample_paystack.json` | Offline sample shaped like Paystack's List Transactions response |

## The three buckets

1. **Paid at Paystack, not paid here** → a missed webhook. `--fix` verifies it with Paystack again (same four checks as demo 02) and marks it paid.
2. **Paid here, not paid at Paystack** → serious. A bug, or something skipped verification. Never auto-fixed.
3. **Amount or currency differs** → manual review. Never auto-fixed.

## Run it offline (PowerShell, from this folder)

```powershell
python -m unittest -v
```

```powershell
python seed_db.py
```

```powershell
python reconcile.py --offline sample_paystack.json
```

You should see 1 matched order and one entry in each bucket (`ord-1002` missed, `ord-1003` paid here only, `ord-1004` amount differs), plus `ord-9999`, which Paystack has but your database doesn't. Exit code is 1 because something needs attention (handy for alerts).

## Run it against your Paystack test account

```powershell
$env:PAYSTACK_SECRET_KEY = "sk_test_..."   # test key only; the script refuses live keys
python reconcile.py --from 2026-12-01 --to 2026-12-02
```

Add `--fix` to repair bucket 1. To create a real "missed webhook": make a test payment while your webhook server is stopped, then run this.

## Notes

- Paystack's docs (checked 30 Nov 2026) list `page` and `perPage` query parameters; the sample response also shows cursor fields in `meta`. This script pages by `page` until a page comes back short. Check the [List Transactions docs](https://paystack.com/docs/api/transaction/) in case a cursor parameter has been documented since.
- The demo treats "paid here in range" as every paid order. A real app filters by `paid_at` in the same window, and stores times in UTC.
- Run it daily from a scheduler (cron on your server, or a scheduled CI job). Keep the secret key in the scheduler's secrets, never in code.
