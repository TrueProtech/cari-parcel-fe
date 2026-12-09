import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import { api, ApiError, type FieldErrors } from '@/api';
import { ConfirmDialog, DataTable, Field, FieldError, Select, useToast } from '@/components/ui';
import { CreatePanel, Section } from './Section';
import { Icon } from '@/components/Icon';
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
          <button type="button" className={`btn btn-sm${row.original.id === locationId ? ' btn-primary' : ''}`} aria-pressed={row.original.id === locationId} onClick={() => { setLocationId(row.original.id); setType(''); setErrors({}); }}>
            {row.original.id === locationId && <Icon name="check" size={14} strokeWidth={2.2} />}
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
      <Section title="Pick a location" desc="Choose where the test parcels go. In storage shows parcels on the shelf against the location's capacity.">
        <DataTable responsive columns={columns} data={locations.data ?? []} loading={locations.isPending} minWidth={640} emptyMessage="No locations" />
      </Section>

      <Section
        title={`Create test parcels${location ? ` at ${location.name}` : ''}`}
        desc="Adds fake parcels to the location. Use a preset for a common case, or set the details yourself."
        locked={location ? undefined : 'Pick a location above to create parcels.'}
      >
        <CreatePanel
          target={location?.name ?? ''}
          busy={busy}
          presets={[
            { title: 'Overdue in storage', desc: '5 parcels that arrived 10 days ago and are still on the shelf.', run: () => submit({ count: '5', days_ago: '10' }) },
            { title: 'Collected with late fee', desc: '5 parcels picked up 8 days after arrival.', run: () => submit({ count: '5', days_ago: '10', collected_after_days: '8' }) },
            { title: 'Fill storage', desc: 'Adds parcels until the location is at capacity.', run: fillStorage },
            { title: "This month's fees", desc: '30 parcels today with billing charges.', run: () => submit({ count: '30', charges: true }) },
          ]}
          custom={
        <form className="tt-panel-body" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
          <div className="tt-form">
            <Field label="How many" hint="1 to 200." type="number" min={1} max={200} value={form.count} onChange={set('count')} error={errors.count} />
            <Field
              label="Parcel type"
              hint="From this location's parcel types."
              error={errors.parcel_type}
              control={<Select aria-label="Parcel type" value={parcelType} onChange={setType} options={types} placeholder={locationId ? 'No parcel types' : 'Pick a location'} />}
            />
            <Field label="Arrived days ago" hint="0 is today, up to 400." type="number" min={0} max={400} value={form.days_ago} onChange={set('days_ago')} error={errors.days_ago} />
            <Field label="Collected after (days)" hint="Empty keeps them on the shelf." type="number" min={0} placeholder="Not collected" value={form.collected_after_days} onChange={set('collected_after_days')} error={errors.collected_after_days} />
          </div>
          <label className="tt-check">
            <input type="checkbox" checked={form.charges} onChange={(e) => setForm({ ...form, charges: e.target.checked })} />
            Add billing charges, so these parcels count toward the location's monthly invoice
          </label>
          {errors.charges && <FieldError>{errors.charges}</FieldError>}
          <button type="submit" className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={busy}>Create parcels</button>
        </form>
          }
        />
      </Section>

      <Section
        title="Clean up"
        desc="Deletes every test parcel at the selected location. Real parcels are not touched."
        locked={location ? undefined : 'Pick a location above to clean up.'}
      >
        <div className="tt-body">
          <div className="tt-row">
            <button type="button" className="btn btn-danger" disabled={!location} onClick={() => setConfirmDelete(true)}>
              <Icon name="trash" size={15} strokeWidth={1.8} />
              Delete test parcels{location ? ` at ${location.name}` : ''}
            </button>
          </div>
        </div>
      </Section>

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
