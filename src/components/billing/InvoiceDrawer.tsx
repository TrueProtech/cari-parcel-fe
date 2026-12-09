import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDates } from '@/i18n/useDates';
import type { Invoice } from '@/api';
import { Pill, useToast } from '@/components/ui';
import { Drawer, DrawerHead, Kv } from '@/components/sa/ParcelDrawer';
import { downloadInvoicePdf } from '@/lib/invoicePdf';
import { BillIcon } from './BillIcon';
import { MonthBreakdown } from './MonthBreakdown';
import { canPay, day, money, monthLabel, periodLabel, STATUS_TONE } from './format';
import './billing.css';

interface Props {
  invoice: Invoice | null;
  onClose: () => void;
  /** admin = location admin (Pay with ChipPay); sa = Super Admin (Mark as paid). */
  role: 'admin' | 'sa';
  onPay?: (inv: Invoice) => void;
  paying?: boolean;
  onMarkPaid?: (inv: Invoice) => void;
}

/** Invoice drawer (design: Billing / SA-Billing `ivOn`): status notes, invoice preview card, actions. */
export function InvoiceDrawer({ invoice: i, onClose, role, onPay, paying, onMarkPaid }: Props) {
  const { t } = useTranslation(['billing', 'common']);
  const { lng } = useDates();
  const toast = useToast();
  const [busy, setBusy] = useState<'' | 'pdf' | 'receipt'>('');

  const download = async (receipt: boolean) => {
    if (!i) return;
    setBusy(receipt ? 'receipt' : 'pdf');
    try {
      await downloadInvoicePdf(i, { receipt });
      if (receipt) toast.success(t('toast.receiptDone'), t('toast.receiptBody', { id: i.id }));
      else toast.success(t('toast.downloadStarted'), t('toast.downloadBody', { id: i.id }));
    } catch {
      toast.error(receipt ? t('toast.receiptFailed') : t('toast.fileFailed'), t('common:toast.tryAgain'));
    } finally {
      setBusy('');
    }
  };

  const paid = i?.status === 'Paid';
  const dueText = !i ? ''
    : i.status === 'Overdue' ? t('drawer.overdueLine', { date: day(i.dueAt, lng) })
      : i.status === 'Carried forward' ? t('drawer.carriedLine')
        : i.status === 'Paid' ? t('drawer.paidLine')
          : t('drawer.dueBy', { date: day(i.dueAt, lng) });
  return (
    <Drawer open={!!i} onClose={onClose} labelledBy="iv-title">
      {i && (
        <>
          <DrawerHead
            kicker={role === 'admin' ? t('drawer.kickerAdmin') : t('drawer.kicker')}
            title={<span className="num">{i.id}</span>}
            titleId="iv-title"
            onClose={onClose}
            sub={
              <span className="drw-sub">
                <Pill tone={STATUS_TONE[i.status]}>{t(`common:status.billing.${i.status}`, { defaultValue: i.status })}</Pill>
                <span>{monthLabel(i.periodStart, i.periodEnd, lng)}</span>
              </span>
            }
          />
          <div className="drw-body inv-drw-body">
            {i.status === 'Overdue' && (
              <div role="note" className="inv-note red">
                <BillIcon name="alert" size={16} strokeWidth={2} />
                <span>{dueText}</span>
              </div>
            )}
            {i.status === 'Processing' && (
              <div role="note" className="inv-note accent">
                <BillIcon name="info" size={16} strokeWidth={2} />
                <span>{t('drawer.processing')}</span>
              </div>
            )}
            {i.status === 'Failed' && (
              <div role="note" className="inv-note red">
                <BillIcon name="info" size={16} strokeWidth={2} />
                <span>
                  {i.failedAt ? t('drawer.failedOn', { date: day(i.failedAt, lng) }) : t('drawer.failed')}{' '}
                  {role === 'admin' ? t('drawer.retryAdmin') : t('drawer.retrySa')}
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
                  <span className="inv-word">{t('drawer.invoiceWord')}</span>
                  <small className="num">{i.id}</small>
                </span>
              </div>
              <div className="inv-grid">
                <Kv k={t('drawer.billedTo')} v={i.locationName} />
                <Kv k={t('drawer.period')} v={periodLabel(i.periodStart, i.periodEnd, lng)} />
                <Kv k={t('drawer.issue')} v={day(i.issuedAt, lng)} />
                <Kv k={t('drawer.due')} v={day(i.dueAt, lng)} />
              </div>
              <div className="inv-sec">
                <div className="inv-line th">
                  <span>{t('drawer.description')}</span>
                  <span className="r">{t('drawer.amount')}</span>
                </div>
                <div className="inv-line">
                  <span className="desc">
                    <b>{t('drawer.fee')}</b>
                    <small className="num">
                      {t('drawer.feeLine', { count: i.parcels, rate: money(i.rate) })}
                    </small>
                  </span>
                  <b className="num">{money(i.amount)}</b>
                </div>
              </div>
              <div className="inv-sums num">
                <span>{t('drawer.subtotal')}</span>
                <span>RM {money(i.amount)}</span>
                <span>{t('drawer.tax')}</span>
                <span>RM 0.00</span>
              </div>
              {i.note && <div className="inv-roll">{i.note}</div>}
              <div className="inv-total">
                <b>{t('drawer.total')}</b>
                <span className="amt num">
                  <span className="rm">RM</span>
                  {money(i.amount)}
                </span>
              </div>
              {paid && i.payment ? (
                <div className="inv-paid">
                  <BillIcon name="check" size={16} strokeWidth={2} />
                  <span>
                    {t('drawer.paidOn', { date: day(i.payment.paidAt, lng) })}{i.payment.method && ` · ${i.payment.method}`}{i.payment.reference && ` · ${t('drawer.ref', { ref: i.payment.reference })}`}
                  </span>
                </div>
              ) : (
                <div className="inv-due">{dueText}</div>
              )}
            </div>
            {role === 'admin' && <MonthBreakdown period={i.periodStart.slice(0, 7)} />}
          </div>

          <div className="drw-foot inv-actions">
            <button type="button" className="btn" onClick={() => download(false)} disabled={busy === 'pdf'}>
              <BillIcon name="download" size={16} strokeWidth={2} />
              {role === 'admin' ? t('drawer.downloadPdf') : t('drawer.pdf')}
            </button>
            {paid && (
              <button type="button" className="btn" onClick={() => download(true)} disabled={busy === 'receipt'}>
                <BillIcon name="download" size={16} strokeWidth={2} />
                {t('drawer.receipt')}
              </button>
            )}

            {role === 'admin' && canPay(i) && (
              <button type="button" className="btn btn-primary push" onClick={() => onPay?.(i)} disabled={paying}>
                <BillIcon name="card" size={16} strokeWidth={2} />
                {i.status === 'Failed' ? t('drawer.retry', { amount: money(i.amount) }) : t('drawer.pay', { amount: money(i.amount) })}
              </button>
            )}
            {role === 'admin' && i.status === 'Processing' && (
              <button type="button" className="btn btn-primary push" disabled aria-disabled="true">
                {t('drawer.processingBtn')}
              </button>
            )}
            {role === 'sa' && !paid && i.status !== 'Carried forward' && (
              <button type="button" className="btn btn-primary push" onClick={() => onMarkPaid?.(i)}>
                {t('drawer.markPaid')}
              </button>
            )}
            {paid && (
              <button type="button" className="btn btn-primary push" style={{ padding: '0 20px' }} onClick={onClose}>
                {t('common:actions.close')}
              </button>
            )}
          </div>
        </>
      )}
    </Drawer>
  );
}
