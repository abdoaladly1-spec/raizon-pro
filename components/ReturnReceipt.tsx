// إيصال المرتجع الحراري الاحترافي — مطابق لفاتورة المبيعات 100% بخط Tahoma والأبيض والأسود
// متوافق مع طابعات البون الحرارية 80mm و 58mm و A4، مع التظليل وتنسيق الفاتورة الأصلي

import React, { useEffect } from 'react';
import { useApp } from '../context/AppContext';
import type { ReturnRecord, Invoice } from '../types';
import {
  resolvePrintDesign,
  normalizePrintDesign,
  pageCss,
  sheetCssWidth,
  printableMinHeight,
} from '../lib/printDesign';
import { round2 } from '../lib/payments';

const PAGE_RULES_ID = 'procashier-page-rules';

export const ReturnReceipt = ({
  record,
  invoice,
}: {
  record: ReturnRecord;
  invoice?: Invoice;
}) => {
  const { state, t, language } = useApp();
  const live = normalizePrintDesign(state.settings.printDesign);
  const design = resolvePrintDesign(invoice, live);

  const shopName = (state.settings.shopName || 'فلير وان | Flare One').trim();
  const shopPhone = (state.settings.phone || '').trim();
  const shopAddress = (state.settings.address || '').trim();

  // إعداد قواعد @page للطباعة
  useEffect(() => {
    const css = pageCss(design.pageSize, design.marginMm);
    let el = document.getElementById(PAGE_RULES_ID) as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement('style');
      el.id = PAGE_RULES_ID;
      document.head.appendChild(el);
    }
    el.textContent = css;
    return () => {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    };
  }, [design.pageSize, design.marginMm]);

  const rtl = language === 'ar';
  const isRoll = design.pageSize === '80mm' || design.pageSize === '58mm';
  const isShadingEnabled = design.enableShading !== false;
  const lightHeaderBg = isShadingEnabled ? '#c4c8d0' : '#ffffff';

  const recDate = record.date || new Date().toISOString().slice(0, 10);
  const recTime = record.timestamp
    ? new Date(record.timestamp).toLocaleTimeString(rtl ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit' })
    : '';

  const customerName = record.customerName || invoice?.customerName || (rtl ? 'عميل نقدي' : 'Cash Client');
  const cashierName = record.staffName || record.createdBy || 'Admin';

  const fmt = (n: number) => String(Math.round(Number(n) * 100) / 100);

  return (
    <div
      className="bg-white text-black font-bold border-0 shadow-none print:shadow-none print:border-0 print:block print:w-full print:absolute print:top-0 print:left-0 print:z-[9999]"
      id="printable-invoice"
      style={{
        color: '#000000',
        backgroundColor: '#ffffff',
        fontSize: '12px',
        width: sheetCssWidth(design.pageSize),
        padding: '3mm',
        minHeight: isRoll ? 'auto' : printableMinHeight(design.pageSize),
        margin: '0 auto',
        boxSizing: 'border-box',
        fontFamily: 'Tahoma, Arial, sans-serif',
        fontWeight: 700,
        border: 'none',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
      dir={rtl ? 'rtl' : 'ltr'}
      data-print-template={design.template || 'thermal'}
      data-print-size={design.pageSize}
    >
      <div className="w-full relative flex flex-col font-bold border-0 p-0 text-black">
        {/* 1. ترويسة المتجر واللوجو */}
        <div className="text-center mb-1">
          {design.logoFrontDataUrl && (
            <div className="flex justify-center mb-1">
              <img
                src={design.logoFrontDataUrl}
                alt="Logo"
                style={{
                  width: `${Math.min(design.logoSizePx || 72, 72)}px`,
                  maxHeight: '56px',
                  objectFit: 'contain',
                }}
              />
            </div>
          )}

          {shopName && (
            <h1
              className="text-black font-extrabold uppercase tracking-wide leading-tight"
              style={{ fontSize: '15px', fontFamily: 'Tahoma, Arial, sans-serif' }}
            >
              {shopName}
            </h1>
          )}
          {shopAddress && (
            <p className="text-black text-center mt-0.5" style={{ fontSize: '10px' }}>
              {shopAddress}
            </p>
          )}
          {shopPhone && (
            <p className="text-black text-center mt-0.5 font-mono" style={{ fontSize: '10px' }}>
              {shopPhone}
            </p>
          )}
        </div>

        {/* 2. شريط عنوان الإيصال مع التظليل */}
        <div
          className="invoice-header-shaded text-center text-black font-extrabold py-1 my-1 border-t border-b border-black"
          style={{
            backgroundColor: lightHeaderBg,
            fontSize: '13px',
            fontFamily: 'Tahoma, Arial, sans-serif',
            letterSpacing: '0.5px',
          }}
        >
          {rtl ? 'إيصال مرتجع مبيعات' : 'SALES RETURN RECEIPT'}
        </div>

        {/* 3. صندوق بيانات المرتجع والفاتورة الأصلية (مختصر) */}
        <div
          className="border border-black my-1"
          style={{
            fontSize: '10.5px',
            fontFamily: 'Tahoma, Arial, sans-serif',
            lineHeight: '1.35',
          }}
        >
          <div className="flex justify-between items-center px-1.5 py-0.5 border-b border-black">
            <span className="font-mono font-extrabold">#RET-{record.id}</span>
            <span className="font-mono font-bold">{rtl ? 'فاتورة:' : 'Inv:'} #{record.invoiceId || invoice?.id || '-'}</span>
          </div>

          <div className="flex justify-between items-center px-1.5 py-0.5 border-b border-black">
            <span className="font-bold">
              {record.type === 'full' ? (rtl ? 'مرتجع كامل' : 'Full Return') : (rtl ? 'مرتجع جزئي' : 'Partial Return')}
            </span>
            <span className="font-mono">{recDate}{recTime ? ` | ${recTime}` : ''}</span>
          </div>

          <div className="flex justify-between items-center px-1.5 py-0.5">
            <span>{rtl ? 'العميل:' : 'Client:'} <strong className="font-bold">{customerName}</strong></span>
            <span>{rtl ? 'الكاشير:' : 'By:'} <strong className="font-bold">{cashierName}</strong></span>
          </div>
        </div>

        {/* 4. جدول الأصناف المسترجعة الحراري */}
        <div className="my-1">
          <table
            className="w-full text-black border-collapse"
            style={{
              fontSize: '11px',
              fontFamily: 'Tahoma, Arial, sans-serif',
              border: '1px solid #000000',
            }}
          >
            <thead>
              <tr
                className="invoice-header-shaded"
                style={{
                  backgroundColor: lightHeaderBg,
                  borderBottom: '1px solid #000000',
                }}
              >
                <th
                  className="text-start py-1 px-1 font-extrabold"
                  style={{ width: '46%', borderInlineEnd: '1px solid #000000' }}
                >
                  {rtl ? 'الصنف المسترجع' : 'Returned Item'}
                </th>
                <th
                  className="text-center py-1 px-1 font-extrabold"
                  style={{ width: '16%', borderInlineEnd: '1px solid #000000' }}
                >
                  {rtl ? 'العدد' : 'Qty'}
                </th>
                <th
                  className="text-center py-1 px-1 font-extrabold"
                  style={{ width: '18%', borderInlineEnd: '1px solid #000000' }}
                >
                  {rtl ? 'السعر' : 'Price'}
                </th>
                <th className="text-end py-1 px-1 font-extrabold" style={{ width: '20%' }}>
                  {rtl ? 'المسترد' : 'Refund'}
                </th>
              </tr>
            </thead>
            <tbody>
              {(record.items || []).map((it, idx) => (
                <tr
                  key={idx}
                  style={{
                    borderBottom: idx === (record.items.length - 1) ? 'none' : '1px dashed #777777',
                  }}
                >
                  <td className="py-1 px-1 text-start" style={{ borderInlineEnd: '1px solid #000000' }}>
                    <div className="font-bold leading-tight">{it.name}</div>
                    {(it as any).reason && (
                      <div className="text-[9px] text-slate-700 italic">
                        {rtl ? 'السبب: ' : 'Reason: '}{(it as any).reason}
                      </div>
                    )}
                  </td>
                  <td className="py-1 px-1 text-center font-mono font-bold" style={{ borderInlineEnd: '1px solid #000000' }}>
                    {it.quantity}
                  </td>
                  <td className="py-1 px-1 text-center font-mono" style={{ borderInlineEnd: '1px solid #000000' }}>
                    {fmt(it.price)}
                  </td>
                  <td className="py-1 px-1 text-end font-mono font-bold">
                    {fmt(it.refundAmount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 5. جدول الإجماليات واسترداد المبالغ */}
        <div className="my-1">
          <table
            className="w-full text-black border-collapse"
            style={{
              fontSize: '11px',
              fontFamily: 'Tahoma, Arial, sans-serif',
              border: '1px solid #000000',
            }}
          >
            <tbody>
              {/* إجمالي المسترد البارز */}
              <tr style={{ borderBottom: '1px solid #000000' }}>
                <td
                  className="invoice-header-shaded px-2 py-1 text-start font-extrabold"
                  style={{
                    backgroundColor: lightHeaderBg,
                    width: '50%',
                    borderInlineEnd: '1px solid #000000',
                    fontSize: '12px',
                  }}
                >
                  {rtl ? 'إجمالي المبلغ المسترد:' : 'Total Refund:'}
                </td>
                <td className="px-2 py-1 text-end font-mono font-extrabold text-[13px]">
                  {fmt(record.refundAmount)} {rtl ? 'ج.م' : 'EGP'}
                </td>
              </tr>

              {/* تفاصيل طرق الرد (نقدي / بنكي / محفظة) */}
              {(record.refundParts && record.refundParts.length > 0) ? (
                record.refundParts.map((p, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px dashed #999999' }}>
                    <td className="px-2 py-0.5 text-start" style={{ borderInlineEnd: '1px solid #000000' }}>
                      {rtl ? 'المسترد عبر ' : 'Refunded via '}{t(p.method)}:
                    </td>
                    <td className="px-2 py-0.5 text-end font-mono font-bold">
                      {fmt(p.amount)} {rtl ? 'ج.م' : 'EGP'}
                    </td>
                  </tr>
                ))
              ) : (
                <tr style={{ borderBottom: '1px dashed #999999' }}>
                  <td className="px-2 py-0.5 text-start" style={{ borderInlineEnd: '1px solid #000000' }}>
                    {rtl ? 'المسترد نقداً من الدرج:' : 'Cash Refunded:'}
                  </td>
                  <td className="px-2 py-0.5 text-end font-mono font-bold">
                    {fmt(record.cashRefund || record.refundAmount)} {rtl ? 'ج.م' : 'EGP'}
                  </td>
                </tr>
              )}

              {/* عمولة الموظف المعكوسة إن وُجدت */}
              {Boolean(record.commissionReversed) && (
                <tr style={{ borderBottom: '1px dashed #999999' }}>
                  <td className="px-2 py-0.5 text-start" style={{ borderInlineEnd: '1px solid #000000' }}>
                    {rtl ? 'عمولة الموظف المعكوسة:' : 'Reversed Commission:'}
                  </td>
                  <td className="px-2 py-0.5 text-end font-mono">
                    -{fmt(record.commissionReversed)} {rtl ? 'ج.م' : 'EGP'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* 6. سبب المرتجع العام إن وُجد */}
        {record.reason && (
          <div
            className="border border-black p-1.5 my-1"
            style={{ fontSize: '10.5px', fontFamily: 'Tahoma, Arial, sans-serif' }}
          >
            <span className="font-bold underline">{rtl ? 'سبب المرتجع العام:' : 'Return Reason:'}</span>{' '}
            <span>{record.reason}</span>
          </div>
        )}

        {/* 7. تذييل الإيصال المختصر */}
        <div className="text-center mt-1 pt-1 border-t border-dashed border-black">
          <p className="text-[10.5px] font-extrabold text-black">
            {rtl ? 'تم استرجاع الأصناف • نسعد دائماً بخدمتكم' : 'Items returned • Thank you'}
          </p>
          <p className="text-[8px] text-slate-600 font-mono mt-0.5">
            Flare One POS • فلير وان
          </p>
        </div>
      </div>
    </div>
  );
};

export default ReturnReceipt;

export const openReturnWhatsApp = (
  record: ReturnRecord,
  targetPhone: string = '',
  shopInfo?: { shopName?: string; phone?: string; address?: string }
) => {
  const shopTitle = shopInfo?.shopName ? ` - ${shopInfo.shopName}` : '';
  const dateStr = record.date || new Date().toISOString().slice(0, 10);
  const itemsText = (record.items || [])
    .map(it => `• ${it.name} × ${it.quantity} = ${it.refundAmount.toLocaleString('en-US')} ج.م`)
    .join('\n');

  const text = `*إيصال مرتجع مبيعات${shopTitle}*
━━━━━━━━━━━━━━━━━━
*رقم المرتجع:* #RET-${record.id}
*رقم الفاتورة الأصلية:* #${record.invoiceId}
*التاريخ:* ${dateStr}
*العميل:* ${record.customerName || 'عميل نقدي'}
*نوع المرتجع:* ${record.type === 'full' ? 'مرتجع كامل' : 'مرتجع جزئي'}
━━━━━━━━━━━━━━━━━━
*الأصناف المسترجعة:*
${itemsText}
━━━━━━━━━━━━━━━━━━
*إجمالي المبلغ المسترد:* ${record.refundAmount.toLocaleString('en-US')} ج.م
${record.reason ? `*السبب:* ${record.reason}\n` : ''}
تم استرجاع وإعادة الأصناف للمخزون بنجاح.
نسعد دائماً بخدمتكم.`;

  let cleanPhone = (targetPhone || '').replace(/\D/g, '');
  if (cleanPhone.startsWith('01') && cleanPhone.length === 11) {
    cleanPhone = '2' + cleanPhone;
  }
  const url = cleanPhone
    ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(text)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;

  window.open(url, '_blank');
};

