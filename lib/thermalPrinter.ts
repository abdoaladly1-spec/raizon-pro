// وحدة الطباعة الحرارية الموحدة (Thermal Receipt 80mm) لجميع مطبوعات النظام
// تقارير الإقفال، مسير الرواتب والمستحقات، كشوف حساب العملاء، أوامر الشراء، والديون
// تصميم مطابق للفاتورة الحرارية الأساسية: خط Tahoma، تظليل رمادي خفيف، حدود واضحة وأبيض وأسود

import { escapeHtml } from './escapeHtml';

export interface ThermalShopInfo {
  shopName?: string;
  phone?: string;
  address?: string;
  logoUrl?: string;
}

/** فتح نافذة طباعة حرارية 80mm مع التنسيق القياسي الاحترافي */
export const openThermalPrintWindow = (title: string, htmlContent: string) => {
  const printWindow = window.open('', '_blank', 'width=450,height=700');
  if (!printWindow) {
    // في حال حظر النوافذ المنبثقة، ننشئ عنصر طباعة مؤقت
    const frame = document.createElement('iframe');
    frame.style.position = 'fixed';
    frame.style.right = '0';
    frame.style.bottom = '0';
    frame.style.width = '0';
    frame.style.height = '0';
    frame.style.border = '0';
    document.body.appendChild(frame);
    const doc = frame.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(htmlContent);
      doc.close();
      setTimeout(() => {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
        setTimeout(() => document.body.removeChild(frame), 2000);
      }, 300);
    }
    return;
  }

  printWindow.document.open();
  printWindow.document.write(htmlContent);
  printWindow.document.close();
  printWindow.onload = () => {
    try {
      printWindow.focus();
      printWindow.print();
    } catch (e) {
      console.warn('Print error:', e);
    }
  };
};

/** غلاف صفحة HTML للطباعة الحرارية 80mm */
export const wrapThermalHtml = (title: string, bodyContent: string, shop?: ThermalShopInfo): string => {
  const safeTitle = escapeHtml(title);
  const shopName = escapeHtml((shop?.shopName || 'فلير وان | Flare One').trim());
  const phone = escapeHtml((shop?.phone || '').trim());
  const address = escapeHtml((shop?.address || '').trim());

  return `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8">
  <title>${safeTitle}</title>
  <style>
    @media print {
      @page {
        size: 80mm auto;
        margin: 0mm;
      }
      body {
        margin: 0;
        padding: 4px;
        width: 76mm;
      }
      .no-print {
        display: none !important;
      }
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    body {
      font-family: 'Tahoma', 'Segoe UI', Arial, sans-serif;
      font-size: 11px;
      line-height: 1.35;
      color: #000000;
      background: #ffffff;
      width: 76mm;
      margin: 0 auto;
      padding: 6px 4px;
      font-weight: 600;
    }
    .thermal-header {
      text-align: center;
      border-bottom: 1.5px dashed #000;
      padding-bottom: 6px;
      margin-bottom: 6px;
    }
    .thermal-shop-name {
      font-size: 15px;
      font-weight: 900;
      margin: 0 0 2px 0;
    }
    .thermal-title-badge {
      font-size: 12px;
      font-weight: 800;
      margin: 4px 0;
      background: #f0f0f0;
      padding: 3px 8px;
      display: inline-block;
      border-radius: 4px;
      border: 1px solid #000;
    }
    .thermal-meta {
      font-size: 9.5px;
      color: #333;
      margin-top: 3px;
      line-height: 1.4;
    }
    .thermal-box {
      border: 1px solid #000;
      padding: 5px 6px;
      margin-bottom: 6px;
      border-radius: 4px;
      background: #fafafa;
    }
    .thermal-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin: 2.5px 0;
      font-size: 10.5px;
    }
    .thermal-row.bold {
      font-weight: 800;
    }
    .thermal-row.highlight {
      background: #f0f0f0;
      padding: 3px 4px;
      border-radius: 3px;
      font-weight: 800;
    }
    .thermal-divider {
      border-top: 1px dashed #000;
      margin: 5px 0;
    }
    .thermal-divider-double {
      border-top: 2px solid #000;
      margin: 6px 0;
    }
    table.thermal-table {
      width: 100%;
      border-collapse: collapse;
      margin: 6px 0;
      font-size: 10px;
      font-family: 'Tahoma', Arial, sans-serif;
    }
    table.thermal-table th {
      border: 1px solid #000;
      background-color: #f0f0f0;
      padding: 4px 2px;
      font-weight: 800;
      text-align: center;
      font-size: 10px;
    }
    table.thermal-table td {
      border: 1px solid #000;
      padding: 3px 2px;
      text-align: center;
      font-size: 9.5px;
      font-weight: 600;
    }
    .thermal-total-banner {
      border: 2px solid #000;
      background: #f0f0f0;
      padding: 6px 8px;
      margin: 6px 0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-weight: 900;
      font-size: 12px;
    }
    .thermal-signatures {
      display: flex;
      justify-content: space-between;
      margin-top: 16px;
      padding-top: 4px;
      font-size: 9.5px;
      font-weight: 700;
      text-align: center;
    }
    .thermal-sign-line {
      width: 46%;
      border-top: 1px dashed #000;
      padding-top: 4px;
      margin-top: 22px;
    }
    .thermal-footer {
      text-align: center;
      font-size: 9px;
      margin-top: 10px;
      border-top: 1px dashed #000;
      padding-top: 5px;
      color: #333;
    }
  </style>
</head>
<body>
  <div class="thermal-header">
    <div class="thermal-shop-name">${shopName}</div>
    ${phone ? `<div class="thermal-meta">هاتف: ${phone}</div>` : ''}
    ${address ? `<div class="thermal-meta">${address}</div>` : ''}
    <div class="thermal-title-badge">${title}</div>
  </div>

  ${bodyContent}

  <div class="thermal-footer">
    نظام فلير وان لإدارة نقاط البيع • Flare One POS
  </div>

  <script>
    window.onload = function() {
      setTimeout(function() {
        window.focus();
        window.print();
      }, 250);
    };
  </script>
</body>
</html>`;
};

// =========================================================================
// 1. تقرير إقفال الوردية والخزينة (Shift Closing Report)
// =========================================================================
export interface ClosingReportData {
  reportId?: string;
  date?: string;
  openingBalance: number;
  openingSource?: string;
  cashSales: number;
  deposits: number;
  withdrawals: number;
  totalExpenses: number;
  expectedCash: number;
  walletSales: number;
  cardSales: number;
  creditSales: number;
  includeDebts?: boolean;
  totalClosingAmount: number;
  actualCash: number;
  difference: number;
  status: string;
  retainedInDrawer?: number;
  transferredToSafe?: number;
  cashierName?: string;
  customerDebtCollected?: number;
  cashReturns?: number;
  branchName?: string;
  notes?: string;
}

