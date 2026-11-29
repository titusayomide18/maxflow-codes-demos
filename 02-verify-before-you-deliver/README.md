# Demo 02: Verify before you deliver (Paystack)

Companion code for `scripts/02-verify-before-you-deliver.md`. Next.js App Router, plain JavaScript, in-memory store. **Test mode only** (the code refuses `sk_live_` keys).

## What's here

| File | What it does |
|---|---|
| `lib/verify-and-fulfil.js` | **The star.** One function the callback page and webhook both call: verify with Paystack, then the four checks (payment status, amount, currency, not already delivered) |
| `lib/verify-and-fulfil.test.js` | 11 tests, including the "API said true but payment failed" trap and the ₦50-for-₦5,000 attack |
| `lib/paystack.js` | Minimal initialize + verify client (server-side only) |
| `lib/store.js` | Fake product + orders store. Prices come from here, never from the browser |
| `app/page.js` | Shop page with a correct checkout and a deliberately **insecure** one |
| `app/api/checkout/route.js` | Correct: creates the order with the server's price, initializes Paystack, redirects |
| `app/api/checkout-insecure/route.js` | The bug on purpose: charges whatever amount the browser sends |
| `app/callback/page.js` | Where Paystack sends the customer back. Verifies, then shows the right message |
| `app/naive-callback/page.js` | The bug from the hook: says "confirmed" for any URL |
| `app/api/webhooks/paystack/route.js` | Signature check (from demo 01), then the same `verifyAndFulfil` |
| `scripts/mock-paystack.mjs` | **Offline mock** of initialize/verify + a fake checkout page. For building and rehearsing without data. Not Paystack |

## Run it offline first (no Paystack account, no internet)

```powershell
npm install
```

```powershell
npm test
```

You should see `pass 11`, `fail 0`.

```powershell
npm run dev:mock
```

Open http://localhost:3000. The checkout goes to a yellow **OFFLINE MOCK** page where you pick "successful" or "declined", then back to `/callback`.

**What you should see** (checked 29 Nov 2026, Next.js 16.4.6, Node 24, against the mock):

| Flow | Callback page says |
|---|---|
| Normal checkout, successful | **Payment received** (refresh: "already confirmed", not delivered twice) |
| Normal checkout, declined | **Payment not completed** |
| Insecure checkout, hidden `amountKobo` changed to `5000` in DevTools, successful | **We need to check this payment** (`amount_mismatch`) |
| http://localhost:3000/naive-callback?reference=ord-i-never-paid | "Thank you! Order confirmed 🎉" (the bug) |
| http://localhost:3000/callback?reference=ord-i-never-paid | **Order not found** |

## Then with real Paystack test mode (TODO(you), this is what goes in the video)

```powershell
Copy-Item .env.example .env.local
```

Put your **test** secret key (`sk_test_...`) in `.env.local`, then:

```powershell
npm run dev
```

Run the same flows with real test cards:
- Success: `4084 0840 8408 4081`, any future expiry, CVV `408`
- Declined: `4084 0800 0000 5408`, CVV `001`

For the ₦50 attack: right-click the insecure form > **Inspect**, find `<input type="hidden" name="amountKobo" value="500000">`, double-click the value, change it to `5000`, press Enter, then pay.

**Record what actually happens.** The mock's results above are what the code is built to do; the video must show the real ones.

Optional: webhooks through a tunnel work the same way as demo 01 (set `PAYSTACK_WEBHOOK_SECRET`, point your test webhook URL at `/api/webhooks/paystack`).

## Notes

- `verifyAndFulfil` checks `body.status` (the API call) and `body.data.status` (the payment) separately. That's the main lesson of the video.
- The duplicate check here is safe because Node runs this code on one thread. With a real database and several servers you need a unique constraint. That's video 04.
- Paystack references only allow letters, numbers, `-`, `.` and `=`, so orders use `ord-<time>-<random>`.
