import { describe, expect, it } from 'vitest';
import { applyCoupon } from '../src/coupon';

describe('coupon module', () => {
  it('applies an active coupon', () => {
    const total = applyCoupon(
      100,
      { code: 'SAVE10', discountPercent: 10, expiresAt: '2099-12-31T23:59:59Z' },
      new Date('2026-01-01T00:00:00Z')
    );
    expect(total).toBe(90);
  });
});
