// A4 invoice / receipt PDF — design-source Invoice-A4.dc.html (794×1123 px sheet → A4 in points, ×0.75).
// jsPDF + autotable are imported on demand so they stay out of the main bundle.
import type { Invoice } from '@/api';
import { day, graceLabel, graceOf, money, periodLabel } from '@/components/billing/format';

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

const C = {
  ink: hex('#141418'),
  muted: hex('#5E6274'),
  faint: hex('#8A8EA0'),
  border: hex('#E5E5EB'),
  rule: hex('#EEEEF3'),
  soft: hex('#F5F5F9'),
  accent: hex('#160CE6'),
};

/** Seller block (design "From"). */
const FROM = {
  name: 'Xvancedev',
  address: ['No 10-1, Jalan Eco Santuari 8/1B', 'Eco Santuari, 42500 Telok Panglima Garang', 'Selangor, Malaysia'],
  email: 'support@xvancedev.com',
};

const px = (n: number) => n * 0.75; // design px → pt

/** Standard PDF fonts are WinAnsi only: swap characters outside it. */
const safe = (s: string) => s.replace(/−/g, '-').replace(/[‘’]/g, "'").replace(/…/g, '...');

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

function tones(inv: Invoice) {
  const s = inv.status;
  const pill: [RGB, RGB] =
    s === 'Paid' ? [hex('#E2F5EA'), hex('#0F6A3C')]
    : s === 'Overdue' || s === 'Failed' ? [hex('#FDE8E8'), hex('#A3221A')]
    : s === 'Processing' ? [hex('#ECEBFE'), hex('#160CE6')]
    : [hex('#FFF1D6'), hex('#7A4C00')];
  const band: [RGB, RGB] = s === 'Paid' ? [hex('#E2F5EA'), hex('#0F6A3C')] : s === 'Overdue' ? [hex('#FDE8E8'), hex('#A3221A')] : [hex('#F2F1FF'), hex('#160CE6')];
  const label = s === 'Paid' ? 'PAID IN FULL' : s === 'Overdue' ? 'OVERDUE' : 'AMOUNT DUE';
  const sub = s === 'Paid' && inv.payment ? `Received on ${day(inv.payment.paidAt)}` : s === 'Overdue' ? `Payment was due on ${day(inv.dueAt)}` : `Due by ${day(inv.dueAt)}`;
  return { pill, band, label, sub };
}

