// Run with: npm test   (Node's built-in test runner, no extra packages)

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { verifyAndFulfil } from './verify-and-fulfil.js';
import { _resetForTests, _insertOrderForTests, getOrder } from './store.js';

const REF = 'ord-test-1';

// Shape follows Paystack's verify response: top-level status = API call, data.status = payment.
function paystackSays(data, apiStatus = true) {
  return async () => ({ httpStatus: 200, body: { status: apiStatus, message: 'Verification successful', data } });
}

const goodPayment = { status: 'success', reference: REF, amount: 500000, currency: 'NGN' };

beforeEach(() => {
  _resetForTests();
  _insertOrderForTests({ reference: REF, amountKobo: 500000, currency: 'NGN' });
});

test('successful payment with matching amount is fulfilled', async () => {
  const r = await verifyAndFulfil(REF, { verify: paystackSays(goodPayment) });
  assert.equal(r.outcome, 'paid');
  assert.equal(getOrder(REF).status, 'paid');
});

test('API call worked but the payment FAILED is not fulfilled (the classic trap)', async () => {
  const r = await verifyAndFulfil(REF, { verify: paystackSays({ ...goodPayment, status: 'failed' }) });
  assert.equal(r.outcome, 'not_successful');
  assert.equal(r.paymentStatus, 'failed');
  assert.equal(getOrder(REF).status, 'failed');
});

test('abandoned and pending payments are not fulfilled', async () => {
  for (const status of ['abandoned', 'pending', 'ongoing']) {
    _resetForTests();
    _insertOrderForTests({ reference: REF, amountKobo: 500000, currency: 'NGN' });
    const r = await verifyAndFulfil(REF, { verify: paystackSays({ ...goodPayment, status }) });
    assert.equal(r.outcome, 'not_successful', status);
  }
});

test('paid ₦50 for a ₦5,000 order is caught', async () => {
  const r = await verifyAndFulfil(REF, { verify: paystackSays({ ...goodPayment, amount: 5000 }) });
  assert.equal(r.outcome, 'amount_mismatch');
  assert.equal(getOrder(REF).status, 'pending_payment');
});

test('wrong currency is caught', async () => {
  const r = await verifyAndFulfil(REF, { verify: paystackSays({ ...goodPayment, currency: 'GHS' }) });
  assert.equal(r.outcome, 'currency_mismatch');
});

test('amount sent as a string still compares correctly', async () => {
  const r = await verifyAndFulfil(REF, { verify: paystackSays({ ...goodPayment, amount: '500000' }) });
  assert.equal(r.outcome, 'paid');
});

test('callback and webhook both arriving fulfils only once', async () => {
  const verify = paystackSays(goodPayment);
  const [a, b] = await Promise.all([verifyAndFulfil(REF, { verify }), verifyAndFulfil(REF, { verify })]);
  assert.deepEqual([a.outcome, b.outcome].sort(), ['already_fulfilled', 'paid']);
});

test('a reference that is not our order is rejected without calling Paystack', async () => {
  let called = false;
  const r = await verifyAndFulfil('ord-made-up', { verify: async () => { called = true; } });
  assert.equal(r.outcome, 'unknown_order');
  assert.equal(called, false);
});

test('API-level failure (status false) is an api_error, not a payment result', async () => {
  const r = await verifyAndFulfil(REF, {
    verify: async () => ({ httpStatus: 400, body: { status: false, message: 'Transaction reference not found' } }),
  });
  assert.equal(r.outcome, 'api_error');
});

test('network error is an api_error', async () => {
  const r = await verifyAndFulfil(REF, { verify: async () => { throw new Error('ETIMEDOUT'); } });
  assert.equal(r.outcome, 'api_error');
  assert.match(r.detail, /ETIMEDOUT/);
});

test('response about a different reference is rejected', async () => {
  const r = await verifyAndFulfil(REF, { verify: paystackSays({ ...goodPayment, reference: 'ord-other' }) });
  assert.equal(r.outcome, 'reference_mismatch');
});
