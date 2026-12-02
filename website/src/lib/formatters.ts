import type { Invoice, InvoiceLineItem } from '../types';

export const AR_MONTHS_SHORT = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

export const AR_WEEKDAYS_SHORT = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

const PLACEHOLDER_NAMES = [
  'unnamed',
  'n/a',
  'na',
  'null',
  'undefined',
];

export function isUsableDisplayName(value: unknown): boolean {
  const s = String(value ?? '').trim();
  if (s.length < 1) return false;
  const lower = s.toLowerCase();
  if (PLACEHOLDER_NAMES.includes(lower)) return false;
  return true;
}

export function fmtMoney(value: number | string | undefined | null): string {
  return Number(value || 0).toLocaleString('en-US');
}

export function invoiceAmount(inv: Invoice): number {
  return Number(inv.total ?? inv.amount ?? inv.grand_total ?? 0) || 0;
}

export function parseInvoiceDate(inv: Invoice | null | undefined): Date | null {
  if (!inv) return null;
  const raw = inv.created_at || inv.date || inv.updated_at || '';
  if (!raw) return null;
  const d = new Date(raw);
  if (!isNaN(d.getTime())) return d;
  const fallback = new Date(String(raw).replace(' ', 'T'));
  return isNaN(fallback.getTime()) ? null : fallback;
}

export function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function fmtInvoiceDay(d: Date | null): string {
  if (!d) return '—';
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (sameDay) return `النهاردة · ${time}`;
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return `إمبارح · ${time}`;
  return `${d.getDate()} ${AR_MONTHS_SHORT[d.getMonth()]} · ${time}`;
}

export function getPaymentKind(method?: string): 'cash' | 'bank' | 'wallet' {
  const m = String(method || '').toLowerCase();
  if (
    m.includes('insta') ||
    m.includes('انستا') ||
    m.includes('إنستا') ||
    m.includes('card') ||
    m.includes('visa') ||
    m.includes('credit') ||
    m.includes('bank') ||
    m.includes('بنك') ||
    m.includes('فيزا') ||
    m.includes('شبكة')
  ) {
    return 'bank';
  }
  if (
    m.includes('wallet') ||
    m.includes('محفظ') ||
    m.includes('محافظ') ||
    m.includes('فودافون') ||
    m.includes('vodafone') ||
    m.includes('orange') ||
    m.includes('etisalat') ||
    m.includes('اتصالات') ||
    m.includes('أورانج')
  ) {
    return 'wallet';
  }
  return 'cash';
}

export function formatPaymentMethodLabel(method?: string): string {
  if (!method) return 'كاش';
  const m = String(method).toLowerCase().trim();
  if (m === 'cash' || m === 'كاش' || m === 'نقدي' || m === 'نقدية') return 'كاش';
  if (
    m.includes('insta') ||
    m.includes('انستا') ||
    m.includes('إنستا') ||
    m.includes('card') ||
    m.includes('visa') ||
    m.includes('credit') ||
    m.includes('شبكة') ||
    m.includes('فيزا') ||
    m.includes('بنك') ||
    m.includes('bank')
  ) {
    return 'إنستا / فيزا';
  }
  if (
    m.includes('wallet') ||
    m.includes('محفظ') ||
    m.includes('محافظ') ||
    m.includes('vodafone') ||
    m.includes('فودافون') ||
    m.includes('orange') ||
    m.includes('etisalat')
  ) {
    return 'محافظ';
  }
  if (m.includes('mixed') || m.includes('مقسم') || m.includes('مختلط')) return 'دفع مقسّم';
  return 'كاش';
}

export function formatAppointmentDate(dateStr?: string): string {
  if (!dateStr) return '—';
  try {
    const parts = String(dateStr).split('-');
    if (parts.length === 3) {
      const y = parts[0];
      const m = parseInt(parts[1], 10);
      const d = parseInt(parts[2], 10);
      return `${d}/${m}/${y}`;
    }
  } catch {
    // ignore
  }
  return dateStr;
}

export function formatAppointmentTime(timeStr?: string): string {
  if (!timeStr) return '—';
  let s = String(timeStr).trim();
  s = s.replace(/\s*م\s*$/, ' PM').replace(/\s*ص\s*$/, ' AM');
  // Already in canonical "HH:MM | AM/PM" format
  const piped = s.match(/^(\d{1,2}):(\d{2})\s*\|\s*(AM|PM)$/i);
  if (piped) {
    const hh = String(parseInt(piped[1], 10)).padStart(2, '0');
    return `${hh}:${piped[2]} | ${piped[3].toUpperCase()}`;
  }
  const match = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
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
    return `${String(hour).padStart(2, '0')}:${min} | ${period}`;
  }
  return s;
}

export function formatArabicFullDate(isoDate?: string): string {
  if (!isoDate) return '';
  try {
    const parts = isoDate.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return `${AR_WEEKDAYS_SHORT[d.getDay()]}، ${d.getDate()} ${AR_MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
  } catch {
    return isoDate;
  }
}

export function parseInvoiceItems(items: Invoice['items']): InvoiceLineItem[] {
  if (Array.isArray(items)) return items;
  if (typeof items === 'string') {
    try {
      const parsed = JSON.parse(items);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function parseAppointmentEpoch(dateStr?: string, timeStr?: string): number | null {
  if (!dateStr || !timeStr) return null;
  try {
    const rawDate = String(dateStr).trim();
    let y = 0,
      m = 0,
      d = 0;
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

export function isSameLocalDay(epochMs: number, targetMs: number): boolean {
  const d1 = new Date(epochMs);
  const d2 = new Date(targetMs);
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

export function playChime(type: 'success' | 'alert' | 'tap' = 'success'): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'alert') {
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(310, ctx.currentTime + 0.16);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.005, ctx.currentTime + 0.18);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } else if (type === 'tap') {
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.005, ctx.currentTime + 0.06);
      osc.start();
      osc.stop(ctx.currentTime + 0.07);
    } else {
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.005, ctx.currentTime + 0.22);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    }
  } catch {
    // ignore audio restrictions
  }
}
