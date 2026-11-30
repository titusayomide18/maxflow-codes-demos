"""Payment reconciliation: compare your orders with Paystack's records.

Python 3.10+, standard library only.

    python reconcile.py --from 2026-12-01 --to 2026-12-02
    python reconcile.py --from 2026-12-01 --to 2026-12-02 --fix
    python reconcile.py --offline sample_paystack.json        (no internet, no keys)

Buckets:
  1. PAID AT PAYSTACK, NOT PAID HERE   -> missed webhook. --fix verifies and marks paid.
  2. PAID HERE, NOT PAID AT PAYSTACK   -> serious: bug or bypassed verification. Investigate.
  3. AMOUNT OR CURRENCY DIFFERS        -> manual review, never auto-fix.

Paystack docs (checked 30 Nov 2026): https://paystack.com/docs/api/transaction/
"""
from __future__ import annotations

import argparse
import json
import os
import sqlite3
import sys
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from typing import Callable, Iterable

API_BASE = os.environ.get("PAYSTACK_API_BASE", "https://api.paystack.co")
DB_PATH = os.environ.get("ORDERS_DB", "orders.db")


# ---------------------------------------------------------------------------
# Paystack side
# ---------------------------------------------------------------------------

def _secret_key() -> str:
    key = os.environ.get("PAYSTACK_SECRET_KEY", "")
    if not key.startswith("sk_test_"):
        sys.exit("PAYSTACK_SECRET_KEY must be a TEST key (sk_test_...). This demo refuses live keys.")
    return key


def _get(path: str, params: dict | None = None) -> dict:
    url = f"{API_BASE}{path}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {_secret_key()}"})
    with urllib.request.urlopen(req, timeout=30) as res:
        return json.load(res)


def fetch_page_from_paystack(page: int, per_page: int, date_from: str, date_to: str) -> list[dict]:
    """One page of GET /transaction. We ask for successful ones only."""
    body = _get("/transaction", {
        "perPage": per_page, "page": page, "status": "success", "from": date_from, "to": date_to,
    })
    if body.get("status") is not True:
        raise RuntimeError(f"Paystack list failed: {body.get('message')}")
    return body.get("data") or []


def fetch_all(fetch_page: Callable[[int, int], list[dict]], per_page: int = 50, max_pages: int = 200) -> list[dict]:
    """Keep asking for pages until one comes back short. Don't stop at page 1."""
    results: list[dict] = []
    for page in range(1, max_pages + 1):
        items = fetch_page(page, per_page)
        results.extend(items)
        if len(items) < per_page:
            return results
    raise RuntimeError(f"Stopped after {max_pages} pages. Narrow the date range.")


def verify_with_paystack(reference: str) -> dict:
    body = _get(f"/transaction/verify/{urllib.parse.quote(reference)}")
    return body


# ---------------------------------------------------------------------------
# Our side
# ---------------------------------------------------------------------------

def load_orders(db: sqlite3.Connection) -> dict[str, dict]:
    rows = db.execute("SELECT reference, amount_kobo, currency, status FROM orders").fetchall()
    return {r[0]: {"reference": r[0], "amount_kobo": r[1], "currency": r[2], "status": r[3]} for r in rows}


def mark_paid(db: sqlite3.Connection, reference: str) -> bool:
    """Idempotent: only moves pending -> paid. Returns True if it changed something."""
    cur = db.execute(
        "UPDATE orders SET status = 'paid' WHERE reference = ? AND status = 'pending_payment'", (reference,)
    )
    db.commit()
    return cur.rowcount == 1


# ---------------------------------------------------------------------------
# The comparison
# ---------------------------------------------------------------------------

@dataclass
class Report:
    missed: list[dict] = field(default_factory=list)          # bucket 1
    not_at_paystack: list[dict] = field(default_factory=list)  # bucket 2
    mismatched: list[dict] = field(default_factory=list)       # bucket 3
    unknown_at_paystack: list[dict] = field(default_factory=list)  # paid at Paystack, no such order here
    matched: int = 0

    @property
    def clean(self) -> bool:
        return not (self.missed or self.not_at_paystack or self.mismatched or self.unknown_at_paystack)


