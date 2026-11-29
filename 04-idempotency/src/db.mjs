// SQLite via Node's built-in node:sqlite (Node 24+). No packages to install.
import { DatabaseSync } from 'node:sqlite';

export function createDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE products (
      id          TEXT PRIMARY KEY,
      stock       INTEGER NOT NULL
    );
    CREATE TABLE orders (
      reference   TEXT PRIMARY KEY,
      product_id  TEXT NOT NULL,
      amount_kobo INTEGER NOT NULL,
      status      TEXT NOT NULL DEFAULT 'pending_payment'
    );
    -- The idempotency guard: one row per reference, enforced by the database.
    CREATE TABLE fulfilments (
      reference   TEXT PRIMARY KEY,
      fulfilled_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    -- Side effects we can count in the demo (stand-in for "send email").
    CREATE TABLE emails_sent (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      reference   TEXT NOT NULL
    );
    -- Idempotency keys for our own "create order" API.
    CREATE TABLE idempotency_keys (
      key         TEXT PRIMARY KEY,
      order_reference TEXT NOT NULL
    );
  `);
  db.prepare(`INSERT INTO products (id, stock) VALUES ('ankara-6-yards', 10)`).run();
  return db;
}

export function seedOrder(db, reference = 'ord-1042') {
  db.prepare(`INSERT INTO orders (reference, product_id, amount_kobo) VALUES (?, 'ankara-6-yards', 500000)`).run(reference);
  return reference;
}

export function counts(db, reference) {
  return {
    emails: db.prepare('SELECT COUNT(*) AS n FROM emails_sent WHERE reference = ?').get(reference).n,
    stock: db.prepare(`SELECT stock FROM products WHERE id = 'ankara-6-yards'`).get().stock,
    status: db.prepare('SELECT status FROM orders WHERE reference = ?').get(reference)?.status,
  };
}
