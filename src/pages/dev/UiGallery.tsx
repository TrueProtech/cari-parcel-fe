import { useRef, useState } from 'react';
import { createColumnHelper } from '@tanstack/react-table';
import { subDays } from 'date-fns';
import { FilterBox, PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import {
  Card, ConfirmDialog, DataTable, DateField, Field, Modal, Money, PageSizeSelect, Select, StatusPill, Pill,
  Tooltip, focusFirstInvalid, useToast, type DateRange,
} from '@/components/ui';

/** Dev-only page that renders every shared component (not linked from the nav). */
interface Row { id: number; tracking: string; amount: number; status: string; overdue: boolean }
const col = createColumnHelper<Row>();
const columns = [
  col.accessor('id', { header: 'ID', cell: (c) => <span style={{ color: 'var(--muted)' }}>{c.getValue()}</span> }),
  col.accessor('tracking', { header: 'Tracking Number', cell: (c) => <a className="track" href="#">{c.getValue()}</a> }),
  col.accessor('amount', { header: 'Amount', meta: { align: 'right' }, cell: (c) => c.getValue().toFixed(2) }),
  col.accessor('status', { header: 'Status', cell: (c) => <StatusPill status={c.getValue()} /> }),
];
const rows: Row[] = Array.from({ length: 63 }, (_, i) => ({
  id: 461132 - i,
  tracking: `EN${661565452 + i * 7}MY`,
  amount: (i % 4) * 1.5,
  status: i % 3 ? 'Collection' : 'Completed',
  overdue: i % 5 === 0,
}));

export default function UiGallery() {
  const toast = useToast();
  const [range, setRange] = useState<DateRange>({ start: subDays(new Date(), 30), end: new Date() });
  const [day, setDay] = useState(new Date());
  const [status, setStatus] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLDivElement>(null);

  const fakeSubmit = () => {
    // Simulates a Laravel 422 response rendered inline.
    setErrors({ email: 'The email field must be a valid email address.', username: 'The username field is required.' });
    focusFirstInvalid(formRef.current);
  };

  return (
    <>
      <PageHeader crumb="Dev / Components" title="UI Gallery">
        <FilterBox label="Filter by Date Added">
          <DateField mode="range" value={range} onChange={setRange} />
          <button type="button" className="btn btn-ghost btn-md">Reset</button>
          <button type="submit" className="btn btn-primary btn-md">Filter</button>
        </FilterBox>
      </PageHeader>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
        <Card title="Buttons" icon="dashboard">
          <div className="card-body" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button className="btn btn-primary">Primary</button>
            <button className="btn">Default</button>
            <button className="btn btn-danger">Danger</button>
            <button className="btn btn-sm"><Icon name="excel" size={14} strokeWidth={1.8} />Excel</button>
            <button className="btn-icon" aria-label="Edit"><Icon name="edit" size={15} strokeWidth={1.8} /></button>
            <button className="btn-icon danger" aria-label="Delete"><Icon name="trash" size={15} strokeWidth={1.8} /></button>
            <button className="link-btn">View all <Icon name="arrowRight" size={14} /></button>
          </div>
        </Card>

        <Card title="Pills & money" icon="parcel">
          <div className="card-body" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <StatusPill status="Collection" />
            <StatusPill status="Completed" />
            <Pill tone="red">21 Days</Pill>
            <Pill tone="accent">Manager</Pill>
            <Pill tone="green" dot>Active</Pill>
            <span style={{ fontSize: 22, fontWeight: 700 }}><Money value={1009.5} /></span>
          </div>
        </Card>

        <Card title="Inputs" icon="config">
          <div className="card-body" style={{ display: 'grid', gap: 12 }}>
            <DateField mode="single" value={day} onChange={setDay} />
            <Select
              aria-label="Status"
              value={status}
              onChange={setStatus}
              options={[{ value: '', label: 'All' }, { value: 'Collection', label: 'Collection' }, { value: 'Completed', label: 'Completed' }]}
            />
            <Tooltip content="Days a parcel can stay before late charges start.">
              <button className="btn btn-sm" type="button"><Icon name="info" size={14} />Tooltip</button>
            </Tooltip>
          </div>
        </Card>

        <Card title="Toasts, modal, confirm" icon="alert">
          <div className="card-body" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button className="btn btn-sm" onClick={() => toast.success('User created', 'The new user can now log in.')}>Success toast</button>
            <button className="btn btn-sm" onClick={() => toast.error()}>Error toast</button>
            <button className="btn btn-sm" onClick={() => { setErrors({}); setModal(true); }}>Modal</button>
            <button className="btn btn-sm" onClick={() => setConfirm(true)}>Confirm</button>
            <button className="btn btn-sm" onClick={() => setLoading((l) => !l)}>Toggle loading</button>
          </div>
        </Card>

        <Card title="Loading card" icon="report" loading={loading}>
          <div className="card-body" style={{ fontSize: 22, fontWeight: 700 }}>48</div>
        </Card>
        <Card title="Empty card" icon="report" empty="No parcels in this date range" />
      </div>

      <Card
        title="Table"
        icon="parcel"
        ruled
        action={
          <label className="search">
            <Icon name="search" size={14} strokeWidth={1.8} />
            <span className="sr-only">Search</span>
            <input type="search" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
        }
      >
        <DataTable
          columns={columns}
          data={rows}
          pageSize={pageSize}
          globalFilter={search}
          minWidth={600}
          loading={loading}
          rowClassName={(r) => (r.overdue ? 'overdue' : undefined)}
          footerLeft={<PageSizeSelect value={pageSize} onChange={setPageSize} options={[5, 10, 15, 20]} />}
        />
      </Card>

      <Modal open={modal} onClose={() => setModal(false)} title="Add New User" submitLabel="Create User" onSubmit={fakeSubmit}>
        <div className="modal-grid" ref={formRef}>
          <Field label="Username" required error={errors.username} onChange={() => setErrors(({ username: _u, ...e }) => e)} />
          <Field label="Full Name" required />
          <Field label="Short Name" />
          <Field label="Email" type="email" required error={errors.email} onChange={() => setErrors(({ email: _e, ...e }) => e)} />
        </div>
      </Modal>

      <ConfirmDialog
        open={confirm}
        onCancel={() => setConfirm(false)}
        onConfirm={() => { setConfirm(false); toast.success('User deleted', 'The user can no longer log in.'); }}
        message={<>You are about to delete user '<strong>test</strong>'. This cannot be undone.</>}
      />
    </>
  );
}
