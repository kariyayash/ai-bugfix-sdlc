import { describe, expect, it } from 'vitest';
import { calculateDiscountedTotal, calculateDiscountRate } from '../src/pricing';

describe('pricing module', () => {
  it('applies valid percentage discount', () => {
    expect(calculateDiscountedTotal(100, 20)).toBe(80);
  });

  it('calculates discount rate for positive subtotal', () => {
    expect(calculateDiscountRate(200, 50)).toBe(25);
  });
});
