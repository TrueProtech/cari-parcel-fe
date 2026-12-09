import { createColumnHelper } from '@tanstack/react-table';
import type { Invoice } from '@/api';
import { Icon } from '@/components/Icon';
import { Pill } from '@/components/ui';
import i18n from '@/i18n';
import type { Lang } from '@/i18n/lang';
import { day, money, periodLabel, STATUS_TONE } from './format';

const col = createColumnHelper<Invoice>();

/** Invoice table columns (design `table.rt.stk`); `withLocation` adds the Location column (Super Admin). */
export function invoiceColumns(onView: (i: Invoice) => void, withLocation = false, lng: Lang = 'en') {
  const t = i18n.getFixedT(lng);
  return [
    col.accessor('id', { header: t('invoice.no'), enableSorting: false, meta: { pri: true }, cell: (c) => <b className="num nowrap">{c.getValue()}</b> }),
    ...(withLocation
      ? [
          col.accessor('locationName', {
            header: t('invoice.location'),
            enableSorting: false,
            cell: (c) => (
              <span className="nowrap">
                <span className="nm-f">{c.getValue()}</span>
                <span className="nm-s">{c.getValue().replace('Kolej Matrikulasi', 'KM')}</span>
              </span>
            ),
          }),
        ]
      : []),
    col.display({
      id: 'period',
      header: t('invoice.period'),
      cell: ({ row }) => <span className="nowrap" style={withLocation ? { color: 'var(--muted)' } : undefined}>{periodLabel(row.original.periodStart, row.original.periodEnd, lng)}</span>,
    }),
    col.accessor('parcels', { header: t('invoice.parcels'), enableSorting: false, meta: { align: 'right', lo: withLocation } }),
    col.accessor('amount', { header: t('invoice.amount'), enableSorting: false, meta: { align: 'right' }, cell: (c) => <b>{money(c.getValue())}</b> }),
    col.accessor('issuedAt', { header: t('invoice.issued'), enableSorting: false, meta: { lo: true }, cell: (c) => <span className="nowrap" style={{ color: 'var(--muted)' }}>{day(c.getValue(), lng)}</span> }),
    col.accessor('dueAt', { header: t('invoice.due'), enableSorting: false, cell: (c) => <span className="nowrap" style={{ color: 'var(--muted)' }}>{day(c.getValue(), lng)}</span> }),
    col.accessor('status', { header: t('invoice.status'), enableSorting: false, cell: (c) => <Pill tone={STATUS_TONE[c.getValue()]}>{t(`status.billing.${c.getValue()}`, { defaultValue: c.getValue() })}</Pill> }),
    col.display({
      id: 'action',
      header: () => <span style={{ display: 'block', textAlign: 'center' }}>{t('invoice.action')}</span>,
      meta: { act: true, label: t('invoice.action') },
      cell: ({ row }) => (
        <div style={{ textAlign: 'center' }}>
          <button type="button" className="vbtn" onClick={() => onView(row.original)} aria-label={t('invoice.viewAria', { id: row.original.id })}>
            <Icon name="eye" size={14} strokeWidth={2} />{t('invoice.view')}
          </button>
        </div>
      ),
    }),
  ];
}

export const invoiceRowClass = (i: Invoice) => (i.status === 'Overdue' ? 'overdue' : undefined);
