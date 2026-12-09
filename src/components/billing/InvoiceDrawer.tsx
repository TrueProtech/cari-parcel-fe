import { useState } from 'react';
import type { Invoice } from '@/api';
import { Pill, useToast, SampleTag } from '@/components/ui';
import { Drawer, DrawerHead, Kv } from '@/components/sa/ParcelDrawer';
import { downloadInvoicePdf } from '@/lib/invoicePdf';
import { BillIcon } from './BillIcon';
import { MonthBreakdown } from './MonthBreakdown';
import { canPay, day, dueLine, money, monthLabel, periodLabel, STATUS_TONE } from './format';
import './billing.css';

interface Props {
  invoice: Invoice | null;
  onClose: () => void;
  /** admin = location admin (Pay with ChipPay); sa = Super Admin (Send reminder, Mark as paid). */
  role: 'admin' | 'sa';
  onPay?: (inv: Invoice) => void;
  paying?: boolean;
  onRemind?: (inv: Invoice) => void;
  reminding?: boolean;
  onMarkPaid?: (inv: Invoice) => void;
}

/** Invoice drawer (design: Billing / SA-Billing `ivOn`): status notes, invoice preview card, actions. */
export function InvoiceDrawer({ invoice: i, onClose, role, onPay, paying, onRemind, reminding, onMarkPaid }: Props) {
  const toast = useToast();
  const [busy, setBusy] = useState<'' | 'pdf' | 'receipt'>('');

  const download = async (receipt: boolean) => {
    if (!i) return;
    setBusy(receipt ? 'receipt' : 'pdf');
    try {
      await downloadInvoicePdf(i, { receipt });
      if (receipt) toast.success('Receipt downloaded', `Receipt for ${i.id}.pdf has been downloaded.`);
      else toast.success('Download started', `${i.id}.pdf has been downloaded.`);
    } catch {
      toast.error(receipt ? 'Couldn’t download the receipt' : 'Couldn’t download the file', 'Something went wrong. Please try again.');
    } finally {
      setBusy('');
    }
  };

  const paid = i?.status === 'Paid';
  return (
    <Drawer open={!!i} onClose={onClose} labelledBy="iv-title">
      {i && (
        <>
          <DrawerHead
            kicker={role === 'admin' ? 'Invoice from CariParcel' : 'Invoice'}
            title={<span className="num">{i.id}</span>}
            titleId="iv-title"
            onClose={onClose}
            sub={
              <span className="drw-sub">
                <Pill tone={STATUS_TONE[i.status]}>{i.status}</Pill>
                <span>{monthLabel(i.periodStart, i.periodEnd)}</span>
              </span>
            }
          />
          <div className="drw-body inv-drw-body">
            {i.status === 'Overdue' && (
              <div role="note" className="inv-note red">
                <BillIcon name="alert" size={16} strokeWidth={2} />
                <span>{dueLine(i)}</span>
              </div>
            )}
            {i.status === 'Processing' && (
              <div role="note" className="inv-note accent">
                <BillIcon name="info" size={16} strokeWidth={2} />
                <span>Payment in progress on ChipPay. This invoice updates automatically when ChipPay confirms the payment.</span>
              </div>
            )}
            {i.status === 'Failed' && (
              <div role="note" className="inv-note red">
                <BillIcon name="info" size={16} strokeWidth={2} />
                <span>
                  The last ChipPay payment attempt failed{i.failedAt ? ` on ${day(i.failedAt)}` : ''}. No money was taken.{' '}
                  {role === 'admin' ? 'You can try again.' : 'The campus can try again.'}
                </span>
              </div>
            )}

            <div className="inv-doc">
              <div className="inv-doc-head">
                <span>
                  <span className="brand-n">CariParcel</span>
                  <small>Parcel Management System · Xvancedev</small>
                </span>
                <span>
                  <span className="inv-word">INVOICE</span>
                  <small className="num">{i.id}</small>
                </span>
              </div>
              <div className="inv-grid">
                <Kv k="Billed to" v={i.locationName} />
                <Kv k="Billing period" v={periodLabel(i.periodStart, i.periodEnd)} />
                <Kv k="Issue date" v={day(i.issuedAt)} />
                <Kv k="Due date" v={day(i.dueAt)} />
              </div>
              <div className="inv-sec">
                <div className="inv-line th">
                  <span>Description</span>
                  <span className="r">Amount (RM)</span>
                </div>
                <div className="inv-line">
                  <span className="desc">
                    <b>Parcel handling fee</b>
                    <small className="num">
                      {i.parcels} parcels received × RM {money(i.rate)}
                    </small>
                  </span>
                  <b className="num">{money(i.amount)}</b>
                </div>
              </div>
              <div className="inv-sums num">
                <span>Subtotal</span>
                <span>RM {money(i.amount)}</span>
                <span>Tax</span>
                <span>RM 0.00</span>
              </div>
              {i.note && <div className="inv-roll">{i.note}</div>}
              <div className="inv-total">
                <b>Total</b>
                <span className="amt num">
                  <span className="rm">RM</span>
                  {money(i.amount)}
                </span>
              </div>
              {paid && i.payment ? (
                <div className="inv-paid">
                  <BillIcon name="check" size={16} strokeWidth={2} />
                  <span>
                    Paid on {day(i.payment.paidAt)} · {i.payment.method || <SampleTag />}{i.payment.reference && ` · Ref ${i.payment.reference}`}
                  </span>
                </div>
              ) : (
                <div className="inv-due">{dueLine(i)}</div>
              )}
            </div>
            {role === 'admin' && <MonthBreakdown period={i.periodStart.slice(0, 7)} />}
          </div>

          <div className="drw-foot inv-actions">
            <button type="button" className="btn" onClick={() => download(false)} disabled={busy === 'pdf'}>
              <BillIcon name="download" size={16} strokeWidth={2} />
              {role === 'admin' ? 'Download PDF' : 'PDF'}
            </button>
            {paid && (
              <button type="button" className="btn" onClick={() => download(true)} disabled={busy === 'receipt'}>
                <BillIcon name="download" size={16} strokeWidth={2} />
                Receipt
              </button>
            )}
            {role === 'sa' && canPay(i) && onRemind && (
              <button type="button" className="btn" onClick={() => onRemind(i)} disabled={reminding}>
                <BillIcon name="bell" size={16} strokeWidth={2} />
                Send reminder <SampleTag />
              </button>
            )}

            {role === 'admin' && canPay(i) && (
              <button type="button" className="btn btn-primary push" onClick={() => onPay?.(i)} disabled={paying}>
                <BillIcon name="card" size={16} strokeWidth={2} />
                {i.status === 'Failed' ? `Try again · RM ${money(i.amount)}` : `Pay RM ${money(i.amount)}`} with ChipPay
              </button>
            )}
            {role === 'admin' && i.status === 'Processing' && (
              <button type="button" className="btn btn-primary push" disabled aria-disabled="true">
                Payment processing…
              </button>
            )}
            {role === 'sa' && !paid && i.status !== 'Carried forward' && (
              <button type="button" className="btn btn-primary push" onClick={() => onMarkPaid?.(i)}>
                Mark as paid
              </button>
            )}
            {paid && (
              <button type="button" className="btn btn-primary push" style={{ padding: '0 20px' }} onClick={onClose}>
                Close
              </button>
            )}
          </div>
        </>
      )}
    </Drawer>
  );
}
