// Two ways to handle "this payment succeeded". One breaks under duplicates.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Stands in for the slow part of real handlers: calling Paystack's verify endpoint.
 * The delay is what lets two requests overlap. In production the network does this for you.
 */
async function verifyWithPaystack(reference, delayMs) {
  await sleep(delayMs);
  return { status: 'success', reference };
}

/**
 * NAIVE: check-then-act.
 * Two requests can both read "pending_payment" before either writes "paid".
 */
export async function naiveHandle(db, reference, { delayMs = 50 } = {}) {
  const order = db.prepare('SELECT status FROM orders WHERE reference = ?').get(reference);
  if (!order) return 'unknown_order';
  if (order.status === 'paid') return 'already_paid';           // <- the check

  await verifyWithPaystack(reference, delayMs);                   // <- the gap

  db.prepare(`UPDATE orders SET status = 'paid' WHERE reference = ?`).run(reference); // <- the act
  db.prepare(`UPDATE products SET stock = stock - 1 WHERE id = 'ankara-6-yards'`).run();
  db.prepare('INSERT INTO emails_sent (reference) VALUES (?)').run(reference);
  return 'fulfilled';
}

/**
 * SAFE: let the database decide who goes first.
 * Claim the reference with an INSERT that can only succeed once (PRIMARY KEY / UNIQUE),
 * and only the winner does the side effects, inside the same transaction.
 */
export async function safeHandle(db, reference, { delayMs = 50 } = {}) {
  const order = db.prepare('SELECT status FROM orders WHERE reference = ?').get(reference);
  if (!order) return 'unknown_order';

  await verifyWithPaystack(reference, delayMs);

  db.exec('BEGIN IMMEDIATE');
  try {
    const claim = db
      .prepare('INSERT INTO fulfilments (reference) VALUES (?) ON CONFLICT (reference) DO NOTHING')
      .run(reference);

    if (claim.changes === 0) {
      db.exec('COMMIT');
      return 'duplicate_ignored'; // someone else already fulfilled it. Not an error.
    }

    db.prepare(`UPDATE orders SET status = 'paid' WHERE reference = ?`).run(reference);
    db.prepare(`UPDATE products SET stock = stock - 1 WHERE id = 'ankara-6-yards'`).run();
    db.prepare('INSERT INTO emails_sent (reference) VALUES (?)').run(reference);
    db.exec('COMMIT');
    return 'fulfilled';
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/**
 * Idempotency key for OUR OWN API ("create order").
 * The client sends the same key when it retries; it gets the same order back.
 * The PRIMARY KEY on idempotency_keys.key is what makes this safe across servers too.
 */
export function createOrderIdempotent(db, idempotencyKey, { productId = 'ankara-6-yards', amountKobo = 500000 } = {}) {
  const existing = db.prepare('SELECT order_reference FROM idempotency_keys WHERE key = ?').get(idempotencyKey);
  if (existing) return { reference: existing.order_reference, replayed: true };

  const reference = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('INSERT INTO idempotency_keys (key, order_reference) VALUES (?, ?)').run(idempotencyKey, reference);
    db.prepare('INSERT INTO orders (reference, product_id, amount_kobo) VALUES (?, ?, ?)').run(reference, productId, amountKobo);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    // Lost a race with another request using the same key: return theirs.
    const winner = db.prepare('SELECT order_reference FROM idempotency_keys WHERE key = ?').get(idempotencyKey);
    if (winner) return { reference: winner.order_reference, replayed: true };
    throw err;
  }
  return { reference, replayed: false };
}
