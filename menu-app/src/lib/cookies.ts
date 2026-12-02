import { CookieData, CustomerInfo, CartItem, Language } from './types';

const COOKIE_NAME = 'flare_one_menu';
const COOKIE_EXPIRY_DAYS = 365;

export function getCookieData(): CookieData {
  try {
    const cookie = document.cookie
      .split('; ')
      .find(row => row.startsWith(`${COOKIE_NAME}=`));

    if (!cookie) return {};

    const value = decodeURIComponent(cookie.split('=')[1]);
    return JSON.parse(value);
  } catch {
    return {};
  }
}

export function setCookieData(data: Partial<CookieData>): void {
  const existing = getCookieData();
  const updated = { ...existing, ...data };

  const expiry = new Date();
  expiry.setDate(expiry.getDate() + COOKIE_EXPIRY_DAYS);

  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(JSON.stringify(updated))}; expires=${expiry.toUTCString()}; path=/; SameSite=Lax`;
}

export function clearCookieData(): void {
  document.cookie = `${COOKIE_NAME}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; SameSite=Lax`;
}

// Customer info helpers
export function getCustomerInfo(): CustomerInfo | undefined {
  return getCookieData().customer;
}

export function setCustomerInfo(customer: CustomerInfo): void {
  setCookieData({ customer });
}

export function clearCustomerInfo(): void {
  const data = getCookieData();
  delete data.customer;
  setCookieData(data);
}

// Cart helpers
export function getCart(): CartItem[] {
  return getCookieData().cart || [];
}

export function setCart(cart: CartItem[]): void {
  setCookieData({ cart });
}

export function addToCart(item: CartItem): CartItem[] {
  const cart = getCart();
  const existingIndex = cart.findIndex(
    c => c.item.id === item.item.id && c.notes === item.notes
  );

  if (existingIndex >= 0) {
    cart[existingIndex].quantity += item.quantity;
  } else {
    cart.push(item);
  }

  setCart(cart);
  return cart;
}

export function updateCartItem(itemId: string, quantity: number, notes?: string): CartItem[] {
  const cart = getCart();
  const index = cart.findIndex(c => c.item.id === itemId && c.notes === notes);

  if (index >= 0) {
    if (quantity <= 0) {
      cart.splice(index, 1);
    } else {
      cart[index].quantity = quantity;
    }
    setCart(cart);
  }

  return cart;
}

export function removeFromCart(itemId: string, notes?: string): CartItem[] {
  const cart = getCart().filter(c => !(c.item.id === itemId && c.notes === notes));
  setCart(cart);
  return cart;
}

export function clearCart(): void {
  setCookieData({ cart: [] });
}

export function getCartTotal(): number {
  return getCart().reduce((sum, item) => sum + item.item.price * item.quantity, 0);
}

export function getCartCount(): number {
  return getCart().reduce((sum, item) => sum + item.quantity, 0);
}

// Language helpers
export function getLanguage(): Language {
  return getCookieData().language || 'ar';
}

export function setLanguage(lang: Language): void {
  setCookieData({ language: lang });
}