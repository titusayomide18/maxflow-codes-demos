# Demo 07: A wallet ledger, not a balance column

Companion code for the Maxflow Codes video **"Build a wallet with a ledger, not a balance column"**. Python 3.10+, **standard library only** (`sqlite3`).

The example is **closed-loop store credit** inside one business (top up, spend at the same store, refunds). Actually holding other people's money as a wallet business is regulated (in Nigeria, by the CBN). This demo is about the engineering, not a licence to launch a fintech.

| File | What it does |
|---|---|
| `ledger.py` | Double-entry ledger: `post` (entries must sum to zero, idempotency key, no overspending), `reverse`, `balance`, `history`, `trial_balance` |
| `race_demo.py` | Two "spend ₦3,000" requests against a ₦5,000 balance at the same time: balance column vs ledger |
| `test_ledger.py` | 9 tests, including 5 concurrent spends that must never overdraw |

## Run (PowerShell, from this folder)

```powershell
python race_demo.py
```

```powershell
python -m unittest -v
```

**Output on 30 Nov 2026 (Python 3.12, Windows 11), same on three runs:**

```
NAIVE balance column: 2 of 2 spends succeeded, N6,000.00 spent, balance shows N2,000.00
LEDGER:               1 of 2 spends succeeded, N3,000.00 spent, balance is N2,000.00
```

Read the naive line carefully: ₦6,000 left a ₦5,000 balance, and the balance still says ₦2,000. Nothing looks wrong, and there's no history to tell you otherwise.

## Notes

- The naive version has a 50 ms sleep between reading and writing. It stands in for the network and database delays that make requests overlap in production.
- SQLite: `BEGIN IMMEDIATE` takes the write lock before the balance check. In Postgres you'd lock the account rows (`SELECT ... FOR UPDATE`) inside the transaction.
- Entries are never edited or deleted. Refunds and mistakes are new, reversing transactions, so the history always explains the balance.
- `trial_balance()` (sum of every entry) must always be zero. Cheap to check daily.
