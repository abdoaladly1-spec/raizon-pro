import type { User } from '../types';

const COOKIE_NAME_KEY = 'flare_booking_customer_name';
const COOKIE_PHONE_KEY = 'flare_booking_customer_phone';
const FALLBACK_STORAGE_KEY = 'flare_booking_customer_cookie_mirror';
const USER_SESSION_COOKIE_KEY = 'flare_user_session';
const SESSION_TOKEN_COOKIE_KEY = 'flare_session_token';
const SESSION_STORAGE_FALLBACK_KEY = 'flare_user_session_mirror';
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;
const THIRTY_DAYS_SECONDS = 60 * 60 * 24 * 30;

export interface StoredUserSession {
  user: User;
  token: string;
  expiresAt: number;
}

function readRawCookie(key: string): string {
  if (typeof document === 'undefined') return '';
  try {
    const pairs = document.cookie ? document.cookie.split(';') : [];
    for (const pair of pairs) {
      const eqIdx = pair.indexOf('=');
      if (eqIdx === -1) continue;
      const k = pair.slice(0, eqIdx).trim();
      if (k === key) {
        return decodeURIComponent(pair.slice(eqIdx + 1).trim());
      }
    }
  } catch {
    // ignore malformed cookie
  }
  return '';
}

function writeRawCookie(key: string, value: string, maxAgeSeconds: number): void {
  if (typeof document === 'undefined') return;
  try {
    const encoded = encodeURIComponent(value);
    const secureFlag =
      typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${key}=${encoded}; max-age=${maxAgeSeconds}; path=/; SameSite=Lax${secureFlag}`;
  } catch {
    // ignore restricted cookie environments
  }
}

export function loadBookingCustomerCookie(): { name: string; phone: string } {
  const cookieName = readRawCookie(COOKIE_NAME_KEY).trim();
  const cookiePhone = readRawCookie(COOKIE_PHONE_KEY).trim();
  if (cookieName || cookiePhone) {
    return { name: cookieName, phone: cookiePhone };
  }

  try {
    const mirrorRaw = localStorage.getItem(FALLBACK_STORAGE_KEY);
    if (mirrorRaw) {
      const parsed = JSON.parse(mirrorRaw) as { name?: string; phone?: string };
      return {
        name: String(parsed?.name || '').trim(),
        phone: String(parsed?.phone || '').trim(),
      };
    }
  } catch {
    // ignore storage errors
  }

  return { name: '', phone: '' };
}

export function saveBookingCustomerCookie(name: string, phone: string): void {
  const cleanName = name.trim();
  const cleanPhone = phone.trim();
  if (!cleanName && !cleanPhone) return;

  writeRawCookie(COOKIE_NAME_KEY, cleanName, ONE_YEAR_SECONDS);
  writeRawCookie(COOKIE_PHONE_KEY, cleanPhone, ONE_YEAR_SECONDS);

  try {
    localStorage.setItem(
      FALLBACK_STORAGE_KEY,
      JSON.stringify({ name: cleanName, phone: cleanPhone }),
    );
  } catch {
    // ignore storage errors
  }
}

export function clearBookingCustomerCookie(): void {
  writeRawCookie(COOKIE_NAME_KEY, '', 0);
  writeRawCookie(COOKIE_PHONE_KEY, '', 0);
  try {
    localStorage.removeItem(FALLBACK_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function saveUserAuthCookie(user: User, token: string, expiresAt: number): void {
  if (!user || !token) return;
  const now = Date.now();
  const maxAgeSeconds = expiresAt && expiresAt > now
    ? Math.max(60, Math.floor((expiresAt - now) / 1000))
    : THIRTY_DAYS_SECONDS;

  const sessionObj: StoredUserSession = {
    user,
    token,
    expiresAt: expiresAt || (now + maxAgeSeconds * 1000)
  };
  const serialized = JSON.stringify(sessionObj);

  writeRawCookie(USER_SESSION_COOKIE_KEY, serialized, maxAgeSeconds);
  writeRawCookie(SESSION_TOKEN_COOKIE_KEY, token, maxAgeSeconds);

  try {
    localStorage.setItem(SESSION_STORAGE_FALLBACK_KEY, serialized);
  } catch {
    // ignore storage errors
  }
}

export function loadUserAuthCookie(): StoredUserSession | null {
  const cookieVal = readRawCookie(USER_SESSION_COOKIE_KEY);
  if (cookieVal) {
    try {
      const parsed = JSON.parse(cookieVal) as StoredUserSession;
      if (parsed && parsed.user && parsed.token) {
        if (!parsed.expiresAt || parsed.expiresAt > Date.now()) {
          return parsed;
        }
      }
    } catch {
      // malformed cookie
    }
  }

  // Fallback to localStorage mirror in case cookies are blocked
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_FALLBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredUserSession;
      if (parsed && parsed.user && parsed.token) {
        if (!parsed.expiresAt || parsed.expiresAt > Date.now()) {
          return parsed;
        }
      }
    }
  } catch {
    // ignore
  }

  return null;
}

export function clearUserAuthCookie(): void {
  writeRawCookie(USER_SESSION_COOKIE_KEY, '', 0);
  writeRawCookie(SESSION_TOKEN_COOKIE_KEY, '', 0);
  try {
    localStorage.removeItem(SESSION_STORAGE_FALLBACK_KEY);
  } catch {
    // ignore
  }
}
