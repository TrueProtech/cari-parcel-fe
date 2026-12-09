import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import { format, startOfMonth, subMonths } from 'date-fns';
import { api, ApiError, type BillingAccount, type FieldErrors, type InvoiceStatus } from '@/api';
import { Card, ConfirmDialog, DataTable, Field, FieldError, Modal, Pill, PeriodField, useToast } from '@/components/ui';
import { AccountStatusPill } from '@/components/billing/AccountStatusPill';
import { day, money, STATUS_TONE } from '@/components/billing/format';
import '@/components/billing/billing.css';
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
          <button type="button" className="vbtn" aria-pressed={row.original.id === accountId} onClick={() => { setAccountId(row.original.id); setGrace(null); setErrors({}); }}>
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
            <div className="nowrap" style={{ display: 'flex', gap: 6 }}>
              {i.status === 'Unpaid' && <button type="button" className="vbtn" disabled={pay.isPending} onClick={() => pay.mutate(i.invoice_no)}>Mark paid</button>}
              {i.status === 'Paid' && <button type="button" className="vbtn" disabled={unpay.isPending} onClick={() => unpay.mutate(i.invoice_no)}>Make unpaid</button>}
              <button type="button" className="vbtn" style={{ color: 'var(--red)' }} onClick={() => setToDelete(i)}>Delete</button>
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
      <Card ruled title="1. Account">
        <DataTable responsive columns={accountCols} data={accounts.data ?? []} loading={accounts.isPending} minWidth={760} emptyMessage="No accounts" />
      </Card>

      <Card ruled title={`2. Create test invoice${account ? ` for ${account.fullName}` : ''}`}>
        <form
          className="modal-stack card-body"
          onSubmit={(e) => { e.preventDefault(); submit(); }}
          noValidate
        >
          {errors.account_id && <FieldError>{errors.account_id}</FieldError>}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <Field
              label="Period (default last month)"
              error={errors.period}
              control={
                <div style={{ display: 'flex', gap: 6 }}>
                  <PeriodField mode="month" value={period ?? lastMonth()} onChange={setPeriod} />
                  {period && <button type="button" className="btn" onClick={() => setPeriod(null)}>Default</button>}
                </div>
              }
            />
            <Field label="Parcels (default 30)" type="number" min={0} inputMode="numeric" value={parcels} onChange={(e) => setParcels(e.target.value)} error={errors.parcels} />
            <button type="submit" className="btn btn-primary" disabled={busy}>Create</button>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn" disabled={busy} onClick={() => submit({})}>Unpaid (not due)</button>
            <button type="button" className="btn" disabled={busy} onClick={() => submit({ period: '2025-01' })}>Overdue (suspends)</button>
            <button type="button" className="btn" disabled={busy} onClick={() => submit({ period: '2025-02', parcels: 3 })}>Carried forward (&lt;RM5)</button>
          </div>
        </form>
      </Card>

      <Card ruled title="3. Test invoices">
        <DataTable responsive columns={invoiceCols} data={invoices.data ?? []} loading={invoices.isPending} minWidth={900} emptyMessage="No test invoices" />
      </Card>

      <Card ruled title={`4. Account controls${account ? ` for ${account.fullName}` : ''}`}>
        {!account ? (
          <p className="card-body" style={{ color: 'var(--muted)' }}>Select an account above.</p>
        ) : (
          <div className="card-body" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <button type="button" className="btn" style={{ color: 'var(--red)' }} onClick={() => setSuspendOpen(true)} disabled={account.suspendedManually}>Suspend</button>
            <button type="button" className="btn" onClick={() => unsuspend.mutate(account.id)} disabled={!account.suspendedManually || unsuspend.isPending}>Unsuspend</button>
            <form
              style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}
              onSubmit={(e) => { e.preventDefault(); if (graceOk) saveGrace.mutate({ id: account.id, days: graceDays }); }}
              noValidate
            >
              <Field label="Grace days (0-365)" inputMode="numeric" value={graceValue} onChange={(e) => setGrace(e.target.value)} error={grace !== null && !graceOk ? 'Enter 0 to 365.' : undefined} />
              <button type="submit" className="btn" disabled={grace === null || !graceOk || saveGrace.isPending}>Save</button>
            </form>
          </div>
        )}
      </Card>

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
