"""A double-entry ledger for store credit, in SQLite. Python 3.10+, standard library only.

Rules:
  * Every movement of value is a TRANSACTION made of ENTRIES.
  * The entries of a transaction always sum to zero. Value moves; it is never created by accident.
  * Entries are never updated or deleted. Mistakes are fixed with a reversing transaction.
  * A balance is the sum of an account's entries.
  * Every transaction has an idempotency key, so retrying a request can't post it twice.

The example is closed-loop store credit inside one business. Holding other people's money
as a wallet business is regulated (in Nigeria by the CBN); this is about the engineering.
"""
from __future__ import annotations

import sqlite3
from dataclasses import dataclass

SCHEMA = """
CREATE TABLE IF NOT EXISTS accounts (
    id              TEXT PRIMARY KEY,           -- e.g. 'customer:42', 'store:revenue'
    allow_negative  INTEGER NOT NULL DEFAULT 0  -- customer credit can't go below zero
);
CREATE TABLE IF NOT EXISTS transactions (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    idempotency_key TEXT NOT NULL UNIQUE,
    description     TEXT NOT NULL,
    reverses        INTEGER REFERENCES transactions(id),
    created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS entries (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    transaction_id  INTEGER NOT NULL REFERENCES transactions(id),
    account_id      TEXT NOT NULL REFERENCES accounts(id),
    amount_kobo     INTEGER NOT NULL CHECK (amount_kobo <> 0)
);
CREATE INDEX IF NOT EXISTS entries_by_account ON entries(account_id);
"""


class LedgerError(Exception):
    pass


class InsufficientFunds(LedgerError):
    pass


@dataclass(frozen=True)
class Posted:
    transaction_id: int
    replayed: bool  # True if this idempotency key was already used


def connect(path: str = ":memory:") -> sqlite3.Connection:
    # isolation_level=None: we control BEGIN/COMMIT ourselves.
    db = sqlite3.connect(path, isolation_level=None, timeout=10)
    db.execute("PRAGMA foreign_keys = ON")
    db.executescript(SCHEMA)
    return db


def open_account(db: sqlite3.Connection, account_id: str, allow_negative: bool = False) -> None:
    db.execute("INSERT OR IGNORE INTO accounts (id, allow_negative) VALUES (?, ?)", (account_id, int(allow_negative)))


def balance(db: sqlite3.Connection, account_id: str) -> int:
    row = db.execute("SELECT COALESCE(SUM(amount_kobo), 0) FROM entries WHERE account_id = ?", (account_id,)).fetchone()
    return row[0]


def post(db: sqlite3.Connection, entries: list[tuple[str, int]], idempotency_key: str,
         description: str, reverses: int | None = None) -> Posted:
    """Post one transaction. entries = [(account_id, amount_kobo), ...] summing to zero."""
    if len(entries) < 2:
        raise LedgerError("A transaction needs at least two entries")
    if any(not isinstance(a, int) or isinstance(a, bool) or a == 0 for _, a in entries):
        raise LedgerError("Amounts must be non-zero integers (kobo)")
    if sum(a for _, a in entries) != 0:
        raise LedgerError(f"Entries must sum to zero, got {sum(a for _, a in entries)}")

    # BEGIN IMMEDIATE takes SQLite's write lock now, so two posts can't interleave
    # between "check balance" and "insert entries". (Postgres: SELECT ... FOR UPDATE on the accounts.)
    db.execute("BEGIN IMMEDIATE")
    try:
        existing = db.execute("SELECT id FROM transactions WHERE idempotency_key = ?", (idempotency_key,)).fetchone()
        if existing:
            db.execute("COMMIT")
            return Posted(existing[0], replayed=True)

        for account_id, amount in entries:
            row = db.execute("SELECT allow_negative FROM accounts WHERE id = ?", (account_id,)).fetchone()
            if row is None:
                raise LedgerError(f"Unknown account {account_id}")
            if not row[0] and balance(db, account_id) + amount < 0:
                raise InsufficientFunds(f"{account_id} would go below zero")

        cur = db.execute(
            "INSERT INTO transactions (idempotency_key, description, reverses) VALUES (?, ?, ?)",
            (idempotency_key, description, reverses),
        )
        tx_id = cur.lastrowid
        db.executemany(
            "INSERT INTO entries (transaction_id, account_id, amount_kobo) VALUES (?, ?, ?)",
            [(tx_id, account_id, amount) for account_id, amount in entries],
        )
        db.execute("COMMIT")
        return Posted(tx_id, replayed=False)
    except Exception:
        db.execute("ROLLBACK")
        raise


def reverse(db: sqlite3.Connection, transaction_id: int, idempotency_key: str, reason: str) -> Posted:
    """Undo a transaction by posting the opposite entries. History is kept."""
    rows = db.execute(
        "SELECT account_id, amount_kobo FROM entries WHERE transaction_id = ?", (transaction_id,)
    ).fetchall()
    if not rows:
        raise LedgerError(f"No transaction {transaction_id}")
    return post(db, [(acc, -amt) for acc, amt in rows], idempotency_key, f"Reversal: {reason}", reverses=transaction_id)


def history(db: sqlite3.Connection, account_id: str) -> list[tuple]:
    """Every movement on an account, oldest first. This is what support needs."""
    return db.execute(
        """SELECT t.id, t.created_at, t.description, e.amount_kobo
           FROM entries e JOIN transactions t ON t.id = e.transaction_id
           WHERE e.account_id = ? ORDER BY t.id""",
        (account_id,),
    ).fetchall()


def trial_balance(db: sqlite3.Connection) -> int:
    """Sum of ALL entries. Must always be zero. A cheap health check to run daily."""
    return db.execute("SELECT COALESCE(SUM(amount_kobo), 0) FROM entries").fetchone()[0]
