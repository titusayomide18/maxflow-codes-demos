// Minimal Paystack API client. Server-side only: it uses your SECRET key.
// Docs (checked 29 Nov 2026):
//   Initialize: POST /transaction/initialize  https://paystack.com/docs/api/transaction/
//   Verify:     GET  /transaction/verify/:reference  https://paystack.com/docs/payments/verify-payments/

function config() {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  const base = process.env.PAYSTACK_API_BASE ?? 'https://api.paystack.co';
  if (!secretKey) throw new Error('PAYSTACK_SECRET_KEY is not set (.env.local)');
  if (secretKey.startsWith('sk_live_')) throw new Error('This demo refuses live keys. Use sk_test_...');
  return { secretKey, base };
}

/**
 * @param {{ email: string, amountKobo: number, reference: string, callbackUrl: string }} input
 * @returns {Promise<{ authorization_url: string, access_code: string, reference: string }>}
 */
export async function initializeTransaction({ email, amountKobo, reference, callbackUrl }) {
  const { secretKey, base } = config();
  const res = await fetch(`${base}/transaction/initialize`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
    // Amount is in the currency SUBUNIT (kobo). Paystack documents it as a string.
    body: JSON.stringify({ email, amount: String(amountKobo), reference, callback_url: callbackUrl }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.status !== true) {
    throw new Error(`Paystack initialize failed (${res.status}): ${body.message ?? 'no message'}`);
  }
  return body.data;
}

/**
 * Calls Paystack's verify endpoint and returns the RAW response body.
 * Careful: body.status is whether the API CALL worked. The PAYMENT status is body.data.status.
 * @param {string} reference
 */
export async function verifyTransaction(reference) {
  const { secretKey, base } = config();
  const res = await fetch(`${base}/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secretKey}` },
  });
  const body = await res.json().catch(() => ({}));
  return { httpStatus: res.status, body };
}
