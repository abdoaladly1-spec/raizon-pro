import type { User, UserRole } from '../types';
import { clearUserAuthCookie, loadUserAuthCookie } from './cookies';

// In-memory session token store (synced with persistent session cookie)
let inMemoryAuthToken: string | null = null;
let inMemoryTokenExpiresAt = 0;

export function setAuthToken(token: string | null, expiresAt?: number): void {
  inMemoryAuthToken = token && token.trim() ? token.trim() : null;
  inMemoryTokenExpiresAt = token && expiresAt ? expiresAt : 0;
}

export function getAuthToken(): string | null {
  if (inMemoryAuthToken) {
    if (inMemoryTokenExpiresAt > 0 && Date.now() >= inMemoryTokenExpiresAt) {
      inMemoryAuthToken = null;
      inMemoryTokenExpiresAt = 0;
      clearUserAuthCookie();
      return null;
    }
    return inMemoryAuthToken;
  }
  // Try restoring from persistent cookie
  const session = loadUserAuthCookie();
  if (session && session.token) {
    if (!session.expiresAt || session.expiresAt > Date.now()) {
      inMemoryAuthToken = session.token;
      inMemoryTokenExpiresAt = session.expiresAt || 0;
      return inMemoryAuthToken;
    } else {
      clearUserAuthCookie();
    }
  }
  return null;
}

export function clearAuthToken(): void {
  inMemoryAuthToken = null;
  inMemoryTokenExpiresAt = 0;
  clearUserAuthCookie();
}

export function clearLegacyClientAuthStorage(): void {
  try {
    localStorage.removeItem('raizon_mobile_user');
    localStorage.removeItem('raizon_auth_guard_state');
    sessionStorage.removeItem('raizon_auth_guard_state');
  } catch {
    // ignore storage errors
  }
}

export function isAuthorizedStaffRole(role?: string | null): role is 'admin' | 'manager' | 'developer' {
  return role === 'admin' || role === 'manager' || role === 'developer';
}

export function isCustomerRole(role?: string | null): role is 'customer' {
  return role === 'customer';
}

export function sanitizeQueryParam(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/[(),;"'\\<>{}[\]]/g, '')
    .trim();
}

export function sanitizeTelHref(phone?: string | null, fallback = '01026695879'): string {
  const raw = String(phone || '').trim();
  const hasLeadingPlus = raw.startsWith('+');
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  if (digits.length < 7) {
    return `tel:${fallback}`;
  }
  return `tel:${hasLeadingPlus ? '+' : ''}${digits}`;
}

export function isSafeHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeExternalImageUrl(rawUrl?: string | null): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (/^(data:|javascript:|vbscript:|blob:)/i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function getCustomerCode(user: Partial<User> | null | undefined): string {
  if (!user) return 'FL-10001';
  if (user.customer_code) return user.customer_code;
  if (user.customer_id) return user.customer_id;
  if (user.id && typeof user.id === 'string' && user.id.startsWith('FL-')) return user.id;

  const seed = String(user.phone || user.id || user.username || user.name || 'cust');
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  const num = (Math.abs(hash) % 90000) + 10000;
  return `FL-${num}`;
}

const WEAK_PASSWORDS = new Set([
  '123456',
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password123',
  'qwerty',
  'qwerty123',
  '00000000',
  '11111111',
  'admin',
  'admin123',
  'admin1234',
  'pass1234',
  'dev',
  'developer',
]);

export function validatePasswordPolicy(pass: string): { valid: boolean; message?: string } {
  if (!pass || pass.length < 8) {
    return { valid: false, message: 'كلمة السر لازم تكون 8 حروف أو أرقام على الأقل' };
  }
  if (pass.length > 128) {
    return { valid: false, message: 'كلمة السر طويلة زيادة عن اللزوم' };
  }
  if (WEAK_PASSWORDS.has(pass.toLowerCase())) {
    return { valid: false, message: 'كلمة السر دي سهلة ومعروفة، اختار كلمة سر أقوى' };
  }
  if (/^(.)\1+$/.test(pass)) {
    return { valid: false, message: 'مينفعش كلمة السر تكون نفس الحرف أو الرقم متكرر' };
  }
  return { valid: true };
}

export function normalizeArabicDigits(value: string): string {
  return String(value || '').replace(/[٠-٩]/g, (d) =>
    String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)),
  );
}

export function validateTripleName(raw: string): { valid: boolean; clean: string; error?: string } {
  const clean = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!clean) return { valid: false, clean: '', error: 'لازم تكتب اسمك ثلاثي بالكامل' };
  if (clean.length > 100) return { valid: false, clean: clean.slice(0, 100), error: 'الاسم طويل زيادة عن اللزوم' };
  if (/[\d٠-٩]/.test(clean)) return { valid: false, clean, error: 'الاسم مينفعش يكون فيه أرقام' };
  const parts = clean.split(' ').filter(Boolean);
  const validParts = parts.filter((part) => /^[\u0621-\u064A\u0671a-zA-Z]{2,}$/.test(part));
  if (parts.length !== validParts.length) {
    return { valid: false, clean, error: 'كل جزء في الاسم لازم يكون حروف فقط وحرفين على الأقل' };
  }
  if (validParts.length < 3) {
    return { valid: false, clean, error: 'الاسم لازم يكون ثلاثي بالكامل (3 أسماء على الأقل)' };
  }
  return { valid: true, clean };
}

export function validateEgyptPhone(raw: string): { valid: boolean; clean: string; error?: string } {
  const clean = normalizeArabicDigits(raw).replace(/[^0-9]/g, '');
  if (!/^01[0-9]{9}$/.test(clean)) {
    return { valid: false, clean, error: 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01' };
  }
  return { valid: true, clean };
}
