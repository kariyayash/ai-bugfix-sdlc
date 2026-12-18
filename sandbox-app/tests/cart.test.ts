import { describe, expect, it } from 'vitest';
import { addItemToCart, getCartTotal } from '../src/cart';

describe('cart module', () => {
  it('adds a new item and computes total', () => {
    const cart = addItemToCart([], { sku: 'BOOK-1', price: 25, quantity: 2 });
    expect(getCartTotal(cart)).toBe(50);
  });
});
