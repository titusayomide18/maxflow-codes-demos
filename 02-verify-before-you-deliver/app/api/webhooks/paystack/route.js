// Same verifyAndFulfil as the callback page. Needs a tunnel to receive real events (see demo 01).
import { after } from 'next/server';
import { verifyPaystackSignature } from '../../../../lib/paystack-signature.js';
import { verifyAndFulfil } from '../../../../lib/verify-and-fulfil.js';

export async function POST(request) {
  const rawBody = Buffer.from(await request.arrayBuffer());
  const kid = verifyPaystackSignature(
    rawBody,
    request.headers.get('paystack-signature'),
    [process.env.PAYSTACK_WEBHOOK_SECRET],
  );
  if (!kid) return new Response('Invalid signature', { status: 401 });

  const event = JSON.parse(rawBody.toString('utf8'));
  if (event.event === 'charge.success' && event.data?.reference) {
    // Don't trust the webhook body's amount either: verifyAndFulfil asks Paystack directly.
    after(async () => console.log('[webhook]', await verifyAndFulfil(event.data.reference)));
  }
  return new Response('OK', { status: 200 });
}
