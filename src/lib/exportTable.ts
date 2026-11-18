// Table export buttons (DataTables Copy / Excel / PDF / Print equivalents).
// Heavy libraries are imported on demand so they stay out of the main bundle.

export interface ExportColumn<T> {
  header: string;
  value: (row: T) => string | number;
}

export interface ExportSpec<T> {
  title: string;
  filename: string;
  columns: ExportColumn<T>[];
  rows: T[];
}

const cells = <T,>(spec: ExportSpec<T>) => spec.rows.map((r) => spec.columns.map((c) => c.value(r)));

/** Tab-separated rows on the clipboard (pastes into a spreadsheet). Returns rows copied. */
export async function copyRows<T>(spec: ExportSpec<T>): Promise<number> {
  const lines = [spec.columns.map((c) => c.header), ...cells(spec)].map((r) => r.join('\t'));
  await navigator.clipboard.writeText(lines.join('\n'));
  return spec.rows.length;
}

export async function exportExcel<T>(spec: ExportSpec<T>) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const header = spec.columns.map((c) => ({ value: c.header, fontWeight: 'bold' as const }));
  const body = cells(spec).map((r) => r.map((v) => ({ value: v })));
  await writeXlsxFile([header, ...body]).toFile(`${spec.filename}.xlsx`);
}

export async function exportPdf<T>(spec: ExportSpec<T>) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt' });
  doc.setFontSize(13);
  doc.text(spec.title, 40, 36);
  autoTable(doc, {
    startY: 50,
    head: [spec.columns.map((c) => c.header)],
    body: cells(spec).map((r) => r.map(String)),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [22, 12, 230] },
    alternateRowStyles: { fillColor: [245, 245, 249] },
  });
  doc.save(`${spec.filename}.pdf`);
}

/** Opens a print view of the table in a new window. */
export function printTable<T>(spec: ExportSpec<T>) {
  const esc = (s: string | number) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
  const head = spec.columns.map((c) => `<th>${esc(c.header)}</th>`).join('');
  const body = cells(spec).map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('');
  const w = window.open('', '_blank', 'width=1100,height=800');
  if (!w) return;
  w.document.write(`<!doctype html><title>${esc(spec.title)}</title>
<style>body{font:12px Manrope,system-ui,sans-serif;margin:24px;color:#141418}h1{font-size:18px}
table{width:100%;border-collapse:collapse}th,td{padding:6px 8px;text-align:left;border-bottom:1px solid #E5E5EB}
th{font-size:11px;color:#5E6274}tr:nth-child(even) td{background:#F5F5F9}</style>
<h1>${esc(spec.title)}</h1><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`);
  w.document.close();
  w.focus();
  w.print();
}
