"""Floats vs Decimal in Python. Run: python python/decimal_demo.py"""
from decimal import Decimal, ROUND_HALF_UP, ROUND_HALF_EVEN

print("0.1 + 0.2 == 0.3 ?", 0.1 + 0.2 == 0.3)
print("Decimal('0.1') + Decimal('0.2') == Decimal('0.3') ?",
      Decimal("0.1") + Decimal("0.2") == Decimal("0.3"))

# The trap: building a Decimal FROM a float keeps the float's error.
print("Decimal(0.1)   =", Decimal(0.1))
print("Decimal('0.1') =", Decimal("0.1"))

# Rounding to kobo: pick ONE rule and use it everywhere.
for value in ["2.345", "2.355", "2.365"]:
    d = Decimal(value)
    print(f"{value}: half-up -> {d.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)}, "
          f"half-even (banker's) -> {d.quantize(Decimal('0.01'), rounding=ROUND_HALF_EVEN)}")

# Integer kobo: no Decimal needed for plain amounts.
price_kobo = 500_000
print(f"Price: {price_kobo} kobo = N{price_kobo // 100:,}.{price_kobo % 100:02d}")