export const printClosingReportThermal = (
  report: ClosingReportData,
  shop?: ThermalShopInfo,
  cashierName?: string
) => {
  const now = new Date();
  const dateStr = now.toLocaleDateString('ar-EG', { year: 'numeric', month: 'numeric', day: 'numeric' });
  const timeStr = now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  const cashier = cashierName || report.cashierName || 'كاشير رئيسي';
  const diff = report.difference;
  const diffLabel = diff === 0 ? 'متطابق تماماً (لا عجز أو زيادة)' : diff < 0 ? `عجز بمقدار ${Math.abs(diff).toLocaleString('en-US')} ج.م` : `زيادة بمقدار ${diff.toLocaleString('en-US')} ج.م`;

  const opening = Number(report.openingBalance || 0);
  const cashIn = Number(report.cashSales || 0);
  const dep = Number(report.deposits || 0);
  const wd = Number(report.withdrawals || 0);
  const exp = Number(report.totalExpenses || 0);
  const expected = Number(report.expectedCash || 0);
  // حساب أي خصومات نقدية إضافية (مثل أجور وسلف الموظفين من الدرج) لضمان اتزان المعادلة 100%
  const otherCashDeductions = Math.round(((opening + cashIn + dep - wd - exp) - expected) * 100) / 100;
  const walletAmt = Number(report.walletSales || 0);
  const cardAmt = Number(report.cardSales || 0);
  const creditAmt = Number(report.creditSales || 0);
  const totalClosing = Number(
    report.totalClosingAmount || (Number(report.actualCash || 0) + walletAmt + cardAmt + (report.includeDebts === false ? 0 : creditAmt))
  );
  const fmtAmt = (n: number, sign: '+' | '-' | '' = '') =>
    `<span dir="ltr" style="font-family: Tahoma, Arial, sans-serif; font-weight: 800; white-space: nowrap;">${sign}${Math.abs(n).toLocaleString('en-US')}</span> <span style="font-size: 9px; font-weight: 700;">ج.م</span>`;

  const bodyHtml = `
    <!-- 1. بيانات الوردية -->
    <table class="thermal-table" style="border: 1.5px solid #000; margin-bottom: 6px;">
      <tr>
        <th style="width: 34%; background: #e5e7eb; border-color: #000; text-align: center;">التاريخ / الوقت</th>
        <td dir="ltr" style="font-family: Tahoma, Arial, sans-serif; font-weight: 800; text-align: center; border-color: #000;">${dateStr} | ${timeStr}</td>
      </tr>
      <tr>
        <th style="background: #e5e7eb; border-color: #000; text-align: center;">الكاشير المسؤول</th>
        <td style="font-weight: 800; text-align: center; border-color: #000;">${escapeHtml(cashier)}</td>
      </tr>
      <tr>
        <th style="background: #e5e7eb; border-color: #000; text-align: center;">حالة الجرد</th>
        <td style="font-weight: 900; text-align: center; border-color: #000;">${diffLabel}</td>
      </tr>
    </table>

    <!-- 2. حركة درج النقدية (جدول منظم بعمودين منتظمين) -->
    <table class="thermal-table" style="border: 1.5px solid #000; margin-bottom: 6px;">
      <thead>
        <tr>
          <th colspan="2" style="background: #111827; color: #ffffff; border-color: #000; text-align: center; padding: 4px; font-size: 10.5px;">حركة درج النقدية (الكاش)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: 700;">الرصيد الافتتاحي (أمس)</td>
          <td style="width: 40%; text-align: left; border-color: #000;">${fmtAmt(opening)}</td>
        </tr>
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: 700;">(+) الإيرادات والتحصيلات النقدية</td>
          <td style="text-align: left; border-color: #000;">${fmtAmt(cashIn, '+')}</td>
        </tr>
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: 700;">(+) إيداعات نقدية للدرج</td>
          <td style="text-align: left; border-color: #000;">${fmtAmt(dep, '+')}</td>
        </tr>
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: 700;">(−) مسحوبات من الدرج</td>
          <td style="text-align: left; border-color: #000;">${fmtAmt(wd, '-')}</td>
        </tr>
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: 700;">(−) المصروفات والمرتجعات</td>
          <td style="text-align: left; border-color: #000;">${fmtAmt(exp, '-')}</td>
        </tr>
        ${otherCashDeductions > 0.01 ? `
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: 700;">(−) أجور وسلف الموظفين (نقداً)</td>
          <td style="text-align: left; border-color: #000;">${fmtAmt(otherCashDeductions, '-')}</td>
        </tr>` : ''}
        <tr style="background: #e5e7eb;">
          <td style="text-align: right; border-top: 1.5px solid #000; border-color: #000; font-weight: 900; font-size: 11px;">(=) رصيد الدرج المتوقع</td>
          <td style="text-align: left; border-top: 1.5px solid #000; border-color: #000; font-size: 11.5px;">${fmtAmt(expected)}</td>
        </tr>
      </tbody>
    </table>

    <!-- 3. الأرصدة غير النقدية والتقفيل الشامل -->
    <table class="thermal-table" style="border: 1.5px solid #000; margin-bottom: 6px;">
      <thead>
        <tr>
          <th colspan="2" style="background: #111827; color: #ffffff; border-color: #000; text-align: center; padding: 4px; font-size: 10.5px;">الأرصدة غير النقدية (خارج الدرج)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: 700;">المحافظ الإلكترونية</td>
          <td style="width: 40%; text-align: left; border-color: #000;">${fmtAmt(walletAmt, '+')}</td>
        </tr>
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: 700;">البطاقات البنكية (فيزا / إنستاباي)</td>
          <td style="text-align: left; border-color: #000;">${fmtAmt(cardAmt, '+')}</td>
        </tr>
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: 700;">المديونيات ${report.includeDebts === false ? '(مستبعدة)' : '(المدة كاملة)'}</td>
          <td style="text-align: left; border-color: #000;">${fmtAmt(creditAmt, report.includeDebts === false ? '' : '+')}</td>
        </tr>
      </tbody>
    </table>

    <!-- 4. إجمالي التقفيل الشامل -->
    <div class="thermal-total-banner" style="border: 2px solid #000; background: #f3f4f6; padding: 6px 8px; margin-bottom: 6px;">
      <span style="font-size: 11px; font-weight: 900;">إجمالي التقفيل الشامل:</span>
      <span style="font-size: 13px; font-weight: 900;">${fmtAmt(totalClosing)}</span>
    </div>

    <!-- 5. نتيجة الجرد الفعلي والترحيل -->
    <table class="thermal-table" style="border: 1.5px solid #000; margin-bottom: 6px;">
      <thead>
        <tr>
          <th colspan="2" style="background: #e5e7eb; color: #000; border-color: #000; text-align: center; padding: 4px; font-size: 10.5px;">نتيجة الجرد الفعلي للدرج</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: 900;">الكاش الفعلي بالدرج (الجرد)</td>
          <td style="width: 40%; text-align: left; border-color: #000; font-size: 11.5px;">${fmtAmt(Number(report.actualCash || 0))}</td>
        </tr>
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: 800;">فارق الجرد والمطابقة</td>
          <td style="text-align: left; border-color: #000;">${fmtAmt(diff, diff > 0 ? '+' : diff < 0 ? '-' : '')}</td>
        </tr>
        ${typeof report.retainedInDrawer === 'number' ? `
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: 700;">المتبقي بالدرج للوردية القادمة</td>
          <td style="text-align: left; border-color: #000;">${fmtAmt(report.retainedInDrawer)}</td>
        </tr>` : ''}
        ${typeof report.transferredToSafe === 'number' ? `
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: 700;">المبلغ المورّد للخزينة / الإدارة</td>
          <td style="text-align: left; border-color: #000;">${fmtAmt(report.transferredToSafe)}</td>
        </tr>` : ''}
      </tbody>
    </table>

    ${report.notes ? `
    <div style="border: 1px dashed #000; padding: 5px 6px; margin-bottom: 6px; font-size: 10px; text-align: right;">
      <strong>ملاحظات الإقفال:</strong> ${escapeHtml(report.notes)}
    </div>` : ''}

    <!-- التوقيعات -->
    <div class="thermal-signatures">
      <div class="thermal-sign-line">توقيع الكاشير المسؤول</div>
      <div class="thermal-sign-line">توقيع واعتماد المدير</div>
    </div>
  `;

  const html = wrapThermalHtml('تقرير جرد وإغلاق الوردية (Z-REPORT)', bodyHtml, shop);
  openThermalPrintWindow('Shift Closing Z-Report', html);
};

/**
 * 1.1 تقرير القراءة المؤقتة للوردية (X-Report)
 * يُطبع أثناء الوردية لمطابقة النقدية والدرج دون تصفير الوردية أو إغلاقها
 */
