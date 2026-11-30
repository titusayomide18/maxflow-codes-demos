# Demo 04: Idempotency (the bug that charges your customer twice)

Companion code for the Maxflow Codes video **"Idempotency: the bug that charges your customer twice"**. Node 24+ only, **no packages**: it uses Node's built-in `node:sqlite`.

| File | Shows |
|---|---|
| `src/handlers.mjs` | `naiveHandle` (check-then-act, breaks), `safeHandle` (unique insert claims the reference), `createOrderIdempotent` (idempotency keys for your own API) |
| `src/race.mjs` | Fires the same "payment succeeded" event N times at once and counts emails and stock |
| `src/idempotency.test.mjs` | 6 tests |
| `src/db.mjs` | In-memory SQLite schema: orders, fulfilments (PRIMARY KEY = the guard), emails, idempotency keys |

## Run (PowerShell, from this folder)

```powershell
npm run race
```

```powershell
npm test
```

**Output on 29 Nov 2026 (Node 24, Windows 11):**

```
NAIVE (check-then-act): 5 identical events at once
  results:     fulfilled, fulfilled, fulfilled, fulfilled, fulfilled
  emails sent: 5   (should be 1)
  stock left:  5    (should be 9)

SAFE  (unique insert claims it): 5 identical events at once
  results:     fulfilled, duplicate_ignored, duplicate_ignored, duplicate_ignored, duplicate_ignored
  emails sent: 1   (should be 1)
  stock left:  9    (should be 9)
```

Try `npm run race -- 20`.

## A note on the race

The race is made reliable by a **50 ms delay that stands in for the Paystack verify call** (`verifyWithPaystack` in `handlers.mjs`). In production the network gives you that gap for free, which is exactly why the bug shows up in real systems and rarely on your laptop.

Also: the demo is one Node process with one SQLite file. With several servers and Postgres, the same `INSERT ... ON CONFLICT DO NOTHING` on a UNIQUE/PRIMARY KEY column still does the job, because the database enforces it, not your code.
