// OFFLINE MOCK of the two Paystack endpoints this demo uses. For development and
// for testing without internet/data. It is NOT Paystack: anything you show in the
// video as a "real result" must come from real Paystack test mode.
//
//   npm run mock          (listens on http://localhost:4010)
//
// Mimics the documented shapes:
//   POST /transaction/initialize  -> { status, message, data: { authorization_url, access_code, reference } }
//   GET  /transaction/verify/:ref -> { status, message, data: { status, reference, amount, currency, ... } }

import http from 'node:http';
import crypto from 'node:crypto';

const PORT = Number(process.env.MOCK_PORT ?? 4010);
const BASE = `http://localhost:${PORT}`;
const transactions = new Map(); // reference -> tx

function send(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}

function authorised(req) {
  return /^Bearer sk_test_/.test(req.headers.authorization ?? '');
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  try { return JSON.parse(raw || '{}'); } catch { return null; }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, BASE);
  const parts = url.pathname.split('/').filter(Boolean);

  // POST /transaction/initialize
  if (req.method === 'POST' && url.pathname === '/transaction/initialize') {
    if (!authorised(req)) return send(res, 401, { status: false, message: 'Invalid key' });
    const body = await readJson(req);
    if (!body?.email || !body?.amount) return send(res, 400, { status: false, message: 'Email and amount are required' });
    const reference = body.reference ?? crypto.randomBytes(5).toString('hex');
    if (!/^[A-Za-z0-9.=-]+$/.test(reference)) {
      return send(res, 400, { status: false, message: 'Invalid reference: only -, ., = and alphanumeric characters allowed' });
    }
    if (transactions.has(reference)) return send(res, 400, { status: false, message: 'Duplicate Transaction Reference' });
    transactions.set(reference, {
      reference,
      amount: Number(body.amount),
      currency: body.currency ?? 'NGN',
      email: body.email,
      callback_url: body.callback_url,
      status: 'abandoned',
    });
    const access_code = crypto.randomBytes(6).toString('hex');
    return send(res, 200, {
      status: true,
      message: 'Authorization URL created',
      data: { authorization_url: `${BASE}/checkout/${encodeURIComponent(reference)}`, access_code, reference },
    });
  }

  // GET /transaction/verify/:reference
  if (req.method === 'GET' && parts[0] === 'transaction' && parts[1] === 'verify' && parts[2]) {
    if (!authorised(req)) return send(res, 401, { status: false, message: 'Invalid key' });
    const tx = transactions.get(decodeURIComponent(parts[2]));
    if (!tx) return send(res, 400, { status: false, message: 'Transaction reference not found' });
    return send(res, 200, {
      status: true,
      message: 'Verification successful',
      data: {
        status: tx.status,
        reference: tx.reference,
        amount: tx.amount,
        currency: tx.currency,
        gateway_response: tx.status === 'success' ? 'Successful' : 'Declined',
        customer: { email: tx.email },
      },
    });
  }

  // Fake hosted checkout page: GET /checkout/:reference[/success|/fail]
  if (req.method === 'GET' && parts[0] === 'checkout' && parts[1]) {
    const tx = transactions.get(decodeURIComponent(parts[1]));
    if (!tx) return send(res, 404, { status: false, message: 'Not found' });

    if (parts[2] === 'success' || parts[2] === 'fail') {
      tx.status = parts[2] === 'success' ? 'success' : 'failed';
      const back = new URL(tx.callback_url ?? 'http://localhost:3000/callback');
      back.searchParams.set('trxref', tx.reference);
      back.searchParams.set('reference', tx.reference);
      res.writeHead(302, { Location: back.toString() });
      return res.end();
    }

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(`<!doctype html><meta charset="utf-8"><title>MOCK checkout</title>
<body style="font-family:system-ui;max-width:480px;margin:60px auto">
<p style="background:#fef3c7;padding:8px"><strong>OFFLINE MOCK</strong>, not Paystack.</p>
<h1>Pay ₦${(tx.amount / 100).toLocaleString('en-NG')}</h1>
<p>Reference: <code>${tx.reference}</code></p>
<p><a href="/checkout/${encodeURIComponent(tx.reference)}/success">Simulate successful payment</a></p>
<p><a href="/checkout/${encodeURIComponent(tx.reference)}/fail">Simulate declined card</a></p>
</body>`);
  }

  send(res, 404, { status: false, message: 'Mock: route not implemented' });
});

server.listen(PORT, () => console.log(`[mock-paystack] listening on ${BASE} (OFFLINE MOCK, not Paystack)`));