export const printXReportThermal = (
  report: ClosingReportData,
  shop?: ThermalShopInfo,
  cashierName?: string
) => {
  const now = new Date();
  const dateStr = now.toLocaleDateString('ar-EG', { year: 'numeric', month: 'numeric', day: 'numeric' });
  const timeStr = now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  const cashier = cashierName || report.cashierName || 'كاشير رئيسي';
  const diff = report.difference;
  const diffLabel = diff === 0 ? 'متطابق تماماً' : diff < 0 ? `عجز ${Math.abs(diff).toLocaleString('en-US')} ج.م` : `زيادة ${diff.toLocaleString('en-US')} ج.م`;

  const bodyHtml = `
    <div style="text-align: center; font-size: 10px; font-weight: bold; background: #fff3cd; border: 1px dashed #856404; padding: 4px; margin-bottom: 6px; border-radius: 4px;">
      تنبيه: قراءة استرشادية مؤقتة (X-Report)<br/>
      الوردية مستمرة ولم يتم تصفير الحسابات
    </div>

    <!-- بيانات الوردية -->
    <table class="thermal-table">
      <tr>
        <th style="width: 30%;">التاريخ / الوقت</th>
        <td dir="ltr" style="font-family: monospace; font-weight: bold;">${dateStr} | ${timeStr}</td>
      </tr>
      <tr>
        <th>الكاشير المسؤول</th>
        <td>${cashier}</td>
      </tr>
      <tr>
        <th>حالة الجرد الحالية</th>
        <td style="font-weight: 800;">${diffLabel}</td>
      </tr>
    </table>

    <!-- تفاصيل حركة درج النقدية -->
    <div class="thermal-box">
      <div style="font-weight: 800; text-align: center; margin-bottom: 4px; font-size: 10px; background: #eee; padding: 2px;">حركة درج النقدية حتى اللحظة</div>
      
      <div class="thermal-row">
        <span>الرصيد الافتتاحي:</span>
        <span style="font-family: monospace; font-weight: bold;">${Number(report.openingBalance || 0).toLocaleString('en-US')} ج.م</span>
      </div>

      <div class="thermal-row">
        <span>إيراد مبيعات كاش:</span>
        <span style="font-family: monospace; font-weight: bold;">+${Number(report.cashSales || 0).toLocaleString('en-US')} ج.م</span>
      </div>

      <div class="thermal-row">
        <span>إيداعات نقدية للدرج:</span>
        <span style="font-family: monospace; font-weight: bold;">+${Number(report.deposits || 0).toLocaleString('en-US')} ج.م</span>
      </div>

      <div class="thermal-row">
        <span>مسحوبات من الدرج:</span>
        <span style="font-family: monospace; font-weight: bold;">-${Number(report.withdrawals || 0).toLocaleString('en-US')} ج.م</span>
      </div>

      <div class="thermal-row">
        <span>المصروفات والمرتجعات:</span>
        <span style="font-family: monospace; font-weight: bold;">-${Number(report.totalExpenses || 0).toLocaleString('en-US')} ج.م</span>
      </div>

      <div class="thermal-divider"></div>

      <div class="thermal-row highlight">
        <span>رصيد الدرج المفترض الآن:</span>
        <span style="font-family: monospace; font-size: 11px;">${Number(report.expectedCash || 0).toLocaleString('en-US')} ج.م</span>
      </div>
    </div>

    <!-- باقي وسائل الدفع -->
    <div class="thermal-box">
      <div style="font-weight: 800; text-align: center; margin-bottom: 4px; font-size: 10px; background: #eee; padding: 2px;">مبيعات الطرق الإلكترونية والآجل</div>
      
      <div class="thermal-row">
        <span>المحافظ الإلكترونية:</span>
        <span style="font-family: monospace; font-weight: bold;">+${Number(report.walletSales || 0).toLocaleString('en-US')} ج.م</span>
      </div>

      ${report.cardSales ? `
      <div class="thermal-row">
        <span>البطاقات (فيزا/ماستركارد):</span>
        <span style="font-family: monospace; font-weight: bold;">+${Number(report.cardSales || 0).toLocaleString('en-US')} ج.م</span>
      </div>` : ''}

      <div class="thermal-row">
        <span>المديونيات والآجل:</span>
        <span style="font-family: monospace; font-weight: bold;">${report.includeDebts === false ? '(مستبعدة) ' : '+'}${Number(report.creditSales || 0).toLocaleString('en-US')} ج.م</span>
      </div>
    </div>

    <div class="thermal-total-banner">
      <span>إجمالي المبيعات والإيرادات:</span>
      <span style="font-family: monospace; font-size: 13px;">${Number(report.totalClosingAmount || (report.actualCash + report.walletSales + (report.cardSales || 0) + (report.creditSales || 0))).toLocaleString('en-US')} ج.م</span>
    </div>

    ${report.actualCash > 0 ? `
    <div class="thermal-box">
      <div class="thermal-row bold">
        <span>المبلغ الفعلي بالدرج (العدّ):</span>
        <span style="font-family: monospace;">${Number(report.actualCash || 0).toLocaleString('en-US')} ج.م</span>
      </div>
      <div class="thermal-row bold" style="border-top: 1px dashed #000; padding-top: 4px; margin-top: 4px;">
        <span>فارق الجرد اللحظي:</span>
        <span style="font-family: monospace;">${diff > 0 ? '+' : ''}${diff.toLocaleString('en-US')} ج.م</span>
      </div>
    </div>` : ''}

    <div style="text-align: center; margin-top: 8px; font-size: 9.5px; color: #555;">
      *** قراءة X-Report مؤقتة لأغراض الرقابة والمطابقة ***
    </div>
  `;

  const html = wrapThermalHtml('تقرير قراءة مؤقتة (X-REPORT)', bodyHtml, shop);
  openThermalPrintWindow('Shift X-Report', html);
};

/** فتح نافذة طباعة A4 رسمية لتصدير وحفظ PDF */
export const openA4PrintWindow = (title: string, htmlContent: string) => {
  const printWindow = window.open('', '_blank', 'width=950,height=1000');
  if (!printWindow) {
    const frame = document.createElement('iframe');
    frame.style.position = 'fixed';
    frame.style.right = '0';
    frame.style.bottom = '0';
    frame.style.width = '0';
    frame.style.height = '0';
    frame.style.border = '0';
    document.body.appendChild(frame);
    const doc = frame.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(htmlContent);
      doc.close();
      setTimeout(() => {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
        setTimeout(() => document.body.removeChild(frame), 2500);
      }, 350);
    }
    return;
  }

  printWindow.document.open();
  printWindow.document.write(htmlContent);
  printWindow.document.close();
  printWindow.onload = () => {
    try {
      printWindow.focus();
      printWindow.print();
    } catch (e) {
      console.warn('A4 Print error:', e);
    }
  };
};

