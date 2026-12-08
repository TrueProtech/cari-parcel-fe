// A4 Sales Report PDF — design-source Report-A4.dc.html / SA-Report-A4.dc.html (794×1123 px sheet → A4 in points, ×0.75).
// Same approach and look as invoicePdf.ts; jsPDF + autotable are imported on demand so they stay out of the main bundle.
import { format, lastDayOfMonth, parseISO } from 'date-fns';
import type { CellHookData } from 'jspdf-autotable';
import type { Parcel, ReportType } from '@/api';

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

const C = {
  ink: hex('#141418'),
  muted: hex('#5E6274'),
  faint: hex('#8A8EA0'),
  border: hex('#E5E5EB'),
  rule: hex('#EEEEF3'),
  headRule: hex('#D9DAE2'),
  soft: hex('#F5F5F9'),
  accent: hex('#160CE6'),
  accentSoft: hex('#F2F1FF'),
  accentBorder: hex('#DCDAFD'),
  okBg: hex('#E2F5EA'),
  ok: hex('#0F6A3C'),
  warnBg: hex('#FFF1D6'),
  warn: hex('#7A4C00'),
};

const px = (n: number) => n * 0.75; // design px → pt

/** Standard PDF fonts are WinAnsi only: swap characters outside it. */
const safe = (s: string) => s.replace(/−/g, '-').replace(/[‘’]/g, "'").replace(/…/g, '...').replace(/→/g, '->');

const money = (n: number) => n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function loadImage(src: string): Promise<{ data: string; w: number; h: number } | null> {
  try {
    const blob = await (await fetch(src)).blob();
    const data = await new Promise<string>((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result));
      fr.onerror = rej;
      fr.readAsDataURL(blob);
    });
    // onload, not img.decode(): decode() can stay pending while the tab is in the background.
    const img = new Image();
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = rej;
      img.src = data;
      setTimeout(() => rej(new Error('image load timeout')), 5000);
    });
    return { data, w: img.naturalWidth, h: img.naturalHeight };
  } catch {
    return null;
  }
}

export interface ReportPdfRow extends Parcel {
  /** Site short name (all-locations scope only). */
  site?: string;
}

export interface ReportPdfInput {
  type: ReportType;
  /** Applied report date, yyyy-MM-dd (any day inside the month / year for Monthly / Yearly). */
  date: string;
  /** 'all' = every location (super admin, design scope "All locations"); 'location' = one site. */
  scope: 'location' | 'all';
  /** Super Admin report (subtitle, "System Revenue" label). */
  sa: boolean;
  locationName: string;
  locationSub: string;
  generatedBy: string;
  totalIn: number;
  totalOut: number;
  totalSales: number;
  /** System fee per parcel received, RM. */
  feeRate: number;
  /** Location Breakdown rows (all-locations scope). */
  locations?: { name: string; in: number; out: number; sales: number }[];
  processedBy: { name: string; parcels: number; amount: number }[];
  /** Transaction Details rows as shown on screen (after the table search). */
  transactions: ReportPdfRow[];
  /** All transactions in the report, when `transactions` is a filtered subset. */
  totalTransactions?: number;
  /** Active Transaction Details search, shown in the caption. */
  search?: string;
}

const TYPE_LABEL: Record<ReportType, string> = { daily: 'Daily', monthly: 'Monthly', yearly: 'Yearly' };

function periodOf(type: ReportType, date: string) {
  const d = parseISO(date);
  if (type === 'daily') return { period: format(d, 'EEEE, d MMM yyyy'), range: `${format(d, 'd MMM yyyy')}, 00:00 – 23:59`, file: format(d, 'yyyy-MM-dd') };
  if (type === 'monthly') return { period: format(d, 'MMMM yyyy'), range: `1 – ${format(lastDayOfMonth(d), 'd MMM yyyy')}`, file: format(d, 'yyyy-MM') };
  return { period: `Year ${format(d, 'yyyy')}`, range: `1 Jan – 31 Dec ${format(d, 'yyyy')}`, file: format(d, 'yyyy') };
}

