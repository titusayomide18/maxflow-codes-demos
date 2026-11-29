# Demo 03: Never store money as a float

Companion code for `scripts/03-money-in-databases.md`. No packages to install: plain Node (24+) and Python 3.

| File | Shows |
|---|---|
| `js/float-drift.mjs` | Adding ₦0.10 ten thousand times as a float vs as integer kobo |
| `js/money.mjs` | `formatNaira`, `parseNairaToKobo` (no floats), `allocate` (splits that add up), `percentOf` (one rounding rule) |
| `js/money.test.mjs` | 5 tests |
| `python/decimal_demo.py` | `Decimal("0.1")` vs `Decimal(0.1)`, half-up vs banker's rounding |
| `sql/schema.sql` | How I'd store amounts in Postgres, and what not to do |

## Run (PowerShell, from this folder)

```powershell
npm run drift
```

```powershell
npm test
```

```powershell
python python/decimal_demo.py
```

**Output on 29 Nov 2026 (Node 24, Python 3, Windows 11):**

```
0.1 + 0.2           = 0.30000000000000004
float naira total   = 1000.0000000001588
float === 1000?     = false
integer kobo total  = 100000 kobo = ₦1000
kobo === 100000?    = true
```

```
Decimal(0.1)   = 0.1000000000000000055511151231257827021181583404541015625
Decimal('0.1') = 0.1
2.345: half-up -> 2.35, half-even (banker's) -> 2.34
2.365: half-up -> 2.37, half-even (banker's) -> 2.36
```

Run them yourself on camera. Read the numbers off your own screen, don't quote these.
