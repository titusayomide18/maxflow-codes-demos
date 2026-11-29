import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatNaira, parseNairaToKobo, allocate, percentOf } from './money.mjs';

test('floats drift, integers do not (the whole point of the video)', () => {
  assert.notEqual(0.1 + 0.2, 0.3);
  assert.equal(10 + 20, 30); // the same sum in kobo
});

test('formatNaira is for display', () => {
  assert.match(formatNaira(500000), /5,000\.00/);
  assert.match(formatNaira(1), /0\.01/);
  assert.throws(() => formatNaira(5000.5));
});

test('parseNairaToKobo never uses floats', () => {
  assert.equal(parseNairaToKobo('5,000'), 500000);
  assert.equal(parseNairaToKobo('₦1,234.56'), 123456);
  assert.equal(parseNairaToKobo('0.1'), 10);
  assert.equal(parseNairaToKobo('19.99'), 1999);
  assert.throws(() => parseNairaToKobo('12.345'));
  assert.throws(() => parseNairaToKobo('abc'));
});

test('allocate always adds back up to the total', () => {
  assert.deepEqual(allocate(100000, 3), [33334, 33333, 33333]);
  for (const [total, parts] of [[1, 3], [99999, 7], [500000, 12], [0, 4]]) {
    const pieces = allocate(total, parts);
    assert.equal(pieces.reduce((a, b) => a + b, 0), total);
    assert.equal(pieces.length, parts);
  }
});

test('percentOf rounds half up, in kobo', () => {
  assert.equal(percentOf(500000, 150), 7500); // 1.5% of ₦5,000 = ₦75
  assert.equal(percentOf(333, 150), 5); // 4.995 kobo -> 5
  assert.equal(percentOf(100, 50), 1); // 0.5 kobo -> 1 (half up)
  assert.equal(percentOf(99, 50), 0); // 0.495 kobo -> 0
});