def reconcile(orders: dict[str, dict], paystack_success: Iterable[dict], paid_here_in_range: Iterable[str]) -> Report:
    """
    orders: all our orders by reference
    paystack_success: successful Paystack transactions for the date range
    paid_here_in_range: references WE marked paid in the same date range
    """
    report = Report()
    seen_at_paystack: set[str] = set()

    for tx in paystack_success:
        ref = tx.get("reference")
        seen_at_paystack.add(ref)
        order = orders.get(ref)
        if order is None:
            report.unknown_at_paystack.append(tx)
            continue
        if int(tx.get("amount", -1)) != order["amount_kobo"] or tx.get("currency") != order["currency"]:
            report.mismatched.append({"reference": ref, "ours": order, "paystack": {
                "amount": tx.get("amount"), "currency": tx.get("currency")}})
            continue
        if order["status"] != "paid":
            report.missed.append(order)
            continue
        report.matched += 1

    for ref in paid_here_in_range:
        if ref not in seen_at_paystack:
            report.not_at_paystack.append(orders.get(ref, {"reference": ref}))

    return report


def fix_missed(db: sqlite3.Connection, report: Report, verify: Callable[[str], dict]) -> list[tuple[str, str]]:
    """For bucket 1 only: verify each one with Paystack again, run the same checks, then mark paid."""
    outcomes = []
    for order in report.missed:
        body = verify(order["reference"])
        data = body.get("data") or {}
        ok = (
            body.get("status") is True
            and data.get("status") == "success"
            and data.get("reference") == order["reference"]
            and int(data.get("amount", -1)) == order["amount_kobo"]
            and data.get("currency") == order["currency"]
        )
        if not ok:
            outcomes.append((order["reference"], "verify did not confirm it, left alone"))
        elif mark_paid(db, order["reference"]):
            outcomes.append((order["reference"], "marked paid (now fulfil it: email, stock...)"))
        else:
            outcomes.append((order["reference"], "already paid by the time we got there"))
    return outcomes


def print_report(report: Report) -> None:
    def show(title, items):
        print(f"\n{title}: {len(items)}")
        for item in items:
            print(f"  - {json.dumps(item)}")

    print(f"Matched: {report.matched}")
    show("1. PAID AT PAYSTACK, NOT PAID HERE (missed webhook)", report.missed)
    show("2. PAID HERE, NOT PAID AT PAYSTACK (investigate!)", report.not_at_paystack)
    show("3. AMOUNT OR CURRENCY DIFFERS (manual review)", report.mismatched)
    show("Paid at Paystack, no matching order here", report.unknown_at_paystack)
    print("\nAll clear." if report.clean else "\nNeeds attention.")


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--from", dest="date_from", help="e.g. 2026-12-01")
    p.add_argument("--to", dest="date_to", help="e.g. 2026-12-02")
    p.add_argument("--offline", help="read Paystack transactions from a JSON file instead of the API")
    p.add_argument("--fix", action="store_true", help="verify and mark bucket-1 orders as paid")
    args = p.parse_args(argv)

    db = sqlite3.connect(DB_PATH)
    orders = load_orders(db)

    if args.offline:
        with open(args.offline, encoding="utf-8") as f:
            txs = [t for t in json.load(f)["data"] if t.get("status") == "success"]
    else:
        if not (args.date_from and args.date_to):
            p.error("--from and --to are required unless you use --offline")
        txs = fetch_all(lambda page, per: fetch_page_from_paystack(page, per, args.date_from, args.date_to))

    # Simplification for the demo: "paid here in range" = every order we marked paid.
    # A real app filters by paid_at within the same window (and stores times in UTC).
    paid_here = [r for r, o in orders.items() if o["status"] == "paid"]

    report = reconcile(orders, txs, paid_here)
    print_report(report)

    if args.fix and report.missed:
        if args.offline:
            print("\n--fix needs the real API (it re-verifies each order). Skipped in --offline mode.")
        else:
            print("\nFixing bucket 1:")
            for ref, outcome in fix_missed(db, report, verify_with_paystack):
                print(f"  {ref}: {outcome}")
    return 0 if report.clean else 1


if __name__ == "__main__":
    raise SystemExit(main())