/** "yyyy-MM-dd HH:mm:ss" → ["yyyy-MM-dd", "HH:mm"]; null → ["—", ""]. */
const split = (ts: string | null): [string, string] => (ts ? [ts.slice(0, 10), ts.slice(11, 16)] : ['—', '']);

/** Builds the A4 Sales Report and saves it as `Sales-Report-<Type>-<period>.pdf`. */
export async function downloadReportPdf(r: ReportPdfInput) {
  const [{ jsPDF }, { default: autoTable }, mark, wordmark] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    loadImage('/logos/cariparcel-mark.png'),
    loadImage('/logos/cariparcel-wordmark.png'),
  ]);
  const all = r.scope === 'all';
  const typeName = TYPE_LABEL[r.type];
  const P = periodOf(r.type, r.date);
  const title = `${typeName} Sales Report`;
  const fee = r.totalIn * r.feeRate;
  const rate = `RM${money(r.feeRate)}`;

  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const X = px(40);
  const R = W - X;
  const CW = R - X;
  const FOOT = px(44); // footer band (rule → page edge)
  const BOTTOM = H - FOOT; // content must end above this
  const CONT_TOP = px(8 + 30 + 34); // continuation pages: accent bar + running header

  doc.setProperties({ title: `${title} – ${P.period}`, author: 'CariParcel', creator: 'CariParcel' });
  const font = (size: number, style: 'normal' | 'bold' = 'normal', color: RGB = C.ink) => {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };
  const text = (s: string, x: number, y: number, o: { align?: 'left' | 'right' | 'center'; charSpace?: number } = {}) => {
    // Align by hand: jsPDF's own right/center alignment ignores charSpace.
    const str = safe(s);
    const cs = o.charSpace ?? 0;
    const w = doc.getTextWidth(str) + cs * Math.max(0, str.length - 1);
    const left = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x;
    doc.text(str, left, y, { baseline: 'top', charSpace: cs });
    return w;
  };
  const label = (s: string, x: number, y: number, color: RGB = C.muted, align: 'left' | 'right' = 'left') => {
    font(px(10), 'bold', color);
    text(s.toUpperCase(), x, y, { align, charSpace: px(0.6) });
  };
  /** Section heading: bold title + muted caption (design .sec h2). */
  const heading = (t: string, caption: string, x: number, y: number) => {
    font(px(12.5), 'bold');
    const w = text(t, x, y);
    font(px(10.5), 'bold', C.muted);
    text(caption, x + w + px(8), y + px(1.6));
    return y + px(12.5 * 1.45 + 8);
  };
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  const page = () => doc.getCurrentPageInfo().pageNumber;

  // ---------------------------------------------------------------- Page 1 header
  doc.setFillColor(...C.accent);
  doc.rect(0, 0, W, px(8), 'F');

  let y = px(8 + 30);
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.75);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(X, y, px(48), px(48), px(12), px(12), 'FD');
  if (mark) doc.addImage(mark.data, 'PNG', X + px(9), y + px(9), px(30), px(30), 'mark');
  const wx = X + px(48 + 12);
  if (wordmark) {
    const wh = px(17);
    doc.addImage(wordmark.data, 'PNG', wx, y + px(6), (wordmark.w / wordmark.h) * wh, wh, 'wordmark');
  } else {
    font(px(17), 'bold', C.accent);
    text('CariParcel', wx, y + px(6));
  }
  font(px(11), 'bold', C.muted);
  text(r.sa ? 'Parcel Management System · Super Admin' : 'Parcel Management KM', wx, y + px(6 + 17 + 6));

  font(px(22), 'bold');
  text(title.toUpperCase(), R, y + px(2), { align: 'right', charSpace: px(22 * 0.06) });
  font(px(13), 'bold', C.accent);
  text(P.period, R, y + px(2 + 22 + 5), { align: 'right' });
  y += px(48 + 14);

  // ---------------------------------------------------------------- Location / Report / Generated
  doc.setDrawColor(...C.border);
  doc.line(X, y, R, y);
  {
    const fr = (CW - px(40)) / 3.3;
    const cols: [number, string, string, string][] = [
      [X, 'Location', r.locationName, r.locationSub],
      [X + fr * 1.3 + px(20), 'Report', `${typeName} report`, P.range],
      [X + fr * 2.3 + px(40), 'Generated', format(new Date(), 'd MMM yyyy, HH:mm'), `by ${r.generatedBy}`],
    ];
    const cy = y + px(10);
    const maxW = (i: number) => (i === 0 ? fr * 1.3 : fr);
    cols.forEach(([cx, k, v, sub], i) => {
      label(k, cx, cy + px(1));
      font(px(11.5), 'bold');
      text(doc.splitTextToSize(safe(v), maxW(i))[0] as string, cx, cy + px(14.5 + 4));
      font(px(11.5), 'normal', C.muted);
      text(doc.splitTextToSize(safe(sub), maxW(i))[0] as string, cx, cy + px(14.5 + 4 + 16.7 + 4));
    });
    y = cy + px(14.5 + 4 + 16.7 + 4 + 16.7) + px(10);
  }
  doc.line(X, y, R, y);
  y += px(14);

  // ---------------------------------------------------------------- KPIs
  {
    const kw = (CW - px(30)) / 4;
    const kh = px(10 + 14 + 6 + 18 + 6 + 14 + 10);
    const kpis: { k: string; v: string; rm?: boolean; sub: string; accent?: boolean }[] = [
      { k: 'Total In (Received)', v: String(r.totalIn), sub: 'parcels received' },
      { k: 'Total Out (Completed)', v: String(r.totalOut), sub: 'parcels collected' },
      { k: 'Total Sales (Paid)', v: money(r.totalSales), rm: true, sub: `from ${r.totalOut} collected` },
      { k: r.sa ? 'System Revenue' : 'System Fee', v: money(fee), rm: true, sub: `${r.totalIn} in × ${rate}`, accent: true },
    ];
    kpis.forEach((kp, i) => {
      const kx = X + i * (kw + px(10));
      doc.setLineWidth(0.75);
      doc.setDrawColor(...(kp.accent ? C.accentBorder : C.border));
      if (kp.accent) {
        doc.setFillColor(...C.accentSoft);
        doc.roundedRect(kx, y, kw, kh, px(10), px(10), 'FD');
      } else doc.roundedRect(kx, y, kw, kh, px(10), px(10), 'S');
      const ix = kx + px(12);
      label(kp.k, ix, y + px(11), kp.accent ? C.accent : C.muted);
      let vx = ix;
      const vy = y + px(10 + 14 + 6);
      if (kp.rm) {
        font(px(18 * 0.55), 'bold', kp.accent ? C.accent : C.muted);
        vx += text('RM', vx, vy + px(6.5)) + px(3);
      }
      font(px(18), 'bold', kp.accent ? C.accent : C.ink);
      text(kp.v, vx, vy);
      font(px(10.5), 'bold', C.muted);
      text(kp.sub, ix, vy + px(18 + 6));
    });
    y += kh + px(14);
  }

  // ---------------------------------------------------------------- Shared table look (design .tb)
  const tb = (small = false) => ({
    theme: 'plain' as const,
    styles: {
      font: 'helvetica',
      fontSize: px(small ? 9.5 : 10),
      textColor: C.ink,
      cellPadding: { top: px(5), bottom: px(5), left: px(small ? 4 : 5), right: px(small ? 4 : 5) },
      lineColor: C.rule,
      lineWidth: { bottom: 0.75 },
      valign: 'top' as const,
    },
    headStyles: {
      fontSize: px(9),
      fontStyle: 'bold' as const,
      textColor: C.muted,
      fillColor: C.soft,
      lineColor: C.headRule,
      lineWidth: { bottom: 0.75 },
      cellPadding: { top: px(6), bottom: px(6), left: px(small ? 4 : 5), right: px(small ? 4 : 5) },
      overflow: 'visible' as const,
    },
    footStyles: {
      fontStyle: 'bold' as const,
      textColor: C.ink,
      lineColor: C.headRule,
      lineWidth: { top: 0.75 },
      cellPadding: { top: px(8), bottom: px(5), left: px(small ? 4 : 5), right: px(small ? 4 : 5) },
    },
  });
  /** Rough rendered height of a small summary table (head + rows + foot), to decide side-by-side vs stacked. */
  const estH = (rows: number) => px(9 * 1.15 + 12) + rows * px(10 * 1.15 + 10) + px(10 * 1.15 + 13) + px(4);

  // Continuation pages keep the running header out of the table's way.
  const margin = (left: number, right: number) => ({ left, right, top: CONT_TOP, bottom: FOOT + px(30) });

  const pics = r.processedBy.length ? r.processedBy : [];
  const picFoot = [['Total', String(pics.reduce((s, p) => s + p.parcels, 0)), money(pics.reduce((s, p) => s + p.amount, 0))]];
  const rightHead = (d: CellHookData) => {
    if (d.column.index > 0 && (d.section === 'head' || d.section === 'foot')) d.cell.styles.halign = 'right';
    if (d.section === 'body' && d.column.index === 0) d.cell.styles.fontStyle = 'bold';
  };
  const picTable = (startY: number, left: number, right: number) =>
    autoTable(doc, {
      ...tb(),
      startY,
      margin: margin(left, right),
      head: [['PERSON IN CHARGE', 'PARCELS', 'AMOUNT (RM)']],
      body: pics.length ? pics.map((p) => [safe(p.name), String(p.parcels), money(p.amount)]) : [['No parcels collected', '', '']],
      foot: picFoot,
      showFoot: 'lastPage',
      columnStyles: { 1: { halign: 'right', cellWidth: 'wrap' }, 2: { halign: 'right', cellWidth: 'wrap' } },
      didParseCell: rightHead,
    });
  const locs = r.locations ?? [];
  const locTable = (startY: number, left: number, right: number) =>
    autoTable(doc, {
      ...tb(),
      startY,
      margin: margin(left, right),
      head: [['LOCATION', 'IN', 'OUT', 'SALES (RM)']],
      body: locs.length ? locs.map((l) => [safe(l.name), String(l.in), String(l.out), money(l.sales)]) : [['No activity', '', '', '']],
      foot: [['Total', String(r.totalIn), String(r.totalOut), money(r.totalSales)]],
      showFoot: 'lastPage',
      columnStyles: { 1: { halign: 'right', cellWidth: 'wrap' }, 2: { halign: 'right', cellWidth: 'wrap' }, 3: { halign: 'right', cellWidth: 'wrap' } },
      didParseCell: rightHead,
    });

  /** "How the figures are counted" box (rich text: bold ink terms + muted text). */
  const noteParts: [string, boolean][] = [
    ['Total In', true], [': parcels received in the period. ', false],
    ['Total Out', true], [': parcels collected in the period. ', false],
    ['Total Sales', true], [': amount paid on collected parcels. ', false],
    [r.sa ? 'System Revenue' : 'System Fee', true],
    [`: ${rate} for each parcel received, billed on ${r.sa ? "the location's" : 'your'} monthly invoice (not collected at the counter).`, false],
  ];
  const layoutNote = (width: number) => {
    // Word-wrap mixed bold / regular runs into lines of [text, bold, x] pieces.
    const size = px(10.5);
    const lines: [string, boolean, number][][] = [[]];
    let lx = 0;
    noteParts.forEach(([s, bold]) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(size);
      s.split(/(\s+)/).forEach((w) => {
        if (!w) return;
        const ww = doc.getTextWidth(w);
        if (lx + ww > width && /\S/.test(w) && lx > 0) {
          lines.push([]);
          lx = 0;
        }
        if (lx === 0 && !/\S/.test(w)) return;
        lines[lines.length - 1].push([w, bold, lx]);
        lx += ww;
      });
    });
    return lines;
  };
  const drawNote = (nx: number, ny: number, width: number) => {
    const inner = width - px(28);
    const lines = layoutNote(inner);
    const lh = px(10.5 * 1.45);
    const h = px(12 + 14 + 6) + lines.length * lh + px(12);
    doc.setFillColor(...C.soft);
    doc.roundedRect(nx, ny, width, h, px(10), px(10), 'F');
    label('How the figures are counted', nx + px(14), ny + px(12));
    let ly = ny + px(12 + 14 + 6);
    lines.forEach((ln) => {
      ln.forEach(([s, bold, ox]) => {
        font(px(10.5), bold ? 'bold' : 'normal', bold ? C.ink : C.muted);
        doc.text(safe(s), nx + px(14) + ox, ly, { baseline: 'top' });
      });
      ly += lh;
    });
    return ny + h;
  };

  // ---------------------------------------------------------------- Breakdown / Processed By / note (2-column grid)
  {
    const colW = (CW - px(18)) / 2;
    const rightX = X + colW + px(18);
    const leftRows = all ? Math.max(1, locs.length) : Math.max(1, pics.length);
    const rightRows = all ? Math.max(1, pics.length) : 0;
    const h2 = px(12.5 * 1.45 + 8);
    const fits = y + h2 + Math.max(estH(leftRows), all ? estH(rightRows) : px(110)) < BOTTOM;
    if (fits) {
      // Side by side, as in the design.
      const ty = heading(all ? 'Location Breakdown' : 'Processed By', all ? `${locs.length} locations` : 'person in charge', X, y);
      (all ? locTable : picTable)(ty, X, W - X - colW);
      let end = lastY();
      if (all) {
        const ty2 = heading('Processed By', 'person in charge', rightX, y);
        picTable(ty2, rightX, X);
        end = Math.max(end, lastY());
      } else {
        end = Math.max(end, drawNote(rightX, y, colW));
      }
      y = end + px(14);
    } else {
      // Long lists: stack full width so the tables can run onto the next page with repeated headers.
      const blocks: (() => void)[] = all
        ? [() => locTable(heading('Location Breakdown', `${locs.length} locations`, X, y), X, X), () => picTable(heading('Processed By', 'person in charge', X, y), X, X)]
        : [() => picTable(heading('Processed By', 'person in charge', X, y), X, X)];
      blocks.forEach((b) => {
        if (y + h2 + estH(1) > BOTTOM) {
          doc.addPage();
          y = CONT_TOP;
        }
        b();
        y = lastY() + px(14);
      });
      if (!all) {
        if (y + px(110) > BOTTOM) {
          doc.addPage();
          y = CONT_TOP;
        }
        y = drawNote(X, y, CW) + px(14);
      }
    }
  }

  // ---------------------------------------------------------------- Transaction Details
  {
    const rows = r.transactions;
    const total = r.totalTransactions ?? rows.length;
    const caption = r.search?.trim()
      ? `${rows.length} of ${total} transactions · search "${r.search.trim()}"`
      : `${total} transaction${total === 1 ? '' : 's'}`;
    if (y + px(12.5 * 1.45 + 8) + px(60) > BOTTOM) {
      doc.addPage();
      y = CONT_TOP;
    }
    const ty = heading('Transaction Details', caption, X, y);
    const head = ['TRACKING NUMBER', ...(all ? ['LOCATION'] : []), 'SHELF', 'ADDED BY', 'PROCESSED BY', 'DATE ADDED', 'DATE RECEIVED', 'AMOUNT (RM)', 'STATUS'];
    const off = all ? 1 : 0;
    const col = { addD: 4 + off, recD: 5 + off, amt: 6 + off, status: 7 + off };
    const body = rows.length
      ? rows.map((p) => [
          p.trackingNum,
          ...(all ? [safe(p.site ?? '')] : []),
          p.location,
          safe(p.addedBy),
          safe(p.processedBy ?? '—'),
          split(p.dateAdded).join(' '),
          split(p.dateProcessed).join(' ').trim(),
          money(p.amount),
          p.status,
        ])
      : [[{ content: 'No transactions in this period', colSpan: head.length }]];
    // Footer: the report's paid total, or the visible rows' when a search narrows the table.
    const filtered = !!r.search?.trim();
    const paidRows = rows.filter((p) => p.status === 'Completed');
    const outCount = filtered ? paidRows.length : r.totalOut;
    const paid = filtered ? paidRows.reduce((s, p) => s + p.amount, 0) : r.totalSales;
    const small = all;
    const pill = (d: CellHookData) => {
      const s = String(d.cell.raw);
      const ok = s === 'Completed';
      font(px(small ? 9 : 9.5), 'bold', ok ? C.ok : C.warn);
      const pw = doc.getTextWidth(s) + px(small ? 10 : 12);
      const ph = px(small ? 9 : 9.5) * 1.15 + px(4);
      doc.setFillColor(...(ok ? C.okBg : C.warnBg));
      const pxl = d.cell.x + d.cell.padding('left');
      const pyt = d.cell.y + px(4);
      doc.roundedRect(pxl, pyt, pw, ph, px(4), px(4), 'F');
      doc.text(s, pxl + px(small ? 5 : 6), pyt + px(2), { baseline: 'top' });
    };
    const dateCell = (d: CellHookData) => {
      const [dd, tt] = String(d.cell.raw).split(' ');
      const cx = d.cell.x + d.cell.padding('left');
      const cy = d.cell.y + d.cell.padding('top');
      font(px(small ? 9.5 : 10), 'normal', C.ink);
      doc.text(dd ?? '', cx, cy, { baseline: 'top' });
      if (tt) {
        const w = doc.getTextWidth(`${dd} `) + px(1);
        doc.setTextColor(...C.muted);
        doc.text(tt, cx + w, cy, { baseline: 'top' });
      }
    };
    autoTable(doc, {
      ...tb(small),
      startY: ty,
      margin: margin(X, X),
      head: [head],
      body,
      foot: [[{ content: `Total paid (${outCount} parcels collected)`, colSpan: col.amt }, money(paid), '']],
      showFoot: 'lastPage',
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      columnStyles: {
        0: { cellWidth: 'wrap', fontStyle: 'bold' },
        [1 + off]: { cellWidth: 'wrap' },
        [col.addD]: { cellWidth: 'wrap' },
        [col.recD]: { cellWidth: 'wrap' },
        [col.amt]: { cellWidth: 'wrap', halign: 'right', fontStyle: 'bold' },
        [col.status]: { cellWidth: 'wrap' },
      },
      didParseCell: (d) => {
        if (d.section === 'head' && d.column.index === col.amt) d.cell.styles.halign = 'right';
        if (d.section === 'foot' && d.column.index === col.amt) d.cell.styles.halign = 'right';
        if (d.section === 'body' && !rows.length) {
          d.cell.styles.textColor = C.muted;
          d.cell.styles.halign = 'center';
        }
        // Pill needs a little more room than the bare word.
        if (d.section === 'body' && rows.length && d.column.index === col.status) d.cell.styles.cellPadding = { top: px(5), bottom: px(5), left: px(small ? 4 : 5), right: px(small ? 14 : 16) };
      },
      willDrawCell: (d) => {
        if (d.section !== 'body' || !rows.length) return;
        if (d.column.index === col.status || d.column.index === col.addD || d.column.index === col.recD) d.cell.text = [];
      },
      didDrawCell: (d) => {
        if (d.section !== 'body' || !rows.length) return;
        if (d.column.index === col.status) pill(d);
        else if (d.column.index === col.addD || d.column.index === col.recD) dateCell(d);
      },
    });
    y = lastY();
  }
  const txEndPage = page();

  // ---------------------------------------------------------------- Prepared by / Verified by (one location only; bottom of the last page)
  if (!all) {
    const sh = px(30 + 4 + 14.5 + 4 + 15 + 6);
    if (y + px(24) + sh > BOTTOM - px(10)) {
      doc.addPage();
    }
    const sy = BOTTOM - px(14) - sh;
    const sw = (CW - px(40)) / 2;
    [
      [X, 'Prepared by'],
      [X + sw + px(40), 'Verified by'],
    ].forEach(([sx, k]) => {
      const x0 = sx as number;
      doc.setDrawColor(...C.ink);
      doc.setLineWidth(0.75);
      doc.line(x0, sy + px(30), x0 + sw, sy + px(30));
      label(k as string, x0, sy + px(30 + 5));
      font(px(10.5), 'normal', C.muted);
      text('Name, signature and date', x0, sy + px(30 + 4 + 14.5 + 4));
    });
  }

  // ---------------------------------------------------------------- Every page: accent bar, running header, "continued", footer
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    if (i > 1) {
      doc.setFillColor(...C.accent);
      doc.rect(0, 0, W, px(8), 'F');
      const hy = px(8 + 24);
      if (wordmark) {
        const wh = px(14);
        doc.addImage(wordmark.data, 'PNG', X, hy, (wordmark.w / wordmark.h) * wh, wh, 'wordmark');
      }
      font(px(11), 'bold');
      const pw = text(P.period, R, hy + px(1), { align: 'right' });
      font(px(11), 'bold', C.muted);
      text(`${title}  ·  ${r.locationName}  ·  `, R - pw, hy + px(1), { align: 'right' });
      doc.setDrawColor(...C.border);
      doc.setLineWidth(0.75);
      doc.line(X, hy + px(24), R, hy + px(24));
    }
    if (i < txEndPage) {
      font(px(10.5), 'bold', C.muted);
      const cy = BOTTOM - px(22);
      text(`Continued on page ${i + 1}`, R - px(16), cy, { align: 'right' });
      // Arrow (→ is outside WinAnsi): shaft + head.
      doc.setDrawColor(...C.muted);
      doc.setLineWidth(0.9);
      const ay = cy + px(7);
      doc.line(R - px(12), ay, R - px(1), ay);
      doc.line(R - px(4.5), ay - px(3.5), R - px(1), ay);
      doc.line(R - px(4.5), ay + px(3.5), R - px(1), ay);
    }
    doc.setDrawColor(...C.rule);
    doc.setLineWidth(0.75);
    doc.line(0, BOTTOM, W, BOTTOM);
    font(px(10), 'normal', C.faint);
    text('Generated by CariParcel Parcel Management System. Amounts in Malaysian Ringgit (RM).', X, BOTTOM + px(12));
    text(`Page ${i} of ${pages}`, R, BOTTOM + px(12), { align: 'right' });
  }

  const where = r.scope === 'all' ? '' : r.sa ? `-${r.locationName.replace(/^Kolej Matrikulasi\s+/i, 'KM ').replace(/[^\w-]+/g, '-')}` : '';
  const filename = `Sales-Report-${typeName}${where}-${P.file}.pdf`;
  // Own anchor download (not doc.save) so the file name and Blob hand-off are predictable.
  const url = URL.createObjectURL(doc.output('blob'));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return filename;
}
