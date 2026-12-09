import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import { api, ApiError, type FieldErrors } from '@/api';
import { Card, ConfirmDialog, DataTable, Field, FieldError, Select, useToast } from '@/components/ui';
import { testApi, type TestLocation } from './api';

const col = createColumnHelper<TestLocation>();
const EMPTY = { count: '10', days_ago: '0', collected_after_days: '', charges: false };
type Form = typeof EMPTY;
const num = (v: string) => (v.trim() === '' ? undefined : Number(v));

export function ParcelsTab() {
  const toast = useToast();
  const qc = useQueryClient();
  const [locationId, setLocationId] = useState<number | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [type, setType] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const locations = useQuery({ queryKey: ['test', 'locations'], queryFn: testApi.locations });
  const categories = useQuery({ queryKey: ['test', 'categories', locationId], queryFn: () => api.categories(locationId!), enabled: !!locationId });
  const location = locations.data?.find((l) => l.id === locationId) ?? null;
  const types = (categories.data ?? []).map((c) => ({ value: c.type, label: c.type }));
  const parcelType = type || types[0]?.value || '';

  const refresh = () => qc.invalidateQueries();
  const fail = (err: unknown) => toast.error(undefined, err instanceof ApiError ? err.message : undefined);

  const create = useMutation({
    mutationFn: testApi.createParcels,
    onMutate: () => setErrors({}),
    onSuccess: (r) => toast.success(`Created ${r.count} test parcels`),
    onError: (err) => (err instanceof ApiError && err.status === 422 ? setErrors(err.fieldErrors) : fail(err)),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: testApi.deleteParcels,
    onSuccess: (r) => {
      const counts = Object.entries(r ?? {}).filter(([, v]) => typeof v === 'number').map(([k, v]) => `${k}: ${v}`).join(', ');
      toast.success('Test parcels deleted', (r?.message as string | undefined) ?? counts);
      setConfirmDelete(false);
    },
    onError: fail,
    onSettled: refresh,
  });

  const submit = (preset?: Partial<Form>) => {
    if (!locationId) return setErrors({ location_id: 'Pick a location first.' });
    const f = preset ? { ...EMPTY, ...preset } : form;
    if (preset) setForm(f);
    create.mutate({
      location_id: locationId,
      count: Number(f.count),
      parcel_type: parcelType,
      days_ago: Number(f.days_ago),
      collected_after_days: num(f.collected_after_days),
      charges: f.charges,
    });
  };

  const fillStorage = () => {
    if (!location) return setErrors({ location_id: 'Pick a location first.' });
    const free = location.capacity - location.in_storage;
    if (free <= 0) return toast.error('Storage is already full');
    submit({ count: String(free) });
  };

  const columns = useMemo(
    () => [
      col.accessor('name', { header: 'Location', meta: { pri: true }, cell: ({ row }) => <b>{row.original.name}</b> }),
      col.accessor('code', { header: 'Code' }),
      col.display({ id: 'storage', header: 'In storage', meta: { align: 'right' }, cell: ({ row }) => `${row.original.in_storage} / ${row.original.capacity}` }),
      col.accessor('overdue', { header: 'Overdue', meta: { align: 'right' } }),
      col.display({
        id: 'pick',
        header: '',
        meta: { act: true },
        cell: ({ row }) => (
          <button type="button" className="vbtn" aria-pressed={row.original.id === locationId} onClick={() => { setLocationId(row.original.id); setType(''); setErrors({}); }}>
            {row.original.id === locationId ? 'Selected' : 'Select'}
          </button>
        ),
      }),
    ],
    [locationId],
  );

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  const busy = create.isPending;

  return (
    <>
      <Card ruled title="1. Location">
        <DataTable responsive columns={columns} data={locations.data ?? []} loading={locations.isPending} minWidth={640} emptyMessage="No locations" />
      </Card>

      <Card ruled title={`2. Create test parcels${location ? ` at ${location.name}` : ''}`}>
        <form className="modal-stack card-body" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
          {errors.location_id && <FieldError>{errors.location_id}</FieldError>}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <Field label="Count (1-200)" type="number" min={1} max={200} value={form.count} onChange={set('count')} error={errors.count} />
            <Field
              label="Parcel type"
              error={errors.parcel_type}
              control={<Select aria-label="Parcel type" value={parcelType} onChange={setType} options={types} placeholder={locationId ? 'No categories' : 'Pick a location'} style={{ minWidth: 160 }} />}
            />
            <Field label="Days ago (0-400)" type="number" min={0} max={400} value={form.days_ago} onChange={set('days_ago')} error={errors.days_ago} />
            <Field label="Collected after days (optional)" type="number" min={0} value={form.collected_after_days} onChange={set('collected_after_days')} error={errors.collected_after_days} />
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', height: 36 }}>
              <input type="checkbox" checked={form.charges} onChange={(e) => setForm({ ...form, charges: e.target.checked })} /> Charges
            </label>
            <button type="submit" className="btn btn-primary" disabled={busy}>Create</button>
          </div>
          {errors.charges && <FieldError>{errors.charges}</FieldError>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn" disabled={busy} onClick={() => submit({ count: '5', days_ago: '10' })}>Overdue in storage</button>
            <button type="button" className="btn" disabled={busy} onClick={() => submit({ count: '5', days_ago: '10', collected_after_days: '8' })}>Collected with late fee</button>
            <button type="button" className="btn" disabled={busy} onClick={fillStorage}>Fill storage</button>
            <button type="button" className="btn" disabled={busy} onClick={() => submit({ count: '30', charges: true })}>This month&apos;s fees</button>
          </div>
        </form>
      </Card>

      <Card ruled title="3. Clean up">
        <div className="card-body">
        <button type="button" className="btn" style={{ color: 'var(--red)' }} disabled={!location} onClick={() => setConfirmDelete(true)}>
          Delete test parcels{location ? ` at ${location.name}` : ''}
        </button>
        </div>
      </Card>

      <ConfirmDialog
        open={confirmDelete}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => locationId && remove.mutate(locationId)}
        busy={remove.isPending}
        message={<>Delete every test parcel at <strong>{location?.name}</strong>?</>}
      />
    </>
  );
}
