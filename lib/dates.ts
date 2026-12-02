// تواريخ الفواتير بصيغة موحّدة YYYY-MM-DD
// السبب: المقارنة على السيرفر نصية (date_from/date_to) فتنكسر مع DD/MM/YYYY،
// وأيضاً حتى تعمل محلياً `new Date(inv.date)` وفلاتر Flutter بنفس الشكل.
const ISO_RE = /^\d{4}[-/]\d{2}[-/]\d{2}/;
const LEGACY_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

/** يُحوّل أي صيغة تاريخ معروفة إلى YYYY-MM-DD محلي (يقبل ISO و DD/MM/YYYY). */
export const toIsoDate = (value?: string | Date | null, timestamp?: number): string => {
    if (value instanceof Date && !isNaN(value.getTime())) {
        const d = value;
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    const text = (typeof value === 'string' ? value : '').trim();
    if (ISO_RE.test(text)) return text.slice(0, 10).replace(/\//g, '-');
    const legacy = LEGACY_RE.exec(text);
    if (legacy) {
        const [, day, month, year] = legacy;
        return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }
    const fromText = Date.parse(text);
    const ts = typeof timestamp === 'number' && isFinite(timestamp) && timestamp > 0
        ? timestamp
        : (isFinite(fromText) ? fromText : Date.now());
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** تاريخ اليوم المحلي YYYY-MM-DD. */
export const localIsoToday = (): string => toIsoDate(null, Date.now());

/** يُحوّل التاريخ إلى كائن Date محلي (ISO يُفسَّر كيوم محلي لا UTC). */
export const parseInvoiceDate = (value: string): Date => {
    if (!value) return new Date();
    const normalized = (value || '').trim().replace(/\//g, '-');
    if (ISO_RE.test(normalized)) {
        const [y, m, d] = normalized.slice(0, 10).split('-').map(Number);
        return new Date(y, (m || 1) - 1, d || 1);
    }
    const legacy = LEGACY_RE.exec(value);
    if (legacy) {
        const [, day, month, year] = legacy;
        return new Date(Number(year), Number(month) - 1, Number(day));
    }
    const parsed = new Date(value);
    return isNaN(parsed.getTime()) ? new Date() : parsed;
};

/**
 * صيغة الوقت الموحدة للمواعيد: 12:00 | PM
 */
export const formatAppointmentTime = (timeStr?: string): string => {
    if (!timeStr) return '-';
    let s = String(timeStr).trim();
    s = s.replace(/\s*م\s*$/, ' PM').replace(/\s*ص\s*$/, ' AM');
    if (s.includes(' | ')) return s;
    const m = s.match(/^(\d{1,2}:\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
    if (m) {
        const hhmm = m[1];
        const period = m[2] ? m[2].toUpperCase() : '';
        return period ? `${hhmm} | ${period}` : hhmm;
    }
    if (/[\s]+[Pp][Mm]/.test(s)) return s.replace(/[\s]+[Pp][Mm]/, ' | PM');
    if (/[\s]+[Aa][Mm]/.test(s)) return s.replace(/[\s]+[Aa][Mm]/, ' | AM');
    return s;
};

/**
 * صيغة التاريخ الموحدة للمواعيد: D/M/YYYY
 */
export const formatAppointmentDate = (dateStr?: string): string => {
    if (!dateStr) return '-';
    try {
        if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
            const [y, m, d] = dateStr.slice(0, 10).split('-');
            return `${parseInt(d, 10)}/${parseInt(m, 10)}/${y}`;
        }
    } catch {}
    return dateStr;
};

/**
 * تحويل أي صيغة وقت (12h عربي أو إنجليزي أو 24h) إلى إجمالي الدقائق منذ منتصف الليل لمقارنة دقيقة وموحدة تمنع تداخل المواعيد
 */
export const timeStringToMinutes = (timeStr?: string | null): number | null => {
    if (!timeStr) return null;
    let s = String(timeStr)
        .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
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
};

/**
 * فحص تطابق الحلاقين بدقة مع تجاهل البادئات والهمزات لمنع التداخل
 */
export const normalizeStaffName = (name?: string | null): string => {
    return String(name || '')
        .trim()
        .toLowerCase()
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/[ىي]/g, 'ي')
        .replace(/^(كابتن|حلاق|المصفف|مصفف|الاستاذ|أستاذ|دكتور)\s+/g, '')
        .replace(/\s+/g, ' ');
};

