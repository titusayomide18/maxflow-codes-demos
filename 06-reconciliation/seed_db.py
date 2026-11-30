"""Create orders.db with one example of every reconciliation case.
Run: python seed_db.py
"""
import os
import sqlite3

DB_PATH = os.environ.get("ORDERS_DB", "orders.db")

if os.path.exists(DB_PATH):
    os.remove(DB_PATH)

db = sqlite3.connect(DB_PATH)
db.execute("""
    CREATE TABLE orders (
        reference   TEXT PRIMARY KEY,
        amount_kobo INTEGER NOT NULL,
        currency    TEXT NOT NULL DEFAULT 'NGN',
        status      TEXT NOT NULL DEFAULT 'pending_payment'
    )
""")
db.executemany("INSERT INTO orders VALUES (?, ?, ?, ?)", [
    ("ord-1001", 500000, "NGN", "paid"),             # fine: paid here and at Paystack
    ("ord-1002", 500000, "NGN", "pending_payment"),  # bucket 1: webhook was missed
    ("ord-1003", 300000, "NGN", "paid"),             # bucket 2: we think it's paid, Paystack has no success
    ("ord-1004", 500000, "NGN", "pending_payment"),  # bucket 3: Paystack got a different amount
    ("ord-1005", 250000, "NGN", "pending_payment"),  # never paid anywhere: not a problem
])
db.commit()
print(f"Created {DB_PATH} with 5 orders.")
