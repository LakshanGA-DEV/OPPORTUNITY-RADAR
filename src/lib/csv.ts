/** Comma-separated values that open safely in Excel, Google Sheets and LibreOffice. */
export function toCsv(rows: string[][]): string {
  // A leading =, +, - or @ would be run as a formula by a spreadsheet, so it is shown as text instead.
  const cell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;
  // The byte-order mark makes Excel read the file as UTF-8.
  return `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}
