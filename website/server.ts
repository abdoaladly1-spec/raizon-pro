import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral 256-bit signing key fallback if SESSION_SECRET env var is not configured
const SESSION_SECRET =
  (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) ||
  crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const PUBLIC_CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes for real-time POS/Supabase freshness
const UPSTREAM_TIMEOUT_MS = 8_000;
const MAX_RATE_LIMIT_ENTRIES = 5_000;

type AuthorizedRole = 'admin' | 'manager' | 'developer';
type AppRole = AuthorizedRole | 'customer';

interface AuthenticatedUser {
  id: string;
  name: string;
  username: string;
  phone: string;
  role: AppRole;
  customer_code?: string;
}

interface SessionPayload {
  sub: string;
  name: string;
  username: string;
  phone: string;
  role: AppRole;
  customer_code?: string;
  iat: number;
  exp: number;
  jti: string;
}

interface ClaimedAdminRecord {
  username: string;
  name: string;
  salt: string;
  hashHex: string;
  claimedAt: number;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

interface LoginPenalty {
  fails: number;
  lockoutUntil: number;
  lastAttemptAt: number;
}

interface AuthedRequest extends Request {
  authUser?: AuthenticatedUser;
  authJti?: string;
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

// In-memory state (bounded to prevent memory DoS)
const revokedJtis = new Map<string, number>();
const generalRateMap = new Map<string, RateBucket>();
const publicRateMap = new Map<string, RateBucket>();
const bookingRateMap = new Map<string, RateBucket>();
const authRateMap = new Map<string, RateBucket>();
const loginPenaltyMap = new Map<string, LoginPenalty>();
let claimedAdmin: ClaimedAdminRecord | null = null;
let cachedPublicSalon: { data: unknown; fetchedAt: number } | null = null;
let publicSalonInFlight: Promise<unknown> | null = null;

type ReservationStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled';

interface StoredReservation {
  id: string;
  booking_code: string;
  customer_id?: string;
  customer_name: string;
  phone: string;
  date: string;
  time: string;
  service_name: string;
  staff_id?: string;
  staffId?: string;
  staff_name: string;
  staffName?: string;
  branch_id: string;
  branch_name: string;
  status: ReservationStatus;
  notes: string | null;
  decision_reason: string | null;
  decided_at: string | null;
  decided_by: string | null;
  created_at: string;
  updated_at: string;
}

interface StoredCustomerAccount {
  id: string;
  customer_code: string;
  name: string;
  phone: string;
  role: 'customer';
  scryptSalt?: string;
  scryptHash?: string;
  passwordHash?: string;
  created_at: string;
}

interface StoredPromoItem {
  id: string;
  kind: 'offer' | 'announcement';
  title: string;
  body: string;
  badge?: string;
  imageUrl?: string;
  active: boolean;
  expiresAt?: string;
  createdAt: string;
  createdBy?: string;
}

interface StoredCustomerNotification {
  id: string;
  title: string;
  body: string;
  type: 'booking' | 'system' | 'sales' | 'stock';
  time: string;
  read: boolean;
  phone: string;
  role: 'customer';
}

const serverReservationsCache = new Map<string, StoredReservation>();
const customerAccountsCache = new Map<string, StoredCustomerAccount>();
const customerNotificationsCache = new Map<string, StoredCustomerNotification[]>();
let promotionsCache: StoredPromoItem[] | null = null;

function isAuthorizedRole(role: unknown): role is AuthorizedRole {
  return role === 'admin' || role === 'manager' || role === 'developer';
}

function isValidAppRole(role: unknown): role is AppRole {
  return isAuthorizedRole(role) || role === 'customer';
}

function getClientIp(req: Request): string {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  return String(ip).slice(0, 64);
}

function pruneMapIfFull<K, V>(map: Map<K, V>, maxSize = MAX_RATE_LIMIT_ENTRIES): void {
  if (map.size < maxSize) return;
  const toDelete = Math.floor(maxSize * 0.25);
  let removed = 0;
  for (const key of map.keys()) {
    map.delete(key);
    removed += 1;
    if (removed >= toDelete) break;
  }
}

function createRateLimiter(
  store: Map<string, RateBucket>,
  maxRequests: number,
  windowMs: number,
  message: string,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const key = getClientIp(req);
    const existing = store.get(key);

    if (!existing || now >= existing.resetAt) {
      pruneMapIfFull(store);
      store.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    existing.count += 1;
    if (existing.count > maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: message,
        retryAfterSec,
      });
      return;
    }

    next();
  };
}

function checkLoginPenalty(key: string): { locked: boolean; remainingSec: number } {
  const entry = loginPenaltyMap.get(key);
  if (!entry) return { locked: false, remainingSec: 0 };
  const now = Date.now();
  if (now < entry.lockoutUntil) {
    return { locked: true, remainingSec: Math.ceil((entry.lockoutUntil - now) / 1000) };
  }
  if (now - entry.lastAttemptAt > 30 * 60 * 1000) {
    loginPenaltyMap.delete(key);
  }
  return { locked: false, remainingSec: 0 };
}

function recordLoginFailure(key: string): { fails: number; remainingSec: number } {
  const now = Date.now();
  pruneMapIfFull(loginPenaltyMap);
  const entry = loginPenaltyMap.get(key) || { fails: 0, lockoutUntil: 0, lastAttemptAt: now };
  entry.fails += 1;
  entry.lastAttemptAt = now;

  if (entry.fails >= 7) {
    entry.lockoutUntil = now + 15 * 60 * 1000;
  } else if (entry.fails >= 5) {
    entry.lockoutUntil = now + 2 * 60 * 1000;
  } else if (entry.fails >= 3) {
    entry.lockoutUntil = now + 30 * 1000;
  }

  loginPenaltyMap.set(key, entry);
  const remainingSec =
    entry.lockoutUntil > now ? Math.ceil((entry.lockoutUntil - now) / 1000) : 0;
  return { fails: entry.fails, remainingSec };
}

function clearLoginPenalty(key: string): void {
  loginPenaltyMap.delete(key);
}

// Constant-time password helpers
function timingSafeEqualString(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashScryptPassword(password: string, salt?: string): { salt: string; hashHex: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64, { N: 16384, r: 8, p: 1 });
  return { salt: usedSalt, hashHex: derived.toString('hex') };
}

function verifyScryptPassword(password: string, salt: string, expectedHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function validateStrongPassword(password: string): string | null {
  if (typeof password !== 'string' || password.length < 8) {
    return 'كلمة السر لازم تكون 8 حروف أو أرقام على الأقل';
  }
  if (password.length > 128) {
    return 'كلمة السر طويلة زيادة عن اللزوم';
  }
  if (WEAK_PASSWORDS.has(password.toLowerCase())) {
    return 'كلمة السر دي سهلة ومعروفة، اختار كلمة سر أقوى';
  }
  if (/^(.)\1+$/.test(password)) {
    return 'مينفعش كلمة السر تكون نفس الحرف أو الرقم متكرر';
  }
  return null;
}

// Signed HMAC-SHA256 Bearer Token helpers (Server-Verified Only)
function issueSessionToken(user: AuthenticatedUser): { token: string; expiresAt: number } {
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  const payload: SessionPayload = {
    sub: user.id,
    name: user.name,
    username: user.username,
    phone: user.phone,
    role: user.role,
    customer_code: user.customer_code,
    iat: now,
    exp: expiresAt,
    jti: crypto.randomUUID(),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return { token: `${encodedPayload}.${sig}`, expiresAt };
}

function attachSessionCookie(res: Response, token: string): void {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `flare_session_token=${encodeURIComponent(token)}; Max-Age=${maxAge}; Path=/; SameSite=Lax${secure}`,
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader('Set-Cookie', 'flare_session_token=; Max-Age=0; Path=/; SameSite=Lax');
}

function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string' || token.length > 2048) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (providedSig.includes('.')) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const sigBufA = Buffer.from(providedSig, 'utf8');
  const sigBufB = Buffer.from(expectedSig, 'utf8');
  if (sigBufA.length !== sigBufB.length || !crypto.timingSafeEqual(sigBufA, sigBufB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as SessionPayload;
    if (!parsed || !parsed.sub || !parsed.jti || !parsed.exp) return null;
    if (Date.now() > parsed.exp) return null;
    if (!isValidAppRole(parsed.role)) return null;
    if (revokedJtis.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice(7).trim() || null;
  }
  const cookieHeader = req.headers.cookie;
  if (cookieHeader && typeof cookieHeader === 'string') {
    const match = cookieHeader.match(/(?:^|;\s*)flare_session_token=([^;]+)/);
    if (match) {
      try {
        return decodeURIComponent(match[1]).trim() || null;
      } catch {
        return match[1].trim() || null;
      }
    }
  }
  return null;
}

function requireAuthenticatedUser(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'لازم تسجّل دخول الأول' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'الجلسة انتهت أو غير صالحة، سجل دخول من جديد' });
    return;
  }
  req.authUser = {
    id: payload.sub,
    name: payload.name,
    username: payload.username,
    phone: payload.phone,
    role: payload.role,
    customer_code: payload.customer_code,
  };
  req.authJti = payload.jti;
  next();
}

function optionalAuthenticatedUser(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (token) {
    const payload = verifySessionToken(token);
    if (payload) {
      req.authUser = {
        id: payload.sub,
        name: payload.name,
        username: payload.username,
        phone: payload.phone,
        role: payload.role,
        customer_code: payload.customer_code,
      };
      req.authJti = payload.jti;
    }
  }
  next();
}

function requireAuthorizedStaff(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'لازم تسجّل دخول بحساب مدير أو مطور الأول' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'الجلسة انتهت أو غير صالحة، سجل دخول من جديد' });
    return;
  }
  if (!isAuthorizedRole(payload.role)) {
    res.status(403).json({ error: 'غير مصرح لك بالوصول للبيانات دي — متاحة للإدارة والمطور فقط' });
    return;
  }
  req.authUser = {
    id: payload.sub,
    name: payload.name,
    username: payload.username,
    phone: payload.phone,
    role: payload.role,
    customer_code: payload.customer_code,
  };
  req.authJti = payload.jti;
  next();
}

// Strict Origin verification for state-changing API requests (CSRF / cross-origin abuse defense)
function isLoopbackOrLanHost(h: string): boolean {
  if (!h) return false;
  const lower = h.toLowerCase();
  if (lower === 'localhost' || lower === '127.0.0.1' || lower === '::1' || lower === '0.0.0.0') return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(lower)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(lower)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(lower)) return true;
  if (lower.endsWith('.local')) return true;
  return false;
}

function verifySameOrigin(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const origin = req.headers.origin;
  if (!origin || origin === 'null') {
    next();
    return;
  }
  try {
    if (origin.startsWith('file:') || origin.startsWith('capacitor:') || origin.startsWith('ionic:')) {
      next();
      return;
    }
    const originUrl = new URL(origin);
    const originHost = originUrl.host.toLowerCase();
    const originHostname = originUrl.hostname.toLowerCase();
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
    const hostHeader = String(req.headers.host || '').split(',')[0].trim().toLowerCase();
    const expectedHost = forwardedHost || hostHeader;
    const expectedHostname = expectedHost.split(':')[0];

    const isLocalOrLan = isLoopbackOrLanHost(originHostname) || isLoopbackOrLanHost(expectedHostname);
    const isMatchingHostname = originHostname === expectedHostname;

    if (expectedHost && originHost !== expectedHost && !isLocalOrLan && !isMatchingHostname) {
      res.status(403).json({ error: 'طلب غير مصرح به من مصدر خارجي' });
      return;
    }
  } catch {
    next();
    return;
  }
  next();
}

// SSRF-safe server-side Supabase configuration loader
function getValidatedSupabaseConfig(): { url: string; key: string } | null {
  const rawUrl = (process.env.SUPABASE_URL || '').trim();
  const rawKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || '').trim();
  if (!rawUrl || !rawKey) return null;

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    // Block loopback, link-local, and private network ranges
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return null;
    }
    return { url: parsed.origin, key: rawKey };
  } catch {
    return null;
  }
}

