import { verifyAndFulfil } from '../../lib/verify-and-fulfil.js';

export const dynamic = 'force-dynamic';

const MESSAGES = {
  paid: ['Payment received', 'Thanks! Your order is confirmed.', '#15803d'],
  already_fulfilled: ['Payment received', 'Your order is already confirmed. You will not be charged again.', '#15803d'],
  not_successful: ['Payment not completed', 'Your payment did not go through. You have not been charged for this order.', '#b91c1c'],
  amount_mismatch: ['We need to check this payment', 'The amount paid does not match your order. We have not confirmed it yet.', '#b45309'],
  currency_mismatch: ['We need to check this payment', 'The payment currency does not match your order.', '#b45309'],
  reference_mismatch: ['We need to check this payment', 'Something about this payment does not add up.', '#b45309'],
  unknown_order: ['Order not found', 'We could not find an order with that reference.', '#b91c1c'],
  api_error: ['Confirming your payment', 'We could not confirm your payment just now. If you paid, you will not be charged twice. Refresh in a minute.', '#b45309'],
};

export default async function Callback({ searchParams }) {
  const { reference } = await searchParams; // Paystack appends ?reference=...
  const result = reference ? await verifyAndFulfil(String(reference)) : { outcome: 'unknown_order' };
  const [title, text, colour] = MESSAGES[result.outcome];

  return (
    <main>
      <h1 style={{ color: colour }}>{title}</h1>
      <p>{text}</p>
      <details>
        <summary>For the video: what the server decided</summary>
        <pre>{JSON.stringify({ reference, ...result }, null, 2)}</pre>
      </details>
      <p><a href="/">Back to the shop</a></p>
    </main>
  );
}