/** Builds the A4 invoice and saves it as `<id>.pdf` (or `Receipt-<id>.pdf`). */
export async function downloadInvoicePdf(inv: Invoice, opts: { receipt?: boolean } = {}) {
  const [{ jsPDF }, { default: autoTable }, mark, wordmark] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    loadImage('/logos/cariparcel-mark.png'),
    loadImage('/logos/cariparcel-wordmark.png'),
  ]);
  const receipt = !!opts.receipt && inv.status === 'Paid';
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const X = px(56);
  const R = W - X;
  const CW = R - X;
  const amount = money(inv.amount);
  const period = periodLabel(inv.periodStart, inv.periodEnd);
  const t = tones(inv);

  doc.setProperties({ title: `${receipt ? 'Receipt' : 'Invoice'} ${inv.id}`, author: 'CariParcel', creator: 'CariParcel' });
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
  }
  const label = (s: string, x: number, y: number, align: 'left' | 'right' = 'left', color: RGB = C.muted) => {
    font(px(10.5), 'bold', color);
    text(s.toUpperCase(), x, y, { align, charSpace: 0.5 });
  };

  // Accent bar
  doc.setFillColor(...C.accent);
  doc.rect(0, 0, W, px(8), 'F');

  // ---- Header: logo + wordmark | INVOICE, number, status pill
  let y = px(8 + 44);
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.75);
  doc.roundedRect(X, y, px(56), px(56), px(14), px(14), 'S');
  if (mark) doc.addImage(mark.data, 'PNG', X + px(10), y + px(10), px(36), px(36));
  const wx = X + px(56 + 14);
  if (wordmark) {
    const wh = px(20);
    doc.addImage(wordmark.data, 'PNG', wx, y + px(8), (wordmark.w / wordmark.h) * wh, wh);
  } else {
    font(px(20), 'bold', C.accent);
    text('CariParcel', wx, y + px(8));
  }
  font(px(11.5), 'bold', C.muted);
  text('Parcel Management System', wx, y + px(35));

  font(px(30), 'bold');
  text(receipt ? 'RECEIPT' : 'INVOICE', R, y, { align: 'right', charSpace: 2 });
  font(px(13), 'bold', C.muted);
  text(inv.id, R, y + px(36), { align: 'right' });
  {
    const st = inv.status.toUpperCase();
    font(px(11), 'bold', t.pill[1]);
    const w = doc.getTextWidth(st) + st.length * 0.8 + px(20);
    const py = y + px(58);
    doc.setFillColor(...t.pill[0]);
    doc.roundedRect(R - w, py, w, px(22), px(6), px(6), 'F');
    text(st, R - w / 2, py + px(5.5), { align: 'center', charSpace: 0.8 });
  }
  y += px(56 + 30 + 26);

  // ---- From / Billed to / meta (3 columns between rules)
  doc.setDrawColor(...C.border);
  doc.line(X, y, R, y);
  const colW = (CW - px(48)) / 3;
  const cy = y + px(20);
  const lh = px(12.5 * 1.45);
  let ly = cy;
  label('From', X, ly);
  ly += px(20);
  font(px(12.5), 'bold');
  text(FROM.name, X, ly);
  ly += lh + px(4);
  font(px(12.5));
  FROM.address.forEach((a) => {
    doc.splitTextToSize(a, colW).forEach((l: string) => {
      text(l, X, ly);
      ly += lh;
    });
  });
  ly += px(4);
  text(FROM.email, X, ly);
  let bottom = ly + lh;

  const bx = X + colW + px(24);
  ly = cy;
  label('Billed to', bx, ly);
  ly += px(20);
  font(px(12.5), 'bold');
  doc.splitTextToSize(safe(inv.locationName), colW).forEach((l: string) => {
    text(l, bx, ly);
    ly += lh;
  });
  ly += px(4);
  font(px(12.5));
  doc.splitTextToSize(safe(`Attn: ${inv.attn}, Location Admin`), colW).forEach((l: string) => {
    text(l, bx, ly);
    ly += lh;
  });
  if (inv.email) {
    ly += px(4);
    text(inv.email, bx, ly);
    ly += lh;
  }
  bottom = Math.max(bottom, ly);

  const mx = bx + colW + px(24);
  ly = cy;
  const meta: [string, string][] = [
    ['Invoice no.', inv.id],
    ['Issue date', day(inv.issuedAt)],
    ['Due date', day(inv.dueAt)],
    ['Period', period],
  ];
  meta.forEach(([k, v]) => {
    label(k, mx, ly + 1);
    font(px(12.5), 'bold');
    text(v, R, ly, { align: 'right' });
    ly += px(25);
  });
  bottom = Math.max(bottom, ly);
  y = bottom + px(20);
  doc.line(X, y, R, y);
  y += px(30);

  // ---- Amount due band
  const bandH = px(70);
  doc.setFillColor(...t.band[0]);
  doc.roundedRect(X, y, CW, bandH, px(12), px(12), 'F');
  label(t.label, X + px(22), y + px(18), 'left', t.band[1]);
  font(px(13), 'bold');
  text(t.sub, X + px(22), y + px(36));
  font(px(30), 'bold', t.band[1]);
  const amtW = doc.getTextWidth(amount);
  text(amount, R - px(22), y + px(20), { align: 'right' });
  font(px(15), 'bold', t.band[1]);
  text('RM', R - px(22) - amtW - px(4), y + px(30), { align: 'right' });
  y += bandH + px(30);

  // ---- Line items
  autoTable(doc, {
    startY: y,
    margin: { left: X, right: X },
    theme: 'plain',
    head: [['DESCRIPTION', 'QTY', 'RATE (RM)', 'AMOUNT (RM)']],
    body: [[`Parcel handling fee\n${safe(`Parcels received at ${inv.locationName}, ${period}`)}`, String(inv.parcels), money(inv.rate), amount]],
    styles: { font: 'helvetica', fontSize: px(12.5), textColor: C.ink, cellPadding: { top: px(14), bottom: px(14), left: px(12), right: px(12) }, lineColor: C.rule, valign: 'top' },
    headStyles: { fontSize: px(10.5), fontStyle: 'bold', textColor: C.muted, cellPadding: { top: px(10), bottom: px(10), left: px(12), right: px(12) }, lineColor: C.border, lineWidth: { bottom: 0.75 } },
    bodyStyles: { lineWidth: { bottom: 0.75 } },
    columnStyles: { 0: { cellWidth: CW * 0.52 }, 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right', fontStyle: 'bold' } },
    didParseCell: (d) => {
      if (d.section === 'head' && d.column.index > 0) d.cell.styles.halign = 'right';
    },
    willDrawCell: (d) => {
      // Second line of the description is the muted detail line: draw it ourselves.
      if (d.section === 'body' && d.column.index === 0) d.cell.text = [];
    },
    didDrawCell: (d) => {
      if (d.section === 'body' && d.column.index === 0) {
        const cx = d.cell.x + px(12);
        let ty = d.cell.y + px(14);
        font(px(12.5), 'bold');
        text('Parcel handling fee', cx, ty);
        ty += px(19);
        font(px(11.5), 'normal', C.muted);
        doc.splitTextToSize(safe(`Parcels received at ${inv.locationName}, ${period}`), d.cell.width - px(24)).forEach((l: string) => {
          text(l, cx, ty);
          ty += px(16);
        });
      }
    },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + px(30);

  // ---- Totals (300px wide, right)
  const tw = px(300);
  const tx = R - tw;
  const row = (k: string, v: string, o: { bold?: boolean; size?: number; vsize?: number; color?: RGB } = {}) => {
    font(px(o.size ?? 12.5), o.bold ? 'bold' : 'normal', o.color ?? (o.bold ? C.ink : C.muted));
    text(k, tx, y);
    font(px(o.vsize ?? o.size ?? 12.5), 'bold', o.color ?? C.ink);
    text(v, R, y, { align: 'right' });
    y += px((o.vsize ?? 12.5) * 1.45 + 9);
  };
  row('Subtotal', `RM ${amount}`);
  row('Tax', 'RM 0.00');
  doc.setDrawColor(...C.border);
  doc.line(tx, y - px(3), R, y - px(3));
  y += px(6);
  row('Total', `RM ${amount}`, { bold: true, size: 14, vsize: 16 });
  if (inv.status === 'Paid' && inv.payment) {
    const green = hex('#0F6A3C');
    row(`Paid ${day(inv.payment.paidAt)}`, `-RM ${amount}`, { color: green });
    row('Balance due', 'RM 0.00', { bold: true });
  }
  if (inv.note) {
    y += px(6);
    font(px(11.5), 'normal', C.muted);
    const lines = doc.splitTextToSize(safe(inv.note), CW);
    lines.forEach((l: string) => {
      text(l, X, y);
      y += px(16);
    });
  }
  y += px(24);

  // ---- Payment / How this is calculated
  const bw = (CW - px(20)) / 2;
  const inner = bw - px(36);
  font(px(12.5));
  const payLines: { s: string; bold?: boolean; muted?: boolean }[] =
    inv.status === 'Paid' && inv.payment
      ? [
          { s: `${inv.payment.method} · Ref ${inv.payment.reference}`, bold: true },
          ...doc.splitTextToSize(safe(`Received on ${day(inv.payment.paidAt)}. Thank you.`), inner).map((s: string) => ({ s, muted: true })),
        ]
      : [
          { s: 'Pay online with ChipPay', bold: true },
          ...doc.splitTextToSize(safe(`Sign in to CariParcel and open Billing, then pay invoice ${inv.id}.`), inner).map((s: string) => ({ s, muted: true })),
        ];
  const calc = doc.splitTextToSize(
    safe(`RM${money(inv.rate)} for every parcel received at your location during the billing period. Invoices are created on the 1st of each month and are due ${graceLabel(graceOf(inv))} later. If a month comes to less than the minimum, it rolls over to the next month-end invoice.`),
    inner,
  ) as string[];
  const boxH = px(16 + 18 + 16) + Math.max(payLines.length, calc.length) * lh + px(8);
  doc.setDrawColor(...C.border);
  doc.roundedRect(X, y, bw, boxH, px(12), px(12), 'S');
  doc.setFillColor(...C.soft);
  doc.roundedRect(X + bw + px(20), y, bw, boxH, px(12), px(12), 'F');
  label('Payment', X + px(18), y + px(16));
  label('How this is calculated', X + bw + px(38), y + px(16));
  let py = y + px(16 + 22);
  payLines.forEach((l) => {
    font(px(12.5), l.bold ? 'bold' : 'normal', l.muted ? C.muted : C.ink);
    text(l.s, X + px(18), py);
    py += lh;
  });
  py = y + px(16 + 22);
  font(px(12.5), 'normal', C.muted);
  calc.forEach((l) => {
    text(l, X + bw + px(38), py);
    py += lh;
  });

  // ---- Footer
  const fy = H - px(26 + 18);
  doc.setDrawColor(...C.rule);
  doc.line(0, fy - px(18), W, fy - px(18));
  font(px(10.5), 'normal', C.faint);
  text(`This ${receipt ? 'receipt' : 'invoice'} was generated automatically by CariParcel on ${day(receipt && inv.payment ? inv.payment.paidAt : inv.issuedAt)}. No signature is required.`, X, fy);
  text('Page 1 of 1', R, fy, { align: 'right' });

  doc.save(receipt ? `Receipt-${inv.id}.pdf` : `${inv.id}.pdf`);
}
