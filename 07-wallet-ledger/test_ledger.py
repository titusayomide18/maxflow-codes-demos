"""Run: python -m unittest -v"""
import os
import tempfile
import threading
import unittest

import ledger


def setup(db):
    ledger.open_account(db, "external:paystack", allow_negative=True)
    ledger.open_account(db, "customer:42")
    ledger.open_account(db, "store:revenue")
    ledger.post(db, [("external:paystack", -500_000), ("customer:42", 500_000)], "topup-1", "Top-up")


class LedgerTests(unittest.TestCase):
    def setUp(self):
        self.db = ledger.connect()
        setup(self.db)

    def test_top_up_and_spend(self):
        ledger.post(self.db, [("customer:42", -300_000), ("store:revenue", 300_000)], "order-1", "Order 1")
        self.assertEqual(ledger.balance(self.db, "customer:42"), 200_000)
        self.assertEqual(ledger.balance(self.db, "store:revenue"), 300_000)

    def test_entries_must_sum_to_zero(self):
        with self.assertRaises(ledger.LedgerError):
            ledger.post(self.db, [("customer:42", 100), ("store:revenue", 50)], "bad-1", "Broken")

    def test_amounts_must_be_integer_kobo(self):
        with self.assertRaises(ledger.LedgerError):
            ledger.post(self.db, [("customer:42", -0.5), ("store:revenue", 0.5)], "bad-2", "Floats")

    def test_cannot_overspend(self):
        with self.assertRaises(ledger.InsufficientFunds):
            ledger.post(self.db, [("customer:42", -600_000), ("store:revenue", 600_000)], "order-2", "Too much")
        self.assertEqual(ledger.balance(self.db, "customer:42"), 500_000)

    def test_same_idempotency_key_posts_once(self):
        a = ledger.post(self.db, [("customer:42", -100_000), ("store:revenue", 100_000)], "order-3", "Order 3")
        b = ledger.post(self.db, [("customer:42", -100_000), ("store:revenue", 100_000)], "order-3", "Order 3 retry")
        self.assertFalse(a.replayed)
        self.assertTrue(b.replayed)
        self.assertEqual(a.transaction_id, b.transaction_id)
        self.assertEqual(ledger.balance(self.db, "customer:42"), 400_000)

    def test_reversal_keeps_history(self):
        p = ledger.post(self.db, [("customer:42", -100_000), ("store:revenue", 100_000)], "order-4", "Order 4")
        ledger.reverse(self.db, p.transaction_id, "refund-order-4", "Customer returned item")
        self.assertEqual(ledger.balance(self.db, "customer:42"), 500_000)
        self.assertEqual(len(ledger.history(self.db, "customer:42")), 3)  # top-up, spend, reversal

    def test_trial_balance_is_always_zero(self):
        ledger.post(self.db, [("customer:42", -100_000), ("store:revenue", 100_000)], "order-5", "Order 5")
        self.assertEqual(ledger.trial_balance(self.db), 0)

    def test_unknown_account_rejected(self):
        with self.assertRaises(ledger.LedgerError):
            ledger.post(self.db, [("customer:99", -1), ("store:revenue", 1)], "order-6", "Who?")


class ConcurrencyTest(unittest.TestCase):
    def test_concurrent_spends_never_overdraw(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "ledger.db")
            db = ledger.connect(path)
            setup(db)
            results = []

            def spend(i):
                conn = ledger.connect(path)
                try:
                    ledger.post(conn, [("customer:42", -300_000), ("store:revenue", 300_000)], f"o-{i}", "Spend")
                    results.append("ok")
                except ledger.InsufficientFunds:
                    results.append("refused")
                finally:
                    conn.close()

            threads = [threading.Thread(target=spend, args=(i,)) for i in range(5)]
            [t.start() for t in threads]
            [t.join() for t in threads]
            self.assertEqual(results.count("ok"), 1)
            self.assertEqual(ledger.balance(db, "customer:42"), 200_000)
            self.assertEqual(ledger.trial_balance(db), 0)
            db.close()


if __name__ == "__main__":
    unittest.main()
