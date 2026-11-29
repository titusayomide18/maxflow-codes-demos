// Start a REAL Paystack test-mode payment of ₦5,000 so a genuine webhook
// reaches your server (through your tunnel).
//
//   npm run payment:start
//
// Needs PAYSTACK_SECRET_KEY (sk_test_...) in .env.local. Refuses live keys.

const secretKey = process.env.PAYSTACK_SECRET_KEY;
const email = process.env.DEMO_CUSTOMER_EMAIL ?? 'customer@example.com';

if (!secretKey || !secretKey.startsWith('sk_test_')) {
  console.error('PAYSTACK_SECRET_KEY must be a TEST key (sk_test_...). Check .env.local.');
  process.exit(1);
}

// Paystack references allow only letters, numbers, "-", "." and "=". Must be unique.
const reference = `order-1042-${Date.now()}`;

const res = await fetch('https://api.paystack.co/transaction/initialize', {
  method: 'POST',
  headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, amount: '500000', reference }), // ₦5,000 in kobo
});

const body = await res.json().catch(() => ({}));

if (!res.ok || !body.status) {
  console.error(`Paystack said ${res.status}: ${body.message ?? 'no message'}`);
  process.exit(1);
}

console.log(`Reference: ${body.data.reference}`);
console.log(`Open this in your browser and pay with test card 4084 0840 8408 4081, any future expiry, CVV 408:`);
console.log(body.data.authorization_url);
