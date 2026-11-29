// The one function both the callback page AND the webhook call.
// Safe to call any number of times for the same reference.

import { verifyTransaction } from './paystack.js';
import { getOrder, fulfilOnce, markStatus } from './store.js';

/**
 * @typedef {'paid' | 'already_fulfilled' | 'not_successful' | 'amount_mismatch'
 *   | 'currency_mismatch' | 'reference_mismatch' | 'unknown_order' | 'api_error'} Outcome
 */

/**
 * @param {string} reference
 * @param {{ verify?: typeof verifyTransaction }} [deps] injectable for tests
 * @returns {Promise<{ outcome: Outcome, paymentStatus?: string, detail?: string }>}
 */
export async function verifyAndFulfil(reference, deps = {}) {
  const verify = deps.verify ?? verifyTransaction;

  // 0. Is this even one of our orders? (The URL can say anything.)
  const order = getOrder(reference);
  if (!order) return { outcome: 'unknown_order' };

  // Ask Paystack, from the server. Never trust the browser's word for it.
  let result;
  try {
    result = await verify(reference);
  } catch (err) {
    return { outcome: 'api_error', detail: err.message };
  }

  const { body } = result;

  // The trap: body.status === true only means the API call worked.
  if (body?.status !== true || !body.data) {
    return { outcome: 'api_error', detail: body?.message ?? `HTTP ${result.httpStatus}` };
  }

  const data = body.data;

  // Check 1: the PAYMENT succeeded (data.status, not body.status).
  if (data.status !== 'success') {
    if (data.status === 'failed' || data.status === 'abandoned') markStatus(reference, data.status);
    return { outcome: 'not_successful', paymentStatus: data.status };
  }

  // Paystack answered about the reference we asked for.
  if (data.reference !== reference) {
    return { outcome: 'reference_mismatch', detail: `got ${data.reference}` };
  }

  // Check 2: the amount matches OUR record (kobo, integer).
  if (Number(data.amount) !== order.amountKobo) {
    return { outcome: 'amount_mismatch', detail: `expected ${order.amountKobo}, Paystack says ${data.amount}` };
  }

  // Check 3: the currency matches.
  if (data.currency !== order.currency) {
    return { outcome: 'currency_mismatch', detail: `expected ${order.currency}, Paystack says ${data.currency}` };
  }

  // Check 4: deliver only once, even if webhook and callback both arrive.
  if (!fulfilOnce(reference)) return { outcome: 'already_fulfilled' };

  // This is where you'd send the email, update stock, notify the shop owner...
  console.log(`[fulfil] ${reference} PAID and fulfilled (₦${(order.amountKobo / 100).toLocaleString('en-NG')})`);
  return { outcome: 'paid' };
}
