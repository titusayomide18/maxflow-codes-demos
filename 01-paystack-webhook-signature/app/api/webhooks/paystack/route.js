import { after } from 'next/server';
import {
  verifyPaystackSignature,
  verifyLegacySignature,
  describePaystackSignatureHeader,
} from '../../../../lib/paystack-signature.js';
import { handlePaystackEvent } from '../../../../lib/handle-event.js';

// Webhook handler: POST /api/webhooks/paystack
export async function POST(request) {
  // 1. Raw bytes, NOT request.json(). Re-serialised JSON won't match the signature.
  const rawBody = Buffer.from(await request.arrayBuffer());

  const signingSecret = process.env.PAYSTACK_WEBHOOK_SECRET; // whsec_...
  const secretKey = process.env.PAYSTACK_SECRET_KEY; // sk_test_... (only for the legacy check)
  const allowLegacy = process.env.ALLOW_LEGACY_SIGNATURE === 'true';

  const newHeader = request.headers.get('paystack-signature');
  const legacyHeader = request.headers.get('x-paystack-signature');

  let verifiedBy = null;

  // Preferred: the new header (timestamped, replay-protected).
  if (newHeader && signingSecret) {
    const kid = verifyPaystackSignature(rawBody, newHeader, [signingSecret]);
    if (kid) verifiedBy = `Paystack-Signature (${kid})`;
  }

  // Migration fallback: the legacy header, keyed with your secret key.
  // Useful when your events already carry Paystack-Signature but you don't have
  // (or can't find) the signing secret yet. Turn ALLOW_LEGACY_SIGNATURE off as soon
  // as you can verify the new header: while it's on, an old genuine event can be
  // replayed through this check, so the duplicate check in handle-event.js matters.
  if (!verifiedBy && allowLegacy && legacyHeader) {
    if (verifyLegacySignature(rawBody, legacyHeader, secretKey)) verifiedBy = 'x-paystack-signature (legacy)';
  }

  if (newHeader) {
    // Shape only (timestamp age, how many v1 entries, key ids). Never the secret.
    console.log(`[webhook] Paystack-Signature received: ${describePaystackSignatureHeader(newHeader)}`);
  }

  if (!verifiedBy) {
    // Say WHICH headers arrived (never their values) so a failing setup is easy to diagnose.
    console.warn(
      `[webhook] rejected: signature check failed ` +
        `(Paystack-Signature: ${newHeader ? 'present' : 'absent'}, ` +
        `x-paystack-signature: ${legacyHeader ? 'present' : 'absent'}, ` +
        `legacy fallback: ${allowLegacy ? 'on' : 'off'})`,
    );
    return new Response('Invalid signature', { status: 401 });
  }

  // 2. Parse only AFTER verifying.
  let event;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return new Response('Bad JSON', { status: 400 });
  }

  console.log(`[webhook] verified via ${verifiedBy}: ${event.event} ${event.data?.reference ?? ''}`);

  // 3. Respond 200 fast; do the real work after the response is sent.
  after(() => handlePaystackEvent(event));
  return new Response('OK', { status: 200 });
}
