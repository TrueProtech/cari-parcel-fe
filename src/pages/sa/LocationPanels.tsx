import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { endOfMonth, format, parseISO } from 'date-fns';
import { api, USE_MOCK, type Invoice, type LocationSummary } from '@/api';
import { Icon } from '@/components/Icon';
import { Card, DataTable, useToast, SampleTag } from '@/components/ui';
import { InvoiceDrawer } from '@/components/billing/InvoiceDrawer';
import { MarkPaidModal } from '@/components/billing/SaBillingModals';
import { invoiceColumns, invoiceRowClass } from '@/components/billing/columns';
import { isOpen, money, plural, sum } from '@/components/billing/format';
import { DEFAULT_FEE_RATE } from '@/components/sa/feeRate';
import { fmtInt, monLong, monShort, monthPerf } from '@/components/sa/storage';
import './sa-pages.css';

const year = (ym: string) => ym.slice(0, 4);

/** Performance · parcels received (design SA-Location): 4 tiles + parcels received per month. */
export function PerformanceCard({ loc, all, loading }: { loc?: LocationSummary; all: LocationSummary[]; loading: boolean }) {
  const v = monthPerf(loc?.monthly);
  const bars = v.months;
  const max = Math.max(1, ...bars.map((b) => b.received));
  const totalLast = all.reduce((s, l) => s + (monthPerf(l.monthly).last?.received ?? 0), 0);
  const full = bars.slice(0, -1);
  const empty = !!loc && bars.every((b) => b.received === 0);
  const today = new Date();

  const tiles = v.current && v.last && v.prev
    ? [
        { label: 'This month so far', value: fmtInt(v.current.received), hint: `${monShort(v.current.month)} 1–${today.getDate()}, ${year(v.current.month)}` },
        { label: 'Last month', value: fmtInt(v.last.received), chip: true, hint: `${monLong(v.last.month)} · vs ${monLong(v.prev.month)} (${fmtInt(v.prev.received)})` },
        { label: 'Monthly average', value: fmtInt(v.avg), hint: full.length ? `${monShort(full[0].month)}–${monShort(full[full.length - 1].month)} ${year(full[full.length - 1].month)}` : '' },
        { label: 'Share of all locations', value: `${totalLast ? Math.round((v.last.received / totalLast) * 100) : 0}%`, hint: `of parcels received in ${monLong(v.last.month)}` },
      ]
    : [];

  return (
    <Card
      title={<><span style={{ color: 'var(--text)' }}>Performance</span><span>· parcels received</span> <SampleTag /></>}
      icon="report" ruled id="loc-perf" loading={loading && !loc} empty={empty && 'No parcels received yet'}
    >
      <div className="perf-grid">
        <div className="perf-tiles">
          {tiles.map((t) => (
            <div key={t.label}>
              <span className="kvl">{t.label}</span>
              <span className="perf-val">
                <b className="num">{t.value}</b>
                {t.chip && <span className={`chg ${v.tone}`}>{v.chgText}</span>}
              </span>
              <small>{t.hint}</small>
            </div>
          ))}
        </div>
        {bars.length > 0 && (
          <div className="perf-chart">
            <span className="perf-cap">
              <span>Parcels received per month · {monShort(bars[0].month)}–{monShort(bars[bars.length - 1].month)}</span>
              <span>{monShort(bars[bars.length - 1].month)} = so far</span>
            </span>
            <div
              className="perf-bars"
              role="img"
              aria-label={`Parcels received per month: ${bars.map((b) => `${monShort(b.month)} ${b.received}`).join(', ')} (${monLong(bars[bars.length - 1].month)} so far)`}
            >
              {bars.map((b, i) => (
                <span key={b.month}>
                  <span className="num">{b.received}</span>
                  <span className={i === bars.length - 1 ? 'bar now' : 'bar'} style={{ height: Math.max(3, Math.round((b.received / max) * 96)) }} />
                </span>
              ))}
            </div>
            <div className="perf-ms" aria-hidden="true">{bars.map((b) => <span key={b.month}>{monShort(b.month)}</span>)}</div>
          </div>
        )}
      </div>
    </Card>
  );
}

