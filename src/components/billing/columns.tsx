import { createColumnHelper } from '@tanstack/react-table';
import type { Invoice } from '@/api';
import { Icon } from '@/components/Icon';
import { Pill } from '@/components/ui';
import { day, money, periodLabel, STATUS_TONE } from './format';

const col = createColumnHelper<Invoice>();

/** Invoice table columns (design `table.rt.stk`); `withLocation` adds the Location column (Super Admin). */
export function invoiceColumns(onView: (i: Invoice) => void, withLocation = false) {
  return [
    col.accessor('id', { header: 'Invoice No.', enableSorting: false, meta: { pri: true }, cell: (c) => <b className="num nowrap">{c.getValue()}</b> }),
    ...(withLocation
      ? [
          col.accessor('locationName', {
            header: 'Location',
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
      header: 'Billing Period',
      cell: ({ row }) => <span className="nowrap" style={withLocation ? { color: 'var(--muted)' } : undefined}>{periodLabel(row.original.periodStart, row.original.periodEnd)}</span>,
    }),
    col.accessor('parcels', { header: 'Parcels', enableSorting: false, meta: { align: 'right', lo: withLocation } }),
    col.accessor('amount', { header: 'Amount (RM)', enableSorting: false, meta: { align: 'right' }, cell: (c) => <b>{money(c.getValue())}</b> }),
    col.accessor('issuedAt', { header: 'Issued', enableSorting: false, meta: { lo: true }, cell: (c) => <span className="nowrap" style={{ color: 'var(--muted)' }}>{day(c.getValue())}</span> }),
    col.accessor('dueAt', { header: 'Due', enableSorting: false, cell: (c) => <span className="nowrap" style={{ color: 'var(--muted)' }}>{day(c.getValue())}</span> }),
    col.accessor('status', { header: 'Status', enableSorting: false, cell: (c) => <Pill tone={STATUS_TONE[c.getValue()]}>{c.getValue()}</Pill> }),
    col.display({
      id: 'action',
      header: () => <span style={{ display: 'block', textAlign: 'center' }}>Action</span>,
      meta: { act: true, label: 'Action' },
      cell: ({ row }) => (
        <div style={{ textAlign: 'center' }}>
          <button type="button" className="vbtn" onClick={() => onView(row.original)} aria-label={`View invoice ${row.original.id}`}>
            <Icon name="eye" size={14} strokeWidth={2} />View
          </button>
        </div>
      ),
    }),
  ];
}

export const invoiceRowClass = (i: Invoice) => (i.status === 'Overdue' ? 'overdue' : undefined);
