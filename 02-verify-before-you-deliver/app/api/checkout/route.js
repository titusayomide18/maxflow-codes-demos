import { createOrder } from '../../../lib/store.js';
import { initializeTransaction } from '../../../lib/paystack.js';

export async function POST(request) {
  const form = await request.formData();
  const email = String(form.get('email') ?? '');
  const productId = String(form.get('productId') ?? '');

  // Price comes from OUR product data inside createOrder, never from the form.
  const order = createOrder(productId, email);

  const tx = await initializeTransaction({
    email,
    amountKobo: order.amountKobo,
    reference: order.reference,
    callbackUrl: `${process.env.APP_URL ?? 'http://localhost:3000'}/callback`,
  });

  return Response.redirect(tx.authorization_url, 303);
}
