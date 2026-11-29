// DELIBERATELY INSECURE. Shows why the amount check in verifyAndFulfil exists.
import { createOrder } from '../../../lib/store.js';
import { initializeTransaction } from '../../../lib/paystack.js';

export async function POST(request) {
  const form = await request.formData();
  const email = String(form.get('email') ?? '');
  const productId = String(form.get('productId') ?? '');

  // The order still records the REAL price...
  const order = createOrder(productId, email);

  // ...but Paystack is asked to charge whatever the browser sent. Never do this.
  const amountFromBrowser = Number(form.get('amountKobo'));

  const tx = await initializeTransaction({
    email,
    amountKobo: amountFromBrowser,
    reference: order.reference,
    callbackUrl: `${process.env.APP_URL ?? 'http://localhost:3000'}/callback`,
  });

  return Response.redirect(tx.authorization_url, 303);
}
