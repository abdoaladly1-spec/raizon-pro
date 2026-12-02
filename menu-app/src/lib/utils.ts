import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatPrice(price: number, currencySymbol: string = 'ج.م'): string {
  return `${price.toLocaleString('ar-EG')} ${currencySymbol}`;
}

export function formatPriceEn(price: number, currencySymbol: string = 'EGP'): string {
  return `${currencySymbol} ${price.toLocaleString('en-US')}`;
}

export function generateOrderId(): string {
  const now = new Date();
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `FO-${datePart}-${randomPart}`;
}

export function validatePhone(phone: string): boolean {
  const egyptPhoneRegex = /^(?:\+20|0)?1[0-25]\d{8}$/;
  return egyptPhoneRegex.test(phone.replace(/\s/g, ''));
}

export function formatPhone(phone: string): string {
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('20')) {
    return `+${cleaned}`;
  }
  if (cleaned.startsWith('0')) {
    return `+2${cleaned}`;
  }
  return `+20${cleaned}`;
}

export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout | null = null;

  return (...args: Parameters<T>) => {
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map(part => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export function calculateOrderTotal(
  items: { price: number; quantity: number }[],
  taxRate: number = 0.14,
  deliveryFee: number = 0,
  freeDeliveryThreshold: number = 0
): { subtotal: number; tax: number; delivery: number; total: number } {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const tax = subtotal * taxRate;
  const delivery = subtotal >= freeDeliveryThreshold && freeDeliveryThreshold > 0 ? 0 : deliveryFee;
  const total = subtotal + tax + delivery;

  return { subtotal, tax, delivery, total };
}

export function getCartCount(cart: { quantity: number }[]): number {
  return cart.reduce((sum, item) => sum + item.quantity, 0);
}