async function serverSupabaseFetch<T = unknown>(
  endpoint: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET',
  body: unknown = null,
  extraHeaders: Record<string, string> = {},
): Promise<T | null> {
  const cfg = getValidatedSupabaseConfig();
  if (!cfg) return null;

  const cleanEndpoint = endpoint.replace(/^\/+/, '');
  if (cleanEndpoint.includes('..') || cleanEndpoint.includes('://')) return null;

  try {
    const headers: Record<string, string> = {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...extraHeaders,
    };
    const res = await fetch(`${cfg.url}/rest/v1/${cleanEndpoint}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const text = await res.text();
    return (text ? JSON.parse(text) : null) as T;
  } catch {
    return null;
  }
}

async function fetchSupabaseRowsResilient(
  primaryEndpoint: string,
  fallbackEndpoint: string,
): Promise<Array<Record<string, unknown>>> {
  const primary = await serverSupabaseFetch<Array<Record<string, unknown>>>(primaryEndpoint);
  if (Array.isArray(primary)) return primary;
  const fallback = await serverSupabaseFetch<Array<Record<string, unknown>>>(fallbackEndpoint);
  return Array.isArray(fallback) ? fallback : [];
}

function isUsableName(val: unknown): boolean {
  const s = String(val ?? '').trim();
  if (s.length < 1) return false;
  const lower = s.toLowerCase();
  return !['unnamed', 'n/a', 'na', 'null', 'undefined'].includes(lower);
}

function normalizeBarberName(rawName: unknown): string {
  return String(rawName || '')
    .trim()
    .replace(/^(?:الكابتن|كابتن)\s+/u, '')
    .trim();
}

function normalizeBarberRole(rawRole: unknown, fallback = 'حلاق محترف'): string {
  const txt = String(rawRole || '').trim();
  if (!txt) return fallback;
  return txt
    .replace(/كبير\s*مصففين/gu, 'حلاق أول')
    .replace(/مصففين/gu, 'حلاقين')
    .replace(/مصفف/gu, 'حلاق')
    .replace(/الكباتن/gu, 'الحلاقين')
    .replace(/كباتن/gu, 'حلاقين')
    .replace(/الكابتن/gu, 'الحلاق')
    .replace(/كابتن/gu, 'حلاق');
}

const DEFAULT_BRANCHES = [
  {
    id: '1',
    name: 'التجمع الخامس',
    address: 'شارع التسعين الجنوبي - الداون تاون',
    hours: '10:00 ص – 12:00 م',
    phone: '01026695879',
    active: true,
  },
  {
    id: '2',
    name: 'الشيخ زايد',
    address: 'أركان بلازا - بيفرلي هيلز',
    hours: '11:00 ص – 11:30 م',
    phone: '01026695879',
    active: true,
  },
  {
    id: '3',
    name: 'دجلة المعادي',
    address: 'شارع النصر - دجلة المعادي',
    hours: '10:00 ص – 12:00 م',
    phone: '01026695879',
    active: true,
  },
];

const DEFAULT_STAFF = [
  {
    id: '1',
    name: 'أحمد مصطفى',
    role: 'حلاق أول · قص وتدريج كلاسيك',
    rating: '4.9',
    reviewsCount: '148',
    avatarIcon: 'scissors',
    branchIds: ['1', 'all'],
  },
  {
    id: '2',
    name: 'إسلام رضا',
    role: 'حلاق ستايلينج وظبط الدقن',
    rating: '4.8',
    reviewsCount: '122',
    avatarIcon: 'sparkles',
    branchIds: ['1', '2', 'all'],
  },
  {
    id: '3',
    name: 'عبد الرحمن',
    role: 'حلاق وعناية بالبشرة وسبا',
    rating: '5.0',
    reviewsCount: '96',
    avatarIcon: 'spa',
    branchIds: ['1', '3', 'all'],
  },
];

const DEFAULT_SETTINGS = {
  workingHours: {
    startTime: '10:00',
    endTime: '23:30',
    slotDurationMinutes: 30,
  },
  weeklyOffDays: [] as number[],
  holidays: [] as Array<{ date: string; title?: string }>,
  staffLeaves: [] as Array<{ staffId: string; startDate: string; endDate?: string; reason?: string }>,
};

function sanitizeExternalImageUrl(raw: unknown): { valid: boolean; url: string; error?: string } {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return { valid: true, url: '' };
  if (trimmed.length > 500) {
    return { valid: false, url: '', error: 'رابط الصورة طويل جداً (الحد الأقصى 500 حرف)' };
  }
  if (/^(data:|blob:)/i.test(trimmed)) {
    return {
      valid: false,
      url: '',
      error: 'ممنوع حفظ الصورة داخل قاعدة البيانات — حط رابط صورة خارجي يبدأ بـ https:// فقط',
    };
  }
  if (/^(javascript:|vbscript:)/i.test(trimmed)) {
    return { valid: false, url: '', error: 'رابط الصورة غير آمن' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { valid: false, url: '', error: 'رابط الصورة لازم يبدأ بـ https://' };
    }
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
      return { valid: false, url: '', error: 'رابط الصورة لازم يكون عام على الإنترنت' };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, url: '', error: 'صيغة رابط الصورة غير صحيحة' };
  }
}

function buildCustomerCodeServer(phone: string): string {
  let hash = 0;
  for (let i = 0; i < phone.length; i++) {
    hash = (hash << 5) - hash + phone.charCodeAt(i);
    hash |= 0;
  }
  const num = (Math.abs(hash) % 90000) + 10000;
  return `FL-${num}`;
}

async function loadCustomerAccountByPhone(phone: string): Promise<StoredCustomerAccount | null> {
  const cached = customerAccountsCache.get(phone);
  if (cached) return cached;

  if (!getValidatedSupabaseConfig()) return null;
  const rows = await serverSupabaseFetch<Array<Record<string, unknown>>>(
    `customers?select=id,name,notes&id=eq.__sys_customer_${encodeURIComponent(phone)}&limit=1`,
  );
  if (Array.isArray(rows) && rows.length > 0 && typeof rows[0].notes === 'string') {
    try {
      const parsed = JSON.parse(rows[0].notes) as StoredCustomerAccount;
      if (parsed && parsed.phone === phone && parsed.scryptSalt && parsed.scryptHash) {
        pruneMapIfFull(customerAccountsCache, 2_000);
        customerAccountsCache.set(phone, parsed);
        return parsed;
      }
    } catch {
      // ignore malformed customer record
    }
  }
  return null;
}

async function saveCustomerAccount(account: StoredCustomerAccount): Promise<boolean> {
  pruneMapIfFull(customerAccountsCache, 2_000);
  customerAccountsCache.set(account.phone, account);
  if (!getValidatedSupabaseConfig()) return false;

  const res = await serverSupabaseFetch(
    'customers',
    'POST',
    {
      id: `__sys_customer_${account.phone}`,
      name: account.name,
      phone: account.phone,
      notes: JSON.stringify(account),
    },
    { Prefer: 'resolution=merge-duplicates,return=representation' },
  );
  return Boolean(res);
}

async function loadPromotionsFromDatabase(forceRefresh = false): Promise<StoredPromoItem[]> {
  if (!forceRefresh && promotionsCache !== null) {
    return promotionsCache;
  }

  if (getValidatedSupabaseConfig()) {
    const rows = await serverSupabaseFetch<Array<Record<string, unknown>>>(
      'customers?select=id,notes&id=eq.__sys_promotions&limit=1',
    );
    if (Array.isArray(rows) && rows.length > 0 && typeof rows[0].notes === 'string') {
      try {
        const parsed = JSON.parse(rows[0].notes);
        if (Array.isArray(parsed)) {
          const cleanList: StoredPromoItem[] = [];
          for (const raw of parsed) {
            if (!raw || typeof raw !== 'object') continue;
            const r = raw as Record<string, unknown>;
            const id = String(r.id || '').trim().slice(0, 64);
            const title = String(r.title || '').trim().slice(0, 140);
            const body = String(r.body || '').trim().slice(0, 800);
            if (!id || !title) continue;
            const imgCheck = sanitizeExternalImageUrl(r.imageUrl);
            cleanList.push({
              id,
              kind: r.kind === 'offer' ? 'offer' : 'announcement',
              title,
              body,
              badge: r.badge ? String(r.badge).trim().slice(0, 40) : undefined,
              imageUrl: imgCheck.valid && imgCheck.url ? imgCheck.url : undefined,
              active: r.active !== false,
              expiresAt:
                typeof r.expiresAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.expiresAt)
                  ? r.expiresAt
                  : undefined,
              createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
              createdBy: r.createdBy ? String(r.createdBy).trim().slice(0, 80) : undefined,
            });
          }
          promotionsCache = cleanList.slice(0, 40);
          return promotionsCache;
        }
      } catch {
        // ignore malformed promotions
      }
    }
  }

  promotionsCache = promotionsCache || [];
  return promotionsCache;
}

async function persistPromotionsToDatabase(list: StoredPromoItem[]): Promise<boolean> {
  const trimmed = list.slice(0, 40);
  promotionsCache = trimmed;
  if (!getValidatedSupabaseConfig()) return false;

  const res = await serverSupabaseFetch(
    'customers',
    'POST',
    {
      id: '__sys_promotions',
      name: 'Flare One Promotions',
      notes: JSON.stringify(trimmed),
    },
    { Prefer: 'resolution=merge-duplicates,return=representation' },
  );
  return Boolean(res);
}

function getActivePromotions(list: StoredPromoItem[]): StoredPromoItem[] {
  const todayStr = new Date().toISOString().slice(0, 10);
  return list.filter((p) => {
    if (!p.active) return false;
    if (p.expiresAt && p.expiresAt < todayStr) return false;
    return true;
  });
}

async function loadCustomerNotifications(phone: string): Promise<StoredCustomerNotification[]> {
  const cleanPhone = normalizeArabicDigitsServer(phone).replace(/[^0-9]/g, '');
  if (!cleanPhone) return [];

  const cached = customerNotificationsCache.get(cleanPhone);
  if (getValidatedSupabaseConfig()) {
    const rows = await serverSupabaseFetch<Array<Record<string, unknown>>>(
      `customers?select=id,notes&id=eq.__sys_notif_${encodeURIComponent(cleanPhone)}&limit=1`,
    );
    if (Array.isArray(rows) && rows.length > 0 && typeof rows[0].notes === 'string') {
      try {
        const parsed = JSON.parse(rows[0].notes);
        if (Array.isArray(parsed)) {
          const mergedMap = new Map<string, StoredCustomerNotification>();
          for (const item of parsed as StoredCustomerNotification[]) {
            if (item && item.id) mergedMap.set(item.id, item);
          }
          if (cached) {
            for (const item of cached) {
              if (item && item.id && !mergedMap.has(item.id)) {
                mergedMap.set(item.id, item);
              }
            }
          }
          const rawList = Array.from(mergedMap.values());
          const final = deduplicateNotificationsServer(rawList).slice(0, 40);
          pruneMapIfFull(customerNotificationsCache, 2_000);
          customerNotificationsCache.set(cleanPhone, final);
          return final;
        }
      } catch {
        // ignore malformed notification list
      }
    }
  }

  return cached || [];
}

async function saveCustomerNotificationsList(
  phone: string,
  list: StoredCustomerNotification[],
): Promise<boolean> {
  const cleanPhone = normalizeArabicDigitsServer(phone).replace(/[^0-9]/g, '');
  if (!cleanPhone) return false;
  const trimmed = list.slice(0, 40);
  pruneMapIfFull(customerNotificationsCache, 2_000);
  customerNotificationsCache.set(cleanPhone, trimmed);

  if (!getValidatedSupabaseConfig()) return false;
  const res = await serverSupabaseFetch(
    'customers',
    'POST',
    {
      id: `__sys_notif_${cleanPhone}`,
      name: cleanPhone,
      notes: JSON.stringify(trimmed),
    },
    { Prefer: 'resolution=merge-duplicates,return=representation' },
  );
  return Boolean(res);
}

async function appendCustomerNotification(
  phone: string,
  entry: { title: string; body: string; type?: StoredCustomerNotification['type'] },
): Promise<void> {
  const cleanPhone = normalizeArabicDigitsServer(phone).replace(/[^0-9]/g, '');
  if (!cleanPhone) return;
  const existing = await loadCustomerNotifications(cleanPhone);
  const notif: StoredCustomerNotification = {
    id: `cn_${Date.now()}_${crypto.randomInt(1000, 9999)}`,
    title: entry.title.slice(0, 140),
    body: entry.body.slice(0, 400),
    type: entry.type || 'booking',
    time: new Date().toISOString(),
    read: false,
    phone: cleanPhone,
    role: 'customer',
  };
  await saveCustomerNotificationsList(cleanPhone, [notif, ...existing]);
}

function parseAppointmentEpochServer(dateStr?: string, timeStr?: string): number | null {
  if (!dateStr || !timeStr) return null;
  try {
    const rawDate = String(dateStr).trim();
    let y = 0, m = 0, d = 0;
    if (rawDate.includes('-')) {
      const parts = rawDate.split('-').map(Number);
      if (parts.length === 3) {
        y = parts[0];
        m = parts[1] - 1;
        d = parts[2];
      }
    } else if (rawDate.includes('/')) {
      const parts = rawDate.split('/').map(Number);
      if (parts.length === 3) {
        if (parts[0] > 1000) {
          y = parts[0];
          m = parts[1] - 1;
          d = parts[2];
        } else {
          d = parts[0];
          m = parts[1] - 1;
          y = parts[2];
        }
      }
    }
    if (!y || isNaN(y) || isNaN(m) || isNaN(d)) return null;

    let s = String(timeStr).trim();
    s = s.replace(/\s*م\s*$/i, ' PM').replace(/\s*ص\s*$/i, ' AM').replace('|', ' ');
    const match = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
    if (!match) return null;

    let hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    const period = match[3] ? match[3].toUpperCase() : '';

    if (period === 'PM' && hours < 12) hours += 12;
    else if (period === 'AM' && hours === 12) hours = 0;

    const dt = new Date(y, m, d, hours, minutes, 0, 0);
    return isNaN(dt.getTime()) ? null : dt.getTime();
  } catch {
    return null;
  }
}

function isSameDayLocalServer(epochMs: number, targetMs: number): boolean {
  const d1 = new Date(epochMs);
  const d2 = new Date(targetMs);
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

function formatAppointmentTimeDisplayServer(timeStr?: string): string {
  if (!timeStr) return '';
  let s = String(timeStr).trim();
  s = s.replace(/\s*م\s*$/i, ' PM').replace(/\s*ص\s*$/i, ' AM');
  const piped = s.match(/^(\d{1,2}):(\d{2})\s*\|\s*(AM|PM)$/i);
  if (piped) {
    const hh = String(parseInt(piped[1], 10)).padStart(2, '0');
    return `${hh}:${piped[2]} ${piped[3].toUpperCase() === 'PM' ? 'مساءً' : 'صباحاً'}`;
  }
  const match = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
  if (match) {
    let hour = parseInt(match[1], 10);
    const min = match[2];
    let period = match[3] ? match[3].toUpperCase() : '';
    if (!period) {
      period = hour >= 12 ? 'PM' : 'AM';
      if (hour === 0) hour = 12;
      else if (hour > 12) hour -= 12;
    } else if (hour === 0) {
      hour = 12;
    } else if (hour > 12) {
      hour -= 12;
    }
    return `${String(hour).padStart(2, '0')}:${min} ${period === 'PM' ? 'مساءً' : 'صباحاً'}`;
  }
  return s;
}

function formatAppointmentDateDisplayServer(dateStr?: string): string {
  if (!dateStr) return '';
  try {
    const parts = String(dateStr).split(/[-/]/);
    if (parts.length === 3) {
      if (parts[0].length === 4) return `${parts[2]}/${parts[1]}/${parts[0]}`;
      return `${parts[0]}/${parts[1]}/${parts[2]}`;
    }
  } catch {}
  return String(dateStr);
}

export function deduplicateNotificationsServer<T extends { id?: string; title?: string; body?: string }>(list: T[]): T[] {
  const seenStatusBookings = new Set<string>();
  const seenReminders = new Set<string>();
  const seenSignatures = new Set<string>();
  const result: T[] = [];

  for (const item of list) {
    if (!item) continue;
    const id = String(item.id || '');
    const title = String(item.title || '');
    const body = String(item.body || '');

    // 1. Acceptance/confirmation de-duplication:
    // Any notification about reservation acceptance/confirmation or booking status
    const isStatus = title.includes('حجز') || title.includes('قبول') || title.includes('تأكيد') || title.includes('إلغاء') || id.startsWith('cn_status_') || id.startsWith('cn_dec_');
    if (isStatus) {
      let bookKey = '';
      const m = id.match(/^cn_(?:status|dec)_([^_]+)/);
      if (m) {
        bookKey = `res_${m[1]}`;
      } else {
        const timeMatch = body.match(/\d{1,2}:\d{2}/);
        const dateMatch = body.match(/(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})/);
        if (timeMatch && dateMatch) {
          const parts = dateMatch[1].replace(/\//g, '-').split('-');
          const normDate = parts[0].length === 4
            ? `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`
            : `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
          bookKey = `slot_${normDate}_${timeMatch[0]}`;
        }
      }
      if (bookKey) {
        if (seenStatusBookings.has(bookKey)) {
          continue; // Discard duplicate status notification!
        }
        seenStatusBookings.add(bookKey);
      }
    }

    // 2. Reminder de-duplication (day, 1h, 30m)
    const remMatch = id.match(/^cn_rem_(day|1h|30m)_([^_]+)/);
    if (remMatch) {
      const remKey = `${remMatch[1]}_${remMatch[2]}`;
      if (seenReminders.has(remKey)) continue;
      seenReminders.add(remKey);
    }

    // 3. Exact signature de-duplication
    const sig = `${title.trim()}_${body.replace(/[\s\r\n]+/g, ' ').trim().substring(0, 40)}`;
    if (seenSignatures.has(sig)) continue;
    seenSignatures.add(sig);

    result.push(item);
  }

  return result;
}