/** طباعة وتصدير تقرير إقفال الوردية كملف PDF رسمي بحجم A4 */
export const printClosingReportA4Pdf = (
  report: ClosingReportData,
  shop?: ThermalShopInfo,
  cashierName?: string
) => {
  const shopName = (shop?.shopName || 'فلير وان | Flare One').trim();
  const phone = (shop?.phone || '').trim();
  const address = (shop?.address || '').trim();
  const cashier = cashierName || report.cashierName || 'كاشير رئيسي';
  const diff = Number(report.difference || 0);
  const diffLabel = diff === 0
    ? 'مطابق تماماً (لا يوجد عجز أو زيادة)'
    : diff < 0
      ? `عجز في الدرج بمقدار ${Math.abs(diff).toLocaleString('en-US')} ج.م`
      : `زيادة في الدرج بمقدار ${diff.toLocaleString('en-US')} ج.م`;
  const diffColor = diff === 0 ? '#059669' : diff < 0 ? '#dc2626' : '#2563eb';
  const diffBg = diff === 0 ? '#ecfdf5' : diff < 0 ? '#fef2f2' : '#eff6ff';

  const openingSourceLabel = report.openingSource === 'manual_override'
    ? 'رصيد يدوي لليوم فقط'
    : 'مرحّل تلقائياً من إقفال الأمس';

  const rawId = String(report.reportId || report.date || 'R-CLOSING');
  const shortReportId = rawId.length > 14 ? `#${rawId.slice(0, 8).toUpperCase()}` : `#${rawId}`;

  const openingBal = Number(report.openingBalance || 0);
  const cashSalesVal = Number(report.cashSales || 0);
  const debtCollectedVal = Number(report.customerDebtCollected || 0);
  const depositsVal = Number(report.deposits || 0);
  const withdrawalsVal = Number(report.withdrawals || 0);
  const expensesVal = Number(report.totalExpenses || 0);
  const cashReturnsVal = Number(report.cashReturns || 0);
  const expectedVal = Number(report.expectedCash || 0);
  const actualVal = Number(report.actualCash || 0);
  const retainedVal = typeof report.retainedInDrawer === 'number' ? report.retainedInDrawer : actualVal;
  const transferredVal = typeof report.transferredToSafe === 'number' ? report.transferredToSafe : Math.max(0, Math.round((actualVal - retainedVal) * 100) / 100);
  const totalClosingVal = Number(report.totalClosingAmount || 0);

  // بند تسوية تلقائي لأجور/سلف الموظفين أو المرتجعات النقدية حتى تتطابق معادلة الدرج 100%
  const rawFormula = openingBal + cashSalesVal + debtCollectedVal + depositsVal - withdrawalsVal - expensesVal - cashReturnsVal;
  const otherCashDeductions = Math.round((rawFormula - expectedVal) * 100) / 100;

  const fmtAmt = (n: number, sign: '' | '+' | '-' = '') => {
    const abs = Math.abs(n).toLocaleString('en-US');
    const prefix = sign === '+' ? '+' : sign === '-' ? '-' : (n < 0 ? '-' : '');
    return `<span dir="ltr">${prefix}${abs}</span> <span class="cur">ج.م</span>`;
  };

  const html = `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8">
  <title>تقرير إقفال الوردية - ${report.date || ''}</title>
  <style>
    @media print {
      @page { size: A4 portrait; margin: 10mm; }
      body { margin: 0; padding: 0; background: #fff !important; }
      .no-print { display: none !important; }
      .container { box-shadow: none !important; border: none !important; padding: 0 !important; max-width: 100% !important; }
    }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      font-family: 'Cairo', 'Tahoma', 'Segoe UI', sans-serif;
      margin: 0;
      padding: 20px 16px;
      color: #0f172a;
      background: #f1f5f9;
      font-size: 12.5px;
      line-height: 1.5;
    }
    .print-actions {
      max-width: 820px;
      margin: 0 auto 14px auto;
      display: flex;
      justify-content: center;
      gap: 10px;
    }
    .btn-print {
      background: #7c3aed;
      color: #fff;
      border: none;
      padding: 10px 24px;
      border-radius: 10px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 800;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(124, 58, 237, 0.25);
    }
    .btn-print:hover { background: #6d28d9; }
    .btn-close {
      background: #fff;
      color: #334155;
      border: 1px solid #cbd5e1;
      padding: 10px 18px;
      border-radius: 10px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .container {
      max-width: 820px;
      margin: 0 auto;
      background: #fff;
      padding: 26px 28px;
      border-radius: 16px;
      box-shadow: 0 6px 24px rgba(15, 23, 42, 0.06);
      border: 1px solid #e2e8f0;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      border-bottom: 2.5px solid #7c3aed;
      padding-bottom: 14px;
      margin-bottom: 16px;
    }
    .brand-pill {
      display: inline-block;
      background: #f5f3ff;
      color: #6d28d9;
      border: 1px solid #ddd6fe;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.6px;
      padding: 2px 9px;
      border-radius: 999px;
      margin-bottom: 5px;
    }
    .shop-title { font-size: 22px; font-weight: 900; color: #0f172a; margin: 0 0 2px 0; }
    .report-title { margin: 0; color: #7c3aed; font-weight: 800; font-size: 14px; }
    .shop-subtitle { font-size: 11px; color: #64748b; margin: 3px 0 0 0; }
    .meta-table {
      border-collapse: collapse;
      font-size: 11.5px;
      min-width: 220px;
    }
    .meta-table td {
      padding: 3.5px 9px;
      border: 1px solid #e2e8f0;
    }
    .meta-table td.k {
      background: #f8fafc;
      color: #64748b;
      font-weight: 700;
      white-space: nowrap;
    }
    .meta-table td.v {
      color: #0f172a;
      font-weight: 800;
      text-align: left;
      font-family: 'Consolas', 'Cairo', monospace;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 14px;
    }
    .kpi {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 10px 12px;
      background: #f8fafc;
    }
    .kpi-lbl { font-size: 10.5px; font-weight: 700; color: #64748b; margin-bottom: 4px; }
    .kpi-val { font-size: 15px; font-weight: 900; font-family: 'Consolas', monospace; color: #0f172a; }
    .kpi.kpi-purple { background: #f5f3ff; border-color: #ddd6fe; }
    .kpi.kpi-purple .kpi-val { color: #6d28d9; }
    .kpi.kpi-amber { background: #fffbeb; border-color: #fde68a; }
    .kpi.kpi-amber .kpi-val { color: #b45309; }
    .kpi.kpi-emerald { background: #ecfdf5; border-color: #a7f3d0; }
    .kpi.kpi-emerald .kpi-val { color: #047857; }
    .status-banner {
      background: ${diffBg};
      border: 1.5px solid ${diffColor};
      color: ${diffColor};
      padding: 10px 16px;
      border-radius: 10px;
      font-weight: 800;
      font-size: 13px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin-bottom: 18px;
      align-items: start;
    }
    .card {
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      overflow: hidden;
      background: #fff;
    }
    .card-head {
      background: #f8fafc;
      border-bottom: 1.5px solid #cbd5e1;
      padding: 10px 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .card-head-title {
      font-size: 13px;
      font-weight: 900;
      color: #0f172a;
    }
    .card-head-badge {
      font-size: 10px;
      font-weight: 800;
      color: #6d28d9;
      background: #f5f3ff;
      border: 1px solid #ddd6fe;
      padding: 2px 8px;
      border-radius: 999px;
      white-space: nowrap;
    }
    table.fin-table {
      width: 100%;
      border-collapse: collapse;
    }
    table.fin-table td {
      padding: 8px 12px;
      border-bottom: 1px solid #e2e8f0;
      font-size: 12px;
      vertical-align: middle;
    }
    table.fin-table tr:nth-child(even) td { background: #fafafa; }
    table.fin-table tr:last-child td { border-bottom: none; }
    table.fin-table td.lbl {
      color: #334155;
      font-weight: 700;
      text-align: right;
    }
    table.fin-table td.val {
      text-align: left;
      white-space: nowrap;
      font-family: 'Consolas', monospace;
      font-weight: 800;
      color: #0f172a;
      width: 1%;
    }
    .cur { font-family: 'Cairo', 'Tahoma', sans-serif; font-size: 10.5px; font-weight: 700; color: #64748b; }
    .pos { color: #059669 !important; }
    .neg { color: #dc2626 !important; }
    .purple { color: #6d28d9 !important; }
    .amber { color: #b45309 !important; }
    table.fin-table tr.row-total td {
      background: #f5f3ff !important;
      border-top: 1.5px solid #c4b5fd;
      border-bottom: 1.5px solid #c4b5fd;
      font-weight: 900;
      font-size: 12.5px;
      color: #4c1d95;
      padding: 10px 12px;
    }
    table.fin-table tr.row-emerald td {
      background: #ecfdf5 !important;
      border-top: 1.5px solid #6ee7b7;
      border-bottom: 1.5px solid #6ee7b7;
      font-weight: 900;
      font-size: 12.5px;
      color: #065f46;
      padding: 10px 12px;
    }
    table.fin-table tr.row-amber td {
      background: #fffbeb !important;
      border-top: 1.5px solid #fcd34d;
      border-bottom: 1.5px solid #fcd34d;
      font-weight: 900;
      font-size: 12.5px;
      color: #92400e;
      padding: 10px 12px;
    }
    .notes-box {
      background: #fffbeb;
      border: 1px solid #fde68a;
      padding: 10px 14px;
      border-radius: 10px;
      margin-bottom: 18px;
      font-size: 12px;
      color: #92400e;
    }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 44px;
      margin-top: 26px;
      padding-top: 12px;
      border-top: 1px solid #e2e8f0;
    }
    .sign-col { text-align: center; }
    .sign-line {
      margin-top: 40px;
      border-top: 1.5px dashed #94a3b8;
      padding-top: 6px;
      color: #475569;
      font-size: 12px;
      font-weight: 700;
    }
    .footer-note {
      margin-top: 18px;
      text-align: center;
      font-size: 10.5px;
      color: #94a3b8;
      font-weight: 600;
    }
  </style>
</head>
<body>
  <div class="no-print print-actions">
    <button class="btn-print" onclick="window.print()">طباعة / حفظ كـ PDF</button>
    <button class="btn-close" onclick="window.close()">إغلاق</button>
  </div>
  <div class="container">
    <div class="header">
      <div>
        <div class="brand-pill">FLARE ONE POS</div>
        <h1 class="shop-title">${shopName}</h1>
        <p class="report-title">تقرير إقفال الوردية اليومي • Shift Closing Report</p>
        ${(address || phone) ? `<p class="shop-subtitle">${address ? address + (phone ? ' • ' : '') : ''}${phone || ''}</p>` : ''}
      </div>
      <table class="meta-table">
        <tr><td class="k">رقم التقرير</td><td class="v" dir="ltr">${shortReportId}</td></tr>
        <tr><td class="k">التاريخ</td><td class="v" dir="ltr">${report.date || ''}</td></tr>
        <tr><td class="k">الكاشير المسؤول</td><td class="v">${cashier}</td></tr>
        ${report.branchName ? `<tr><td class="k">الفرع</td><td class="v">${report.branchName}</td></tr>` : ''}
      </table>
    </div>

    <div class="kpi-grid">
      <div class="kpi kpi-purple">
        <div class="kpi-lbl">النقدية المتوقعة بالدرج</div>
        <div class="kpi-val">${fmtAmt(expectedVal)}</div>
      </div>
      <div class="kpi kpi-amber">
        <div class="kpi-lbl">الفعلي المستلم (الجرد)</div>
        <div class="kpi-val">${fmtAmt(actualVal)}</div>
      </div>
      <div class="kpi" style="background:${diffBg}; border-color:${diffColor};">
        <div class="kpi-lbl" style="color:${diffColor};">فارق الجرد</div>
        <div class="kpi-val" style="color:${diffColor};">${fmtAmt(diff, diff > 0 ? '+' : diff < 0 ? '-' : '')}</div>
      </div>
      <div class="kpi kpi-emerald">
        <div class="kpi-lbl">إجمالي التقفيل الشامل</div>
        <div class="kpi-val">${fmtAmt(totalClosingVal)}</div>
      </div>
    </div>

    <div class="status-banner">
      <span>حالة المطابقة: ${diffLabel}</span>
      <span style="font-family:'Consolas',monospace; font-size:15px;">${fmtAmt(diff, diff > 0 ? '+' : diff < 0 ? '-' : '')}</span>
    </div>

    <div class="grid-2">
      <!-- بطاقة حركة درج النقدية -->
      <div class="card">
        <div class="card-head">
          <span class="card-head-title">حركة درج النقدية</span>
          <span class="card-head-badge">${openingSourceLabel}</span>
        </div>
        <table class="fin-table">
          <tr>
            <td class="lbl">الرصيد الافتتاحي لبداية اليوم</td>
            <td class="val">${fmtAmt(openingBal)}</td>
          </tr>
          <tr>
            <td class="lbl">(+) المبيعات النقدية المحصلة</td>
            <td class="val pos">${fmtAmt(cashSalesVal, '+')}</td>
          </tr>
          ${debtCollectedVal ? `
          <tr>
            <td class="lbl">(+) تحصيلات مديونيات العملاء</td>
            <td class="val pos">${fmtAmt(debtCollectedVal, '+')}</td>
          </tr>` : ''}
          <tr>
            <td class="lbl">(+) إيداعات نقدية للدرج</td>
            <td class="val pos">${fmtAmt(depositsVal, '+')}</td>
          </tr>
          <tr>
            <td class="lbl">(−) مسحوبات من الدرج</td>
            <td class="val neg">${fmtAmt(withdrawalsVal, '-')}</td>
          </tr>
          <tr>
            <td class="lbl">(−) المصروفات النقدية</td>
            <td class="val neg">${fmtAmt(expensesVal, '-')}</td>
          </tr>
          ${cashReturnsVal ? `
          <tr>
            <td class="lbl">(−) المرتجعات النقدية</td>
            <td class="val neg">${fmtAmt(cashReturnsVal, '-')}</td>
          </tr>` : ''}
          ${Math.abs(otherCashDeductions) >= 0.01 ? `
          <tr>
            <td class="lbl">${otherCashDeductions > 0 ? '(−) أجور/سلف الموظفين ومرتجعات أخرى' : '(+) تسويات نقدية إضافية'}</td>
            <td class="val ${otherCashDeductions > 0 ? 'neg' : 'pos'}">${fmtAmt(Math.abs(otherCashDeductions), otherCashDeductions > 0 ? '-' : '+')}</td>
          </tr>` : ''}
          <tr class="row-total">
            <td class="lbl">(=) النقدية المتوقعة في الدرج</td>
            <td class="val purple">${fmtAmt(expectedVal)}</td>
          </tr>
        </table>
      </div>

      <!-- بطاقة وسائل الدفع والجرد الفعلي -->
      <div class="card">
        <div class="card-head">
          <span class="card-head-title">ملخص وسائل الدفع والجرد الفعلي</span>
        </div>
        <table class="fin-table">
          <tr>
            <td class="lbl">المبيعات النقدية (كاش)</td>
            <td class="val">${fmtAmt(cashSalesVal)}</td>
          </tr>
          <tr>
            <td class="lbl">البطاقات البنكية (فيزا / إنستاباي)</td>
            <td class="val">${fmtAmt(Number(report.cardSales || 0))}</td>
          </tr>
          <tr>
            <td class="lbl">المحافظ الإلكترونية</td>
            <td class="val">${fmtAmt(Number(report.walletSales || 0))}</td>
          </tr>
          <tr>
            <td class="lbl">المبيعات الآجلة (مديونيات)</td>
            <td class="val">${fmtAmt(Number(report.creditSales || 0))}</td>
          </tr>
          <tr class="row-emerald">
            <td class="lbl">إجمالي التقفيل الشامل (الدرج + غير النقدي)</td>
            <td class="val pos">${fmtAmt(totalClosingVal)}</td>
          </tr>
          <tr class="row-amber">
            <td class="lbl">النقدية الفعلية المستلمة (الجرد)</td>
            <td class="val amber">${fmtAmt(actualVal)}</td>
          </tr>
          <tr>
            <td class="lbl">المتبقي بالدرج للوردية القادمة</td>
            <td class="val pos">${fmtAmt(retainedVal)}</td>
          </tr>
          <tr>
            <td class="lbl">المبلغ المورّد للخزينة / الإدارة</td>
            <td class="val">${fmtAmt(transferredVal)}</td>
          </tr>
        </table>
      </div>
    </div>

    ${report.notes ? `
    <div class="notes-box">
      <strong>ملاحظات الإقفال:</strong> ${report.notes}
    </div>` : ''}

    <div class="signatures">
      <div class="sign-col">
        <div class="sign-line">توقيع واعتماد الكاشير المسؤول (${cashier})</div>
      </div>
      <div class="sign-col">
        <div class="sign-line">توقيع الإدارة / المشرف العام</div>
      </div>
    </div>

    <div class="footer-note">نظام فلير وان لإدارة نقاط البيع • Flare One POS</div>
  </div>
</body>
</html>`;

  openA4PrintWindow('Shift Closing Report A4', html);
};

