/**
 * أدوات تصدير واستيراد البيانات (Excel / CSV) والنسخ الاحتياطي المشفر
 */

export function exportToCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  // استخدام UTF-16LE مع Tab (\t) — المعيار الرسمي لفتح اللغة العربية والأعمدة المنفصلة في Excel بدون رموز تالفة
  const escapeCell = (val: string | number) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const headerLine = headers.map(escapeCell).join('\t');
  const bodyLines = rows.map(r => r.map(escapeCell).join('\t')).join('\r\n');
  const text = headerLine + '\r\n' + bodyLines;

  // تحويل النص إلى بايتات UTF-16LE مع BOM (0xFF, 0xFE)
  const buf = new Uint8Array(2 + text.length * 2);
  buf[0] = 0xff;
  buf[1] = 0xfe;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    buf[2 + i * 2] = code & 0xff;
    buf[2 + i * 2 + 1] = (code >> 8) & 0xff;
  }

  const blob = new Blob([buf], { type: 'text/csv;charset=utf-16le;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}.csv`);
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
