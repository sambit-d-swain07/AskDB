/**
 * Build formula-injection-safe CSV content (RFC 4180 + OWASP spreadsheet protection).
 */
export function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return "";
  let str = String(value);
  // Neutralize spreadsheet formula triggers (=, +, -, @, tab, CR)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildSafeCsv(columns, rows) {
  const header = columns.map(sanitizeCsvCell).join(",");
  const body = rows.map((row) =>
    columns.map((col) => sanitizeCsvCell(row[col])).join(",")
  );
  return [header, ...body].join("\r\n");
}

export function downloadCsv(columns, rows, filename = "askdb-results.csv") {
  const csv = buildSafeCsv(columns, rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