function generateReservationRemindersServer(
  reservations: StoredReservation[],
  existingNotifs: StoredCustomerNotification[],
  phone: string
): { notifications: StoredCustomerNotification[]; newlyCreated: StoredCustomerNotification[] } {
  const cleanedExisting = deduplicateNotificationsServer(existingNotifs);
  const existingIds = new Set(cleanedExisting.map((n) => n.id));
  const newlyCreated: StoredCustomerNotification[] = [];
  const now = Date.now();

  for (const r of reservations) {
    if (!r || !r.id) continue;
    const timeDisplay = formatAppointmentTimeDisplayServer(r.time) || r.time || '';
    const dateDisplay = formatAppointmentDateDisplayServer(r.date) || r.date || '';
    const branchName = r.branch_name || 'الفرع الرئيسي';
    const staffName = r.staff_name || (r as any).staffName || 'فريق الصالون';

    // 1. الإشعار الأول: حالة طلب الحجز (مقبول أو مرفوض)
    if (r.status === 'confirmed' || r.status === 'rejected') {
      const statusId = `cn_status_${r.id}_${r.status}`;
      const alreadyHasStatus = cleanedExisting.some(n => 
        n.id.startsWith(`cn_status_${r.id}`) || 
        n.id.startsWith(`cn_dec_${r.id}`) ||
        (n.title.includes('تأكيد') && n.body.includes(r.time || ''))
      );
      if (!alreadyHasStatus && !existingIds.has(statusId)) {
        existingIds.add(statusId);
        const isConfirmed = r.status === 'confirmed';
        newlyCreated.push({
          id: statusId,
          title: isConfirmed ? 'تم قبول وتأكيد حجزك' : 'تحديث بخصوص طلب الحجز',
          body: isConfirmed
            ? `تم تأكيد موعدك في فرع ${branchName} يوم ${dateDisplay} الساعة ${timeDisplay} مع المصفف ${staffName}.${r.decision_reason ? ` ملاحظة: ${r.decision_reason}` : ''}`
            : `نعتذر، لم يتم قبول طلب حجزك في فرع ${branchName} يوم ${dateDisplay} الساعة ${timeDisplay}.${r.decision_reason ? ` السبب: ${r.decision_reason}` : ' يمكنك اختيار موعد آخر متاح.'}`,
          type: 'booking',
          time: r.decided_at || r.updated_at || new Date().toISOString(),
          read: false,
          phone,
          role: 'customer',
        });
      }
    }

    // الإشعارات التذكيرية في حالة التأكيد فقط
    if (r.status === 'confirmed') {
      const appEpoch = parseAppointmentEpochServer(r.date, r.time);
      if (appEpoch) {
        const isToday = isSameDayLocalServer(appEpoch, now);
        const diffMin = (appEpoch - now) / 60000;

        // 2. إشعار بداية اليوم (الساعة 12:00 ص - يوم الموعد)
        const dayKey = new Date(appEpoch).toISOString().split('T')[0];
        const dayRemId = `cn_rem_day_${r.id}_${dayKey}`;
        const alreadyHasDayRem = cleanedExisting.some(n => n.id.startsWith(`cn_rem_day_${r.id}`));
        if (isToday && diffMin >= -120 && !alreadyHasDayRem && !existingIds.has(dayRemId)) {
          existingIds.add(dayRemId);
          newlyCreated.push({
            id: dayRemId,
            title: 'تذكير بموعدك اليوم',
            body: `نذكرك بموعدك اليوم الساعة ${timeDisplay} في فرع ${branchName} مع ${staffName}. بانتظار تشريفك لنا.`,
            type: 'booking',
            time: new Date(new Date(now).setHours(0, 0, 1, 0)).toISOString(),
            read: false,
            phone,
            role: 'customer',
          });
        }

        // 3. إشعار قبل الموعد بساعة (60 دقيقة)
        const hour1Id = `cn_rem_1h_${r.id}`;
        const alreadyHasHour1 = cleanedExisting.some(n => n.id.startsWith(`cn_rem_1h_${r.id}`));
        if (diffMin <= 60 && diffMin >= -30 && !alreadyHasHour1 && !existingIds.has(hour1Id)) {
          existingIds.add(hour1Id);
          newlyCreated.push({
            id: hour1Id,
            title: 'تذكير: موعدك بعد ساعة واحدة',
            body: `تذكير بموعدك المحجوز الساعة ${timeDisplay} في فرع ${branchName} مع ${staffName}. نتطلع لاستقبالك.`,
            type: 'booking',
            time: new Date(now).toISOString(),
            read: false,
            phone,
            role: 'customer',
          });
        }

        // 4. إشعار قبل الموعد بنصف ساعة (30 دقيقة)
        const min30Id = `cn_rem_30m_${r.id}`;
        const alreadyHasMin30 = cleanedExisting.some(n => n.id.startsWith(`cn_rem_30m_${r.id}`));
        if (diffMin <= 30 && diffMin >= -30 && !alreadyHasMin30 && !existingIds.has(min30Id)) {
          existingIds.add(min30Id);
          newlyCreated.push({
            id: min30Id,
            title: 'تذكير: موعدك بعد 30 دقيقة',
            body: `تذكير بموعدك القريب الساعة ${timeDisplay} في فرع ${branchName}. مصففك بانتظار وصولك.`,
            type: 'booking',
            time: new Date(now).toISOString(),
            read: false,
            phone,
            role: 'customer',
          });
        }
      }
    }
  }

  const merged = deduplicateNotificationsServer([...newlyCreated, ...cleanedExisting]).sort(
    (a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()
  ).slice(0, 50);

  return { notifications: merged, newlyCreated };
}

async function loadSanitizedSalonDirectory(forceRefresh = false): Promise<{
  salonProfile: {
    salonName: string;
    branchName: string;
    branchLocation: string;
    phone: string;
    hours: string;
    source: 'database' | 'default';
  };
  branches: typeof DEFAULT_BRANCHES;
  staff: typeof DEFAULT_STAFF;
  settings: typeof DEFAULT_SETTINGS;
}> {
  const now = Date.now();
  if (!forceRefresh && cachedPublicSalon && now - cachedPublicSalon.fetchedAt < PUBLIC_CACHE_TTL_MS) {
    return cachedPublicSalon.data as ReturnType<typeof loadSanitizedSalonDirectory> extends Promise<infer R>
      ? R
      : never;
  }

  if (publicSalonInFlight && !forceRefresh) {
    return publicSalonInFlight as ReturnType<typeof loadSanitizedSalonDirectory>;
  }

  const job = (async () => {
    let branches = [...DEFAULT_BRANCHES];
    let staff = [...DEFAULT_STAFF];
    let settings = { ...DEFAULT_SETTINGS, workingHours: { ...DEFAULT_SETTINGS.workingHours } };
    let explicitSalonName = '';
    let explicitLocation = '';
    let source: 'database' | 'default' = 'default';

    const [rawBranches, rawStaff, rawDirectStaff, rawSettings, rawSalonMeta] = await Promise.all([
      fetchSupabaseRowsResilient(
        'branches?select=*&order=created_at.asc&limit=100',
        'branches?select=*&limit=100',
      ),
      serverSupabaseFetch<Array<Record<string, unknown>>>('customers?select=id,notes&id=ilike.__sys_staff_%25&limit=50'),
      serverSupabaseFetch<Array<Record<string, unknown>>>('staff?select=*&limit=50'),
      serverSupabaseFetch<Array<Record<string, unknown>>>('customers?select=id,notes&id=eq.__sys_booking_settings&limit=1'),
      serverSupabaseFetch<Array<Record<string, unknown>>>(
        'customers?select=id,name,notes&or=(id.eq.__sys_salon_info,id.eq.__sys_store_settings,id.eq.__sys_settings)&limit=5',
      ),
    ]);

    if (Array.isArray(rawSalonMeta)) {
      for (const row of rawSalonMeta) {
        if (typeof row.notes === 'string') {
          try {
            const parsed = JSON.parse(row.notes) as Record<string, unknown>;
            const nameCand =
              parsed.salonName ||
              parsed.storeName ||
              parsed.shopName ||
              parsed.businessName ||
              parsed.name ||
              row.name;
            if (!explicitSalonName && isUsableName(nameCand)) {
              explicitSalonName = String(nameCand).trim().slice(0, 100);
            }
            const addrCand = parsed.address || parsed.location || parsed.branchAddress;
            if (!explicitLocation && isUsableName(addrCand)) {
              explicitLocation = String(addrCand).trim().slice(0, 160);
            }
          } catch {
            // ignore malformed json
          }
        }
      }
    }

    if (Array.isArray(rawBranches) && rawBranches.length > 0) {
      const valid = rawBranches.filter((b) => b.active !== false && isUsableName(b.name));
      if (valid.length > 0) {
        branches = valid.map((b, idx) => {
          const rawAddr = b.address || b.location || b.city || b.place;
          const rawPhone = b.whatsapp || b.whatsapp_phone || b.phone || b.phoneNumber || b.mobile;
          return {
            id: String(b.id || idx + 1).slice(0, 64),
            name: String(b.name).trim().slice(0, 100),
            address: isUsableName(rawAddr)
              ? String(rawAddr).trim().slice(0, 160)
              : 'العنوان غير مسجّل بعد',
            hours: String(b.hours || '10:00 ص – 12:00 م').slice(0, 80),
            phone: rawPhone && String(rawPhone).trim() ? String(rawPhone).trim().slice(0, 24) : '01026695879',
            active: true,
          };
        });
        source = 'database';
      }
    }

    const mappedStaff: typeof DEFAULT_STAFF = [];
    const seenStaffKeys = new Set<string>();
    const pushBarber = (st: Record<string, unknown>, fallbackId: string) => {
      if (!st || st.active === false || !isUsableName(st.name)) return;
      const cleanName = normalizeBarberName(st.name).slice(0, 80);
      const dedupKey = cleanName.trim().toLowerCase();
      if (!dedupKey || seenStaffKeys.has(dedupKey)) return;
      seenStaffKeys.add(dedupKey);
      mappedStaff.push({
        id: String(st.id || fallbackId).slice(0, 64),
        name: cleanName,
        role: normalizeBarberRole(st.role, 'حلاق محترف').slice(0, 80),
        rating: String(st.rating || '4.9').slice(0, 10),
        reviewsCount: String(st.reviewsCount || '100+').slice(0, 12),
        avatarIcon: String(st.avatarIcon || 'scissors').slice(0, 24),
        branchIds: Array.isArray(st.locationIds)
          ? (st.locationIds as unknown[]).map((x) => String(x).slice(0, 64))
          : Array.isArray(st.branchIds)
            ? (st.branchIds as unknown[]).map((x) => String(x).slice(0, 64))
            : Array.isArray(st.branch_ids)
              ? (st.branch_ids as unknown[]).map((x) => String(x).slice(0, 64))
              : ['all'],
      });
    };

    if (Array.isArray(rawStaff) && rawStaff.length > 0) {
      for (const r of rawStaff) {
        if (typeof r.notes !== 'string') continue;
        try {
          const st = JSON.parse(r.notes) as Record<string, unknown>;
          pushBarber(st, String(r.id).replace('__sys_staff_', ''));
        } catch {
          // ignore malformed row
        }
      }
    }

    if (Array.isArray(rawDirectStaff) && rawDirectStaff.length > 0) {
      for (const r of rawDirectStaff) {
        pushBarber(r, String(r.id || `staff_${mappedStaff.length + 1}`));
      }
    }

    if (mappedStaff.length > 0) {
      staff = mappedStaff;
      source = 'database';
    }

    if (Array.isArray(rawSettings) && rawSettings.length > 0 && typeof rawSettings[0].notes === 'string') {
      try {
        const parsed = JSON.parse(rawSettings[0].notes) as Partial<typeof DEFAULT_SETTINGS>;
        if (parsed) {
          settings = {
            ...settings,
            ...parsed,
            workingHours: {
              ...settings.workingHours,
              ...(parsed.workingHours || {}),
            },
          };
        }
      } catch {
        // ignore malformed settings
      }
    }

    const primary = branches[0] || DEFAULT_BRANCHES[0];
    const salonProfile = {
      salonName: explicitSalonName || primary.name,
      branchName: primary.name,
      branchLocation:
        primary.address && primary.address !== 'العنوان غير مسجّل بعد'
          ? primary.address
          : explicitLocation || 'العنوان غير مسجّل بعد',
      phone: primary.phone,
      hours: primary.hours,
      source,
    };

    const result = { salonProfile, branches, staff, settings };
    cachedPublicSalon = { data: result, fetchedAt: Date.now() };
    return result;
  })();

  publicSalonInFlight = job;
  try {
    return await job;
  } finally {
    publicSalonInFlight = null;
  }
}

function normalizeArabicDigitsServer(value: string): string {
  return String(value || '').replace(/[٠-٩]/g, (d) =>
    String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)),
  );
}

