import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, seedOrder, counts } from './db.mjs';
import { naiveHandle, safeHandle, createOrderIdempotent } from './handlers.mjs';

const fireTogether = (n, fn) => Promise.all(Array.from({ length: n }, fn));

test('naive handler fulfils the same order more than once under concurrency (the bug)', async () => {
  const db = createDb();
  const ref = seedOrder(db);
  await fireTogether(5, () => naiveHandle(db, ref, { delayMs: 20 }));
  assert.ok(counts(db, ref).emails > 1, 'expected the race to produce duplicates');
});

test('safe handler fulfils exactly once under concurrency', async () => {
  const db = createDb();
  const ref = seedOrder(db);
  const results = await fireTogether(20, () => safeHandle(db, ref, { delayMs: 20 }));
  const c = counts(db, ref);
  assert.equal(c.emails, 1);
  assert.equal(c.stock, 9);
  assert.equal(c.status, 'paid');
  assert.equal(results.filter((r) => r === 'fulfilled').length, 1);
  assert.equal(results.filter((r) => r === 'duplicate_ignored').length, 19);
});

test('safe handler: a late duplicate (retry hours later) is ignored', async () => {
  const db = createDb();
  const ref = seedOrder(db);
  assert.equal(await safeHandle(db, ref, { delayMs: 0 }), 'fulfilled');
  assert.equal(await safeHandle(db, ref, { delayMs: 0 }), 'duplicate_ignored');
  assert.equal(counts(db, ref).emails, 1);
});

test('unknown reference does nothing', async () => {
  const db = createDb();
  assert.equal(await safeHandle(db, 'ord-nope', { delayMs: 0 }), 'unknown_order');
});

test('idempotency key: retrying create-order returns the same order', () => {
  const db = createDb();
  const first = createOrderIdempotent(db, 'checkout-7f3a');
  const retry = createOrderIdempotent(db, 'checkout-7f3a');
  assert.equal(first.replayed, false);
  assert.equal(retry.replayed, true);
  assert.equal(retry.reference, first.reference);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 1);
});

test('idempotency key: a different key makes a different order', () => {
  const db = createDb();
  const a = createOrderIdempotent(db, 'checkout-a');
  const b = createOrderIdempotent(db, 'checkout-b');
  assert.notEqual(a.reference, b.reference);
});