/** طباعة وتصدير سجل تقارير الإقفال المجمعة كملف PDF */
export const printClosingHistoryReportA4Pdf = (
  reports: ClosingReportData[],
  filterTitle: string = 'سجل الإقفالات الشامل',
  shop?: ThermalShopInfo
) => {
  const shopName = (shop?.shopName || 'فلير وان | Flare One').trim();
  const phone = (shop?.phone || '').trim();
  const totalSalesAll = reports.reduce((s, r) => s + (r.totalClosingAmount || r.cashSales || 0), 0);
  const totalExpectedAll = reports.reduce((s, r) => s + (r.expectedCash || 0), 0);
  const totalActualAll = reports.reduce((s, r) => s + (r.actualCash || 0), 0);
  const totalDiffAll = reports.reduce((s, r) => s + (r.difference || 0), 0);

  const rowsHtml = reports.map((r, i) => {
    const diff = r.difference || 0;
    const diffColor = diff === 0 ? '#10b981' : diff < 0 ? '#ef4444' : '#3b82f6';
    return `<tr>
      <td style="text-align: center; font-weight: bold;">${i + 1}</td>
      <td style="font-family: monospace; font-weight: bold;">${r.date || ''}</td>
      <td>${r.branchName || '-'}</td>
      <td>${r.cashierName || '-'}</td>
      <td class="amount">${Number(r.openingBalance || 0).toLocaleString('en-US')}</td>
      <td class="amount" style="font-weight: bold;">${Number(r.totalClosingAmount || r.cashSales || 0).toLocaleString('en-US')}</td>
      <td class="amount">${Number(r.expectedCash || 0).toLocaleString('en-US')}</td>
      <td class="amount" style="font-weight: bold; color: #d97706;">${Number(r.actualCash || 0).toLocaleString('en-US')}</td>
      <td class="amount" style="font-weight: bold; color: ${diffColor};">${diff > 0 ? '+' : ''}${diff.toLocaleString('en-US')}</td>
      <td class="amount" style="color: #10b981;">${Number(r.retainedInDrawer || 0).toLocaleString('en-US')}</td>
    </tr>`;
  }).join('');

  const html = `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8">
  <title>${filterTitle}</title>
  <style>
    @media print {
      @page { size: A4 landscape; margin: 10mm; }
      body { margin: 0; padding: 0; }
      .no-print { display: none !important; }
    }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: 'Cairo', Tahoma, sans-serif; font-size: 11px; margin: 0; padding: 15px; color: #1e293b; background: #fff; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #8b5cf6; padding-bottom: 12px; margin-bottom: 15px; }
    .title { font-size: 20px; font-weight: 800; color: #1e1b4b; margin: 0; }
    .subtitle { font-size: 11px; color: #64748b; margin: 2px 0 0 0; }
    .meta { text-align: left; font-size: 11px; color: #475569; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 15px; }
    .kpi-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 12px; text-align: center; }
    .kpi-label { font-size: 10px; color: #64748b; font-weight: bold; }
    .kpi-val { font-size: 14px; font-weight: 800; font-family: monospace; color: #1e293b; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { background: #f1f5f9; padding: 7px 8px; border: 1px solid #cbd5e1; font-weight: bold; color: #334155; }
    td { padding: 6px 8px; border: 1px solid #e2e8f0; }
    .amount { font-family: monospace; direction: ltr; text-align: right; }
    .footer { margin-top: 20px; text-align: center; font-size: 10px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 8px; }
    .print-bar { text-align: center; margin-bottom: 15px; }
    .btn-print { background: #8b5cf6; color: white; border: none; padding: 8px 20px; border-radius: 6px; font-weight: bold; cursor: pointer; }
  </style>
</head>
<body>
  <div class="no-print print-bar">
    <button class="btn-print" onclick="window.print()">طباعة / تصدير PDF</button>
  </div>
  <div class="header">
    <div>
      <h1 class="title">${shopName}</h1>
      <p class="subtitle">${phone ? phone + ' • ' : ''}${filterTitle}</p>
    </div>
    <div class="meta">
      <div>تاريخ التصدير: ${new Date().toLocaleDateString('ar-EG')}</div>
      <div>إجمالي التقارير: <strong>${reports.length} تقرير</strong></div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-label">إجمالي المبيعات المقفلة</div>
      <div class="kpi-val" style="color: #10b981;">${totalSalesAll.toLocaleString('en-US')} ج.م</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">إجمالي النقدية المتوقعة</div>
      <div class="kpi-val">${totalExpectedAll.toLocaleString('en-US')} ج.م</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">إجمالي النقدية الفعلية</div>
      <div class="kpi-val" style="color: #d97706;">${totalActualAll.toLocaleString('en-US')} ج.م</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">صافي الفروقات (عجز/زيادة)</div>
      <div class="kpi-val" style="color: ${totalDiffAll === 0 ? '#10b981' : totalDiffAll < 0 ? '#ef4444' : '#3b82f6'};">${totalDiffAll > 0 ? '+' : ''}${totalDiffAll.toLocaleString('en-US')} ج.م</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>التاريخ</th>
        <th>الفرع</th>
        <th>الكاشير</th>
        <th>الافتتاحي</th>
        <th>إجمالي المبيعات</th>
        <th>المتوقع</th>
        <th>الفعلي</th>
        <th>الفارق</th>
        <th>المتبقي لغداً</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <div class="footer">
    تم استخراج هذا التقرير تلقائياً بواسطة نظام فلير وان (Flare One) الإداري المتكامل.
  </div>
</body>
</html>`;

  openA4PrintWindow('Closing History Report', html);
};

