// Money helpers that work in integer kobo. ₦1 = 100 kobo.

/** Format kobo as naira for DISPLAY only, e.g. 500000 -> "₦5,000.00". */
export function formatNaira(kobo) {
  if (!Number.isSafeInteger(kobo)) throw new TypeError(`kobo must be a safe integer, got ${kobo}`);
  return (kobo / 100).toLocaleString('en-NG', { style: 'currency', currency: 'NGN' });
}

/**
 * Parse a naira string typed by a person ("5,000", "5000.5", "₦1,234.56") into kobo,
 * WITHOUT going through floating point.
 */
export function parseNairaToKobo(input) {
  const cleaned = String(input).replace(/[₦,\s]/g, '');
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) throw new Error(`Not a valid naira amount: "${input}"`);
  const naira = BigInt(match[1]);
  const kobo = BigInt((match[2] ?? '').padEnd(2, '0') || '0');
  const total = naira * 100n + kobo;
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Amount too large');
  return Number(total);
}

/**
 * Split an amount into `parts` pieces that ALWAYS add back up to the total.
 * The leftover kobo go to the first pieces, one each.
 * allocate(100000, 3) -> [33334, 33333, 33333]
 */
export function allocate(totalKobo, parts) {
  if (!Number.isSafeInteger(totalKobo) || totalKobo < 0) throw new TypeError('totalKobo must be a non-negative integer');
  if (!Number.isInteger(parts) || parts < 1) throw new TypeError('parts must be a positive integer');
  const base = Math.floor(totalKobo / parts);
  const remainder = totalKobo - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < remainder ? 1 : 0));
}

/**
 * Percentage of an amount, in kobo, with ONE explicit rounding rule.
 * Rate is in basis points (1% = 100 bps) so the rate itself is an integer too.
 * Rounding: half up (0.5 kobo rounds up). Pick one rule, write it down, use it everywhere.
 */
export function percentOf(kobo, basisPoints) {
  if (!Number.isSafeInteger(kobo) || !Number.isInteger(basisPoints)) throw new TypeError('integers only');
  // Integer maths in BigInt so nothing goes through floating point.
  const numerator = BigInt(kobo) * BigInt(basisPoints);
  const q = numerator / 10000n;
  const r = numerator % 10000n;
  return Number(r * 2n >= 10000n ? q + 1n : q);
}
