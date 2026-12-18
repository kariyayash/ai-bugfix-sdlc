export interface Coupon {
  code: string;
  discountPercent: number;
  expiresAt: string; // ISO date string
}

export function applyCoupon(subtotal: number, coupon: Coupon, now: Date = new Date()): number {
  // BUG: Ignores coupon.expiresAt expiration check
  if (!coupon.code.trim()) {
    throw new Error('Invalid coupon code');
  }
  const discount = (subtotal * coupon.discountPercent) / 100;
  return Number(Math.max(0, subtotal - discount).toFixed(2));
}
