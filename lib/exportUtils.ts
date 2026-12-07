/**
 * أدوات تصدير واستيراد البيانات (Excel منسّق احترافي / CSV)
 */

const escapeXml = (val: string | number): string =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * تصدير جداول Excel منسّقة بالكامل (RTL + عرض أعمدة تلقائي + حدود + ترويسة ملونة + حفظ الصفر في أرقام الهواتف)
 * تعمل بسلاسة على جميع إصدارات Microsoft Excel و LibreOffice و WPS بدون أي رموز تالفة أو قصّ للأعمدة.
 */
export function exportToCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  // حساب العرض المناسب لكل عمود بناءً على أطول قيمة فيه لمنع قص النصوص
  const colWidths = headers.map((h, colIdx) => {
    let maxLen = String(h ?? '').length;
    for (const r of rows) {
      const len = String(r[colIdx] ?? '').length;
      if (len > maxLen) maxLen = len;
    }
    // تحويل عدد الأحرف إلى بكسل مناسب للعربية (بحد أدنى 75px وبحد أقصى 340px)
    return Math.min(340, Math.max(75, Math.round(maxLen * 9.5 + 28)));
  });

  const colsHtml = colWidths.map((w) => `<col style="width:${w}px;" />`).join('');
  const cleanTitle = filename.replace(/_/g, ' ');
  const nowStr = new Date().toLocaleString('ar-EG', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const headerCells = headers
    .map(
      (h) =>
        `<th style="background:#0f172a;color:#ffffff;font-weight:bold;font-size:12pt;padding:10px 12px;border:1px solid #334155;text-align:center;white-space:nowrap;">${escapeXml(h)}</th>`
    )
    .join('');

  const bodyRows = rows
    .map((r, rowIdx) => {
      const bg = rowIdx % 2 === 1 ? '#f8fafc' : '#ffffff';
      const cells = headers
        .map((_, colIdx) => {
          const rawVal = r[colIdx] ?? '';
          const strVal = String(rawVal);
          const isPhoneOrCode = /^0\d{6,}$/.test(strVal.trim());
          const isNumeric = typeof rawVal === 'number' || (/^-?\d+(\.\d+)?$/.test(strVal.trim()) && !isPhoneOrCode);
          const numFormat = isPhoneOrCode ? 'mso-number-format:"\\@";' : '';
          const align = isNumeric || isPhoneOrCode ? 'center' : 'right';
          return `<td style="background:${bg};color:#0f172a;font-size:11pt;padding:8px 10px;border:1px solid #cbd5e1;text-align:${align};vertical-align:middle;${numFormat}">${escapeXml(rawVal)}</td>`;
        })
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:x="urn:schemas-microsoft-com:office:excel"
      xmlns="http://www.w3.org/TR/REC-html40"
      dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Type" content="application/vnd.ms-excel; charset=UTF-8" />
  <!--[if gte mso 9]>
  <xml>
    <x:ExcelWorkbook>
      <x:ExcelWorksheets>
        <x:ExcelWorksheet>
          <x:Name>Flare One Report</x:Name>
          <x:WorksheetOptions>
            <x:DisplayRightToLeft/>
            <x:DisplayGridlines/>
          </x:WorksheetOptions>
        </x:ExcelWorksheet>
      </x:ExcelWorksheets>
    </x:ExcelWorkbook>
  </xml>
  <![endif]-->
  <style>
    body { font-family: 'Tahoma', 'Cairo', Arial, sans-serif; direction: rtl; }
    table { border-collapse: collapse; }
  </style>
</head>
<body>
  <table>
    ${colsHtml}
    <thead>
      <tr>
        <th colspan="${Math.max(1, headers.length)}" style="background:#065f46;color:#ffffff;font-size:14pt;font-weight:bold;padding:12px 14px;border:1px solid #064e3b;text-align:center;">
          فلير وان (Flare One) — ${escapeXml(cleanTitle)}
        </th>
      </tr>
      <tr>
        <th colspan="${Math.max(1, headers.length)}" style="background:#ecfdf5;color:#065f46;font-size:10pt;font-weight:bold;padding:6px 12px;border:1px solid #a7f3d0;text-align:center;">
          تاريخ الاستخراج: ${escapeXml(nowStr)} &nbsp;|&nbsp; عدد السجلات: ${rows.length}
        </th>
      </tr>
      <tr>${headerCells}</tr>
    </thead>
    <tbody>
      ${bodyRows}
    </tbody>
  </table>
</body>
</html>`;

  const blob = new Blob(['\uFEFF', html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}.xls`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseCSV(text: string): string[][] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter(line => line.trim().length > 0 && !/^sep=,/i.test(line.trim()));
  const delimiter = lines[0]?.includes('\t') && !lines[0]?.includes(',') ? '\t' : ',';
  return lines.map(line => {
    const row: string[] = [];
    let insideQuotes = false;
    let entry = '';
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (insideQuotes && line[i + 1] === '"') {
          entry += '"';
          i++;
        } else {
          insideQuotes = !insideQuotes;
        }
      } else if (char === delimiter && !insideQuotes) {
        row.push(entry.trim());
        entry = '';
      } else {
        entry += char;
      }
    }
    row.push(entry.trim());
    return row;
  });
}
