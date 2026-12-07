// جسر الطباعة من صفحة Electron — يعمل أيضاً في المتصفح العادي ببدائل آمنة.
// المسارات الأساسية عبر window.procashier (IPC): قائمة الطابعات، طباعة صامتة/محددة،
// وتصدير PDF قابل للبحث عبر printToPDF (يحترم قواعد @page بالوحدات).

import { electronPageSize, printAuditInfo, type PrintDesign } from './printDesign.ts';

export interface PrinterInfoLite {
  name: string;
  displayName: string;
  isDefault: boolean;
}

export type PrintResult = { success: boolean; errorReason?: string; fallback?: boolean };
export type PdfResult = { ok: boolean; filePath?: string; canceled?: boolean; error?: string; fallback?: boolean };

/** هل الجسر متاح (Electron)؟ */
export const hasPrintBridge = (): boolean =>
  typeof window !== 'undefined' && !!(window.procashier?.listPrinters || window.procashier?.printJob || window.procashier?.printToPdf);

/** قائمة طابعات النظام (فارغة خارج Electron — اليدوي يبقى متاحاً) */
export const listPrinters = async (): Promise<PrinterInfoLite[]> => {
  const bridge = typeof window !== 'undefined' ? window.procashier : undefined;
  if (!bridge?.listPrinters) return [];
  try {
    const list = await bridge.listPrinters();
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

/**
 * يطبع الفاتورة الحالية:
 * Electron → webContents.print (اختيار الطابعة المحفوظة + مقاس مخصص للمقاسات الحرّة)،
 * متصفح → window.print() (قواعد @page في الصفحة تتكفّل بالمقاس).
 */
export const printReceipt = async (
  design: PrintDesign,
  printerName?: string
): Promise<PrintResult> => {
  const bridge = typeof window !== 'undefined' ? window.procashier : undefined;
  if (bridge?.printJob) {
    try {
      const res = await bridge.printJob({
        silent: false,
        deviceName: printerName && printerName !== 'Default' ? printerName : '',
        pageSize: electronPageSize(design.pageSize),
        printBackground: true,
      });
      return { success: !!(res && res.success), errorReason: res?.errorReason || '' };
    } catch (e: any) {
      return { success: false, errorReason: String(e?.message || e) };
    }
  }
  // متصفح/تطوير: طباعة عبر نافذة المتصفح (القوالب تضبط المقاس تلقائياً)
  try {
    window.print();
    return { success: true, fallback: true };
  } catch (e: any) {
    return { success: false, errorReason: String(e?.message || e) };
  }
};

/**
 * تصدير PDF قابل للبحث:
 * Electron → printToPDF بـ preferCSSPageSize (نص حقيقي قابل للتحديد/البحث) + حوار حفظ،
 * متصفح → يعيد fallback ليستخدم المتصفح (حفظ PDF من نافذة الطباعة).
 */
export const saveReceiptPdf = async (): Promise<PdfResult> => {
  const bridge = typeof window !== 'undefined' ? window.procashier : undefined;
  if (bridge?.printToPdf) {
    try {
      return await bridge.printToPdf();
    } catch (e: any) {
      return { ok: false, error: String(e?.message || e) };
    }
  }
  return { ok: false, fallback: true, canceled: false };
};

/**
 * طباعة أي عنصر تقرير/كشف في نافذة معزولة نظيفة ومضمونة 100%
 * (تمنع تماماً مشكلة الورقة البيضاء الفارغة الناتجة عن الطباعة من داخل النوافذ المنبثقة Modals)
 */
export const printReportElement = (
  elementId: string,
  title: string,
  opts?: { pageSize?: 'A4' | '80mm'; rtl?: boolean }
): boolean => {
  const el = document.getElementById(elementId);
  if (!el) return false;

  const isThermal = opts?.pageSize === '80mm';
  const dir = opts?.rtl === false ? 'ltr' : 'rtl';
  const printWin = window.open('', '_blank', isThermal ? 'width=420,height=650' : 'width=960,height=720');
  if (!printWin) {
    // Fallback آمن إذا كانت النوافذ المنبثقة محظورة
    window.print();
    return true;
  }

  const safeTitle = String(title || 'تقرير — Flare One').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html = `<!doctype html>
<html dir="${dir}" lang="${dir === 'rtl' ? 'ar' : 'en'}">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    @page { size: ${isThermal ? '80mm auto' : 'A4'}; margin: ${isThermal ? '2mm' : '8mm'}; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Tahoma', 'Cairo', Arial, sans-serif;
      font-weight: 700;
      color: #000000;
      background: #ffffff;
      margin: 0;
      padding: ${isThermal ? '6px' : '12px'};
      font-size: ${isThermal ? '11.5px' : '13px'};
      line-height: 1.5;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    h1, h2, h3, h4 { margin: 0 0 6px 0; color: #000000; font-weight: 800; }
    p { margin: 2px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; border: 1.5px solid #000000; }
    th, td { border: 1px solid #334155; padding: 8px 9px; text-align: ${dir === 'rtl' ? 'right' : 'left'}; color: #000000; font-weight: 700; }
    th { background: #e2e8f0; font-weight: 800; border-bottom: 2px solid #000000; }
    tbody tr:nth-child(even) { background: #f8fafc; }
    tfoot td { background: #ecfdf5; font-weight: 800; border-top: 2px solid #000000; }
    .flex { display: flex; }
    .justify-between { justify-content: space-between; }
    .items-center { align-items: center; }
    .text-center { text-align: center; }
    .border-b { border-bottom: 1px dashed #64748b; padding-bottom: 6px; margin-bottom: 6px; }
    .border-t { border-top: 1px dashed #64748b; padding-top: 6px; margin-top: 6px; }
    .space-y-3 > * + * { margin-top: 8px; }
    .space-y-2 > * + * { margin-top: 6px; }
    button, .no-print { display: none !important; }
  </style>
</head>
<body>
  ${el.innerHTML}
</body>
</html>`;

  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();
  printWin.onload = () => {
    setTimeout(() => {
      try {
        printWin.focus();
        printWin.print();
      } catch {
        /* ignore */
      }
      setTimeout(() => {
        try {
          printWin.close();
        } catch {
          /* ignore */
        }
      }, 600);
    }, 150);
  };
  return true;
};

/**
 * طباعة أي جدول بيانات كتقرير A4 منسق ومخطط بحدود واضحة وخط عربي ثقيل
 */
export const printTableReport = (opts: {
  title: string;
  subtitle?: string;
  shopName?: string;
  headers: string[];
  rows: (string | number | null | undefined)[][];
  summary?: { label: string; value: string }[];
  rtl?: boolean;
}): boolean => {
  const dir = opts.rtl === false ? 'ltr' : 'rtl';
  const esc = (v: unknown) =>
    String(v ?? '—')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const printWin = window.open('', '_blank', 'width=980,height=720');
  if (!printWin) {
    window.print();
    return true;
  }

  const nowStr = new Date().toLocaleString(dir === 'rtl' ? 'ar-EG' : 'en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const summaryHtml = (opts.summary && opts.summary.length > 0)
    ? `<div class="summary">${opts.summary.map(s => `<div class="sum-card"><div class="sum-lbl">${esc(s.label)}</div><div class="sum-val">${esc(s.value)}</div></div>`).join('')}</div>`
    : '';

  const theadHtml = `<tr>${opts.headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr>`;
  const tbodyHtml = opts.rows.length > 0
    ? opts.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')
    : `<tr><td colspan="${opts.headers.length}" style="text-align:center;padding:18px;color:#64748b;">${dir === 'rtl' ? 'لا توجد بيانات للطباعة' : 'No data to print'}</td></tr>`;

  const html = `<!doctype html>
<html dir="${dir}" lang="${dir === 'rtl' ? 'ar' : 'en'}">
<head>
  <meta charset="utf-8" />
  <title>${esc(opts.title)}</title>
  <style>
    @page { size: A4; margin: 10mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      font-family: 'Cairo', 'Tahoma', Arial, sans-serif;
      font-weight: 700;
      color: #0f172a;
      background: #fff;
      margin: 0;
      padding: 12px;
      font-size: 12px;
      line-height: 1.45;
    }
    .actions { text-align: center; margin-bottom: 12px; }
    .btn { background: #7c3aed; color: #fff; border: none; padding: 8px 20px; border-radius: 8px; font-family: inherit; font-weight: 800; font-size: 12.5px; cursor: pointer; margin: 0 4px; }
    .btn-sec { background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; }
    @media print { .actions { display: none !important; } body { padding: 0; } }
    .hdr { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2.5px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px; }
    .hdr h1 { margin: 0; font-size: 18px; font-weight: 900; }
    .hdr .sub { font-size: 11.5px; color: #475569; margin-top: 3px; }
    .hdr .meta { text-align: ${dir === 'rtl' ? 'left' : 'right'}; font-size: 11px; color: #475569; }
    .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; margin-bottom: 12px; }
    .sum-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; background: #f8fafc; }
    .sum-lbl { font-size: 10.5px; color: #64748b; }
    .sum-val { font-size: 14px; font-weight: 900; color: #0f172a; margin-top: 2px; font-family: 'Consolas', 'Cairo', monospace; }
    table { width: 100%; border-collapse: collapse; border: 1.5px solid #0f172a; }
    th, td { border: 1px solid #475569; padding: 7px 8px; text-align: ${dir === 'rtl' ? 'right' : 'left'}; }
    th { background: #e2e8f0; font-weight: 900; border-bottom: 2px solid #0f172a; white-space: nowrap; }
    tbody tr:nth-child(even) { background: #f8fafc; }
    .ftr { margin-top: 14px; text-align: center; font-size: 10px; color: #64748b; border-top: 1px dashed #cbd5e1; padding-top: 8px; }
  </style>
</head>
<body>
  <div class="actions">
    <button class="btn" onclick="window.print()">${dir === 'rtl' ? 'طباعة / حفظ PDF' : 'Print / Save PDF'}</button>
    <button class="btn btn-sec" onclick="window.close()">${dir === 'rtl' ? 'إغلاق' : 'Close'}</button>
  </div>
  <div class="hdr">
    <div>
      <h1>${esc(opts.title)}</h1>
      <div class="sub">${esc(opts.shopName || 'فلير وان — Flare One POS')}${opts.subtitle ? ` • ${esc(opts.subtitle)}` : ''}</div>
    </div>
    <div class="meta">
      <div>${dir === 'rtl' ? 'تاريخ الطباعة:' : 'Printed:'} <span dir="ltr">${esc(nowStr)}</span></div>
      <div>${dir === 'rtl' ? 'عدد السجلات:' : 'Records:'} ${opts.rows.length}</div>
    </div>
  </div>
  ${summaryHtml}
  <table>
    <thead>${theadHtml}</thead>
    <tbody>${tbodyHtml}</tbody>
  </table>
  <div class="ftr">نظام فلير وان لإدارة نقاط البيع • Flare One POS</div>
</body>
</html>`;

  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();
  printWin.onload = () => {
    setTimeout(() => {
      try {
        printWin.focus();
        printWin.print();
      } catch {
        /* ignore */
      }
    }, 150);
  };
  return true;
};

/** تنفيذ عملية طباعة موحّدة مع سطر تدقيق (يُستدعى من أزرار الطباعة) */
export const runPrintAction = async (
  kind: 'print' | 'reprint',
  design: PrintDesign,
  printerName: string | undefined,
  audit: (action: string, details: string) => void,
  invoiceId?: number
): Promise<PrintResult> => {
  const info = printAuditInfo(kind, invoiceId);
  const res = await printReceipt(design, printerName);
  if (res.success) audit(info.action, info.details);
  return res;
};
