/**
 * أدوات موحدة وآمنة لمطابقة العملاء وأرقام الهواتف ومنع أي تداخل بين السجلات
 * أو تصادم المعرّفات القديمة (< 100000) عبر جميع صفحات النظام.
 */

export const normalizeCustomerName = (name?: string | null): string =>
  (name || '').trim().replace(/\s+/g, ' ').toLowerCase();

export const normalizePhoneKey = (phone?: string | null): string => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0020') && digits.length >= 14) return '0' + digits.slice(4);
  if (digits.startsWith('20') && digits.length === 12) return '0' + digits.slice(2);
  return digits;
};

export const isWalkInCustomerName = (name?: string | null): boolean => {
  const n = normalizeCustomerName(name);
  return (
    !n ||
    n === 'عميل نقدي' ||
    n === 'نقدي' ||
    n === 'عميل' ||
    n === 'walk-in' ||
    n === 'cash customer' ||
    n === 'guest'
  );
};

export interface CustomerLike {
  id?: number | string | null;
  name?: string | null;
}

export interface CustomerRecordLike {
  customerId?: number | string | null;
  customerName?: string | null;
}

/**
 * يتحقق مما إذا كانت الفاتورة أو السداد يعود فعلياً لهذا العميل:
 * - إذا حمل السجل `customerId > 0`: يطابق بالمعرّف فقط، مع حماية إضافية ضد تصادم
 *   المعرّفات التاريخية القديمة (`< 100000`) باستبعاد أي سجل يحمل اسم عميل آخر مختلف تماماً.
 * - لا يلجأ للاسم أبداً إلا عند `allowNameFallback = true` وللسجلات التي بلا `customerId` وليست لعميل نقدي عام.
 */
export const belongsToCustomer = (
  record: CustomerRecordLike | null | undefined,
  customer: CustomerLike | null | undefined,
  allowNameFallback = false
): boolean => {
  if (!record || !customer) return false;
  const cid = Number(customer.id) || 0;
  const recCid = Number(record.customerId) || 0;
  const cName = normalizeCustomerName(customer.name);
  const rName = normalizeCustomerName(record.customerName);

  if (recCid > 0) {
    if (cid <= 0 || recCid !== cid) return false;
    if (cid < 100000 && cName && rName && rName !== cName) return false;
    return true;
  }

  if (allowNameFallback && cName && !isWalkInCustomerName(cName) && rName && rName === cName) {
    return true;
  }
  return false;
};