// =========================================================================
// 2. فاتورة / سند مسير الراتب والمستحقات (Staff Salary Slip / Payslip)
// =========================================================================
export interface StaffPayslipData {
  staff: {
    id: string;
    name: string;
    role?: string;
    phone?: string;
    nationalId?: string;
    commissionValue?: number;
    commissionType?: string;
  };
  totalSalaries: number;
  totalCommissions: number;
  totalAdvances: number;
  totalDeductions: number;
  netDue: number;
  invoicesCount?: number;
  advancesList?: Array<{ amount: number; notes?: string; date: string }>;
  deductionsList?: Array<{ amount: number; notes?: string; date: string }>;
}

export const printStaffPayslipThermal = (
  data: StaffPayslipData,
  shop?: ThermalShopInfo
) => {
  const now = new Date();
  const dateStr = now.toLocaleDateString('ar-EG', { year: 'numeric', month: 'numeric', day: 'numeric' });
  const slipId = `PAY-${String(data.staff.id || '').slice(0, 6).toUpperCase()}-${Date.now().toString().slice(-4)}`;
  const totalGross = data.totalSalaries + data.totalCommissions;
  const totalCuts = data.totalAdvances + data.totalDeductions;

  const advancesRows = (data.advancesList || []).map(a => `
    <tr>
      <td style="text-align: right; padding: 2px 4px;">سلفة: ${a.notes || 'سلفة نقدية'} (${a.date})</td>
      <td style="font-family: monospace; font-weight: bold;">-${Number(a.amount).toLocaleString('en-US')}</td>
    </tr>
  `).join('');

  const deductionsRows = (data.deductionsList || []).map(d => `
    <tr>
      <td style="text-align: right; padding: 2px 4px;">خصم: ${d.notes || 'جزاء إداري'} (${d.date})</td>
      <td style="font-family: monospace; font-weight: bold;">-${Number(d.amount).toLocaleString('en-US')}</td>
    </tr>
  `).join('');

  const bodyHtml = `
    <!-- بيانات السند والموظف -->
    <table class="thermal-table">
      <tr>
        <th style="width: 32%;">رقم السند</th>
        <td dir="ltr" style="font-family: monospace; font-weight: bold;">${slipId}</td>
      </tr>
      <tr>
        <th>التاريخ</th>
        <td dir="ltr" style="font-family: monospace;">${dateStr}</td>
      </tr>
      <tr>
        <th>اسم الموظف</th>
        <td style="font-weight: 800;">${data.staff.name}</td>
      </tr>
      ${data.staff.role ? `
      <tr>
        <th>الوظيفة / الدور</th>
        <td>${data.staff.role}</td>
      </tr>` : ''}
      ${data.staff.phone ? `
      <tr>
        <th>رقم الهاتف</th>
        <td dir="ltr" style="font-family: monospace;">${data.staff.phone}</td>
      </tr>` : ''}
    </table>

    <!-- الاستحقاقات والمكتسبات -->
    <div style="font-weight: 800; font-size: 10px; margin: 4px 0 2px 0;">(+) الاستحقاقات والمكتسبات:</div>
    <table class="thermal-table">
      <thead>
        <tr>
          <th>البند</th>
          <th style="width: 35%;">المبلغ (ج.م)</th>
        </tr>
      </thead>
      <tbody>
        ${data.totalSalaries > 0 ? `
        <tr>
          <td style="text-align: right; padding: 2px 4px;">الراتب الأساسي / المكافآت</td>
          <td style="font-family: monospace; font-weight: bold;">${data.totalSalaries.toLocaleString('en-US')}</td>
        </tr>` : ''}
        <tr>
          <td style="text-align: right; padding: 2px 4px;">العمولات المكتسبة (${data.invoicesCount || 0} فاتورة)</td>
          <td style="font-family: monospace; font-weight: bold;">${data.totalCommissions.toLocaleString('en-US')}</td>
        </tr>
        <tr style="background: #f0f0f0; font-weight: 800;">
          <td style="text-align: right; padding: 3px 4px;">إجمالي الاستحقاقات</td>
          <td style="font-family: monospace;">${totalGross.toLocaleString('en-US')}</td>
        </tr>
      </tbody>
    </table>

    <!-- الاستقطاعات والخصومات -->
    <div style="font-weight: 800; font-size: 10px; margin: 6px 0 2px 0;">(-) الاستقطاعات والمسحوبات:</div>
    <table class="thermal-table">
      <thead>
        <tr>
          <th>البند</th>
          <th style="width: 35%;">المبلغ (ج.م)</th>
        </tr>
      </thead>
      <tbody>
        ${advancesRows || ''}
        ${deductionsRows || ''}
        ${!advancesRows && !deductionsRows ? '<tr><td colspan="2" style="color: #666;">لا توجد سلف أو استقطاعات مسجلة</td></tr>' : ''}
        <tr style="background: #f0f0f0; font-weight: 800;">
          <td style="text-align: right; padding: 3px 4px;">إجمالي الاستقطاعات</td>
          <td style="font-family: monospace;">-${totalCuts.toLocaleString('en-US')}</td>
        </tr>
      </tbody>
    </table>

    <!-- صافي المستحق -->
    <div class="thermal-total-banner">
      <span>صافي الراتب المستحق:</span>
      <span style="font-family: monospace; font-size: 13px;">${data.netDue.toLocaleString('en-US')} ج.م</span>
    </div>

    <!-- التوقيعات -->
    <div class="thermal-signatures">
      <div class="thermal-sign-line">توقيع واستلام الموظف</div>
      <div class="thermal-sign-line">توقيع واعتماد الإدارة</div>
    </div>
  `;

  const html = wrapThermalHtml('سند مفردات الراتب والمستحقات', bodyHtml, shop);
  openThermalPrintWindow('Staff Payslip', html);
};

