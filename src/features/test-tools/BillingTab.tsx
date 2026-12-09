import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import { format, startOfMonth, subMonths } from 'date-fns';
import { api, ApiError, type BillingAccount, type FieldErrors, type InvoiceStatus } from '@/api';
import { ConfirmDialog, DataTable, Field, Modal, Pill, PeriodField, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { AccountStatusPill } from '@/components/billing/AccountStatusPill';
import { day, money, STATUS_TONE } from '@/components/billing/format';
import '@/components/billing/billing.css';
import { CreatePanel, Panel, Section } from './Section';
import { testApi, type CreateTestInvoice, type TestInvoice } from './api';

const acol = createColumnHelper<BillingAccount>();
const icol = createColumnHelper<TestInvoice>();
const lastMonth = () => subMonths(startOfMonth(new Date()), 1);
const shownStatus = (i: TestInvoice) => (i.status === 'Unpaid' && i.overdue ? 'Overdue' : i.status);

export function BillingTab() {
  const toast = useToast();
  const qc = useQueryClient();
  const [accountId, setAccountId] = useState<number | null>(null);
  const [period, setPeriod] = useState<Date | null>(null);
  const [parcels, setParcels] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [toDelete, setToDelete] = useState<TestInvoice | null>(null);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [grace, setGrace] = useState<string | null>(null);

  const accounts = useQuery({ queryKey: ['billing', 'test', 'accounts'], queryFn: () => api.saAccounts() });
  const invoices = useQuery({ queryKey: ['billing', 'test', 'invoices'], queryFn: testApi.invoices });
  const account = accounts.data?.find((a) => a.id === accountId) ?? null;

  const refresh = () => qc.invalidateQueries();
  const fail = (err: unknown) => toast.error(undefined, err instanceof ApiError ? err.message : undefined);
  const action = <A,>(fn: (a: A) => Promise<unknown>, done: string) =>
    ({ mutationFn: fn, onSuccess: () => toast.success(done), onError: fail, onSettled: refresh });

  const create = useMutation({
    mutationFn: (body: CreateTestInvoice) => testApi.createInvoice(body),
    onMutate: () => setErrors({}),
    onSuccess: () => toast.success('Test invoice created'),
    onError: (err) => (err instanceof ApiError && err.status === 422 ? setErrors(err.fieldErrors) : fail(err)),
    onSettled: refresh,
  });
  const pay = useMutation(action(testApi.pay, 'Invoice marked paid'));
  const unpay = useMutation(action(testApi.unpay, 'Invoice made unpaid'));
  const remove = useMutation({ ...action(testApi.deleteInvoice, 'Test invoice deleted'), onSuccess: () => { toast.success('Test invoice deleted'); setToDelete(null); } });
  const suspend = useMutation({
    ...action((id: number) => api.saSuspend(id, reason.trim()), 'Account suspended'),
    onSuccess: () => { toast.success('Account suspended'); setSuspendOpen(false); setReason(''); },
  });
  const unsuspend = useMutation(action((id: number) => api.saUnsuspend(id), 'Account unsuspended'));
  const saveGrace = useMutation({
    ...action((v: { id: number; days: number }) => api.saSetGraceDays(v.id, v.days), 'Grace days saved'),
    onSuccess: () => { toast.success('Grace days saved'); setGrace(null); },
  });

  const submit = (preset?: Omit<CreateTestInvoice, 'account_id'>) => {
    if (!accountId) return setErrors({ account_id: 'Pick an account first.' });
    create.mutate(
      preset
        ? { account_id: accountId, ...preset }
        : { account_id: accountId, period: period ? format(period, 'yyyy-MM') : undefined, parcels: parcels.trim() ? Number(parcels) : undefined },
    );
  };

  const accountCols = useMemo(
    () => [
      acol.accessor('fullName', {
        header: 'Account',
        meta: { pri: true },
        cell: ({ row }) => <span className="nowrap"><b>{row.original.fullName}</b> <span style={{ color: 'var(--muted)' }}>({row.original.username})</span></span>,
      }),
      acol.display({ id: 'locations', header: 'Locations', cell: ({ row }) => row.original.locations.map((l) => l.name).join(', ') || '—' }),
      acol.display({ id: 'status', header: 'Status', cell: ({ row }) => <AccountStatusPill a={row.original} /> }),
      acol.accessor('outstanding', { header: 'Outstanding (RM)', meta: { align: 'right' }, cell: (c) => money(c.getValue()) }),
      acol.accessor('overdue', { header: 'Overdue (RM)', meta: { align: 'right' }, cell: (c) => money(c.getValue()) }),
      acol.display({
        id: 'pick',
        header: '',
        meta: { act: true },
        cell: ({ row }) => (
          <button type="button" className={`btn btn-sm${row.original.id === accountId ? ' btn-primary' : ''}`} aria-pressed={row.original.id === accountId} onClick={() => { setAccountId(row.original.id); setGrace(null); setErrors({}); }}>
            {row.original.id === accountId && <Icon name="check" size={14} strokeWidth={2.2} />}
            {row.original.id === accountId ? 'Selected' : 'Select'}
          </button>
        ),
      }),
    ],
    [accountId],
  );

  const invoiceCols = useMemo(
    () => [
      icol.accessor('invoice_no', { header: 'Invoice', meta: { pri: true } }),
      icol.display({ id: 'account', header: 'Account', cell: ({ row }) => `${row.original.account.full_name ?? ''} (${row.original.account.username})` }),
      icol.accessor('period', { header: 'Period' }),
      icol.accessor('amount', { header: 'Amount (RM)', meta: { align: 'right' }, cell: (c) => money(Number(c.getValue())) }),
      icol.display({ id: 'status', header: 'Status', cell: ({ row }) => { const s = shownStatus(row.original); return <Pill tone={STATUS_TONE[s as InvoiceStatus] ?? 'accent'}>{s}</Pill>; } }),
      icol.accessor('due_date', { header: 'Due', cell: (c) => day(c.getValue() ?? '') }),
      icol.accessor('days_overdue', { header: 'Days overdue', meta: { align: 'right' }, cell: (c) => c.getValue() || '—' }),
      icol.display({
        id: 'actions',
        header: '',
        meta: { act: true },
        cell: ({ row }) => {
          const i = row.original;
          return (
            <div className="row-actions">
              {i.status === 'Unpaid' && <button type="button" className="btn btn-sm" disabled={pay.isPending} onClick={() => pay.mutate(i.invoice_no)}>Mark paid</button>}
              {i.status === 'Paid' && <button type="button" className="btn btn-sm" disabled={unpay.isPending} onClick={() => unpay.mutate(i.invoice_no)}>Make unpaid</button>}
              <button type="button" className="btn-icon danger" aria-label={`Delete ${i.invoice_no}`} title="Delete" onClick={() => setToDelete(i)}>
                <Icon name="trash" size={15} strokeWidth={1.8} />
              </button>
            </div>
          );
        },
      }),
    ],
    [pay, unpay],
  );

  const graceValue = grace ?? String(account?.paymentGraceDays ?? '');
  const graceDays = Number(graceValue);
  const graceOk = /^\d+$/.test(graceValue.trim()) && graceDays <= 365;
  const busy = create.isPending;

  return (
    <>
      <Section title="Pick an account" desc="Choose the billing account to test. Creating an invoice and the account controls both act on this account.">
        <DataTable responsive columns={accountCols} data={accounts.data ?? []} loading={accounts.isPending} minWidth={760} emptyMessage="No accounts" />
      </Section>

      <Section
        title={`Create a test invoice${account ? ` for ${account.fullName}` : ''}`}
        desc="Adds a fake monthly invoice to the account. Use a preset for a common case, or set the period and parcel count yourself."
        locked={account ? undefined : 'Pick an account above to create invoices.'}
      >
        <CreatePanel
          target={account?.fullName ?? ''}
          busy={busy}
          presets={[
            { title: 'Unpaid, not due', desc: 'Last month, 30 parcels. Waits for payment.', run: () => submit({}) },
            { title: 'Overdue', desc: 'January 2025. Already past due, so the account gets suspended.', run: () => submit({ period: '2025-01' }) },
            { title: 'Carried forward', desc: '3 parcels, under RM5. Rolls into the next invoice.', run: () => submit({ period: '2025-02', parcels: 3 }) },
          ]}
          custom={
        <form className="tt-panel-body" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
          <div className="tt-form">
            <Field
              label="Period"
              hint="Defaults to last month."
              error={errors.period}
              control={
                <div className="tt-row" style={{ flexWrap: 'nowrap' }}>
                  <PeriodField mode="month" value={period ?? lastMonth()} onChange={setPeriod} />
                  {period && <button type="button" className="btn btn-sm" onClick={() => setPeriod(null)}>Reset</button>}
                </div>
              }
            />
            <Field label="Parcels" hint="Billed per parcel. Defaults to 30." type="number" min={0} inputMode="numeric" placeholder="30" value={parcels} onChange={(e) => setParcels(e.target.value)} error={errors.parcels} />
          </div>
          <button type="submit" className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={busy}>Create invoice</button>
        </form>
          }
        />
      </Section>

      <Section title="Test invoices" desc="Test invoices for every account. Mark one paid or unpaid to test payment states, or delete it when done.">
        <DataTable responsive columns={invoiceCols} data={invoices.data ?? []} loading={invoices.isPending} minWidth={900} emptyMessage="No test invoices" />
      </Section>

      <Section
        title={`Account controls${account ? ` for ${account.fullName}` : ''}`}
        desc="Suspend the account by hand, or change how many days it has to pay before an unpaid invoice counts as overdue."
        locked={account ? undefined : 'Pick an account above to use these controls.'}
      >
        <div className="tt-split">
          <Panel title="Suspension">
            <div className="tt-panel-body">
              <div className="tt-row">
                <button type="button" className="btn btn-danger" onClick={() => setSuspendOpen(true)} disabled={!account || account.suspendedManually}>Suspend</button>
                <button type="button" className="btn" onClick={() => account && unsuspend.mutate(account.id)} disabled={!account?.suspendedManually || unsuspend.isPending}>Unsuspend</button>
              </div>
            </div>
          </Panel>
          <Panel title="Grace days">
            <form
              className="tt-panel-body"
              onSubmit={(e) => { e.preventDefault(); if (account && graceOk) saveGrace.mutate({ id: account.id, days: graceDays }); }}
              noValidate
            >
              <Field
                label="Days to pay"
                hint="0 to 365."
                inputMode="numeric"
                value={graceValue}
                onChange={(e) => setGrace(e.target.value)}
                error={grace !== null && !graceOk ? 'Enter 0 to 365.' : undefined}
              />
              <button type="submit" className="btn" style={{ alignSelf: 'flex-start' }} disabled={grace === null || !graceOk || saveGrace.isPending}>Save</button>
            </form>
          </Panel>
        </div>
      </Section>

      <ConfirmDialog
        open={!!toDelete}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && remove.mutate(toDelete.invoice_no)}
        busy={remove.isPending}
        message={<>Delete test invoice <strong>{toDelete?.invoice_no}</strong>?</>}
      />
      <Modal open={suspendOpen} onClose={() => setSuspendOpen(false)} title={`Suspend ${account?.fullName ?? ''}`} submitLabel="Suspend" onSubmit={() => account && suspend.mutate(account.id)} submitting={suspend.isPending}>
        <Field label="Reason" maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Modal>
    </>
  );
}
