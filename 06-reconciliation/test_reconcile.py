"""Run: python -m unittest -v"""
import sqlite3
import unittest

from reconcile import Report, fetch_all, fix_missed, load_orders, reconcile


def make_db():
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE orders (reference TEXT PRIMARY KEY, amount_kobo INTEGER, currency TEXT, status TEXT)")
    db.executemany("INSERT INTO orders VALUES (?, ?, ?, ?)", [
        ("ord-1", 500000, "NGN", "paid"),
        ("ord-2", 500000, "NGN", "pending_payment"),
        ("ord-3", 300000, "NGN", "paid"),
        ("ord-4", 500000, "NGN", "pending_payment"),
    ])
    db.commit()
    return db


PAYSTACK = [
    {"reference": "ord-1", "amount": 500000, "currency": "NGN", "status": "success"},
    {"reference": "ord-2", "amount": 500000, "currency": "NGN", "status": "success"},
    {"reference": "ord-4", "amount": 5000, "currency": "NGN", "status": "success"},
    {"reference": "ord-x", "amount": 1000, "currency": "NGN", "status": "success"},
]


class ReconcileTests(unittest.TestCase):
    def setUp(self):
        self.db = make_db()
        self.orders = load_orders(self.db)
        paid_here = [r for r, o in self.orders.items() if o["status"] == "paid"]
        self.report = reconcile(self.orders, PAYSTACK, paid_here)

    def test_buckets(self):
        self.assertEqual(self.report.matched, 1)
        self.assertEqual([o["reference"] for o in self.report.missed], ["ord-2"])
        self.assertEqual([o["reference"] for o in self.report.not_at_paystack], ["ord-3"])
        self.assertEqual([m["reference"] for m in self.report.mismatched], ["ord-4"])
        self.assertEqual([t["reference"] for t in self.report.unknown_at_paystack], ["ord-x"])
        self.assertFalse(self.report.clean)

    def test_fix_marks_missed_order_paid_after_verify(self):
        verify = lambda ref: {"status": True, "data": {
            "status": "success", "reference": ref, "amount": 500000, "currency": "NGN"}}
        outcomes = fix_missed(self.db, self.report, verify)
        self.assertEqual(outcomes, [("ord-2", "marked paid (now fulfil it: email, stock...)")])
        self.assertEqual(load_orders(self.db)["ord-2"]["status"], "paid")

    def test_fix_is_safe_to_run_twice(self):
        verify = lambda ref: {"status": True, "data": {
            "status": "success", "reference": ref, "amount": 500000, "currency": "NGN"}}
        fix_missed(self.db, self.report, verify)
        second = fix_missed(self.db, self.report, verify)
        self.assertEqual(second, [("ord-2", "already paid by the time we got there")])

    def test_fix_leaves_order_alone_if_verify_disagrees(self):
        verify = lambda ref: {"status": True, "data": {
            "status": "success", "reference": ref, "amount": 100, "currency": "NGN"}}
        outcomes = fix_missed(self.db, self.report, verify)
        self.assertEqual(outcomes[0][1], "verify did not confirm it, left alone")
        self.assertEqual(load_orders(self.db)["ord-2"]["status"], "pending_payment")

    def test_everything_matching_is_clean(self):
        orders = {"ord-1": {"reference": "ord-1", "amount_kobo": 500000, "currency": "NGN", "status": "paid"}}
        report = reconcile(orders, [PAYSTACK[0]], ["ord-1"])
        self.assertTrue(report.clean)


class PaginationTests(unittest.TestCase):
    def test_reads_every_page(self):
        pages = {1: [{"reference": f"a{i}"} for i in range(3)],
                 2: [{"reference": f"b{i}"} for i in range(3)],
                 3: [{"reference": "c0"}]}
        result = fetch_all(lambda page, per: pages.get(page, []), per_page=3)
        self.assertEqual(len(result), 7)

    def test_exact_multiple_stops_on_empty_page(self):
        pages = {1: [{"reference": "a"}, {"reference": "b"}]}
        result = fetch_all(lambda page, per: pages.get(page, []), per_page=2)
        self.assertEqual(len(result), 2)


if __name__ == "__main__":
    unittest.main()
