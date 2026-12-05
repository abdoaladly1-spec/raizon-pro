import{e as p}from"./escapeHtml-3BDRSYrP.js";const f=(t,o)=>{var d;const a=window.open("","_blank","width=450,height=700");if(!a){const e=document.createElement("iframe");e.style.position="fixed",e.style.right="0",e.style.bottom="0",e.style.width="0",e.style.height="0",e.style.border="0",document.body.appendChild(e);const i=(d=e.contentWindow)==null?void 0:d.document;i&&(i.open(),i.write(o),i.close(),setTimeout(()=>{var s,n;(s=e.contentWindow)==null||s.focus(),(n=e.contentWindow)==null||n.print(),setTimeout(()=>document.body.removeChild(e),2e3)},300));return}a.document.open(),a.document.write(o),a.document.close(),a.onload=()=>{try{a.focus(),a.print()}catch(e){console.warn("Print error:",e)}}},h=(t,o,a)=>{const d=p(t),e=p(((a==null?void 0:a.shopName)||"فلير وان | Flare One").trim()),i=p(((a==null?void 0:a.phone)||"").trim()),s=p(((a==null?void 0:a.address)||"").trim());return`<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8">
  <title>${d}</title>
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
    <div class="thermal-shop-name">${e}</div>
    ${i?`<div class="thermal-meta">هاتف: ${i}</div>`:""}
    ${s?`<div class="thermal-meta">${s}</div>`:""}
    <div class="thermal-title-badge">${t}</div>
  </div>

  ${o}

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
  <\/script>
</body>
</html>`},u=(t,o,a)=>{const d=new Date,e=d.toLocaleDateString("ar-EG",{year:"numeric",month:"numeric",day:"numeric"}),i=d.toLocaleTimeString("ar-EG",{hour:"2-digit",minute:"2-digit"}),s=a||t.cashierName||"كاشير رئيسي",n=t.difference,r=n===0?"متطابق تماماً (لا عجز أو زيادة)":n<0?`عجز بمقدار ${Math.abs(n).toLocaleString("en-US")} ج.م`:`زيادة بمقدار ${n.toLocaleString("en-US")} ج.م`,c=`
    <!-- بيانات الوردية -->
    <table class="thermal-table">
      <tr>
        <th style="width: 30%;">التاريخ / الوقت</th>
        <td dir="ltr" style="font-family: monospace; font-weight: bold;">${e} | ${i}</td>
      </tr>
      <tr>
        <th>الكاشير المسؤول</th>
        <td>${s}</td>
      </tr>
      <tr>
        <th>حالة الجرد</th>
        <td style="font-weight: 800;">${r}</td>
      </tr>
    </table>

    <!-- تفاصيل حركة درج النقدية -->
    <div class="thermal-box">
      <div style="font-weight: 800; text-align: center; margin-bottom: 4px; font-size: 10px; background: #eee; padding: 2px;">حركة درج النقدية</div>
      
      <div class="thermal-row">
        <span>الرصيد الافتتاحي (أمس):</span>
        <span style="font-family: monospace; font-weight: bold;">${Number(t.openingBalance||0).toLocaleString("en-US")} ج.م</span>
      </div>

      <div class="thermal-row">
        <span>إجمالي الإيرادات النقدية:</span>
        <span style="font-family: monospace; font-weight: bold;">+${Number(t.cashSales||0).toLocaleString("en-US")} ج.م</span>
      </div>

      <div class="thermal-row">
        <span>إيداعات نقدية للدرج:</span>
        <span style="font-family: monospace; font-weight: bold;">+${Number(t.deposits||0).toLocaleString("en-US")} ج.م</span>
      </div>

      <div class="thermal-row">
        <span>مسحوبات من الدرج:</span>
        <span style="font-family: monospace; font-weight: bold;">-${Number(t.withdrawals||0).toLocaleString("en-US")} ج.م</span>
      </div>

      <div class="thermal-row">
        <span>المصروفات والمرتجعات:</span>
        <span style="font-family: monospace; font-weight: bold;">-${Number(t.totalExpenses||0).toLocaleString("en-US")} ج.م</span>
      </div>

      <div class="thermal-divider"></div>

      <div class="thermal-row highlight">
        <span>رصيد الدرج المتوقع:</span>
        <span style="font-family: monospace; font-size: 11px;">${Number(t.expectedCash||0).toLocaleString("en-US")} ج.م</span>
      </div>
    </div>

    <!-- باقي وسائل الدفع والتقفيل الشامل -->
    <div class="thermal-box">
      <div style="font-weight: 800; text-align: center; margin-bottom: 4px; font-size: 10px; background: #eee; padding: 2px;">الأرصدة غير النقدية والتقفيل</div>
      
      <div class="thermal-row">
        <span>رصيد المحافظ الإلكترونية:</span>
        <span style="font-family: monospace; font-weight: bold;">+${Number(t.walletSales||0).toLocaleString("en-US")} ج.م</span>
      </div>

      ${t.cardSales?`
      <div class="thermal-row">
        <span>رصيد البطاقات (فيزا):</span>
        <span style="font-family: monospace; font-weight: bold;">+${Number(t.cardSales||0).toLocaleString("en-US")} ج.م</span>
      </div>`:""}

      <div class="thermal-row">
        <span>المديونيات (المدة كاملة):</span>
        <span style="font-family: monospace; font-weight: bold;">${t.includeDebts===!1?"(مستبعدة) ":"+"}${Number(t.creditSales||0).toLocaleString("en-US")} ج.م</span>
      </div>
    </div>

    <!-- إجمالي التقفيل الشامل -->
    <div class="thermal-total-banner">
      <span>إجمالي التقفيل الشامل:</span>
      <span style="font-family: monospace; font-size: 13px;">${Number(t.totalClosingAmount||t.actualCash+t.walletSales+(t.cardSales||0)+(t.creditSales||0)).toLocaleString("en-US")} ج.م</span>
    </div>

    <!-- الجرد الفعلي والفارق -->
    <div class="thermal-box">
      <div class="thermal-row bold">
        <span>المبلغ الفعلي المستلم (الجرد):</span>
        <span style="font-family: monospace; font-size: 11.5px;">${Number(t.actualCash||0).toLocaleString("en-US")} ج.م</span>
      </div>

      <div class="thermal-row bold" style="border-top: 1px dashed #000; padding-top: 4px; margin-top: 4px;">
        <span>فارق الجرد والمطابقة:</span>
        <span style="font-family: monospace;">${n>0?"+":""}${n.toLocaleString("en-US")} ج.م</span>
      </div>

      ${typeof t.retainedInDrawer=="number"?`
      <div class="thermal-row" style="color: #000; margin-top: 4px;">
        <span>المتبقي بالدرج للوردية القادمة:</span>
        <span style="font-family: monospace; font-weight: bold;">${t.retainedInDrawer.toLocaleString("en-US")} ج.م</span>
      </div>`:""}

      ${typeof t.transferredToSafe=="number"?`
      <div class="thermal-row" style="color: #000;">
        <span>المبلغ المورّد للخزينة/الإدارة:</span>
        <span style="font-family: monospace; font-weight: bold;">${t.transferredToSafe.toLocaleString("en-US")} ج.م</span>
      </div>`:""}
    </div>

    <!-- التوقيعات -->
    <div class="thermal-signatures">
      <div class="thermal-sign-line">توقيع الكاشير المسؤول</div>
      <div class="thermal-sign-line">توقيع واعتماد المدير</div>
    </div>
  `,m=h("تقرير جرد وإغلاق الوردية (Z-REPORT)",c,o);f("Shift Closing Z-Report",m)},w=(t,o,a)=>{const d=new Date,e=d.toLocaleDateString("ar-EG",{year:"numeric",month:"numeric",day:"numeric"}),i=d.toLocaleTimeString("ar-EG",{hour:"2-digit",minute:"2-digit"}),s=a||t.cashierName||"كاشير رئيسي",n=t.difference,r=n===0?"متطابق تماماً":n<0?`عجز ${Math.abs(n).toLocaleString("en-US")} ج.م`:`زيادة ${n.toLocaleString("en-US")} ج.م`,c=`
    <div style="text-align: center; font-size: 10px; font-weight: bold; background: #fff3cd; border: 1px dashed #856404; padding: 4px; margin-bottom: 6px; border-radius: 4px;">
      تنبيه: قراءة استرشادية مؤقتة (X-Report)<br/>
      الوردية مستمرة ولم يتم تصفير الحسابات
    </div>

    <!-- بيانات الوردية -->
    <table class="thermal-table">
      <tr>
        <th style="width: 30%;">التاريخ / الوقت</th>
        <td dir="ltr" style="font-family: monospace; font-weight: bold;">${e} | ${i}</td>
      </tr>
      <tr>
        <th>الكاشير المسؤول</th>
        <td>${s}</td>
      </tr>
      <tr>
        <th>حالة الجرد الحالية</th>
        <td style="font-weight: 800;">${r}</td>
      </tr>
    </table>

    <!-- تفاصيل حركة درج النقدية -->
    <div class="thermal-box">
      <div style="font-weight: 800; text-align: center; margin-bottom: 4px; font-size: 10px; background: #eee; padding: 2px;">حركة درج النقدية حتى اللحظة</div>
      
      <div class="thermal-row">
        <span>الرصيد الافتتاحي:</span>
        <span style="font-family: monospace; font-weight: bold;">${Number(t.openingBalance||0).toLocaleString("en-US")} ج.م</span>
      </div>

      <div class="thermal-row">
        <span>إيراد مبيعات كاش:</span>
        <span style="font-family: monospace; font-weight: bold;">+${Number(t.cashSales||0).toLocaleString("en-US")} ج.م</span>
      </div>

      <div class="thermal-row">
        <span>إيداعات نقدية للدرج:</span>
        <span style="font-family: monospace; font-weight: bold;">+${Number(t.deposits||0).toLocaleString("en-US")} ج.م</span>
      </div>

      <div class="thermal-row">
        <span>مسحوبات من الدرج:</span>
        <span style="font-family: monospace; font-weight: bold;">-${Number(t.withdrawals||0).toLocaleString("en-US")} ج.م</span>
      </div>

      <div class="thermal-row">
        <span>المصروفات والمرتجعات:</span>
        <span style="font-family: monospace; font-weight: bold;">-${Number(t.totalExpenses||0).toLocaleString("en-US")} ج.م</span>
      </div>

      <div class="thermal-divider"></div>

      <div class="thermal-row highlight">
        <span>رصيد الدرج المفترض الآن:</span>
        <span style="font-family: monospace; font-size: 11px;">${Number(t.expectedCash||0).toLocaleString("en-US")} ج.م</span>
      </div>
    </div>

    <!-- باقي وسائل الدفع -->
    <div class="thermal-box">
      <div style="font-weight: 800; text-align: center; margin-bottom: 4px; font-size: 10px; background: #eee; padding: 2px;">مبيعات الطرق الإلكترونية والآجل</div>
      
      <div class="thermal-row">
        <span>المحافظ الإلكترونية:</span>
        <span style="font-family: monospace; font-weight: bold;">+${Number(t.walletSales||0).toLocaleString("en-US")} ج.م</span>
      </div>

      ${t.cardSales?`
      <div class="thermal-row">
        <span>البطاقات (فيزا/ماستركارد):</span>
        <span style="font-family: monospace; font-weight: bold;">+${Number(t.cardSales||0).toLocaleString("en-US")} ج.م</span>
      </div>`:""}

      <div class="thermal-row">
        <span>المديونيات والآجل:</span>
        <span style="font-family: monospace; font-weight: bold;">${t.includeDebts===!1?"(مستبعدة) ":"+"}${Number(t.creditSales||0).toLocaleString("en-US")} ج.م</span>
      </div>
    </div>

    <div class="thermal-total-banner">
      <span>إجمالي المبيعات والإيرادات:</span>
      <span style="font-family: monospace; font-size: 13px;">${Number(t.totalClosingAmount||t.actualCash+t.walletSales+(t.cardSales||0)+(t.creditSales||0)).toLocaleString("en-US")} ج.م</span>
    </div>

    ${t.actualCash>0?`
    <div class="thermal-box">
      <div class="thermal-row bold">
        <span>المبلغ الفعلي بالدرج (العدّ):</span>
        <span style="font-family: monospace;">${Number(t.actualCash||0).toLocaleString("en-US")} ج.م</span>
      </div>
      <div class="thermal-row bold" style="border-top: 1px dashed #000; padding-top: 4px; margin-top: 4px;">
        <span>فارق الجرد اللحظي:</span>
        <span style="font-family: monospace;">${n>0?"+":""}${n.toLocaleString("en-US")} ج.م</span>
      </div>
    </div>`:""}

    <div style="text-align: center; margin-top: 8px; font-size: 9.5px; color: #555;">
      *** قراءة X-Report مؤقتة لأغراض الرقابة والمطابقة ***
    </div>
  `,m=h("تقرير قراءة مؤقتة (X-REPORT)",c,o);f("Shift X-Report",m)},x=(t,o)=>{var d;const a=window.open("","_blank","width=950,height=1000");if(!a){const e=document.createElement("iframe");e.style.position="fixed",e.style.right="0",e.style.bottom="0",e.style.width="0",e.style.height="0",e.style.border="0",document.body.appendChild(e);const i=(d=e.contentWindow)==null?void 0:d.document;i&&(i.open(),i.write(o),i.close(),setTimeout(()=>{var s,n;(s=e.contentWindow)==null||s.focus(),(n=e.contentWindow)==null||n.print(),setTimeout(()=>document.body.removeChild(e),2500)},350));return}a.document.open(),a.document.write(o),a.document.close(),a.onload=()=>{try{a.focus(),a.print()}catch(e){console.warn("A4 Print error:",e)}}},S=(t,o,a)=>{const d=((o==null?void 0:o.shopName)||"فلير وان | Flare One").trim(),e=((o==null?void 0:o.phone)||"").trim(),i=((o==null?void 0:o.address)||"").trim(),s=a||t.cashierName||"كاشير رئيسي",n=t.difference,r=n===0?"مطابق تماماً (لا يوجد عجز أو زيادة)":n<0?`عجز في الدرج بمقدار ${Math.abs(n).toLocaleString("en-US")} ج.م`:`زيادة في الدرج بمقدار ${n.toLocaleString("en-US")} ج.م`,c=n===0?"#10b981":n<0?"#ef4444":"#3b82f6",m=n===0?"#ecfdf5":n<0?"#fef2f2":"#eff6ff",l=t.openingSource==="manual_override"?"رصيد يدوي لليوم فقط":"مرحّل تلقائياً من إقفال الأمس",g=`<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8">
  <title>تقرير إقفال الوردية - ${t.date||""}</title>
  <style>
    @media print {
      @page { size: A4 portrait; margin: 12mm; }
      body { margin: 0; padding: 0; background: #fff !important; }
      .no-print { display: none !important; }
    }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      font-family: 'Cairo', 'Segoe UI', Tahoma, sans-serif;
      margin: 0;
      padding: 20px;
      color: #1e293b;
      background: #f8fafc;
      font-size: 13px;
      line-height: 1.5;
    }
    .container {
      max-width: 800px;
      margin: 0 auto;
      background: #fff;
      padding: 30px;
      border-radius: 16px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.05);
      border: 1px solid #e2e8f0;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #8b5cf6;
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    .shop-title { font-size: 24px; font-weight: 800; color: #1e1b4b; margin: 0 0 4px 0; }
    .shop-subtitle { font-size: 12px; color: #64748b; margin: 0; }
    .report-meta { text-align: left; font-size: 12px; color: #475569; }
    .meta-tag {
      background: #f1f5f9;
      padding: 4px 10px;
      border-radius: 8px;
      font-family: monospace;
      font-weight: bold;
      display: inline-block;
      margin-bottom: 4px;
    }
    .status-banner {
      background: ${m};
      border: 1.5px solid ${c};
      color: ${c};
      padding: 12px 18px;
      border-radius: 12px;
      font-weight: 800;
      font-size: 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 24px;
    }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-bottom: 24px; }
    .card {
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 16px;
      background: #fafafa;
    }
    .card-title {
      font-size: 13px;
      font-weight: 800;
      color: #334155;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 8px;
      margin-bottom: 12px;
      display: flex;
      justify-content: space-between;
    }
    .data-row {
      display: flex;
      justify-content: space-between;
      padding: 6px 0;
      border-bottom: 1px dashed #e2e8f0;
      font-size: 12px;
    }
    .data-row:last-child { border-bottom: none; }
    .data-row.highlight {
      font-weight: 800;
      font-size: 13px;
      background: #f8fafc;
      padding: 8px;
      border-radius: 6px;
      margin-top: 4px;
    }
    .amount { font-family: 'Consolas', monospace; font-weight: 700; direction: ltr; }
    .table-container { margin-bottom: 24px; }
    table { width: 100%; border-collapse: collapse; text-align: right; }
    th { background: #f1f5f9; color: #475569; padding: 10px; font-weight: 700; font-size: 12px; border: 1px solid #e2e8f0; }
    td { padding: 9px 10px; border: 1px solid #e2e8f0; font-size: 12px; }
    .notes-box {
      background: #fffbeb;
      border: 1px solid #fef3c7;
      padding: 12px;
      border-radius: 8px;
      margin-bottom: 24px;
      font-size: 12px;
      color: #92400e;
    }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 40px;
      margin-top: 40px;
      padding-top: 20px;
      border-top: 1px solid #e2e8f0;
    }
    .sign-col { text-align: center; }
    .sign-line {
      margin-top: 45px;
      border-top: 1px dashed #94a3b8;
      padding-top: 6px;
      color: #64748b;
      font-size: 12px;
    }
    .print-actions { text-align: center; margin-bottom: 20px; }
    .btn-print {
      background: #8b5cf6;
      color: white;
      border: none;
      padding: 10px 24px;
      border-radius: 8px;
      font-size: 14px;
      font-weight: bold;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="no-print print-actions">
    <button class="btn-print" onclick="window.print()">طباعة / حفظ كـ PDF</button>
  </div>
  <div class="container">
    <div class="header">
      <div>
        <h1 class="shop-title">${d}</h1>
        <p class="shop-subtitle">${i?i+" • ":""}${e||""}</p>
        <p style="margin: 4px 0 0 0; color: #8b5cf6; font-weight: 800; font-size: 15px;">تقرير إقفال الوردية اليومي (Shift Closing Report)</p>
      </div>
      <div class="report-meta">
        <div class="meta-tag">رقم التقرير: ${t.reportId||t.date||"R-CLOSING"}</div>
        <div>التاريخ: ${t.date||""}</div>
        <div>الكاشير المسؤول: <strong>${s}</strong></div>
        ${t.branchName?`<div>الفرع: <strong>${t.branchName}</strong></div>`:""}
      </div>
    </div>

    <div class="status-banner">
      <span>حالة المطابقة: ${r}</span>
      <span class="amount" style="font-size: 16px;">${n>0?"+":""}${n.toLocaleString("en-US")} ج.م</span>
    </div>

    <div class="grid-2">
      <!-- بطاقة حركة درج النقدية -->
      <div class="card">
        <div class="card-title">
          <span>حركة درج النقدية</span>
          <span style="font-size: 11px; color: #8b5cf6;">${l}</span>
        </div>
        <div class="data-row">
          <span>الرصيد الافتتاحي لبداية اليوم:</span>
          <span class="amount">${Number(t.openingBalance||0).toLocaleString("en-US")} ج.م</span>
        </div>
        <div class="data-row">
          <span>(+) المبيعات النقدية المحصلة:</span>
          <span class="amount" style="color: #10b981;">+${Number(t.cashSales||0).toLocaleString("en-US")} ج.م</span>
        </div>
        ${t.customerDebtCollected?`
        <div class="data-row">
          <span>(+) تحصيلات ديون العملاء:</span>
          <span class="amount" style="color: #10b981;">+${Number(t.customerDebtCollected).toLocaleString("en-US")} ج.م</span>
        </div>`:""}
        <div class="data-row">
          <span>(+) إيداعات نقدية للدرج:</span>
          <span class="amount" style="color: #10b981;">+${Number(t.deposits||0).toLocaleString("en-US")} ج.م</span>
        </div>
        <div class="data-row">
          <span>(-) مسحوبات من الدرج:</span>
          <span class="amount" style="color: #ef4444;">-${Number(t.withdrawals||0).toLocaleString("en-US")} ج.م</span>
        </div>
        <div class="data-row">
          <span>(-) المصروفات النقدية:</span>
          <span class="amount" style="color: #ef4444;">-${Number(t.totalExpenses||0).toLocaleString("en-US")} ج.م</span>
        </div>
        ${t.cashReturns?`
        <div class="data-row">
          <span>(-) المرتجعات النقدية:</span>
          <span class="amount" style="color: #ef4444;">-${Number(t.cashReturns).toLocaleString("en-US")} ج.م</span>
        </div>`:""}
        <div class="data-row highlight">
          <span>(=) النقدية المتوقعة في الدرج:</span>
          <span class="amount" style="color: #8b5cf6;">${Number(t.expectedCash||0).toLocaleString("en-US")} ج.م</span>
        </div>
      </div>

      <!-- بطاقة وسائل الدفع والجرد الفعلي -->
      <div class="card">
        <div class="card-title">
          <span>إجمالي وسائل الدفع والجرد الفعلي</span>
        </div>
        <div class="data-row">
          <span>المبيعات النقدية (Cash):</span>
          <span class="amount">${Number(t.cashSales||0).toLocaleString("en-US")} ج.م</span>
        </div>
        <div class="data-row">
          <span>مدفوعات البطاقات البنكية (Visa/Card):</span>
          <span class="amount">${Number(t.cardSales||0).toLocaleString("en-US")} ج.م</span>
        </div>
        <div class="data-row">
          <span>المحافظ والتحويل البنكي (انستا):</span>
          <span class="amount">${Number(t.walletSales||0).toLocaleString("en-US")} ج.م</span>
        </div>
        <div class="data-row">
          <span>المبيعات الآجلة (ديون/شكك):</span>
          <span class="amount">${Number(t.creditSales||0).toLocaleString("en-US")} ج.م</span>
        </div>
        <div class="data-row highlight">
          <span>إجمالي المبيعات الشامل:</span>
          <span class="amount" style="color: #10b981;">${Number(t.totalClosingAmount||0).toLocaleString("en-US")} ج.م</span>
        </div>
        <div class="data-row" style="margin-top: 10px; background: #fff; padding: 6px; border-radius: 6px; border: 1px solid #cbd5e1;">
          <span style="font-weight: 800;">النقدية الفعلية المحصاة في الدرج:</span>
          <span class="amount" style="font-size: 14px; font-weight: 800; color: #d97706;">${Number(t.actualCash||0).toLocaleString("en-US")} ج.م</span>
        </div>
        <div class="data-row">
          <span>المتبقي في الدرج للوردية القادمة:</span>
          <span class="amount" style="color: #10b981; font-weight: 800;">${Number(t.retainedInDrawer||t.actualCash||0).toLocaleString("en-US")} ج.م</span>
        </div>
      </div>
    </div>

    ${t.notes?`
    <div class="notes-box">
      <strong>ملاحظات الإقفال:</strong> ${t.notes}
    </div>`:""}

    <div class="signatures">
      <div class="sign-col">
        <div class="sign-line">توقيع واعتماد الكاشير المسؤول (${s})</div>
      </div>
      <div class="sign-col">
        <div class="sign-line">توقيع الإدارة / المشرف العام</div>
      </div>
    </div>
  </div>
</body>
</html>`;x("Shift Closing Report A4",g)},$=(t,o="سجل الإقفالات الشامل",a)=>{const d=((a==null?void 0:a.shopName)||"فلير وان | Flare One").trim(),e=((a==null?void 0:a.phone)||"").trim(),i=t.reduce((l,g)=>l+(g.totalClosingAmount||g.cashSales||0),0),s=t.reduce((l,g)=>l+(g.expectedCash||0),0),n=t.reduce((l,g)=>l+(g.actualCash||0),0),r=t.reduce((l,g)=>l+(g.difference||0),0),c=t.map((l,g)=>{const b=l.difference||0,y=b===0?"#10b981":b<0?"#ef4444":"#3b82f6";return`<tr>
      <td style="text-align: center; font-weight: bold;">${g+1}</td>
      <td style="font-family: monospace; font-weight: bold;">${l.date||""}</td>
      <td>${l.branchName||"-"}</td>
      <td>${l.cashierName||"-"}</td>
      <td class="amount">${Number(l.openingBalance||0).toLocaleString("en-US")}</td>
      <td class="amount" style="font-weight: bold;">${Number(l.totalClosingAmount||l.cashSales||0).toLocaleString("en-US")}</td>
      <td class="amount">${Number(l.expectedCash||0).toLocaleString("en-US")}</td>
      <td class="amount" style="font-weight: bold; color: #d97706;">${Number(l.actualCash||0).toLocaleString("en-US")}</td>
      <td class="amount" style="font-weight: bold; color: ${y};">${b>0?"+":""}${b.toLocaleString("en-US")}</td>
      <td class="amount" style="color: #10b981;">${Number(l.retainedInDrawer||0).toLocaleString("en-US")}</td>
    </tr>`}).join(""),m=`<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8">
  <title>${o}</title>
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
      <h1 class="title">${d}</h1>
      <p class="subtitle">${e?e+" • ":""}${o}</p>
    </div>
    <div class="meta">
      <div>تاريخ التصدير: ${new Date().toLocaleDateString("ar-EG")}</div>
      <div>إجمالي التقارير: <strong>${t.length} تقرير</strong></div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-label">إجمالي المبيعات المقفلة</div>
      <div class="kpi-val" style="color: #10b981;">${i.toLocaleString("en-US")} ج.م</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">إجمالي النقدية المتوقعة</div>
      <div class="kpi-val">${s.toLocaleString("en-US")} ج.م</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">إجمالي النقدية الفعلية</div>
      <div class="kpi-val" style="color: #d97706;">${n.toLocaleString("en-US")} ج.م</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">صافي الفروقات (عجز/زيادة)</div>
      <div class="kpi-val" style="color: ${r===0?"#10b981":r<0?"#ef4444":"#3b82f6"};">${r>0?"+":""}${r.toLocaleString("en-US")} ج.م</div>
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
      ${c}
    </tbody>
  </table>

  <div class="footer">
    تم استخراج هذا التقرير تلقائياً بواسطة نظام فلير وان (Flare One) الإداري المتكامل.
  </div>
</body>
</html>`;x("Closing History Report",m)},L=(t,o)=>{const d=new Date().toLocaleDateString("ar-EG",{year:"numeric",month:"numeric",day:"numeric"}),e=`PAY-${String(t.staff.id||"").slice(0,6).toUpperCase()}-${Date.now().toString().slice(-4)}`,i=t.totalSalaries+t.totalCommissions,s=t.totalAdvances+t.totalDeductions,n=(t.advancesList||[]).map(l=>`
    <tr>
      <td style="text-align: right; padding: 2px 4px;">سلفة: ${l.notes||"سلفة نقدية"} (${l.date})</td>
      <td style="font-family: monospace; font-weight: bold;">-${Number(l.amount).toLocaleString("en-US")}</td>
    </tr>
  `).join(""),r=(t.deductionsList||[]).map(l=>`
    <tr>
      <td style="text-align: right; padding: 2px 4px;">خصم: ${l.notes||"جزاء إداري"} (${l.date})</td>
      <td style="font-family: monospace; font-weight: bold;">-${Number(l.amount).toLocaleString("en-US")}</td>
    </tr>
  `).join(""),c=`
    <!-- بيانات السند والموظف -->
    <table class="thermal-table">
      <tr>
        <th style="width: 32%;">رقم السند</th>
        <td dir="ltr" style="font-family: monospace; font-weight: bold;">${e}</td>
      </tr>
      <tr>
        <th>التاريخ</th>
        <td dir="ltr" style="font-family: monospace;">${d}</td>
      </tr>
      <tr>
        <th>اسم الموظف</th>
        <td style="font-weight: 800;">${t.staff.name}</td>
      </tr>
      ${t.staff.role?`
      <tr>
        <th>الوظيفة / الدور</th>
        <td>${t.staff.role}</td>
      </tr>`:""}
      ${t.staff.phone?`
      <tr>
        <th>رقم الهاتف</th>
        <td dir="ltr" style="font-family: monospace;">${t.staff.phone}</td>
      </tr>`:""}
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
        ${t.totalSalaries>0?`
        <tr>
          <td style="text-align: right; padding: 2px 4px;">الراتب الأساسي / المكافآت</td>
          <td style="font-family: monospace; font-weight: bold;">${t.totalSalaries.toLocaleString("en-US")}</td>
        </tr>`:""}
        <tr>
          <td style="text-align: right; padding: 2px 4px;">العمولات المكتسبة (${t.invoicesCount||0} فاتورة)</td>
          <td style="font-family: monospace; font-weight: bold;">${t.totalCommissions.toLocaleString("en-US")}</td>
        </tr>
        <tr style="background: #f0f0f0; font-weight: 800;">
          <td style="text-align: right; padding: 3px 4px;">إجمالي الاستحقاقات</td>
          <td style="font-family: monospace;">${i.toLocaleString("en-US")}</td>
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
        ${n||""}
        ${r||""}
        ${!n&&!r?'<tr><td colspan="2" style="color: #666;">لا توجد سلف أو استقطاعات مسجلة</td></tr>':""}
        <tr style="background: #f0f0f0; font-weight: 800;">
          <td style="text-align: right; padding: 3px 4px;">إجمالي الاستقطاعات</td>
          <td style="font-family: monospace;">-${s.toLocaleString("en-US")}</td>
        </tr>
      </tbody>
    </table>

    <!-- صافي المستحق -->
    <div class="thermal-total-banner">
      <span>صافي الراتب المستحق:</span>
      <span style="font-family: monospace; font-size: 13px;">${t.netDue.toLocaleString("en-US")} ج.م</span>
    </div>

    <!-- التوقيعات -->
    <div class="thermal-signatures">
      <div class="thermal-sign-line">توقيع واستلام الموظف</div>
      <div class="thermal-sign-line">توقيع واعتماد الإدارة</div>
    </div>
  `,m=h("سند مفردات الراتب والمستحقات",c,o);f("Staff Payslip",m)},U=(t,o,a)=>{const i=`
    <table class="thermal-table" style="border: 1px solid #000; margin-bottom: 5px;">
      <tr>
        <th style="width: 32%; background: #c4c8d0; border-color: #000; text-align: center;">التاريخ</th>
        <td dir="ltr" style="font-family: monospace; text-align: center; border-color: #000;">${new Date().toLocaleDateString("ar-EG",{year:"numeric",month:"numeric",day:"numeric"})}</td>
      </tr>
      <tr>
        <th style="background: #c4c8d0; border-color: #000; text-align: center;">الموظف</th>
        <td style="font-weight: 800; text-align: center; border-color: #000;">${p(t.name)}</td>
      </tr>
      ${t.role?`
      <tr>
        <th style="background: #c4c8d0; border-color: #000; text-align: center;">الوظيفة</th>
        <td style="text-align: center; border-color: #000;">${p(t.role)}</td>
      </tr>`:""}
      ${t.phone?`
      <tr>
        <th style="background: #c4c8d0; border-color: #000; text-align: center;">الهاتف</th>
        <td dir="ltr" style="font-family: monospace; text-align: center; border-color: #000;">${p(t.phone)}</td>
      </tr>`:""}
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
          <td style="font-family: monospace; font-weight: bold; text-align: center; border-color: #000;">+${(o.totalCommissions||0).toLocaleString("en-US")} ج.م</td>
        </tr>
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: bold;">(-) السلف والمسحوبات</td>
          <td style="font-family: monospace; font-weight: bold; text-align: center; border-color: #000;">-${(o.totalAdvances||0).toLocaleString("en-US")} ج.م</td>
        </tr>
        <tr>
          <td style="text-align: right; border-color: #000; font-weight: bold;">(-) الجزاءات والخصومات</td>
          <td style="font-family: monospace; font-weight: bold; text-align: center; border-color: #000;">-${(o.totalDeductions||0).toLocaleString("en-US")} ج.م</td>
        </tr>
      </tbody>
    </table>

    <table class="thermal-table" style="border: 1px solid #000; margin-bottom: 8px;">
      <tr>
        <th style="width: 50%; background: #c4c8d0; border-color: #000; text-align: center; font-size: 12px; font-weight: 900;">صافي المستحق للصرف</th>
        <td style="font-family: monospace; font-size: 13px; font-weight: 900; text-align: center; border-color: #000;">${(o.netDue||0).toLocaleString("en-US")} ج.م</td>
      </tr>
    </table>

    <div class="thermal-signatures">
      <div class="thermal-sign-line">توقيع واستلام الموظف</div>
      <div class="thermal-sign-line">توقيع واعتماد الإدارة</div>
    </div>
  `,s=h("كشف حساب ومستحقات موظف",i,a);f("Staff Statement",s)},z=(t,o,a)=>{const e=new Date().toLocaleDateString("ar-EG",{year:"numeric",month:"numeric",day:"numeric"}),i=o.map(r=>`
    <tr>
      <td style="font-size: 8.5px; padding: 2px;">${p(r.date)}</td>
      <td style="text-align: right; font-size: 9px; padding: 2px 3px;">${p(r.desc)}</td>
      <td style="font-family: monospace; font-size: 9px;">${r.debit>0?r.debit.toLocaleString("en-US"):"-"}</td>
      <td style="font-family: monospace; font-size: 9px;">${r.credit>0?r.credit.toLocaleString("en-US"):"-"}</td>
      <td style="font-family: monospace; font-weight: bold; font-size: 9px;">${r.balance.toLocaleString("en-US")}</td>
    </tr>
  `).join(""),s=`
    <table class="thermal-table">
      <tr>
        <th style="width: 30%;">تاريخ الكشف</th>
        <td dir="ltr" style="font-family: monospace;">${e}</td>
      </tr>
      <tr>
        <th>اسم العميل</th>
        <td style="font-weight: 800;">${p(t.name)}</td>
      </tr>
      ${t.phone?`
      <tr>
        <th>رقم الهاتف</th>
        <td dir="ltr" style="font-family: monospace;">${p(t.phone)}</td>
      </tr>`:""}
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
        ${i||'<tr><td colspan="5" style="color: #666; padding: 6px;">لا توجد حركات مسجلة</td></tr>'}
      </tbody>
    </table>

    <div class="thermal-total-banner">
      <span>الرصيد المتبقي المستحق:</span>
      <span style="font-family: monospace; font-size: 13px;">${Number(t.totalDebt||0).toLocaleString("en-US")} ج.م</span>
    </div>

    <div class="thermal-signatures">
      <div class="thermal-sign-line">توقيع العميل</div>
      <div class="thermal-sign-line">توقيع المحاسب / الإدارة</div>
    </div>
  `,n=h("كشف حساب عميل",s,a);f("Customer Statement",n)},N=(t,o)=>{const d=new Date().toLocaleDateString("ar-EG",{year:"numeric",month:"numeric",day:"numeric"}),e=t.filter(c=>(c.totalDebt||0)>0),i=e.reduce((c,m)=>c+(m.totalDebt||0),0),s=e.map((c,m)=>`
    <tr>
      <td style="width: 10%;">${m+1}</td>
      <td style="text-align: right; padding: 2px 4px;">
        <div style="font-weight: bold;">${p(c.name)}</div>
        ${c.phone?`<div style="font-size: 8px; color: #555;" dir="ltr">${p(c.phone)}</div>`:""}
      </td>
      <td style="font-family: monospace; font-weight: bold; width: 30%;">${Number(c.totalDebt).toLocaleString("en-US")} ج.م</td>
    </tr>
  `).join(""),n=`
    <table class="thermal-table">
      <tr>
        <th style="width: 32%;">تاريخ الكشف</th>
        <td dir="ltr" style="font-family: monospace;">${d}</td>
      </tr>
      <tr>
        <th>عدد المدينين</th>
        <td style="font-weight: bold;">${e.length} عميل</td>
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
        ${s||'<tr><td colspan="3" style="color: #666; padding: 6px;">لا توجد أي مديونيات مسجلة</td></tr>'}
      </tbody>
    </table>

    <div class="thermal-total-banner">
      <span>إجمالي الديون المستحقة:</span>
      <span style="font-family: monospace; font-size: 13px;">${i.toLocaleString("en-US")} ج.م</span>
    </div>

    <div class="thermal-signatures">
      <div class="thermal-sign-line">توقيع المسؤول</div>
      <div class="thermal-sign-line">اعتماد المدير</div>
    </div>
  `,r=h("كشف المديونيات والآجل",n,o);f("Debts List",r)},k=(t,o,a)=>{const d=o.map(s=>`
    <tr>
      <td style="text-align: right; padding: 2px 3px;">${p(s.name)}</td>
      <td style="font-family: monospace;">${s.quantity}</td>
      <td style="font-family: monospace;">${s.cost.toLocaleString("en-US")}</td>
      <td style="font-family: monospace; font-weight: bold;">${s.total.toLocaleString("en-US")}</td>
    </tr>
  `).join(""),e=`
    <table class="thermal-table">
      <tr>
        <th style="width: 30%;">رقم الطلب</th>
        <td dir="ltr" style="font-family: monospace; font-weight: bold;">#${p(t.id)}</td>
      </tr>
      <tr>
        <th>التاريخ</th>
        <td dir="ltr" style="font-family: monospace;">${p(t.date)}</td>
      </tr>
      ${t.supplierName?`
      <tr>
        <th>المورّد</th>
        <td style="font-weight: 800;">${p(t.supplierName)}</td>
      </tr>`:""}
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
        ${d}
      </tbody>
    </table>

    <div class="thermal-total-banner">
      <span>إجمالي أمر الشراء:</span>
      <span style="font-family: monospace; font-size: 13px;">${Number(t.total).toLocaleString("en-US")} ج.م</span>
    </div>

    ${t.notes?`
    <div class="thermal-box" style="font-size: 9.5px;">
      <b>ملاحظات:</b> ${p(t.notes)}
    </div>`:""}

    <div class="thermal-signatures">
      <div class="thermal-sign-line">توقيع المستلم / أمين المخزن</div>
      <div class="thermal-sign-line">توقيع واعتماد الإدارة</div>
    </div>
  `,i=h("أمر توريد وشراء بضاعة",e,a);f("Purchase Order",i)};export{N as a,U as b,L as c,u as d,w as e,k as f,$ as g,S as h,z as p};