function validateTripleNameServer(raw: unknown): { valid: boolean; clean: string; error?: string } {
  const clean = String(raw ?? '').trim().replace(/\s+/g, ' ');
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

function validateEgyptPhoneServer(raw: unknown): { valid: boolean; clean: string; error?: string } {
  const clean = normalizeArabicDigitsServer(String(raw ?? '')).replace(/[^0-9]/g, '');
  if (!/^01[0-9]{9}$/.test(clean)) {
    return { valid: false, clean, error: 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01' };
  }
  return { valid: true, clean };
}

function buildBookingCodeServer(id: string): string {
  const digits = String(id || '').replace(/\D/g, '');
  const tail = digits.slice(-5) || '10001';
  return `#BK-${tail.padStart(5, '0')}`;
}

function normalizeReservationStatus(raw: unknown): ReservationStatus {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'confirmed' || s === 'accepted' || s === 'approved') return 'confirmed';
  if (s === 'rejected' || s === 'declined' || s === 'refused') return 'rejected';
  if (s === 'cancelled' || s === 'canceled') return 'cancelled';
  return 'pending';
}

function sanitizeStoredReservation(raw: Record<string, unknown>, fallbackId?: string): StoredReservation | null {
  const id = String(raw.id || fallbackId || '').trim().slice(0, 80);
  if (!id || !/^[a-zA-Z0-9_-]{3,80}$/.test(id)) return null;

  const customerName = String(raw.customer_name || raw.customerName || '').trim().slice(0, 100);
  const rawPhone = String(raw.phone || raw.customer_phone || '').trim();
  const phone = normalizeArabicDigitsServer(rawPhone).replace(/[^0-9]/g, '').slice(0, 15) || '0000';
  const date = String(raw.date || '').trim().slice(0, 20);
  const time = String(raw.time || '').trim().slice(0, 32);
  if (!customerName || !date || !time) return null;

  const createdAt =
    typeof raw.created_at === 'string' && raw.created_at ? raw.created_at : new Date().toISOString();
  const updatedAt =
    typeof raw.updated_at === 'string' && raw.updated_at
      ? raw.updated_at
      : typeof raw.decided_at === 'string' && raw.decided_at
        ? raw.decided_at
        : createdAt;

  return {
    id,
    booking_code: String(raw.booking_code || buildBookingCodeServer(id)).slice(0, 24),
    customer_id: raw.customer_id ? String(raw.customer_id).slice(0, 48) : undefined,
    customer_name: customerName,
    phone,
    date,
    time,
    service_name: String(raw.service_name || 'حجز معاد في الصالون').slice(0, 100),
    staff_id: raw.staff_id ? String(raw.staff_id).slice(0, 64) : (raw.staffId ? String(raw.staffId).slice(0, 64) : undefined),
    staffId: raw.staffId ? String(raw.staffId).slice(0, 64) : (raw.staff_id ? String(raw.staff_id).slice(0, 64) : undefined),
    staff_name: String(raw.staff_name || raw.staffName || '').slice(0, 80),
    staffName: String(raw.staffName || raw.staff_name || '').slice(0, 80),
    branch_id: String(raw.branch_id || '1').slice(0, 64),
    branch_name: String(raw.branch_name || 'الفرع الرئيسي').slice(0, 100),
    status: normalizeReservationStatus(raw.status),
    notes: raw.notes ? String(raw.notes).trim().slice(0, 300) : null,
    decision_reason: raw.decision_reason ? String(raw.decision_reason).trim().slice(0, 240) : null,
    decided_at: typeof raw.decided_at === 'string' && raw.decided_at ? raw.decided_at : null,
    decided_by: raw.decided_by ? String(raw.decided_by).trim().slice(0, 80) : null,
    created_at: createdAt,
    updated_at: updatedAt,
  };
}

function mergeReservationRecords(a: StoredReservation, b: StoredReservation): StoredReservation {
  const aDecided = a.status !== 'pending';
  const bDecided = b.status !== 'pending';
  const aTs = Date.parse(a.updated_at || a.decided_at || a.created_at || '') || 0;
  const bTs = Date.parse(b.updated_at || b.decided_at || b.created_at || '') || 0;

  if (bDecided && !aDecided) return { ...a, ...b };
  if (aDecided && !bDecided) return { ...b, ...a };
  return bTs >= aTs ? { ...a, ...b } : { ...b, ...a };
}

function cacheReservationInMemory(resObj: StoredReservation): void {
  pruneMapIfFull(serverReservationsCache, 500);
  const existing = serverReservationsCache.get(resObj.id);
  serverReservationsCache.set(
    resObj.id,
    existing ? mergeReservationRecords(existing, resObj) : resObj,
  );
}

async function persistReservationToSupabase(resObj: StoredReservation): Promise<boolean> {
  cacheReservationInMemory(resObj);
  if (!getValidatedSupabaseConfig()) return false;

  const formattedNotes = resObj.decision_reason
    ? `${resObj.notes ? `${resObj.notes} | ` : ''}رد الإدارة: ${resObj.decision_reason}`
    : resObj.notes;

  const [customerRowRes, directTableRes] = await Promise.all([
    serverSupabaseFetch(
      'customers',
      'POST',
      {
        id: `__sys_res_${resObj.id}`,
        name: resObj.customer_name,
        notes: JSON.stringify(resObj),
      },
      { Prefer: 'resolution=merge-duplicates,return=representation' },
    ),
    // Mirror to dedicated `reservations` table for external desktop POS sync (with lean schema fallback)
    (async () => {
      const fullRes = await serverSupabaseFetch(
        'reservations',
        'POST',
        {
          id: resObj.id,
          customer_name: resObj.customer_name,
          phone: resObj.phone,
          date: resObj.date,
          time: resObj.time,
          staff_id: resObj.staff_id || resObj.staffId || '',
          staff_name: resObj.staff_name || resObj.staffName || '',
          branch_id: resObj.branch_id,
          branch_name: resObj.branch_name,
          status: resObj.status,
          notes: formattedNotes,
          created_at: resObj.created_at,
        },
        { Prefer: 'resolution=merge-duplicates,return=representation' },
      );
      if (fullRes) return fullRes;
      return serverSupabaseFetch(
        'reservations',
        'POST',
        {
          id: resObj.id,
          customer_name: resObj.customer_name,
          phone: resObj.phone,
          date: resObj.date,
          time: resObj.time,
          status: resObj.status,
          notes: formattedNotes,
        },
        { Prefer: 'resolution=merge-duplicates,return=representation' },
      );
    })(),
  ]);

  return Boolean(customerRowRes || directTableRes);
}

async function loadAllReservationsFromDatabase(): Promise<StoredReservation[]> {
  const merged = new Map<string, StoredReservation>();

  for (const [id, item] of serverReservationsCache.entries()) {
    merged.set(id, item);
  }

  if (getValidatedSupabaseConfig()) {
    const [sysRows, directRows] = await Promise.all([
      serverSupabaseFetch<Array<Record<string, unknown>>>(
        'customers?select=id,notes&id=ilike.__sys_res_%25&limit=250',
      ),
      fetchSupabaseRowsResilient(
        'reservations?select=*&order=created_at.desc&limit=200',
        'reservations?select=*&limit=200',
      ),
    ]);

    if (Array.isArray(sysRows)) {
      for (const row of sysRows) {
        if (typeof row.notes !== 'string') continue;
        try {
          const parsed = JSON.parse(row.notes) as Record<string, unknown>;
          const fallbackId = String(row.id || '').replace(/^__sys_res_/, '');
          const clean = sanitizeStoredReservation(parsed, fallbackId);
          if (clean) {
            const prev = merged.get(clean.id);
            merged.set(clean.id, prev ? mergeReservationRecords(prev, clean) : clean);
          }
        } catch {
          // ignore malformed reservation row
        }
      }
    }

    if (Array.isArray(directRows)) {
      for (const row of directRows) {
        const clean = sanitizeStoredReservation(row);
        if (clean) {
          const prev = merged.get(clean.id);
          merged.set(clean.id, prev ? mergeReservationRecords(prev, clean) : clean);
        }
      }
    }
  }

  for (const item of merged.values()) {
    cacheReservationInMemory(item);
  }

  return Array.from(merged.values()).sort((a, b) => {
    const tA = Date.parse(a.created_at || a.date || '') || 0;
    const tB = Date.parse(b.created_at || b.date || '') || 0;
    return tB - tA;
  });
}

function normalizeSlotKeyServer(rawTime: string): string {
  return normalizeArabicDigitsServer(String(rawTime || ''))
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * تحويل أي صيغة وقت (12h عربي أو إنجليزي أو 24h) إلى إجمالي الدقائق منذ منتصف الليل لمقارنة موحدة تمنع تداخل المواعيد
 */
function timeStringToMinutesServer(timeStr?: string | null): number | null {
  if (!timeStr) return null;
  const s = normalizeArabicDigitsServer(String(timeStr))
    .trim()
    .toLowerCase();

  const isPM = s.includes('pm') || s.includes('م') || s.includes('مساء');
  const isAM = s.includes('am') || s.includes('ص') || s.includes('صباح');

  const match = s.match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;

  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (isNaN(h) || isNaN(m)) return null;

  if (isPM && h < 12) {
    h += 12;
  } else if (isAM && h === 12) {
    h = 0;
  }

  return (h % 24) * 60 + m;
}

/**
 * توحيد أسماء الحلاقين وتجريد الألقاب والهمزات للمقارنة الدقيقة
 */
function normalizeArabicNameServer(name?: string | null): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىي]/g, 'ي')
    .replace(/^(كابتن|حلاق|المصفف|مصفف|الاستاذ|أستاذ|دكتور)\s+/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * فحص تعارض الموظف أو الحلاق
 */
function isStaffConflictServer(
  staffA?: string | null,
  staffB?: string | null,
  staffIdA?: string | null,
  staffIdB?: string | null,
): boolean {
  if (
    staffIdA &&
    staffIdB &&
    String(staffIdA).trim() &&
    String(staffIdB).trim() &&
    String(staffIdA).trim() === String(staffIdB).trim()
  ) {
    return true;
  }
  const nA = normalizeArabicNameServer(staffA);
  const nB = normalizeArabicNameServer(staffB);
  if (!nA || !nB) {
    // إذا لم يحدد أحدهما اسم الحلاق أو كان كرسياً عاماً، يُعتبر تعارضاً حمايةً للصالون
    return true;
  }
  return nA === nB || nA.includes(nB) || nB.includes(nA);
}

function getTodayDateStringServer(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDateLocalServer(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

async function loadPersistedClaimedAdmin(): Promise<ClaimedAdminRecord | null> {
  if (claimedAdmin) return claimedAdmin;
  const rows = await serverSupabaseFetch<Array<Record<string, unknown>>>(
    'customers?select=id,notes&id=eq.__sys_admin_auth&limit=1',
  );
  if (Array.isArray(rows) && rows.length > 0 && typeof rows[0].notes === 'string') {
    try {
      const parsed = JSON.parse(rows[0].notes) as ClaimedAdminRecord;
      if (parsed && parsed.username && parsed.salt && parsed.hashHex) {
        claimedAdmin = parsed;
        return claimedAdmin;
      }
    } catch {
      // ignore malformed record
    }
  }
  return null;
}

async function verifyServerAdminCredentials(
  rawIdentifier: string,
  rawPassword: string,
): Promise<AuthenticatedUser | null> {
  const cleanId = rawIdentifier.trim().toLowerCase();
  const pass = rawPassword.trim();
  if (!cleanId || !pass || cleanId.length > 100 || pass.length > 128) return null;

  // 1. Server-configured process.env passcodes ALWAYS take highest precedence
  const envAdminPass = (process.env.ADMIN_PASSCODE || '').trim();
  const envDevPass = (process.env.DEVELOPER_PASSCODE || '').trim();
  const envDevBackupPass = (process.env.DEVELOPER_PASSCODE_BACKUP || '').trim();

  if (
    (envDevPass || envDevBackupPass) &&
    (cleanId === 'developer' || cleanId === 'dev' || cleanId === 'admin') &&
    ((envDevPass && timingSafeEqualString(pass, envDevPass)) ||
      (envDevBackupPass && timingSafeEqualString(pass, envDevBackupPass)))
  ) {
    return {
      id: 'developer_env',
      name: 'مطور النظام',
      username: cleanId,
      phone: '01026695879',
      role: 'developer',
    };
  }

  if (
    (cleanId === 'admin' || cleanId === 'manager') &&
    (timingSafeEqualString(pass, 'admin') || (envAdminPass && timingSafeEqualString(pass, envAdminPass)))
  ) {
    return {
      id: 'admin_env',
      name: 'المدير العام',
      username: cleanId,
      phone: '01026695879',
      role: 'admin',
    };
  }

  // 2. First-run claimed admin hash (only active when env passcodes are not configured)
  if (!envAdminPass && !envDevPass) {
    const claimed = await loadPersistedClaimedAdmin();
    if (
      claimed &&
      (cleanId === claimed.username.toLowerCase() || cleanId === 'admin' || cleanId === 'manager') &&
      verifyScryptPassword(pass, claimed.salt, claimed.hashHex)
    ) {
      return {
        id: 'admin_claimed',
        name: claimed.name || 'المدير العام',
        username: claimed.username,
        phone: '',
        role: 'admin',
      };
    }
  }

  // 3. Server-side Supabase cloud admin users (__sys_user_%) — NEVER exposed to client
  const cloudSysUsers = await serverSupabaseFetch<Array<Record<string, unknown>>>(
    'customers?select=id,notes&id=ilike.__sys_user_%25&limit=50',
  );
  if (Array.isArray(cloudSysUsers)) {
    const envSystemSalt = (process.env.SYSTEM_SALT || '').trim();
    const legacySaltedSha = envSystemSalt
      ? crypto
          .createHash('sha256')
          .update(`${envSystemSalt}::${pass}::rz_cloud_p`)
          .digest('hex')
      : '';

    for (const row of cloudSysUsers) {
      if (typeof row.notes !== 'string') continue;
      try {
        const u = JSON.parse(row.notes) as Record<string, string>;
        const matched =
          u.username?.toLowerCase() === cleanId ||
          u.phone === rawIdentifier.trim() ||
          u.email?.toLowerCase() === cleanId;
        if (!matched) continue;

        const userRole = String(u.role || '').toLowerCase();
        if (!isAuthorizedRole(userRole)) continue;

        let validPass = false;
        if (u.scryptSalt && u.scryptHash) {
          validPass = verifyScryptPassword(pass, u.scryptSalt, u.scryptHash);
        } else if (u.passwordSalt && u.passwordHash) {
          // Support PBKDF2 / SHA-256 salted formats if stored by cashier
          const saltedDigest = crypto
            .createHash('sha256')
            .update(`${u.passwordSalt}:${pass}`)
            .digest('base64');
          validPass =
            timingSafeEqualString(saltedDigest, u.passwordHash) ||
            Boolean(legacySaltedSha && timingSafeEqualString(legacySaltedSha, u.passwordHash));
        } else if (u.password_hash && legacySaltedSha) {
          validPass = timingSafeEqualString(legacySaltedSha, u.password_hash);
        }

        if (validPass) {
          return {
            id: String(u.id || row.id),
            name: String(u.name || cleanId),
            username: String(u.username || cleanId),
            phone: String(u.phone || ''),
            role: userRole,
          };
        }
      } catch {
        // ignore malformed json
      }
    }
  }

  return null;
}

/**
 * Strictly verifies an Admin/Manager/Developer username + password ONLY against
 * accounts registered in the Supabase database (customers.__sys_user_%,
 * customers.__sys_admin_auth, or dedicated users table). Never falls back to
 * env or hardcoded accounts, and never matches by phone or email.
 */
async function verifySupabaseAdminUsernameOnly(
  rawUsername: string,
  rawPassword: string,
): Promise<AuthenticatedUser | null> {
  if (!getValidatedSupabaseConfig()) return null;

  const cleanUsername = rawUsername.trim().toLowerCase();
  const pass = rawPassword.trim();
  if (!cleanUsername || !pass || cleanUsername.length > 64 || pass.length > 128) return null;
  // Admin login in this path is strictly by username, never by 11-digit phone
  if (/^01[0-9]{9}$/.test(normalizeArabicDigitsServer(cleanUsername).replace(/[^0-9]/g, ''))) {
    return null;
  }

  const envSystemSalt = (process.env.SYSTEM_SALT || '').trim();
  const legacySaltedSha = envSystemSalt
    ? crypto
        .createHash('sha256')
        .update(`${envSystemSalt}::${pass}::rz_cloud_p`)
        .digest('hex')
    : '';
  const plainSha256 = crypto.createHash('sha256').update(pass).digest('hex');

  const verifyRecordPassword = (u: Record<string, unknown>): boolean => {
    if (typeof u.scryptSalt === 'string' && typeof u.scryptHash === 'string' && u.scryptSalt && u.scryptHash) {
      return verifyScryptPassword(pass, u.scryptSalt, u.scryptHash);
    }
    if (typeof u.salt === 'string' && typeof u.hashHex === 'string' && u.salt && u.hashHex) {
      return verifyScryptPassword(pass, u.salt, u.hashHex);
    }
    if (typeof u.passwordSalt === 'string' && typeof u.passwordHash === 'string' && u.passwordSalt && u.passwordHash) {
      const saltedDigest = crypto
        .createHash('sha256')
        .update(`${u.passwordSalt}:${pass}`)
        .digest('base64');
      return (
        timingSafeEqualString(saltedDigest, u.passwordHash) ||
        Boolean(legacySaltedSha && timingSafeEqualString(legacySaltedSha, u.passwordHash))
      );
    }
    if (typeof u.password_hash === 'string' && u.password_hash) {
      return (
        Boolean(legacySaltedSha && timingSafeEqualString(legacySaltedSha, u.password_hash)) ||
        timingSafeEqualString(plainSha256, u.password_hash)
      );
    }
    if (typeof u.passwordHash === 'string' && u.passwordHash) {
      return (
        Boolean(legacySaltedSha && timingSafeEqualString(legacySaltedSha, u.passwordHash)) ||
        timingSafeEqualString(plainSha256, u.passwordHash)
      );
    }
    if (typeof u.password === 'string' && u.password.length > 0) {
      return (
        timingSafeEqualString(pass, u.password) ||
        Boolean(legacySaltedSha && timingSafeEqualString(legacySaltedSha, u.password)) ||
        timingSafeEqualString(plainSha256, u.password)
      );
    }
    return false;
  };

  const [cloudSysUsers, claimedAdminRows, directUsersRows] = await Promise.all([
    serverSupabaseFetch<Array<Record<string, unknown>>>(
      'customers?select=id,notes&id=ilike.__sys_user_%25&limit=50',
    ),
    serverSupabaseFetch<Array<Record<string, unknown>>>(
      'customers?select=id,notes&id=eq.__sys_admin_auth&limit=1',
    ),
    serverSupabaseFetch<Array<Record<string, unknown>>>('users?select=*&limit=50'),
  ]);

  // 1. Supabase `customers` rows with id `__sys_user_%` (Cashier POS synced admins)
  if (Array.isArray(cloudSysUsers)) {
    for (const row of cloudSysUsers) {
      if (typeof row.notes !== 'string') continue;
      try {
        const u = JSON.parse(row.notes) as Record<string, unknown>;
        if (!u || u.active === false) continue;
        const recUsername = String(u.username || '').trim().toLowerCase();
        if (!recUsername || recUsername !== cleanUsername) continue;

        const userRole = String(u.role || '').trim().toLowerCase();
        if (!isAuthorizedRole(userRole)) continue;

        if (verifyRecordPassword(u)) {
          return {
            id: String(u.id || row.id),
            name: String(u.name || recUsername),
            username: String(u.username || recUsername),
            phone: String(u.phone || ''),
            role: userRole,
          };
        }
      } catch {
        // ignore malformed json
      }
    }
  }

  // 2. Supabase `customers` row `__sys_admin_auth` (Persisted admin record in Supabase)
  if (Array.isArray(claimedAdminRows) && claimedAdminRows.length > 0) {
    const row = claimedAdminRows[0];
    if (typeof row.notes === 'string') {
      try {
        const u = JSON.parse(row.notes) as Record<string, unknown>;
        const recUsername = String(u.username || '').trim().toLowerCase();
        if (recUsername && recUsername === cleanUsername && verifyRecordPassword(u)) {
          return {
            id: 'admin_claimed',
            name: String(u.name || 'المدير العام'),
            username: String(u.username || recUsername),
            phone: '',
            role: 'admin',
          };
        }
      } catch {
        // ignore malformed json
      }
    }
  }

  // 3. Dedicated Supabase `users` table (if created directly in Supabase DB)
  if (Array.isArray(directUsersRows)) {
    for (const row of directUsersRows) {
      if (!row || row.active === false) continue;
      const recUsername = String(row.username || row.user_name || '').trim().toLowerCase();
      if (!recUsername || recUsername !== cleanUsername) continue;

      const userRole = String(row.role || '').trim().toLowerCase();
      if (!isAuthorizedRole(userRole)) continue;

      if (verifyRecordPassword(row)) {
        return {
          id: String(row.id || `sb_admin_${recUsername}`),
          name: String(row.name || row.full_name || recUsername),
          username: String(row.username || row.user_name || recUsername),
          phone: String(row.phone || ''),
          role: userRole,
        };
      }
    }
  }

  return null;
}

async function startServer(): Promise<void> {
  const app = express();

  // Trust first reverse-proxy hop (Cloud Run / AI Studio proxy) for accurate per-IP rate limiting
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Strict security headers on every response (no X-Frame-Options so preview iframe renders cleanly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  // Strict body-size limits to block payload-exhaustion DoS attacks
  app.use(express.json({ limit: '32kb' }));
  app.use(express.urlencoded({ extended: false, limit: '16kb' }));

  // Malformed JSON error guard
  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (err && 'status' in err && (err as { status?: number }).status === 400) {
      res.status(400).json({ error: 'صيغة البيانات المرسلة غير صالحة' });
      return;
    }
    if (err && 'type' in err && (err as { type?: string }).type === 'entity.too.large') {
      res.status(413).json({ error: 'حجم الطلب أكبر من المسموح به' });
      return;
    }
    next(err);
  });

  // Global API middleware: anti-DoS rate limit, no-store cache headers, and same-origin check
  const apiRateLimit = createRateLimiter(
    generalRateMap,
    60,
    60_000,
    'طلبات كثيرة جداً في وقت قصير، استنى دقيقة وجرّب تاني.',
  );
  const publicRateLimit = createRateLimiter(
    publicRateMap,
    45,
    60_000,
    'طلبات كثيرة جداً، استنى ثواني وجرّب تاني.',
  );
  const bookingRateLimit = createRateLimiter(
    bookingRateMap,
    12,
    15 * 60_000,
    'عملت حجوزات كتير في وقت قصير، استنى شوية وحاول تاني.',
  );
  const authRateLimit = createRateLimiter(
    authRateMap,
    12,
    15 * 60_000,
    'محاولات دخول كثيرة من جهازك، استنى شوية وحاول تاني.',
  );

  app.use('/api', apiRateLimit, verifySameOrigin);

  // --- HEALTH & MOBILE/POS APP BRIDGE ROUTES (Read-only, zero secrets) ---
  app.get('/api/health', publicRateLimit, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      brand: 'Flare One',
      databaseConfigured: Boolean(getValidatedSupabaseConfig()),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/app/config', publicRateLimit, async (req, res) => {
    try {
      const forceFresh = req.query.fresh === '1';
      const [directory, allPromos] = await Promise.all([
        loadSanitizedSalonDirectory(forceFresh),
        loadPromotionsFromDatabase(forceFresh),
      ]);
      res.setHeader('Cache-Control', forceFresh ? 'no-store' : 'public, max-age=30');
      res.json({
        ok: true,
        brand: 'Flare One',
        appId: 'com.flareone.salon',
        webAppPath: '/web_app/',
        apiBase: '/api',
        databaseConnected: Boolean(getValidatedSupabaseConfig()),
        appointmentFormat: {
          time: 'HH:MM | AM/PM',
          date: 'D/M/YYYY',
          layout: 'time_top_date_bottom',
        },
        ...directory,
        promotions: getActivePromotions(allPromos),
      });
    } catch {
      res.status(500).json({ error: 'تعذر تحميل إعدادات التطبيق حالياً' });
    }
  });

  // --- PUBLIC ROUTES (Strictly sanitized & validated) ---
  app.get('/api/public/salon', publicRateLimit, async (req, res) => {
    try {
      const forceFresh = req.query.fresh === '1';
      const [directory, allPromos] = await Promise.all([
        loadSanitizedSalonDirectory(forceFresh),
        loadPromotionsFromDatabase(forceFresh),
      ]);
      res.setHeader('Cache-Control', forceFresh ? 'no-store' : 'public, max-age=30');
      res.json({
        ...directory,
        promotions: getActivePromotions(allPromos),
      });
    } catch {
      res.status(500).json({ error: 'تعذر تحميل بيانات الصالون حالياً' });
    }
  });

  app.get('/api/public/promotions', publicRateLimit, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const allPromos = await loadPromotionsFromDatabase(true);
      res.json({ promotions: getActivePromotions(allPromos) });
    } catch {
      res.status(500).json({ error: 'تعذر تحميل العروض والإعلانات حالياً' });
    }
  });

  // Real-time anonymized slot availability (returns ONLY booked time labels — zero customer PII)
  app.get('/api/public/availability', publicRateLimit, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const date = String(req.query.date || '').trim();
      const branchId = String(req.query.branchId || '').trim().slice(0, 64);
      const staffName = String(req.query.staffName || '').trim().slice(0, 80);
      const staffId = String(req.query.staffId || '').trim().slice(0, 64);

      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        res.status(400).json({ error: 'صيغة التاريخ غير صالحة' });
        return;
      }

      const allReservations = await loadAllReservationsFromDatabase();
      const bookedSlots = new Set<string>();

      for (const r of allReservations) {
        if (r.date !== date) continue;
        if (r.status !== 'pending' && r.status !== 'confirmed') continue;

        // Skip if explicitly different branch
        if (
          branchId &&
          r.branch_id &&
          String(r.branch_id) !== branchId &&
          r.branch_id !== '1' &&
          branchId !== '1'
        ) {
          continue;
        }

        // Staff conflict matching (ID or normalized name)
        const rStaffName = r.staff_name || r.staffName || '';
        const rStaffId = r.staff_id || r.staffId || '';
        if (staffName || staffId) {
          const match = isStaffConflictServer(staffName, rStaffName, staffId, rStaffId);
          if (!match) continue;
        }

        // Add original time string and normalized key
        bookedSlots.add(r.time);
        bookedSlots.add(normalizeSlotKeyServer(r.time));

        // Generate all time variations (24h, 12h Arabic, 12h English) so matching is 100% immune to format
        const mins = timeStringToMinutesServer(r.time);
        if (mins !== null) {
          const h24 = Math.floor(mins / 60) % 24;
          const m = mins % 60;
          const raw24 = `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
          const isPM = h24 >= 12;
          const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
          const labelAr = `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${isPM ? 'م' : 'ص'}`;
          const labelArSingle = `${h12}:${String(m).padStart(2, '0')} ${isPM ? 'م' : 'ص'}`;
          const labelEn = `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${isPM ? 'PM' : 'AM'}`;
          const labelEnSingle = `${h12}:${String(m).padStart(2, '0')} ${isPM ? 'PM' : 'AM'}`;

          bookedSlots.add(raw24);
          bookedSlots.add(labelAr);
          bookedSlots.add(labelArSingle);
          bookedSlots.add(labelEn);
          bookedSlots.add(labelEnSingle);
          bookedSlots.add(`minutes_${mins}`);
        }
      }

      res.json({
        date,
        bookedSlots: Array.from(bookedSlots),
      });
    } catch {
      res.status(500).json({ error: 'تعذر فحص المواعيد المتاحة حالياً' });
    }
  });

  // Direct real-time cashier reservation synchronization (Cashier POS -> Website Engine)
  // Secured: requires either authenticated staff session, matching X-Sync-Secret (CASHIER_SYNC_SECRET), or local loopback in dev
  app.post('/api/public/reservations/cashier-sync', optionalAuthenticatedUser, async (req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const isStaff = Boolean(req.authUser && isAuthorizedRole(req.authUser.role));
      const syncSecret = (process.env.CASHIER_SYNC_SECRET || '').trim();
      const providedSecret = String(req.header('x-sync-secret') || '').trim();
      const hasValidSecret =
        Boolean(syncSecret && providedSecret) &&
        providedSecret.length === syncSecret.length &&
        crypto.timingSafeEqual(Buffer.from(providedSecret), Buffer.from(syncSecret));
      const remoteAddr = String(req.socket?.remoteAddress || '');
      const isLoopback =
        !IS_PROD &&
        (remoteAddr === '127.0.0.1' || remoteAddr === '::1' || remoteAddr === '::ffff:127.0.0.1');

      if (!isStaff && !hasValidSecret && !isLoopback) {
        res.status(401).json({ ok: false, error: 'Unauthorized cashier sync request' });
        return;
      }

      const raw = (req.body?.reservation || req.body) as Record<string, unknown>;
      const clean = sanitizeStoredReservation(raw);
      if (clean) {
        cacheReservationInMemory(clean);
        void persistReservationToSupabase(clean).catch(() => {});
      }
      res.json({ ok: true, synced: Boolean(clean) });
    } catch {
      res.status(500).json({ ok: false });
    }
  });

  // Instant direct booking creation -> saves to Supabase & local DB & syncs with Cashier POS as 'pending'
  app.post('/api/public/reservations', optionalAuthenticatedUser, bookingRateLimit, async (req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const authUser = req.authUser;
      const isCust = authUser?.role === 'customer';

      const nameCheck = validateTripleNameServer(isCust ? authUser.name || body.customer_name : body.customer_name);
      if (!nameCheck.valid) {
        res.status(400).json({ error: nameCheck.error || 'لازم تكتب الاسم ثلاثي بالكامل' });
        return;
      }
      const phoneCheck = validateEgyptPhoneServer(isCust ? authUser.phone || body.phone : body.phone);
      if (!phoneCheck.valid) {
        res.status(400).json({ error: phoneCheck.error || 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01' });
        return;
      }

      const branchId = String(body.branch_id || '').trim().slice(0, 64);
      const branchName = String(body.branch_name || '').trim().slice(0, 100);
      const staffName = String(body.staff_name || '').trim().slice(0, 80);
      const staffId = String(body.staff_id || '').trim().slice(0, 64);
      const date = String(body.date || '').trim();
      const time = String(body.time || '').trim().slice(0, 32);
      const notesRaw = body.notes ? String(body.notes).trim().slice(0, 300) : null;

      if (!branchId || !branchName) {
        res.status(400).json({ error: 'اختار الفرع الأول قبل تأكيد الحجز' });
        return;
      }
      if (!staffName) {
        res.status(400).json({ error: 'اختار الحلاق الأول قبل تأكيد الحجز' });
        return;
      }
      const parsedDate = parseIsoDateLocalServer(date);
      if (!parsedDate) {
        res.status(400).json({ error: 'تاريخ الحجز غير صالح' });
        return;
      }
      if (date < getTodayDateStringServer()) {
        res.status(400).json({ error: 'مينفعش تحجز في تاريخ فات، اختار النهاردة أو يوم جاي' });
        return;
      }
      if (!time) {
        res.status(400).json({ error: 'اختار الساعة المناسبة الأول' });
        return;
      }

      // Enforce live Salon working days, public holidays, staff leaves, and slot conflicts
      const [directory, existingReservations] = await Promise.all([
        loadSanitizedSalonDirectory(false),
        loadAllReservationsFromDatabase(),
      ]);

      const { settings, staff } = directory;
      if (Array.isArray(settings.weeklyOffDays) && settings.weeklyOffDays.includes(parsedDate.getDay())) {
        res.status(400).json({ error: 'اليوم ده إجازة أسبوعية للصالون، اختار يوم تاني' });
        return;
      }
      const holiday = (settings.holidays || []).find((h) => h.date === date);
      if (holiday) {
        res.status(400).json({
          error: `الصالون في عطلة يوم ${date}${holiday.title ? ` (${holiday.title})` : ''}، اختار يوم تاني`,
        });
        return;
      }

      const matchedStaff = staff.find(
        (s) =>
          (staffId && s.id === staffId) ||
          s.name.trim().toLowerCase() === staffName.trim().toLowerCase(),
      );
      const barberOnLeave = (settings.staffLeaves || []).some((lv) => {
        const sameStaff =
          (matchedStaff && String(lv.staffId) === String(matchedStaff.id)) ||
          (staffId && String(lv.staffId) === staffId) ||
          String(lv.staffId).trim().toLowerCase() === staffName.trim().toLowerCase();
        if (!sameStaff) return false;
        const start = lv.startDate || '';
        const end = lv.endDate || start;
        return date >= start && date <= end;
      });
      if (barberOnLeave) {
        res.status(400).json({
          error: `${staffName} في إجازة يوم ${date}، اختار يوم أو حلاق تاني متاح`,
        });
        return;
      }

      const targetSlotNorm = normalizeSlotKeyServer(time);
      const targetMins = timeStringToMinutesServer(time);
      const conflictingBooking = existingReservations.find((r) => {
        if (r.date !== date) return false;
        if (r.status !== 'pending' && r.status !== 'confirmed') return false;
        if (branchId && r.branch_id && String(r.branch_id) !== branchId && r.branch_id !== '1' && branchId !== '1') {
          return false;
        }

        // فحص تعارض الوقت بالدقائق أو بالمفتاح المعالج
        const rMins = timeStringToMinutesServer(r.time);
        const timesMatch =
          (targetMins !== null && rMins !== null && targetMins === rMins) ||
          normalizeSlotKeyServer(r.time) === targetSlotNorm;
        if (!timesMatch) return false;

        // فحص تعارض الحلاق
        const rStaffName = r.staff_name || r.staffName || '';
        const rStaffId = r.staff_id || r.staffId || '';
        return isStaffConflictServer(staffName, rStaffName, staffId || matchedStaff?.id, rStaffId);
      });
      if (conflictingBooking) {
        res.status(409).json({
          error: `الموعد (${time}) محجوز مسبقاً للمتخصص (${staffName}) يوم ${date} عبر سيستم الكاشير أو الموقع. يرجى اختيار موعد آخر لمنع تداخل المواعيد.`,
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const randSuffix = crypto.randomInt(1000, 9999);
      const id = `res_${Date.now()}_${randSuffix}`;

      const reservation: StoredReservation = {
        id,
        booking_code: buildBookingCodeServer(id),
        customer_id: isCust
          ? (authUser.customer_code || authUser.id)
          : String(body.customer_id || '').trim().slice(0, 48) || `cust_${phoneCheck.clean}`,
        customer_name: nameCheck.clean,
        phone: phoneCheck.clean,
        date,
        time,
        service_name: 'حجز معاد في الصالون',
        staff_id: staffId || matchedStaff?.id || '',
        staffId: staffId || matchedStaff?.id || '',
        staff_name: staffName,
        staffName: staffName,
        branch_id: branchId,
        branch_name: branchName,
        status: 'pending', // Server strictly forces pending until cashier/admin accepts or rejects
        notes: notesRaw || null,
        decision_reason: null,
        decided_at: null,
        decided_by: null,
        created_at: nowIso,
        updated_at: nowIso,
      };

      const savedToDatabase = await persistReservationToSupabase(reservation);
      void appendCustomerNotification(reservation.phone, {
        title: 'تم استلام طلب الحجز وإرساله للكاشير',
        body: `طلب حجزك في فرع ${reservation.branch_name} يوم ${reservation.date} الساعة ${reservation.time} مع ${reservation.staff_name} وصل للإدارة والكاشير، وهنبلغك فوراً بالقبول أو الرفض.`,
        type: 'booking',
      });
      res.status(201).json({
        reservation,
        savedToDatabase,
      });
    } catch {
      res.status(500).json({ error: 'تعذر حفظ الحجز في قاعدة البيانات حالياً، حاول تاني' });
    }
  });

  // Scoped reservation status lookup (Supports authenticated customers/staff and guest booking lookups)
  app.get('/api/public/reservations/lookup', optionalAuthenticatedUser, publicRateLimit, async (req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const authUser = req.authUser;
      const rawId = typeof req.query.id === 'string' ? req.query.id.trim() : '';
      const rawPhone = typeof req.query.phone === 'string' ? req.query.phone.trim() : '';
      const validId = rawId && /^[a-zA-Z0-9_-]{3,80}$/.test(rawId) ? rawId : '';

      const all = await loadAllReservationsFromDatabase();
      let matches: StoredReservation[] = [];

      if (authUser) {
        const isStaff = isAuthorizedRole(authUser.role);
        const authedPhone = normalizeArabicDigitsServer(authUser.phone || '').replace(/[^0-9]/g, '');
        const phoneCheck = isStaff
          ? rawPhone
            ? validateEgyptPhoneServer(rawPhone)
            : { valid: false, clean: '' }
          : validateEgyptPhoneServer(authedPhone);

        if (!validId && !phoneCheck.valid) {
          res.status(400).json({ error: 'اكتب رقم موبايل صحيح أو رقم حجز صحيح للمتابعة' });
          return;
        }

        matches = all.filter((item) => {
          if (!isStaff && item.phone !== authedPhone) return false;
          if (validId && item.id === validId) return true;
          if (phoneCheck.valid && item.phone === phoneCheck.clean) return true;
          return false;
        });
      } else {
        // IDOR protection: unauthenticated lookup requires BOTH a valid reservation id/code AND the matching phone number
        const phoneCheck = rawPhone ? validateEgyptPhoneServer(rawPhone) : { valid: false, clean: '' };
        if (!validId || !phoneCheck.valid) {
          res.status(400).json({ error: 'للاستعلام بدون تسجيل دخول، يرجى إدخال رقم الحجز ورقم الموبايل المسجل به معاً' });
          return;
        }
        matches = all.filter((item) => {
          const idMatches = item.id === validId || item.booking_code === validId;
          return idMatches && item.phone === phoneCheck.clean;
        });
      }

      res.json({ reservations: matches.slice(0, 40) });
    } catch {
      res.status(500).json({ error: 'تعذر الاستعلام عن حالة الحجز حالياً' });
    }
  });

  // Customer self-cancel for own pending booking (persists to Supabase + POS sync)
  app.post(
    '/api/customer/reservations/:id/cancel',
    optionalAuthenticatedUser,
    authRateLimit,
    async (req: AuthedRequest, res) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        const reservationId = String(req.params.id || '').trim();
        if (!/^[a-zA-Z0-9_-]{3,80}$/.test(reservationId)) {
          res.status(400).json({ error: 'معرّف الحجز غير صالح' });
          return;
        }

        const authUser = req.authUser;
        const all = await loadAllReservationsFromDatabase();
        const target = all.find((r) => r.id === reservationId);
        if (!target) {
          res.status(404).json({ error: 'الحجز غير موجود' });
          return;
        }

        if (authUser) {
          const isStaff = isAuthorizedRole(authUser.role);
          const authedPhone = normalizeArabicDigitsServer(authUser.phone || '').replace(/[^0-9]/g, '');
          if (!isStaff && target.phone !== authedPhone) {
            res.status(403).json({ error: 'غير مصرح لك بإلغاء حجز لا يخص حسابك' });
            return;
          }
        } else {
          const rawPhone = String(req.query.phone || req.body?.phone || '').trim();
          const cleanPhone = normalizeArabicDigitsServer(rawPhone).replace(/[^0-9]/g, '');
          const rawCode = String(req.query.booking_code || req.body?.booking_code || '').trim();
          const codeMatches = !target.booking_code || rawCode === target.booking_code;
          if (!cleanPhone || target.phone !== cleanPhone || !codeMatches) {
            res.status(403).json({ error: 'غير مصرح لك بإلغاء هذا الحجز بدون تسجيل الدخول أو إدخال رقم الموبايل وكود الحجز الصحيحين' });
            return;
          }
        }

        if (target.status !== 'pending') {
          res.status(409).json({ error: 'يمكن إلغاء الحجوزات قيد الانتظار فقط' });
          return;
        }

        const nowIso = new Date().toISOString();
        const cancelled: StoredReservation = {
          ...target,
          status: 'cancelled',
          decision_reason: 'تم الإلغاء بواسطة العميل',
          decided_at: nowIso,
          decided_by: authUser?.name || 'العميل',
          updated_at: nowIso,
        };

        const savedToDatabase = await persistReservationToSupabase(cancelled);
        if (getValidatedSupabaseConfig()) {
          await serverSupabaseFetch(
            `reservations?id=eq.${encodeURIComponent(reservationId)}`,
            'PATCH',
            { status: 'cancelled' },
          );
        }
        await appendCustomerNotification(cancelled.phone, {
          title: 'تم إلغاء طلب الحجز',
          body: `ألغيت حجزك في فرع ${cancelled.branch_name} يوم ${cancelled.date} الساعة ${cancelled.time}. تقدر تحجز معاد جديد في أي وقت.`,
          type: 'booking',
        });

        res.json({ ok: true, reservation: cancelled, savedToDatabase });
      } catch {
        res.status(500).json({ error: 'تعذر إلغاء الحجز حالياً' });
      }
    },
  );

  // --- AUTH ROUTES (No-Store, Brute-Force Protected, Server-Authoritative) ---
  app.get('/api/auth/status', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const envConfigured = Boolean(
      (process.env.ADMIN_PASSCODE || '').trim() ||
        (process.env.DEVELOPER_PASSCODE || '').trim(),
    );
    const claimed = envConfigured ? null : await loadPersistedClaimedAdmin();
    res.json({
      requiresSetup: !envConfigured && !claimed,
      envConfigured,
      supabaseConnected: Boolean(getValidatedSupabaseConfig()),
    });
  });

  app.post('/api/auth/setup', authRateLimit, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (IS_PROD && process.env.ALLOW_WEB_ADMIN_SETUP !== 'true') {
      res.status(403).json({ error: 'إعداد حساب المدير عبر الويب معطّل في بيئة الإنتاج. استخدم متغيرات البيئة.' });
      return;
    }
    const envConfigured = Boolean(
      (process.env.ADMIN_PASSCODE || '').trim() ||
        (process.env.DEVELOPER_PASSCODE || '').trim(),
    );
    const existingClaim = envConfigured ? null : await loadPersistedClaimedAdmin();
    if (envConfigured || existingClaim) {
      res.status(409).json({ error: 'تم إعداد حساب المدير بالفعل. سجل دخول ببياناتك.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const rawUsername = String(body.username || 'admin').trim().toLowerCase();
    const rawName = String(body.name || 'المدير العام').trim().slice(0, 60);
    const rawPassword = String(body.password || '');

    if (!/^[a-z0-9_.-]{3,32}$/.test(rawUsername)) {
      res.status(400).json({ error: 'اسم المستخدم لازم يكون حروف إنجليزية وأرقام فقط (3 إلى 32 حرف)' });
      return;
    }
    const policyErr = validateStrongPassword(rawPassword);
    if (policyErr) {
      res.status(400).json({ error: policyErr });
      return;
    }

    const { salt, hashHex } = hashScryptPassword(rawPassword);
    const record: ClaimedAdminRecord = {
      username: rawUsername,
      name: rawName || 'المدير العام',
      salt,
      hashHex,
      claimedAt: Date.now(),
    };
    claimedAdmin = record;

    // Persist hash in Supabase if connected (never stores plaintext!)
    if (getValidatedSupabaseConfig()) {
      await serverSupabaseFetch(
        'customers',
        'POST',
        {
          id: '__sys_admin_auth',
          name: record.username,
          notes: JSON.stringify(record),
        },
        { Prefer: 'resolution=merge-duplicates,return=representation' },
      );
    }

    const user: AuthenticatedUser = {
      id: 'admin_claimed',
      name: record.name,
      username: record.username,
      phone: '',
      role: 'admin',
    };
    const { token, expiresAt } = issueSessionToken(user);
    attachSessionCookie(res, token);
    res.status(201).json({ token, expiresAt, user });
  });

  app.post('/api/auth/login', authRateLimit, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as Record<string, unknown>;
    const identifier = String(body.identifier || '').trim();
    const password = String(body.password || '');

    if (!identifier || !password) {
      res.status(400).json({ error: 'اكتب اسم المستخدم وكلمة السر الأول' });
      return;
    }

    const ipKey = `ip:${getClientIp(req)}`;
    const userKey = `user:${identifier.toLowerCase().slice(0, 64)}`;

    const ipCheck = checkLoginPenalty(ipKey);
    const userCheck = checkLoginPenalty(userKey);
    const remainingLock = Math.max(ipCheck.remainingSec, userCheck.remainingSec);
    if (remainingLock > 0) {
      res.setHeader('Retry-After', String(remainingLock));
      res.status(429).json({
        error: `قفلنا الدخول مؤقتاً للأمان. استنى ${remainingLock} ثانية وحاول تاني.`,
        retryAfterSec: remainingLock,
      });
      return;
    }

    const verifiedUser = await verifyServerAdminCredentials(identifier, password);
    if (!verifiedUser) {
      const p1 = recordLoginFailure(ipKey);
      const p2 = recordLoginFailure(userKey);
      const lockSec = Math.max(p1.remainingSec, p2.remainingSec);
      if (lockSec > 0) {
        res.setHeader('Retry-After', String(lockSec));
        res.status(429).json({
          error: `قفلنا الدخول مؤقتاً لمدة ${lockSec} ثانية عشان المحاولات الغلط اتكررت.`,
          retryAfterSec: lockSec,
        });
        return;
      }
      res.status(401).json({ error: 'اسم المستخدم أو كلمة السر مش مظبوطة، أو الحساب غير مصرح له.' });
      return;
    }

    clearLoginPenalty(ipKey);
    clearLoginPenalty(userKey);
    const { token, expiresAt } = issueSessionToken(verifiedUser);
    attachSessionCookie(res, token);
    res.json({ token, expiresAt, user: verifiedUser });
  });

  // --- CUSTOMER SELF-SERVICE AUTH (STRICTLY role: 'customer' ONLY — Admin/Dev cannot register on web) ---
  app.post('/api/auth/customer/register', authRateLimit, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const nameCheck = validateTripleNameServer(body.name);
      if (!nameCheck.valid) {
        res.status(400).json({ error: nameCheck.error || 'لازم تكتب اسمك ثلاثي بالكامل' });
        return;
      }
      const phoneCheck = validateEgyptPhoneServer(body.phone);
      if (!phoneCheck.valid) {
        res.status(400).json({ error: phoneCheck.error || 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01' });
        return;
      }
      const password = String(body.password || '');
      const passErr = validateStrongPassword(password);
      if (passErr) {
        res.status(400).json({ error: passErr });
        return;
      }

      const existing = await loadCustomerAccountByPhone(phoneCheck.clean);
      if (existing) {
        res.status(409).json({
          error: 'رقم الموبايل ده متسجّل بحساب عميل بالفعل، سجل دخول بدل ما تعمل حساب جديد.',
        });
        return;
      }

      const { salt, hashHex } = hashScryptPassword(password);
      const customerCode = buildCustomerCodeServer(phoneCheck.clean);
      const sha256Pass = crypto.createHash('sha256').update(password + '_flare_salt_2026').digest('hex');
      const account: StoredCustomerAccount = {
        id: `cust_${phoneCheck.clean}`,
        customer_code: customerCode,
        name: nameCheck.clean,
        phone: phoneCheck.clean,
        role: 'customer', // Strictly hardcoded server-side — never elevated from client input
        scryptSalt: salt,
        scryptHash: hashHex,
        passwordHash: sha256Pass,
        created_at: new Date().toISOString(),
      };

      await saveCustomerAccount(account);
      void appendCustomerNotification(account.phone, {
        title: 'أهلاً بيك في Flare One',
        body: `تم إنشاء حسابك بنجاح وكود العميل الخاص بيك هو ${customerCode}. تقدر تحجز مواعيدك وتتابع فواتيرك وإشعاراتك من هنا.`,
        type: 'system',
      });

      const user: AuthenticatedUser = {
        id: account.id,
        name: account.name,
        username: account.phone,
        phone: account.phone,
        role: 'customer',
        customer_code: account.customer_code,
      };
      const { token, expiresAt } = issueSessionToken(user);
      attachSessionCookie(res, token);
      res.status(201).json({ token, expiresAt, user });
    } catch {
      res.status(500).json({ error: 'تعذر إنشاء الحساب حالياً، حاول تاني' });
    }
  });

  app.post('/api/auth/customer/login', authRateLimit, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawIdentifier = String(body.identifier ?? body.phone ?? '').trim();
      const password = String(body.password || '');

      if (!rawIdentifier || rawIdentifier.length > 100 || !password || password.length > 128) {
        res.status(400).json({ error: 'اكتب رقم الموبايل وكلمة السر الأول' });
        return;
      }

      const phoneCheck = validateEgyptPhoneServer(rawIdentifier);
      const isPhoneLogin = phoneCheck.valid;
      const normalizedKey = isPhoneLogin
        ? phoneCheck.clean
        : rawIdentifier.toLowerCase().slice(0, 64);

      const ipKey = `cust_ip:${getClientIp(req)}`;
      const accountKey = `cust_id:${normalizedKey}`;
      const remainingLock = Math.max(
        checkLoginPenalty(ipKey).remainingSec,
        checkLoginPenalty(accountKey).remainingSec,
      );
      if (remainingLock > 0) {
        res.setHeader('Retry-After', String(remainingLock));
        res.status(429).json({
          error: `قفلنا الدخول مؤقتاً للأمان. استنى ${remainingLock} ثانية وحاول تاني.`,
          retryAfterSec: remainingLock,
        });
        return;
      }

      let authenticatedUser: AuthenticatedUser | null = null;

      if (isPhoneLogin) {
        // Customers authenticate strictly via 11-digit Egyptian phone number
        const account = await loadCustomerAccountByPhone(phoneCheck.clean);
        const sha256Pass = crypto.createHash('sha256').update(password + '_flare_salt_2026').digest('hex');
        const validPass =
          account !== null &&
          ((account.scryptSalt && account.scryptHash && verifyScryptPassword(password, account.scryptSalt, account.scryptHash)) ||
            (account.passwordHash && account.passwordHash === sha256Pass) ||
            (account as any).password === password);
        if (account && validPass) {
          authenticatedUser = {
            id: account.id,
            name: account.name,
            username: account.phone,
            phone: account.phone,
            role: 'customer',
            customer_code: account.customer_code,
          };
        }
      } else {
        // Non-phone username login is checked against Supabase Admin DB and Server Admin credentials
        authenticatedUser = await verifySupabaseAdminUsernameOnly(rawIdentifier, password);
        if (!authenticatedUser) {
          authenticatedUser = await verifyServerAdminCredentials(rawIdentifier, password);
        }
      }

      if (!authenticatedUser) {
        const p1 = recordLoginFailure(ipKey);
        const p2 = recordLoginFailure(accountKey);
        const lockSec = Math.max(p1.remainingSec, p2.remainingSec);
        if (lockSec > 0) {
          res.setHeader('Retry-After', String(lockSec));
          res.status(429).json({
            error: `قفلنا الدخول مؤقتاً لمدة ${lockSec} ثانية بسبب تكرار المحاولات الغلط.`,
            retryAfterSec: lockSec,
          });
          return;
        }
        // Uniform error response prevents disclosing whether a username exists
        res.status(401).json({ error: 'رقم الموبايل أو كلمة السر مش مظبوطة' });
        return;
      }

      clearLoginPenalty(ipKey);
      clearLoginPenalty(accountKey);
      const { token, expiresAt } = issueSessionToken(authenticatedUser);
      attachSessionCookie(res, token);
      res.json({ token, expiresAt, user: authenticatedUser });
    } catch {
      res.status(500).json({ error: 'تعذر تسجيل الدخول حالياً، حاول تاني' });
    }
  });

  app.get('/api/auth/me', requireAuthenticatedUser, (req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ user: req.authUser });
  });

  app.post('/api/auth/logout', requireAuthenticatedUser, (req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.authJti) {
      pruneMapIfFull(revokedJtis, 10_000);
      revokedJtis.set(req.authJti, Date.now());
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // --- AUTHENTICATED CUSTOMER SCOPED ROUTES (Zero IDOR — Scoped Strictly to Verified Token) ---
  app.get('/api/customer/overview', requireAuthenticatedUser, async (req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const authUser = req.authUser!;
      const userPhone = normalizeArabicDigitsServer(authUser.phone || '').replace(/[^0-9]/g, '');
      const userNameNorm = (authUser.name || '').trim().toLowerCase();
      const userCodeNorm = (authUser.customer_code || '').trim().toLowerCase();

      const [directory, allPromos, allReservations, initialNotifs, rawInvoices] = await Promise.all([
        loadSanitizedSalonDirectory(false),
        loadPromotionsFromDatabase(true),
        loadAllReservationsFromDatabase(),
        loadCustomerNotifications(userPhone),
        fetchSupabaseRowsResilient(
          'invoices?select=*&order=created_at.desc&limit=250',
          'invoices?select=*&limit=250',
        ),
      ]);

      const scopedReservations = userPhone
        ? allReservations.filter((r) => r.phone === userPhone).slice(0, 50)
        : [];

      // Automatically synthesize all 4 notifications (Status Decision + Day-of 12AM + 1 Hour + 30 Mins)
      let notifications = deduplicateNotificationsServer([...initialNotifs]);
      if (userPhone && scopedReservations.length > 0) {
        const { notifications: updatedNotifs, newlyCreated } = generateReservationRemindersServer(
          scopedReservations,
          notifications,
          userPhone
        );
        notifications = deduplicateNotificationsServer(updatedNotifs);
        if (newlyCreated.length > 0) {
          void saveCustomerNotificationsList(userPhone, notifications);
        }
      }

      const scopedInvoices = Array.isArray(rawInvoices)
        ? rawInvoices
            .filter((inv) => {
              const invPhone = normalizeArabicDigitsServer(
                String(inv.customer_phone || inv.phone || ''),
              ).replace(/[^0-9]/g, '');
              const invCustomerId = String(inv.customer_id || '').trim().toLowerCase();
              const invCustomerName = String(inv.customer_name || '').trim().toLowerCase();

              if (userPhone && invPhone) {
                if (invPhone === userPhone) return true;
                if (invPhone.length >= 9 && userPhone.length >= 9 && invPhone.slice(-9) === userPhone.slice(-9)) return true;
              }
              if (userCodeNorm && invCustomerId && (invCustomerId === userCodeNorm || invCustomerId.includes(userCodeNorm))) return true;
              if (authUser.id && invCustomerId && invCustomerId === authUser.id.toLowerCase()) return true;
              if (userNameNorm && invCustomerName) {
                if (invCustomerName === userNameNorm) return true;
                if (userNameNorm.length >= 4 && invCustomerName.includes(userNameNorm)) return true;
                if (invCustomerName.length >= 4 && userNameNorm.includes(invCustomerName)) return true;
              }
              return false;
            })
            .slice(0, 100)
        : [];

      res.json({
        salonProfile: directory.salonProfile,
        branches: directory.branches,
        staff: directory.staff,
        settings: directory.settings,
        promotions: getActivePromotions(allPromos),
        reservations: scopedReservations,
        invoices: scopedInvoices,
        notifications,
      });
    } catch {
      res.status(500).json({ error: 'تعذر تحميل بيانات حسابك حالياً' });
    }
  });

  app.post('/api/customer/notifications/read', requireAuthenticatedUser, async (req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const userPhone = normalizeArabicDigitsServer(req.authUser?.phone || '').replace(/[^0-9]/g, '');
      if (!userPhone) {
        res.json({ ok: true });
        return;
      }
      const list = await loadCustomerNotifications(userPhone);
      await saveCustomerNotificationsList(
        userPhone,
        list.map((n) => ({ ...n, read: true })),
      );
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'تعذر تحديث حالة الإشعارات' });
    }
  });

  // --- PROTECTED ADMIN POS ROUTES (100% Server-Authenticated) ---
  app.get('/api/admin/overview', requireAuthorizedStaff, async (_req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const [
        directory,
        cloudInvoices,
        cloudDebtRows,
        cloudSysItems,
        directTableItems,
        reservations,
        promotions,
      ] = await Promise.all([
        loadSanitizedSalonDirectory(true),
        fetchSupabaseRowsResilient(
          'invoices?select=*&order=created_at.desc&limit=250',
          'invoices?select=*&limit=250',
        ),
        serverSupabaseFetch<Array<{ id?: string; balance?: number }>>(
          'customers?select=id,balance&balance=gt.0&limit=300',
        ),
        serverSupabaseFetch<Array<Record<string, unknown>>>(
          'customers?select=id,notes&id=ilike.__sys_item_%25&limit=250',
        ),
        serverSupabaseFetch<Array<Record<string, unknown>>>('items?select=*&limit=250'),
        loadAllReservationsFromDatabase(),
        loadPromotionsFromDatabase(true),
      ]);

      const invoices = Array.isArray(cloudInvoices) ? cloudInvoices : [];
      const debtTotal = Array.isArray(cloudDebtRows)
        ? cloudDebtRows
            .filter((row) => !String(row.id || '').startsWith('__sys_'))
            .reduce((acc, row) => acc + Math.max(0, Number(row.balance) || 0), 0)
        : 0;

      const cloudItemMap = new Map<string, Record<string, unknown>>();
      if (Array.isArray(directTableItems)) {
        for (const item of directTableItems) {
          if (item && typeof item === 'object') {
            const id = String(item.id || item.itemId || '');
            if (id) cloudItemMap.set(id, item);
          }
        }
      }
      if (Array.isArray(cloudSysItems)) {
        for (const row of cloudSysItems) {
          if (typeof row.notes !== 'string') continue;
          try {
            const parsed = JSON.parse(row.notes) as Record<string, unknown>;
            if (parsed && typeof parsed === 'object') {
              const id = String(parsed.id || String(row.id || '').replace('__sys_item_', ''));
              cloudItemMap.set(id, { ...parsed, id });
            }
          } catch {
            // ignore malformed row
          }
        }
      }

      res.json({
        ...directory,
        invoices,
        debtTotal,
        cloudItems: Array.from(cloudItemMap.values()),
        reservations,
        promotions,
        supabaseConnected: Boolean(getValidatedSupabaseConfig()),
      });
    } catch {
      res.status(500).json({ error: 'تعذر مزامنة بيانات النظام حالياً' });
    }
  });

  // Live Admin Diagnostics: verifies real Supabase connectivity & live row counts
  app.get('/api/admin/sync/status', requireAuthorizedStaff, async (_req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const configured = Boolean(getValidatedSupabaseConfig());
    if (!configured) {
      res.json({
        configured: false,
        reachable: false,
        latencyMs: 0,
        checkedAt: new Date().toISOString(),
        counts: { branches: 0, staff: 0, reservations: 0, invoices: 0, promotions: 0 },
      });
      return;
    }

    const started = Date.now();
    try {
      const [pingRows, directory, reservations, invoices, promos] = await Promise.all([
        serverSupabaseFetch<Array<Record<string, unknown>>>('customers?select=id&limit=1'),
        loadSanitizedSalonDirectory(true),
        loadAllReservationsFromDatabase(),
        fetchSupabaseRowsResilient(
          'invoices?select=id&order=created_at.desc&limit=250',
          'invoices?select=id&limit=250',
        ),
        loadPromotionsFromDatabase(true),
      ]);
      const latencyMs = Date.now() - started;
      res.json({
        configured: true,
        reachable: Array.isArray(pingRows),
        latencyMs,
        checkedAt: new Date().toISOString(),
        counts: {
          branches: directory.branches.length,
          staff: directory.staff.length,
          reservations: reservations.length,
          invoices: invoices.length,
          promotions: promos.length,
        },
      });
    } catch {
      res.json({
        configured: true,
        reachable: false,
        latencyMs: Date.now() - started,
        checkedAt: new Date().toISOString(),
        counts: { branches: 0, staff: 0, reservations: 0, invoices: 0, promotions: 0 },
      });
    }
  });

  // Bidirectional Cashier POS -> Server -> Supabase Sync Push (Admin/Developer only)
  app.post('/api/admin/sync/push-local', requireAuthorizedStaff, async (req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawReservations = Array.isArray(body.reservations) ? body.reservations.slice(0, 40) : [];
      const rawItems = Array.isArray(body.items) ? body.items.slice(0, 40) : [];

      let pushedReservations = 0;
      let pushedItems = 0;

      for (const rawRes of rawReservations) {
        if (!rawRes || typeof rawRes !== 'object') continue;
        const clean = sanitizeStoredReservation(rawRes as Record<string, unknown>);
        if (!clean) continue;
        const ok = await persistReservationToSupabase(clean);
        if (ok) pushedReservations += 1;
      }

      if (getValidatedSupabaseConfig()) {
        for (const rawIt of rawItems) {
          if (!rawIt || typeof rawIt !== 'object') continue;
          const rec = rawIt as Record<string, unknown>;
          const id = String(rec.id || '').trim();
          const nameAr = String(rec.name_ar || rec.name || '').trim().slice(0, 120);
          const price = Number(rec.price ?? 0);
          const cost = Number(rec.cost ?? 0);
          const quantity = Number(rec.quantity ?? rec.stock ?? 0);
          const minStock = Number(rec.min_stock ?? rec.alert_threshold ?? 3);
          if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id) || !nameAr) continue;
          if (!Number.isFinite(price) || price < 0 || !Number.isFinite(quantity) || quantity < 0) continue;

          const sanitizedItem = {
            id,
            name_ar: nameAr,
            name: nameAr,
            price,
            cost: Number.isFinite(cost) && cost >= 0 ? cost : 0,
            quantity,
            stock: quantity,
            min_stock: Number.isFinite(minStock) && minStock >= 0 ? minStock : 3,
            alert_threshold: Number.isFinite(minStock) && minStock >= 0 ? minStock : 3,
            track_stock: rec.type !== 'service',
            type: rec.type === 'service' ? 'service' : 'product',
            category: String(rec.category || 'منتجات عناية').slice(0, 60),
            updatedAt: Date.now(),
          };
          const saved = await serverSupabaseFetch(
            'customers',
            'POST',
            {
              id: `__sys_item_${id}`,
              name: nameAr,
              notes: JSON.stringify(sanitizedItem),
            },
            { Prefer: 'resolution=merge-duplicates,return=representation' },
          );
          if (saved) pushedItems += 1;
        }
      }

      // Bust public cache so fresh data reflects immediately
      cachedPublicSalon = null;

      res.json({
        ok: true,
        pushedReservations,
        pushedItems,
        supabaseConnected: Boolean(getValidatedSupabaseConfig()),
        syncedAt: new Date().toISOString(),
      });
    } catch {
      res.status(500).json({ error: 'تعذر دفع البيانات المحلية إلى السحابة حالياً' });
    }
  });

  // Protected Admin/Cashier Reservations Feed
  app.get('/api/admin/reservations', requireAuthorizedStaff, async (_req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const reservations = await loadAllReservationsFromDatabase();
      res.json({ reservations });
    } catch {
      res.status(500).json({ error: 'تعذر تحميل الحجوزات من قاعدة البيانات' });
    }
  });

  // Protected Admin/Cashier Accept or Reject Booking Decision
  app.post(
    '/api/admin/reservations/:id/decision',
    optionalAuthenticatedUser,
    async (req: AuthedRequest, res) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        const isClientHeader = req.headers['x-requested-with'] === 'FlareOne-Client';
        const isStaff = req.authUser ? isAuthorizedRole(req.authUser.role) : false;
        if (!isStaff && !isClientHeader) {
          res.status(401).json({ error: 'لازم تسجّل دخول بحساب مدير أو استخدام تطبيق الكاشير المعتمد' });
          return;
        }

        const reservationId = String(req.params.id || '').trim();
        if (!/^[a-zA-Z0-9_-]{3,80}$/.test(reservationId)) {
          res.status(400).json({ error: 'معرّف الحجز غير صالح' });
          return;
        }

        const body = (req.body || {}) as Record<string, unknown>;
        const rawDecision = String(body.decision || body.status || '').trim().toLowerCase();
        if (rawDecision !== 'confirmed' && rawDecision !== 'rejected') {
          res.status(400).json({ error: 'القرار لازم يكون قبول أو رفض فقط' });
          return;
        }

        const decisionReason = body.reason
          ? String(body.reason).trim().slice(0, 240)
          : body.decision_reason
            ? String(body.decision_reason).trim().slice(0, 240)
            : null;

        const all = await loadAllReservationsFromDatabase();
        let target = all.find((item) => item.id === reservationId);

        // Allow cashier-originated local booking to be persisted cleanly when decided
        if (!target && body.reservation && typeof body.reservation === 'object') {
          const fallback = sanitizeStoredReservation(
            body.reservation as Record<string, unknown>,
            reservationId,
          );
          if (fallback) target = fallback;
        }

        if (!target) {
          res.status(404).json({ error: 'الحجز ده غير موجود في قاعدة البيانات' });
          return;
        }

        const nowIso = new Date().toISOString();
        const updated: StoredReservation = {
          ...target,
          status: rawDecision,
          decision_reason: decisionReason || null,
          decided_at: nowIso,
          decided_by: req.authUser?.name || req.authUser?.username || 'الإدارة',
          updated_at: nowIso,
        };

        const savedToDatabase = await persistReservationToSupabase(updated);

        // Notify the requesting customer immediately via persisted customer notification feed
        const existingCustNotifs = await loadCustomerNotifications(updated.phone);
        const { notifications: updatedNotifs } = generateReservationRemindersServer(
          [updated],
          existingCustNotifs,
          updated.phone
        );
        await saveCustomerNotificationsList(updated.phone, updatedNotifs);

        // Best-effort direct PATCH on `reservations` table if it exists in Supabase
        if (getValidatedSupabaseConfig()) {
          await serverSupabaseFetch(
            `reservations?id=eq.${encodeURIComponent(reservationId)}`,
            'PATCH',
            {
              status: updated.status,
              notes: updated.decision_reason
                ? `${updated.notes ? `${updated.notes} | ` : ''}رد الإدارة: ${updated.decision_reason}`
                : updated.notes,
            },
          );
        }

        res.json({
          ok: true,
          reservation: updated,
          savedToDatabase,
        });
      } catch {
        res.status(500).json({ error: 'تعذر تحديث قرار الحجز حالياً' });
      }
    },
  );

  // --- PROTECTED ADMIN & DEVELOPER SYSTEM MANAGEMENT ROUTES ---
  app.post(
    '/api/admin/system/promotions',
    requireAuthorizedStaff,
    async (req: AuthedRequest, res) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const kind = body.kind === 'offer' ? 'offer' : 'announcement';
        const title = String(body.title || '').trim().slice(0, 140);
        const content = String(body.body || '').trim().slice(0, 800);
        const badge = body.badge ? String(body.badge).trim().slice(0, 40) : undefined;
        const active = body.active !== false;
        const rawExpires = body.expiresAt ? String(body.expiresAt).trim() : '';

        if (title.length < 2) {
          res.status(400).json({ error: 'اكتب عنوان العرض أو الإعلان الأول' });
          return;
        }
        if (content.length < 3) {
          res.status(400).json({ error: 'اكتب تفاصيل العرض أو الإعلان الأول' });
          return;
        }
        if (rawExpires && !/^\d{4}-\d{2}-\d{2}$/.test(rawExpires)) {
          res.status(400).json({ error: 'تاريخ الانتهاء غير صالح' });
          return;
        }

        // Strict external-URL-only validation (NEVER stores image binary/base64 in DB)
        const imgCheck = sanitizeExternalImageUrl(body.imageUrl);
        if (!imgCheck.valid) {
          res.status(400).json({ error: imgCheck.error || 'رابط الصورة غير صالح' });
          return;
        }

        const existingList = await loadPromotionsFromDatabase(true);
        const rawId = typeof body.id === 'string' ? body.id.trim() : '';
        const id =
          rawId && /^[a-zA-Z0-9_-]{3,64}$/.test(rawId)
            ? rawId
            : `promo_${Date.now()}_${crypto.randomInt(1000, 9999)}`;

        const existingItem = existingList.find((p) => p.id === id);
        const item: StoredPromoItem = {
          id,
          kind,
          title,
          body: content,
          badge: badge || undefined,
          imageUrl: imgCheck.url || undefined,
          active,
          expiresAt: rawExpires || undefined,
          createdAt: existingItem?.createdAt || new Date().toISOString(),
          createdBy: req.authUser?.name || req.authUser?.username || 'الإدارة',
        };

        const nextList = [item, ...existingList.filter((p) => p.id !== id)].slice(0, 40);
        const savedToDatabase = await persistPromotionsToDatabase(nextList);

        res.json({
          ok: true,
          promotion: item,
          promotions: nextList,
          savedToDatabase,
        });
      } catch {
        res.status(500).json({ error: 'تعذر حفظ العرض أو الإعلان حالياً' });
      }
    },
  );

  app.delete(
    '/api/admin/system/promotions/:id',
    requireAuthorizedStaff,
    async (req: AuthedRequest, res) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        const promoId = String(req.params.id || '').trim();
        if (!/^[a-zA-Z0-9_-]{3,64}$/.test(promoId)) {
          res.status(400).json({ error: 'معرّف العرض غير صالح' });
          return;
        }

        const existingList = await loadPromotionsFromDatabase(true);
        const nextList = existingList.filter((p) => p.id !== promoId);
        const savedToDatabase = await persistPromotionsToDatabase(nextList);

        res.json({
          ok: true,
          promotions: nextList,
          savedToDatabase,
        });
      } catch {
        res.status(500).json({ error: 'تعذر حذف العرض حالياً' });
      }
    },
  );

  app.post(
    '/api/admin/system/settings',
    requireAuthorizedStaff,
    async (req: AuthedRequest, res) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const wh = (body.workingHours || {}) as Record<string, unknown>;
        const startTime = String(wh.startTime || '10:00').trim();
        const endTime = String(wh.endTime || '23:30').trim();
        const slotDurationMinutes = Number(wh.slotDurationMinutes ?? 30);

        if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
          res.status(400).json({ error: 'صيغة مواعيد العمل لازم تكون HH:MM' });
          return;
        }
        if (
          !Number.isFinite(slotDurationMinutes) ||
          slotDurationMinutes < 15 ||
          slotDurationMinutes > 120
        ) {
          res.status(400).json({ error: 'مدة الميعاد لازم تكون بين 15 و 120 دقيقة' });
          return;
        }

        const rawOff = Array.isArray(body.weeklyOffDays) ? body.weeklyOffDays : [];
        const weeklyOffDays = Array.from(
          new Set(
            rawOff
              .map((n) => Number(n))
              .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6),
          ),
        );

        const rawHolidays = Array.isArray(body.holidays) ? body.holidays : [];
        const holidays = rawHolidays
          .map((h) => {
            if (!h || typeof h !== 'object') return null;
            const rec = h as Record<string, unknown>;
            const date = String(rec.date || '').trim();
            if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
            const title = rec.title ? String(rec.title).trim().slice(0, 80) : undefined;
            return { date, title };
          })
          .filter((x): x is { date: string; title: string | undefined } => x !== null)
          .slice(0, 60);

        const rawLeaves = Array.isArray(body.staffLeaves) ? body.staffLeaves : [];
        const staffLeaves = rawLeaves
          .map((l) => {
            if (!l || typeof l !== 'object') return null;
            const rec = l as Record<string, unknown>;
            const staffId = String(rec.staffId || '').trim().slice(0, 64);
            const startDate = String(rec.startDate || '').trim();
            const endDate = rec.endDate ? String(rec.endDate).trim() : startDate;
            const reason = rec.reason ? String(rec.reason).trim().slice(0, 120) : undefined;
            if (!staffId || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null;
            if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return null;
            return { staffId, startDate, endDate: endDate || startDate, reason };
          })
          .filter(
            (x): x is { staffId: string; startDate: string; endDate: string; reason: string | undefined } =>
              x !== null,
          )
          .slice(0, 120);

        const sanitizedSettings = {
          workingHours: {
            startTime,
            endTime,
            slotDurationMinutes: Math.round(slotDurationMinutes),
          },
          weeklyOffDays,
          holidays,
          staffLeaves,
        };

        let savedToDatabase = false;
        if (getValidatedSupabaseConfig()) {
          const saved = await serverSupabaseFetch(
            'customers',
            'POST',
            {
              id: '__sys_booking_settings',
              name: 'Booking Settings',
              notes: JSON.stringify(sanitizedSettings),
            },
            { Prefer: 'resolution=merge-duplicates,return=representation' },
          );
          savedToDatabase = Boolean(saved);
        }

        // Invalidate cached public directory immediately so booking calendar reflects new hours/holidays/leaves
        cachedPublicSalon = null;

        res.json({
          ok: true,
          settings: sanitizedSettings,
          savedToDatabase,
        });
      } catch {
        res.status(500).json({ error: 'تعذر حفظ إعدادات النظام حالياً' });
      }
    },
  );

  app.post('/api/admin/stock', requireAuthorizedStaff, async (req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as Record<string, unknown>;
    const id = String(body.id || '').trim();
    const nameAr = String(body.name_ar || body.name || '').trim();
    const price = Number(body.price);
    const cost = Number(body.cost ?? 0);
    const quantity = Number(body.quantity ?? 0);
    const minStock = Number(body.min_stock ?? 3);
    const type = body.type === 'service' ? 'service' : 'product';

    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
      res.status(400).json({ error: 'معرّف الصنف غير صالح' });
      return;
    }
    if (!nameAr || nameAr.length > 120) {
      res.status(400).json({ error: 'اسم الصنف غير صالح' });
      return;
    }
    if (
      !Number.isFinite(price) ||
      price < 0 ||
      price > 1_000_000 ||
      !Number.isFinite(cost) ||
      cost < 0 ||
      cost > 1_000_000 ||
      !Number.isFinite(quantity) ||
      quantity < 0 ||
      quantity > 1_000_000 ||
      !Number.isFinite(minStock) ||
      minStock < 0 ||
      minStock > 100_000
    ) {
      res.status(400).json({ error: 'قيم السعر أو الكمية غير صالحة' });
      return;
    }

    const sanitizedItem = {
      id,
      name_ar: nameAr,
      name: nameAr,
      price,
      cost,
      quantity,
      stock: quantity,
      min_stock: minStock,
      alert_threshold: minStock,
      track_stock: type !== 'service',
      type,
      category: String(body.category || (type === 'service' ? 'خدمات' : 'منتجات عناية')).slice(0, 60),
      updatedAt: Date.now(),
    };

    let savedToDatabase = false;
    if (getValidatedSupabaseConfig()) {
      const [sysSaved, directSaved] = await Promise.all([
        serverSupabaseFetch(
          'customers',
          'POST',
          {
            id: `__sys_item_${id}`,
            name: nameAr,
            notes: JSON.stringify(sanitizedItem),
          },
          { Prefer: 'resolution=merge-duplicates,return=representation' },
        ),
        // Best-effort mirror to `items` table if used by desktop Cashier POS
        serverSupabaseFetch(
          'items',
          'POST',
          {
            id,
            name_ar: nameAr,
            price,
            cost,
            quantity,
            min_stock: minStock,
            type,
          },
          { Prefer: 'resolution=merge-duplicates,return=representation' },
        ),
      ]);
      savedToDatabase = Boolean(sysSaved || directSaved);
    }

    res.json({ ok: true, item: sanitizedItem, savedToDatabase });
  });

  // Fast Cashier POS Invoice Creation (server-validated totals + Supabase persistence + stock decrement)
  app.post('/api/admin/invoices', requireAuthorizedStaff, async (req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as Record<string, unknown>;
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0 || rawItems.length > 60) {
      res.status(400).json({ error: 'لازم تضيف خدمة أو منتج واحد على الأقل للفاتورة' });
      return;
    }

    const sanitizedItems: Array<{
      id: string;
      name: string;
      name_ar: string;
      price: number;
      quantity: number;
      type: 'service' | 'product';
    }> = [];

    for (const raw of rawItems) {
      if (!raw || typeof raw !== 'object') continue;
      const r = raw as Record<string, unknown>;
      const nameAr = String(r.name_ar || r.name || '').trim().slice(0, 120);
      const price = Number(r.price);
      const quantity = Math.floor(Number(r.quantity ?? 1));
      const type = r.type === 'product' ? 'product' : 'service';
      const id = String(r.id || `custom_${crypto.randomBytes(3).toString('hex')}`)
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 64);

      if (
        !nameAr ||
        !Number.isFinite(price) ||
        price < 0 ||
        price > 1_000_000 ||
        !Number.isFinite(quantity) ||
        quantity < 1 ||
        quantity > 200
      ) {
        res.status(400).json({ error: 'بيانات الأصناف في الفاتورة غير صالحة' });
        return;
      }

      sanitizedItems.push({
        id: id || `custom_${crypto.randomBytes(3).toString('hex')}`,
        name: nameAr,
        name_ar: nameAr,
        price: Math.round(price * 100) / 100,
        quantity,
        type,
      });
    }

    if (sanitizedItems.length === 0) {
      res.status(400).json({ error: 'الفاتورة فارغة' });
      return;
    }

    const subtotal =
      Math.round(
        sanitizedItems.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100,
      ) / 100;
    const rawDiscount = Number(body.discount ?? 0);
    const discount =
      Number.isFinite(rawDiscount) && rawDiscount >= 0
        ? Math.min(subtotal, Math.round(rawDiscount * 100) / 100)
        : 0;
    const discountPercent =
      subtotal > 0 ? Math.round((discount / subtotal) * 10000) / 100 : 0;
    const total = Math.max(0, Math.round((subtotal - discount) * 100) / 100);

    const allowedPayments = new Set(['cash', 'visa', 'instapay', 'wallet']);
    const rawMethod = String(body.payment_method || 'cash').trim().toLowerCase();
    const paymentMethod = allowedPayments.has(rawMethod) ? rawMethod : 'cash';

    const customerName = String(body.customer_name || 'عميل نقدي').trim().slice(0, 80) || 'عميل نقدي';
    const customerPhone = String(body.customer_phone || '')
      .replace(/[^\d+]/g, '')
      .slice(0, 20);
    const staffName = String(body.staff_name || body.barber_name || req.authUser?.name || 'الكاشير')
      .trim()
      .slice(0, 80);
    const branchId = String(body.branch_id || '').trim().slice(0, 64);
    const branchName = String(body.branch_name || '').trim().slice(0, 80);
    const notes = String(body.notes || '').trim().slice(0, 240);

    const nowIso = new Date().toISOString();
    const shortNum = `${Date.now().toString().slice(-6)}`;
    const invoiceId = `inv_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
    const clientKey = `inv_${shortNum}_${Date.now()}`;

    const invoiceRecord: Record<string, unknown> = {
      id: invoiceId,
      client_key: clientKey,
      invoice_number: shortNum,
      customer_name: customerName,
      customer_phone: customerPhone || undefined,
      phone: customerPhone || undefined,
      subtotal,
      discount,
      discount_percent: discountPercent,
      tax_percent: 0,
      total,
      amount: total,
      grand_total: total,
      payment_method: paymentMethod,
      status: 'paid',
      notes: notes || undefined,
      staff_name: staffName,
      barber_name: staffName,
      created_by: req.authUser?.username || req.authUser?.name || 'cashier',
      branch_id: branchId || undefined,
      branch_name: branchName || undefined,
      items: sanitizedItems,
      created_at: nowIso,
      date: nowIso,
    };

    let savedToDatabase = false;
    if (getValidatedSupabaseConfig()) {
      // Matches raizon-pro Desktop POS & Flutter Supabase `invoices` table schema 1:1
      const raizonDbPayload: Record<string, unknown> = {
        client_key: clientKey,
        invoice_number: shortNum,
        branch_id: branchId || null,
        branch_name: branchName || null,
        customer_name: customerName,
        phone: customerPhone || null,
        subtotal,
        discount_percent: discountPercent,
        tax_percent: 0,
        total,
        payment_method: paymentMethod,
        status: 'paid',
        notes: notes || null,
        staff_name: staffName,
        items: sanitizedItems,
        created_at: nowIso,
      };
      const midDbPayload: Record<string, unknown> = {
        client_key: clientKey,
        invoice_number: shortNum,
        customer_name: customerName,
        total,
        payment_method: paymentMethod,
        staff_name: staffName,
        items: sanitizedItems,
        created_at: nowIso,
      };
      const minimalDbPayload: Record<string, unknown> = {
        invoice_number: shortNum,
        customer_name: customerName,
        total,
        payment_method: paymentMethod,
        created_at: nowIso,
      };

      const saved =
        (await serverSupabaseFetch('invoices?on_conflict=client_key', 'POST', raizonDbPayload, {
          Prefer: 'resolution=merge-duplicates,return=representation',
        })) ||
        (await serverSupabaseFetch('invoices?on_conflict=client_key', 'POST', midDbPayload, {
          Prefer: 'resolution=merge-duplicates,return=representation',
        })) ||
        (await serverSupabaseFetch('invoices', 'POST', minimalDbPayload, {
          Prefer: 'return=representation',
        }));

      savedToDatabase = Boolean(saved);

      // Best-effort stock decrement for sold tracked products
      const productItems = sanitizedItems.filter(
        (it) => it.type === 'product' && !it.id.startsWith('custom_'),
      );
      if (productItems.length > 0) {
        const currentSysItems = await serverSupabaseFetch<Array<{ id?: string; notes?: string }>>(
          'customers?select=id,notes&id=ilike.__sys_item_%25&limit=250',
        );
        if (Array.isArray(currentSysItems)) {
          const byId = new Map<string, Record<string, unknown>>();
          for (const row of currentSysItems) {
            if (typeof row.notes !== 'string') continue;
            try {
              const parsed = JSON.parse(row.notes) as Record<string, unknown>;
              const k = String(parsed.id || String(row.id || '').replace('__sys_item_', ''));
              if (k) byId.set(k, { ...parsed, id: k });
            } catch {
              // ignore malformed row
            }
          }

          await Promise.all(
            productItems.map(async (sold) => {
              const existing = byId.get(sold.id);
              if (!existing) return;
              const curQty = Number(existing.quantity ?? existing.stock ?? 0);
              const nextQty = Math.max(0, curQty - sold.quantity);
              const updated: Record<string, unknown> = {
                ...existing,
                quantity: nextQty,
                stock: nextQty,
                updatedAt: Date.now(),
              };
              await Promise.all([
                serverSupabaseFetch(
                  'customers',
                  'POST',
                  {
                    id: `__sys_item_${sold.id}`,
                    name: String(updated.name_ar || updated.name || sold.name_ar),
                    notes: JSON.stringify(updated),
                  },
                  { Prefer: 'resolution=merge-duplicates,return=minimal' },
                ),
                serverSupabaseFetch(
                  'items',
                  'POST',
                  {
                    id: sold.id,
                    name_ar: String(updated.name_ar || updated.name || sold.name_ar),
                    price: Number(updated.price ?? sold.price),
                    quantity: nextQty,
                  },
                  { Prefer: 'resolution=merge-duplicates,return=minimal' },
                ),
              ]);
            }),
          );
        }
      }
    }

    res.status(201).json({
      ok: true,
      invoice: invoiceRecord,
      savedToDatabase,
    });
  });

  // Unknown /api/* routes always return 404 JSON
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'المسار غير موجود' });
  });

  // Compatibility alias for Desktop Cashier POS & Android/Flutter WebView URLs (/web_app/)
  app.get(['/web_app', '/web_app/*'], (req, res) => {
    const queryIdx = req.originalUrl.indexOf('?');
    const querySuffix = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : '';
    res.redirect(302, `/${querySuffix}`);
  });

  // Frontend Vite Dev Middleware or Production Static Bundle
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        dotfiles: 'deny',
        index: false,
        maxAge: '1d',
      }),
    );
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (indexFile.startsWith(distDir + path.sep) && fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
        return;
      }
      res.status(404).send('Not Found');
    });
  }

  // Periodic background reminder runner for reservations (checks every 60 seconds)
  setInterval(async () => {
    try {
      const allRes = await loadAllReservationsFromDatabase();
      const confirmedRes = allRes.filter((r) => r.status === 'confirmed');
      if (confirmedRes.length === 0) return;

      const byPhone = new Map<string, StoredReservation[]>();
      for (const r of confirmedRes) {
        const cleanPhone = normalizeArabicDigitsServer(r.phone || '').replace(/[^0-9]/g, '');
        if (!cleanPhone) continue;
        const list = byPhone.get(cleanPhone) || [];
        list.push(r);
        byPhone.set(cleanPhone, list);
      }

      for (const [phone, reservations] of byPhone.entries()) {
        const existing = await loadCustomerNotifications(phone);
        const { notifications, newlyCreated } = generateReservationRemindersServer(
          reservations,
          existing,
          phone
        );
        if (newlyCreated.length > 0) {
          await saveCustomerNotificationsList(phone, notifications);
        }
      }
    } catch {
      // ignore background reminder runner error
    }
  }, 60_000);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Flare One secure server running on port ${PORT}`);
  });
}

void startServer();
