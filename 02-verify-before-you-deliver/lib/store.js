// In-memory "database" so the demo runs with zero setup.
// Kept on globalThis so every route and page in the Next.js server sees the same data.
// A real app uses a real database (and a unique constraint on the reference: video 04).

const PRODUCTS = {
  'ankara-6-yards': { name: 'Ankara fabric, 6 yards', priceKobo: 500000, currency: 'NGN' }, // ₦5,000
};

function db() {
  globalThis.__demoStore ??= { orders: new Map(), fulfilled: new Set() };
  return globalThis.__demoStore;
}

export function getProduct(id) {
  return PRODUCTS[id] ?? null;
}

export function listProducts() {
  return Object.entries(PRODUCTS).map(([id, p]) => ({ id, ...p }));
}

// Paystack references allow only letters, numbers, "-", "." and "=".
export function newReference() {
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Create an order. The price ALWAYS comes from our own product data, never the browser. */
export function createOrder(productId, email) {
  const product = getProduct(productId);
  if (!product) throw new Error(`Unknown product ${productId}`);
  const order = {
    reference: newReference(),
    productId,
    email,
    amountKobo: product.priceKobo,
    currency: product.currency,
    status: 'pending_payment',
    createdAt: new Date().toISOString(),
  };
  db().orders.set(order.reference, order);
  return order;
}

export function getOrder(reference) {
  return db().orders.get(reference) ?? null;
}

/**
 * Mark an order as fulfilled exactly once.
 * Returns true the first time, false if it was already fulfilled.
 * (In a real database this is an INSERT with a unique constraint. Video 04.)
 */
export function fulfilOnce(reference) {
  const { fulfilled, orders } = db();
  if (fulfilled.has(reference)) return false;
  fulfilled.add(reference);
  const order = orders.get(reference);
  if (order) order.status = 'paid';
  return true;
}

export function markStatus(reference, status) {
  const order = db().orders.get(reference);
  if (order && order.status === 'pending_payment') order.status = status;
}

/** Test helper: start from an empty store. */
export function _resetForTests() {
  globalThis.__demoStore = { orders: new Map(), fulfilled: new Set() };
}

/** Test helper: insert an order with a known reference. */
export function _insertOrderForTests(order) {
  db().orders.set(order.reference, { status: 'pending_payment', ...order });
}