/** Billing for one location (design SA-Location): rate line, Outstanding / month so far / Next invoice, invoices. */
export function LocationBillingCard({ loc }: { loc?: LocationSummary }) {
  const toast = useToast();
  const qc = useQueryClient();
  const id = loc?.id;
  const [openId, setOpenId] = useState<string | null>(null);
  const [markPaid, setMarkPaid] = useState<Invoice | null>(null);
  const invoices = useQuery({ queryKey: ['billing', 'sa', 'invoices', id], queryFn: () => api.saInvoices(id), enabled: !!id });
  const summary = useQuery({ queryKey: ['billing', 'sa', 'summary'], queryFn: () => api.saBillingSummary() });
  const remind = useMutation({
    mutationFn: (i: Invoice) => api.saSendInvoiceReminder(i.id),
    onSuccess: () => toast.success('Reminder sent', 'Emailed to the campus admin.'),
    onError: () => toast.error('Couldn’t send the reminder', 'Something went wrong. Please try again.'),
  });

  const rows = invoices.data ?? [];
  const selected = rows.find((i) => i.id === openId) ?? null;
  const open = rows.filter(isOpen);
  const rate = loc?.feeRate ?? summary.data?.settings.rate ?? DEFAULT_FEE_RATE;
  const minimum = summary.data?.settings.minimum;
  const cur = monthPerf(loc?.monthly).current;
  const curParcels = cur?.received ?? 0;
  const next = summary.data?.running.nextInvoiceDate;
  const columns = invoiceColumns((i) => setOpenId(i.id)).filter((c) => (c as { accessorKey?: string }).accessorKey !== 'issuedAt');

  return (
    <>
      <Card
        title={
          <>
            <span style={{ color: 'var(--text)' }}>Billing</span> <SampleTag />
            <span>· RM{rate.toFixed(2)} per parcel received{minimum !== undefined && ` · RM${minimum.toFixed(2)} minimum`}</span>
          </>
        }
        icon="report" ruled id="loc-bill" loading={invoices.isPending}
        action={<Link to="/super-admin/billing" className="vbtn">All invoices<Icon name="arrowRight" size={14} strokeWidth={2.2} /></Link>}
      >
        <div className="bill-stats">
          <div className="warn">
            <span className="kvl">Outstanding</span>
            <b className="num"><span className="rm">RM</span>{money(sum(open))}</b>
            <small>{open.length ? `${plural(open.length, 'unpaid invoice')}` : 'All invoices paid'}</small>
          </div>
          <div>
            <span className="kvl">{cur ? `${monLong(cur.month)} so far` : 'This month so far'}</span>
            <b className="num"><span className="rm">RM</span>{money(curParcels * rate)}</b>
            <small>{fmtInt(curParcels)} parcels collected</small>
          </div>
          <div>
            <span className="kvl">Next invoice</span>
            <b className="num">{next ? format(parseISO(next), 'MMM d, yyyy') : '—'}</b>
            <small>{next && cur ? `for ${monLong(cur.month)} · due ${format(endOfMonth(parseISO(next)), 'MMM d')}` : ''}</small>
          </div>
        </div>
        <DataTable
          columns={columns}
          data={rows}
          pageSize={5}
          minWidth={720}
          responsive
          emptyMessage="No invoices yet"
          rowClassName={invoiceRowClass}
        />
      </Card>
      <InvoiceDrawer role="sa" invoice={selected} onClose={() => setOpenId(null)} onRemind={USE_MOCK ? (i) => remind.mutate(i) : undefined} reminding={remind.isPending} onMarkPaid={setMarkPaid} />
      <MarkPaidModal
        invoice={markPaid}
        onClose={() => setMarkPaid(null)}
        onDone={(i) => {
          setMarkPaid(null);
          toast.success('Payment recorded', `${i.id} is now marked as paid.`);
          qc.invalidateQueries({ queryKey: ['billing'] });
        }}
      />
    </>
  );
}