// =========================================================================
// 3. كشف حساب الموظف (Staff Statement)
// =========================================================================
export const printStaffStatementThermal = (
  staff: { name: string; role?: string; phone?: string },
  fin: { invoicesTotal: number; totalCommissions: number; totalAdvances: number; totalDeductions: number; netDue: number },
  shop?: ThermalShopInfo
) => {
  const now = new Date();
  const dateStr = now.toLocaleDateString('ar-EG', { year: 'numeric', month: 'numeric', day: 'numeric' });

  const bodyHtml = `
    <table class="thermal-table" style="border: 1px solid #000; margin-bottom: 5px;">
      <tr>
        <th style="width: 32%; background: #c4c8d0; border-color: #000; text-align: center;">التاريخ</th>
        <td dir="ltr" style="font-family: monospace; text-align: center; border-color: #000;">${dateStr}</td>
      </tr>
      <tr>
        <th style="background: #c4c8d0; border-color: #000; text-align: center;">الموظف</th>
        <td style="font-weight: 800; text-align: center; border-color: #000;">${escapeHtml(staff.name)}</td>
      </tr>
      ${staff.role ? `
      <tr>
        <th style="background: #c4c8d0; border-color: #000; text-align: center;">الوظيفة</th>
        <td style="text-align: center; border-color: #000;">${escapeHtml(staff.role)}</td>
      </tr>` : ''}
      ${staff.phone ? `
      <tr>
        <th style="background: #c4c8d0; border-color: #000; text-align: center;">الهاتف</th>
        <td dir="ltr" style="font-family: monospace; text-align: center; border-color: #000;">${escapeHtml(staff.phone)}</td>
      </tr>` : ''}
    </table>

    <table class="thermal-table" style="border: 1px solid #000; margin-bottom: 5px;">
      <thead>
        <tr>
          <th style="background: #c4c8d0; border-color: #000; text-align: center;">البيان</th>
          <th style="width: 36%; background: #c4c8d0; border-color: #000; text-align: center;">القيمة</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: bold;">(+) العمولات المكتسبة</td>
          <td style="font-family: monospace; font-weight: bold; text-align: center; border-color: #000;">+${(fin.totalCommissions || 0).toLocaleString('en-US')} ج.م</td>
        </tr>
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: bold;">(-) السلف والمسحوبات</td>
          <td style="font-family: monospace; font-weight: bold; text-align: center; border-color: #000;">-${(fin.totalAdvances || 0).toLocaleString('en-US')} ج.م</td>
        </tr>
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: bold;">(-) الجزاءات والخصومات</td>
          <td style="font-family: monospace; font-weight: bold; text-align: center; border-color: #000;">-${(fin.totalDeductions || 0).toLocaleString('en-US')} ج.م</td>
        </tr>
      </tbody>
    </table>

    <table class="thermal-table" style="border: 1px solid #000; margin-bottom: 8px;">
      <tr>
        <th style="width: 50%; background: #c4c8d0; border-color: #000; text-align: center; font-size: 12px; font-weight: 900;">صافي المستحق للصرف</th>
        <td style="font-family: monospace; font-size: 13px; font-weight: 900; text-align: center; border-color: #000;">${(fin.netDue || 0).toLocaleString('en-US')} ج.م</td>
      </tr>
    </table>

    <div class="thermal-signatures">
      <div class="thermal-sign-line">توقيع واستلام الموظف</div>
      <div class="thermal-sign-line">توقيع واعتماد الإدارة</div>
    </div>
  `;

  const html = wrapThermalHtml('كشف حساب ومستحقات موظف', bodyHtml, shop);
  openThermalPrintWindow('Staff Statement', html);
};

// =========================================================================
// 4. كشف حساب العميل (Customer Account Statement)
// =========================================================================
export interface CustomerStatementRow {
  date: string;
  desc: string;
  debit: number;  // مدين (عليه)
  credit: number; // دائن (له/سدد)
  balance: number;
}

