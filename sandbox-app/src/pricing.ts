export function calculateDiscountedTotal(subtotal: number, discountPercent: number): number {
  if (subtotal < 0) {
    throw new Error('Subtotal cannot be negative');
  }
  // BUG: Does not validate discountPercent > 100 or < 0, and can return negative totals
  const discountAmount = (subtotal * discountPercent) / 100;
  return Number((subtotal - discountAmount).toFixed(2));
}

export function calculateDiscountRate(subtotal: number, discountAmount: number): number {
  // BUG: Division by zero returns Infinity or NaN when subtotal === 0
  return Number(((discountAmount / subtotal) * 100).toFixed(2));
}
