import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Category, type CategoryInput } from '@/api';
import { Icon } from '@/components/Icon';
import { ConfirmDialog, Field, Modal, useToast } from '@/components/ui';
import { useServerForm } from '@/hooks/useServerForm';
import { copyRows, exportExcel, type ExportSpec } from '@/lib/exportTable';
import './config.css';

const money = (n: number) => n.toFixed(2);

interface Props {
  locationId?: number;
  /** Extra content at the bottom of the category modal (Super Admin "Apply to all", §15.5). */
  modalExtra?: (category: CategoryInput) => ReactNode;
  /** Runs after a successful save (Super Admin uses it to copy price/late charge to other sites). */
  afterSave?: (input: CategoryInput) => Promise<void>;
  /** Hide Search / Copy / Excel (Super Admin location page shows the cards only). */
  compact?: boolean;
  /** Called whenever the category modal opens (lets the parent reset modal-extra state). */
  onModalOpen?: () => void;
}

/** "Parcel Types & Pricing" as cards + dashed "Add New Category" card (§6 Configuration). */
export function CategoryGrid({ locationId, modalExtra, afterSave, compact, onModalOpen }: Props) {
  const toast = useToast();
  const qc = useQueryClient();
  const key = ['categories', locationId ?? 'own'];
  const list = useQuery({ queryKey: key, queryFn: () => api.categories(locationId) });
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);

  const q = search.trim().toLowerCase();
  const rows = (list.data ?? []).filter((c) => !q || [c.type, c.prefix, money(c.price), money(c.lateCharge), String(c.maxBox), String(c.maxItems)].some((v) => v.toLowerCase().includes(q)));

  const del = useMutation({
    mutationFn: (id: number) => api.deleteCategory(id, locationId),
    onSuccess: () => {
      toast.success('Category deleted', 'The parcel type has been removed.');
      qc.invalidateQueries({ queryKey: key });
    },
    onError: () => toast.error(),
    onSettled: () => setDeleting(null),
  });

  const spec = (): ExportSpec<Category> => ({
    title: 'Parcel Types & Pricing',
    filename: 'parcel-types',
    rows,
    columns: [
      { header: 'Type', value: (c) => c.type },
      { header: 'Prefix', value: (c) => c.prefix },
      { header: 'Price (RM)', value: (c) => money(c.price) },
      { header: 'Late Charge (RM)', value: (c) => money(c.lateCharge) },
      { header: 'Max Box', value: (c) => c.maxBox },
      { header: 'Max Items', value: (c) => c.maxItems },
    ],
  });
  const copy = async () => {
    try {
      const n = await copyRows(spec());
      toast.success('Copied to clipboard', `${n} parcel type row${n === 1 ? '' : 's'} copied. Paste them into a spreadsheet or document.`);
    } catch {
      toast.error("Couldn't copy", 'Your browser blocked clipboard access.');
    }
  };

  return (
    <>
      {/* Compact (SA Location details): cards only, no header row (design). */}
      {!compact && (
        <div className="pt-head">
          <h2 className="card-title">
            <Icon name="parcel" size={14} strokeWidth={1.8} />
            Parcel Types &amp; Pricing
          </h2>
          <label className="search" style={{ background: 'var(--card)' }}>
            <Icon name="search" size={14} strokeWidth={1.8} />
            <span className="sr-only">Search</span>
            <input type="search" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: 150 }} />
          </label>
          <button type="button" className="btn btn-sm" onClick={copy}><Icon name="copy" size={14} strokeWidth={1.8} />Copy</button>
          <button type="button" className="btn btn-sm" onClick={() => exportExcel(spec()).catch(() => toast.error())}>
            <span style={{ color: '#138A4E', display: 'inline-flex' }}><Icon name="excel" size={14} strokeWidth={1.8} /></span>Excel
          </button>
        </div>
      )}

      <section aria-label="Parcel types" className="pt-grid" aria-busy={list.isPending || undefined}>
        {list.isPending
          ? [0, 1, 2].map((i) => <div key={i} className="card pt-card shimmer" style={{ minHeight: 156 }} />)
          : rows.map((c) => (
              <div key={c.id} className="card pt-card">
                <div className="pt-title">
                  {/* Taped parcel (design), not the plain parcel icon. */}
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M21 8l-9-5-9 5 9 5 9-5z" /><path d="M3 8v8l9 5 9-5V8" /><path d="M12 13v8" /><path d="M7.5 5.5l9 5" /></svg>
                  <h3>{c.type}</h3>
                  <button type="button" className="btn-icon" aria-label={`Edit ${c.type}`} title="Edit" onClick={() => { onModalOpen?.(); setEditing(c); }}>
                    <Icon name="edit" size={15} strokeWidth={1.8} />
                  </button>
                  <button type="button" className="btn-icon danger" aria-label={`Delete ${c.type}`} title="Delete" onClick={() => setDeleting(c)}>
                    <Icon name="trash" size={15} strokeWidth={1.8} />
                  </button>
                </div>
                <div>
                  <span className="pt-price num">RM {money(c.price)}</span>
                  <span className="pt-unit"> price</span>
                </div>
                <div className="pt-stats">
                  <div><span>Prefix</span><b>{c.prefix}</b></div>
                  <div><span>Late Charge</span><b className="num">RM {money(c.lateCharge)}</b></div>
                  <div><span>Max Box</span><b className="num">{c.maxBox}</b></div>
                  <div><span>Max Items</span><b className="num">{c.maxItems}</b></div>
                </div>
              </div>
            ))}
        {!list.isPending && (
          <button type="button" className="add-card" onClick={() => { onModalOpen?.(); setEditing('new'); }}>
            <Icon name="plus" size={20} strokeWidth={2} />
            Add New Category
          </button>
        )}
      </section>

      <CategoryModal
        category={editing}
        locationId={locationId}
        extra={modalExtra}
        onClose={() => setEditing(null)}
        onSaved={async (input) => {
          setEditing(null);
          if (afterSave) await afterSave(input);
          else toast.success('Category saved', 'Parcel type and pricing have been updated.');
          qc.invalidateQueries({ queryKey: ['categories'] });
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        busy={del.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting.id)}
        message={<>You are about to delete category '<strong>{deleting?.type}</strong>'. This might affect existing parcels assigned to this type!</>}
      />
    </>
  );
}

