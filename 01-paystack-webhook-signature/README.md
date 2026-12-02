# Demo 01: Verify Paystack webhooks (Paystack-Signature + legacy fallback)

Companion code for the Maxflow Codes video **"Paystack has a new way to sign webhooks. Here's how to verify it"**. Next.js App Router, plain JavaScript, no database. **Test mode only.**

## What's here

| File | What it does |
|---|---|
| `lib/paystack-signature.js` | Verifies the new `Paystack-Signature` header and the legacy `x-paystack-signature`. The part to show on screen |
| `lib/paystack-signature.test.js` | 18 tests: genuine, tampered, re-serialised JSON, replay, wrong secret, rotation, malformed headers, legacy |
| `app/api/webhooks/paystack/route.js` | The webhook route: raw body, try the new header, fall back to the legacy one only if allowed, respond 200, process with `after()`. Logs which headers arrived (never their values) |
| `lib/handle-event.js` | Fake order store: duplicate check, amount/currency check, mark as paid |
| `scripts/send-test-webhook.mjs` | Pretends to be Paystack (and an attacker) so you can demo every case locally |
| `scripts/start-test-payment.mjs` | Starts a real ₦5,000 test-mode payment so a genuine Paystack webhook arrives |

## Run it (PowerShell, from this folder)

```powershell
npm install
```

```powershell
Copy-Item .env.example .env.local
```

Open `.env.local` and set the values. For the local demo **any** fake values work, e.g. `whsec_local_demo` and `sk_test_local_demo`. For a real Paystack test, use your real **test** secret key. If your dashboard has no webhook signing secret yet (many don't), keep a made-up `whsec_` value and `ALLOW_LEGACY_SIGNATURE=true`: real events will then be verified through the `x-paystack-signature` fallback.

```powershell
npm test
```

You should see `pass 18`, `fail 0`.

```powershell
npm run dev
```

Then in a **second** terminal:

```powershell
npm run webhook:send
```

**You should see:**

```
valid         -> 200 ACCEPTED
tampered      -> 401 REJECTED
replay        -> 401 REJECTED
wrong-secret  -> 401 REJECTED
legacy        -> 200 ACCEPTED
```

And in the `npm run dev` terminal: `order-1042 marked as PAID (₦5,000)`, then `already processed, skipping` for the duplicate. Run a single case with `npm run webhook:send -- replay`.

Set `ALLOW_LEGACY_SIGNATURE=false` in `.env.local` and restart: the `legacy` case should now be `401`.

(Checked on 24 Nov 2026 with Next.js 16.4.6 and Node 24: production build passes and the five cases give exactly the output above.)

## Try it with real Paystack test mode

Paystack can't reach `localhost`, so you need a public tunnel:

1. Install one (free): **ngrok** (ngrok.com, needs a free account) or **cloudflared** (Cloudflare Tunnel, `cloudflared tunnel --url http://localhost:3000`, no account needed for quick tunnels).
2. Copy the `https://...` URL it prints.
3. Paystack dashboard (**Test mode**) > **Settings** > **API Keys & Webhooks** > **Test Webhook URL**: `https://<your-tunnel>/api/webhooks/paystack`, then **Save changes**. If that field already holds another project's URL, note it down and put it back afterwards.
4. In a third terminal run `npm run payment:start`. It creates a ₦5,000 test transaction with a fresh reference (`order-1042-<time>`, because Paystack references must be unique) and prints a checkout link. It refuses to run with a live key.
5. Open the link. Paystack's test checkout offers one-click test outcomes: choose **Card > Success > Pay**. ("Use another card" lets you type test card `4084 0840 8408 4081`, any future expiry, CVV `408`.)
6. Watch the `npm run dev` terminal. On 2 Dec 2026 a real test payment logged:

   ```
   [webhook] Paystack-Signature received: t=0s ago, 1 v1 entry, key ids: whk_c5d98b98
   [webhook] verified via x-paystack-signature (legacy): charge.success order-1042-...
   [orders] order-1042-... marked as PAID (₦5,000)
   ```

   Events already carried the new header, but that dashboard had no way to get the signing secret, so verification went through the legacy fallback. If you do have your `whsec_` secret, put it in `.env.local` and you'll see `verified via Paystack-Signature` instead.

## Security notes

- Never commit `.env.local`. It's in `.gitignore`.
- Never share or screenshot your signing secret or secret key, even test ones. If one leaks, rotate it in the dashboard.
- While `ALLOW_LEGACY_SIGNATURE=true`, someone holding an old genuine event could replay it through the legacy check (it has no timestamp). That's why the fallback is for migration only: switch it off once the new header verifies for you. The duplicate check in `handle-event.js` is your second line of defence.
- The in-memory store resets on restart and isn't shared between server instances. Real apps use a database with a unique constraint (video 04).
