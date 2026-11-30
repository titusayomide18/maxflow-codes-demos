"""Two "spend ₦3,000" requests hit a ₦5,000 balance at the same time.

    python race_demo.py

NAIVE: a balance column, read -> check -> write. The small sleep stands in for the
network/database delay you get in production, which is what lets requests overlap.
LEDGER: entries + BEGIN IMMEDIATE + balance check inside the transaction.
"""
import os
import sqlite3
import tempfile
import threading
import time

import ledger

N = 2
SPEND = 300_000  # ₦3,000 in kobo
START = 500_000  # ₦5,000


def naive_run(path: str) -> tuple[int, int]:
    db = sqlite3.connect(path)
    db.execute("CREATE TABLE wallets (user_id TEXT PRIMARY KEY, balance_kobo INTEGER NOT NULL)")
    db.execute("INSERT INTO wallets VALUES ('customer:42', ?)", (START,))
    db.commit()
    successes = []

    def spend():
        conn = sqlite3.connect(path, timeout=10)
        (bal,) = conn.execute("SELECT balance_kobo FROM wallets WHERE user_id = 'customer:42'").fetchone()
        if bal >= SPEND:                       # the check
            time.sleep(0.05)                   # the gap
            conn.execute("UPDATE wallets SET balance_kobo = ? WHERE user_id = 'customer:42'", (bal - SPEND,))
            conn.commit()                      # the write (based on a stale read)
            successes.append(1)
        conn.close()

    threads = [threading.Thread(target=spend) for _ in range(N)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    (final,) = db.execute("SELECT balance_kobo FROM wallets").fetchone()
    db.close()
    return len(successes), final


def ledger_run(path: str) -> tuple[int, int]:
    db = ledger.connect(path)
    ledger.open_account(db, "external:paystack", allow_negative=True)
    ledger.open_account(db, "customer:42")
    ledger.open_account(db, "store:revenue")
    ledger.post(db, [("external:paystack", -START), ("customer:42", START)], "topup-1", "Top-up via Paystack")
    successes = []

    def spend(i):
        conn = ledger.connect(path)
        try:
            time.sleep(0.01)
            ledger.post(conn, [("customer:42", -SPEND), ("store:revenue", SPEND)], f"order-{i}", f"Order {i}")
            successes.append(1)
        except ledger.InsufficientFunds:
            pass
        conn.close()

    threads = [threading.Thread(target=spend, args=(i,)) for i in range(N)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    final = ledger.balance(db, "customer:42")
    db.close()
    return len(successes), final


def naira(kobo: int) -> str:
    return f"N{kobo / 100:,.2f}"


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        ok, final = naive_run(os.path.join(tmp, "naive.db"))
        print(f"NAIVE balance column: {ok} of {N} spends succeeded, {naira(ok * SPEND)} spent, balance shows {naira(final)}")
        ok, final = ledger_run(os.path.join(tmp, "ledger.db"))
        print(f"LEDGER:               {ok} of {N} spends succeeded, {naira(ok * SPEND)} spent, balance is {naira(final)}")
