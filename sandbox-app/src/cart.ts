export interface CartItem {
  sku: string;
  price: number;
  quantity: number;
}

export function addItemToCart(items: CartItem[], newItem: CartItem): CartItem[] {
  // BUG: Allows negative or zero quantity, which corrupts cart totals
  const existing = items.find((item) => item.sku === newItem.sku);
  if (existing) {
    return items.map((item) =>
      item.sku === newItem.sku
        ? { ...item, quantity: item.quantity + newItem.quantity }
        : item
    );
  }
  return [...items, newItem];
}

export function getCartTotal(items: CartItem[]): number {
  return Number(
    items.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2)
  );
}