const toInput = (c?: Category): CategoryInput => ({
  id: c?.id,
  type: c?.type ?? '',
  prefix: c?.prefix ?? '',
  max_box: c ? String(c.maxBox) : '',
  max_items: c ? String(c.maxItems) : '',
  price: c ? money(c.price) : '',
  late_charge: c ? money(c.lateCharge) : '',
});

function CategoryModal({ category, locationId, extra, onClose, onSaved }: {
  category: Category | 'new' | null;
  locationId?: number;
  extra?: (c: CategoryInput) => ReactNode;
  onClose: () => void;
  onSaved: (input: CategoryInput) => void;
}) {
  const form = useServerForm(toInput());
  const [seeded, setSeeded] = useState<Category | 'new' | null>(null);
  if (category !== seeded) {
    setSeeded(category);
    if (category) form.reset(toInput(category === 'new' ? undefined : category));
  }
  const { values: v, set, errors: e } = form;
  const isEdit = category !== null && category !== 'new';

  const save = async () => {
    if (await form.submit((x) => api.saveCategory(x, locationId))) onSaved(v);
  };

  return (
    <Modal open={!!category} onClose={onClose} title={isEdit ? `Edit Category: ${category.type}` : 'Add New Category'} submitLabel="Save changes" onSubmit={save} submitting={form.busy}>
      <div className="modal-grid" ref={form.ref}>
        <Field label="Type" required placeholder="SMALL" value={v.type} onChange={(x) => set('type', x.target.value)} error={e.type} />
        <Field label="Prefix" required placeholder="V" value={v.prefix} onChange={(x) => set('prefix', x.target.value)} error={e.prefix} />
        <Field label="Max Box" required type="number" value={v.max_box} onChange={(x) => set('max_box', x.target.value)} error={e.max_box} />
        <Field label="Max Items" required type="number" value={v.max_items} onChange={(x) => set('max_items', x.target.value)} error={e.max_items} />
        <Field label="Price (RM)" required type="number" step="0.01" value={v.price} onChange={(x) => set('price', x.target.value)} error={e.price} />
        <Field label="Late Charge (RM)" required type="number" step="0.01" value={v.late_charge} onChange={(x) => set('late_charge', x.target.value)} error={e.late_charge} />
        {extra && <div className="span-2">{extra(v)}</div>}
      </div>
    </Modal>
  );
}