export const printCustomerStatementThermal = (
  customer: { name: string; phone?: string; totalDebt?: number },
  rows: CustomerStatementRow[],
  shop?: ThermalShopInfo
) => {
  const now = new Date();
  const dateStr = now.toLocaleDateString('ar-EG', { year: 'numeric', month: 'numeric', day: 'numeric' });

  const tableRows = rows.map(r => `
    <tr>
      <td style="font-size: 8.5px; padding: 2px;">${escapeHtml(r.date)}</td>
      <td style="text-align: right; font-size: 9px; padding: 2px 3px;">${escapeHtml(r.desc)}</td>
      <td style="font-family: monospace; font-size: 9px;">${r.debit > 0 ? r.debit.toLocaleString('en-US') : '-'}</td>
      <td style="font-family: monospace; font-size: 9px;">${r.credit > 0 ? r.credit.toLocaleString('en-US') : '-'}</td>
      <td style="font-family: monospace; font-weight: bold; font-size: 9px;">${r.balance.toLocaleString('en-US')}</td>
    </tr>
  `).join('');

  const bodyHtml = `
    <table class="thermal-table">
      <tr>
        <th style="width: 30%;">تاريخ الكشف</th>
        <td dir="ltr" style="font-family: monospace;">${dateStr}</td>
      </tr>
      <tr>
        <th>اسم العميل</th>
        <td style="font-weight: 800;">${escapeHtml(customer.name)}</td>
      </tr>
      ${customer.phone ? `
      <tr>
        <th>رقم الهاتف</th>
        <td dir="ltr" style="font-family: monospace;">${escapeHtml(customer.phone)}</td>
      </tr>` : ''}
    </table>

    <table class="thermal-table">
      <thead>
        <tr>
          <th style="width: 18%;">التاريخ</th>
          <th>البيان</th>
          <th style="width: 17%;">مدين (+)</th>
          <th style="width: 17%;">دائن (-)</th>
          <th style="width: 18%;">الرصيد</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows || '<tr><td colspan="5" style="color: #666; padding: 6px;">لا توجد حركات مسجلة</td></tr>'}
      </tbody>
    </table>

    <div class="thermal-total-banner">
      <span>الرصيد المتبقي المستحق:</span>
      <span style="font-family: monospace; font-size: 13px;">${Number(customer.totalDebt || 0).toLocaleString('en-US')} ج.م</span>
    </div>

    <div class="thermal-signatures">
      <div class="thermal-sign-line">توقيع العميل</div>
      <div class="thermal-sign-line">توقيع المحاسب / الإدارة</div>
    </div>
  `;

  const html = wrapThermalHtml('كشف حساب عميل', bodyHtml, shop);
  openThermalPrintWindow('Customer Statement', html);
};

// =========================================================================
// 5. كشف الديون العام (Debts List / Report)
// =========================================================================
export const printDebtsListThermal = (
  customers: Array<{ name: string; phone?: string; totalDebt: number }>,
  shop?: ThermalShopInfo
) => {
  const now = new Date();
  const dateStr = now.toLocaleDateString('ar-EG', { year: 'numeric', month: 'numeric', day: 'numeric' });
  const debtors = customers.filter(c => (c.totalDebt || 0) > 0);
  const totalDebts = debtors.reduce((sum, c) => sum + (c.totalDebt || 0), 0);

  const rowsHtml = debtors.map((c, i) => `
    <tr>
      <td style="width: 10%;">${i + 1}</td>
      <td style="text-align: right; padding: 2px 4px;">
        <div style="font-weight: bold;">${escapeHtml(c.name)}</div>
        ${c.phone ? `<div style="font-size: 8px; color: #555;" dir="ltr">${escapeHtml(c.phone)}</div>` : ''}
      </td>
      <td style="font-family: monospace; font-weight: bold; width: 30%;">${Number(c.totalDebt).toLocaleString('en-US')} ج.م</td>
    </tr>
  `).join('');

  const bodyHtml = `
    <table class="thermal-table">
      <tr>
        <th style="width: 32%;">تاريخ الكشف</th>
        <td dir="ltr" style="font-family: monospace;">${dateStr}</td>
      </tr>
      <tr>
        <th>عدد المدينين</th>
        <td style="font-weight: bold;">${debtors.length} عميل</td>
      </tr>
    </table>

    <table class="thermal-table">
      <thead>
        <tr>
          <th>#</th>
          <th>اسم العميل</th>
          <th>المبلغ المستحق</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml || '<tr><td colspan="3" style="color: #666; padding: 6px;">لا توجد أي مديونيات مسجلة</td></tr>'}
      </tbody>
    </table>

    <div class="thermal-total-banner">
      <span>إجمالي الديون المستحقة:</span>
      <span style="font-family: monospace; font-size: 13px;">${totalDebts.toLocaleString('en-US')} ج.م</span>
    </div>

    <div class="thermal-signatures">
      <div class="thermal-sign-line">توقيع المسؤول</div>
      <div class="thermal-sign-line">اعتماد المدير</div>
    </div>
  `;

  const html = wrapThermalHtml('كشف المديونيات والآجل', bodyHtml, shop);
  openThermalPrintWindow('Debts List', html);
};

// =========================================================================
// 6. أمر شراء / فاتورة مشتريات (Purchase Order)
// =========================================================================
export interface PurchaseOrderItemRow {
  name: string;
  quantity: number;
  cost: number;
  total: number;
}

export const printPurchaseOrderThermal = (
  order: { id: string; date: string; supplierName?: string; total: number; notes?: string },
  items: PurchaseOrderItemRow[],
  shop?: ThermalShopInfo
) => {
  const itemsHtml = items.map(i => `
    <tr>
      <td style="text-align: right; padding: 2px 3px;">${escapeHtml(i.name)}</td>
      <td style="font-family: monospace;">${i.quantity}</td>
      <td style="font-family: monospace;">${i.cost.toLocaleString('en-US')}</td>
      <td style="font-family: monospace; font-weight: bold;">${i.total.toLocaleString('en-US')}</td>
    </tr>
  `).join('');

  const bodyHtml = `
    <table class="thermal-table">
      <tr>
        <th style="width: 30%;">رقم الطلب</th>
        <td dir="ltr" style="font-family: monospace; font-weight: bold;">#${escapeHtml(order.id)}</td>
      </tr>
      <tr>
        <th>التاريخ</th>
        <td dir="ltr" style="font-family: monospace;">${escapeHtml(order.date)}</td>
      </tr>
      ${order.supplierName ? `
      <tr>
        <th>المورّد</th>
        <td style="font-weight: 800;">${escapeHtml(order.supplierName)}</td>
      </tr>` : ''}
    </table>

    <table class="thermal-table">
      <thead>
        <tr>
          <th>الصنف</th>
          <th style="width: 14%;">الكمية</th>
          <th style="width: 20%;">السعر</th>
          <th style="width: 24%;">الإجمالي</th>
        </tr>
      </thead>
      <tbody>
        ${itemsHtml}
      </tbody>
    </table>

    <div class="thermal-total-banner">
      <span>إجمالي أمر الشراء:</span>
      <span style="font-family: monospace; font-size: 13px;">${Number(order.total).toLocaleString('en-US')} ج.م</span>
    </div>

    ${order.notes ? `
    <div class="thermal-box" style="font-size: 9.5px;">
      <b>ملاحظات:</b> ${escapeHtml(order.notes)}
    </div>` : ''}

    <div class="thermal-signatures">
      <div class="thermal-sign-line">توقيع المستلم / أمين المخزن</div>
      <div class="thermal-sign-line">توقيع واعتماد الإدارة</div>
    </div>
  `;

  const html = wrapThermalHtml('أمر توريد وشراء بضاعة', bodyHtml, shop);
  openThermalPrintWindow('Purchase Order', html);
};
