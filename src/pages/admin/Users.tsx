import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trans, useTranslation } from 'react-i18next';
import { createColumnHelper } from '@tanstack/react-table';
import { api, ApiError, type User, type UserInput, type UserLevel } from '@/api';
import { PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import { Card, ConfirmDialog, DataTable, Field, Modal, Pill, Select, useToast, ExportActions } from '@/components/ui';
import { confirmMatch, useServerForm } from '@/hooks/useServerForm';
import { useServerList } from '@/hooks/useServerList';
import { useAuth } from '@/app/authContext';
import { copyRows, exportExcel, type ExportSpec } from '@/lib/exportTable';

// Admins are created by CariParcel; an admin row keeps its level.
const LEVELS: UserLevel[] = ['staff', 'manager'];
// Only the admin may edit their own row; nobody here can deactivate it.
const adminRow = (u: User) => u.level === 'admin';

type Row = User & { n: number };
const col = createColumnHelper<Row>();

export default function Users() {
  const { t } = useTranslation(['users', 'common']);
  const qc = useQueryClient();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [resetting, setResetting] = useState<User | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);
  const isAdmin = useAuth().user?.level === 'admin';

  const { table, search, setSearch, allRows } = useServerList(['users'], api.users);
  const first = table.pagination.pageIndex * table.pagination.pageSize;
  const rows: Row[] = useMemo(() => table.data.map((u, i) => ({ ...u, n: first + i + 1 })), [table.data, first]);
  const refresh = () => qc.invalidateQueries({ queryKey: ['users'] });

  const del = useMutation({
    mutationFn: (id: number) => api.deleteUser(id),
    onSuccess: () => {
      toast.success(t('toast.deleted'), t('toast.deletedBody'));
      refresh();
    },
    onError: (err) => toast.error(undefined, err instanceof ApiError && err.status === 403 ? err.message : undefined),
    onSettled: () => setDeleting(null),
  });

  const columns = useMemo(
    () => [
      col.accessor('n', { header: '#', enableSorting: false, meta: { width: 48, lo: true, pri: true }, cell: (c) => <span className="num" style={{ color: 'var(--muted)' }}>{c.getValue()}</span> }),
      col.accessor('username', { header: t('col.username'), cell: (c) => <span style={{ fontWeight: 700 }}>{c.getValue()}</span> }),
      col.accessor('fullName', { header: t('col.fullName') }),
      col.accessor('level', { header: t('col.level'), cell: (c) => <Pill tone="accent">{t(`level.${c.getValue()}`, { defaultValue: c.getValue() })}</Pill> }),
      col.accessor('email', { header: t('col.email'), cell: (c) => <span style={{ color: 'var(--muted)' }}>{c.getValue()}</span> }),
      col.accessor('status', { header: t('col.status'), meta: { lo: true }, cell: (c) => <Pill tone={c.getValue() === 'Inactive' ? 'red' : 'green'} dot>{t(`status.${c.getValue()}`, { defaultValue: c.getValue() })}</Pill> }),
      col.display({
        id: 'action',
        meta: { act: true, label: t('col.action') },
        header: () => <span style={{ display: 'block', textAlign: 'right' }}>{t('col.action')}</span>,
        cell: (c) => (
          <div className="row-actions">
            <button type="button" className="btn-icon" aria-label={t('editAria', { name: c.row.original.username })} title={adminRow(c.row.original) && !isAdmin ? t('adminLocked') : t('edit')} disabled={adminRow(c.row.original) && !isAdmin} onClick={() => setEditing(c.row.original)}>
              <Icon name="edit" size={15} strokeWidth={1.8} />
            </button>
            <button type="button" className="btn-icon danger" aria-label={t('deleteAria', { name: c.row.original.username })} title={adminRow(c.row.original) ? t('adminLocked') : t('delete')} disabled={adminRow(c.row.original)} onClick={() => setDeleting(c.row.original)}>
              <Icon name="trash" size={15} strokeWidth={1.8} />
            </button>
          </div>
        ),
      }),
    ],
    [isAdmin, t],
  );

  // Copy / Excel cover every row matching the search.
  const exportSpec = async (): Promise<ExportSpec<Row>> => {
    const all = (await allRows()).map((u, i) => ({ ...u, n: i + 1 }));
    return {
      title: 'User List',
      filename: 'users',
      rows: all,
      columns: [
        { header: '#', value: (u) => u.n },
        { header: 'Username', value: (u) => u.username },
        { header: 'Full Name', value: (u) => u.fullName },
        { header: 'Level', value: (u) => u.level },
        { header: 'Email', value: (u) => u.email },
        { header: 'Status', value: (u) => u.status },
      ],
    };
  };
  const copy = async () => {
    try {
      const n = await copyRows(await exportSpec());
      toast.success(t('toast.copied'), t('toast.copiedBody', { count: n }));
    } catch {
      toast.error(t('toast.copyFailed'), t('toast.copyFailedBody'));
    }
  };

  return (
    <>
      <PageHeader title={t('title')}>
        <button type="button" className="btn btn-primary btn-lg" onClick={() => setAdding(true)}>
          <Icon name="plus" size={16} strokeWidth={2} />
          {t('add')}
        </button>
      </PageHeader>

      <Card
        title={t('card')}
        icon="users"
        ruled
        id="users"
        action={
          <div className="tbl-tools">
            <label className="search">
              <Icon name="search" size={14} strokeWidth={1.8} />
              <span className="sr-only">{t('search')}</span>
              <input type="search" placeholder={t('search')} value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
            <span className="vsep" aria-hidden="true" />
            <ExportActions onCopy={copy} onExcel={() => exportSpec().then(exportExcel).catch(() => toast.error(t('common:toast.exportFailed'), t('common:toast.tryAgain')))} />
          </div>
        }
      >
        <DataTable {...table} columns={columns} data={rows} minWidth={820} responsive />
      </Card>

      <UserModal
        open={adding}
        onClose={() => setAdding(false)}
        onSaved={() => {
          setAdding(false);
          toast.success(t('toast.created'), t('toast.createdBody'));
          refresh();
        }}
      />
      <UserModal
        open={!!editing}
        user={editing ?? undefined}
        hidden={!!resetting}
        onClose={() => setEditing(null)}
        onResetPassword={() => setResetting(editing)}
        onSaved={() => {
          setEditing(null);
          toast.success(t('toast.updated'), t('toast.updatedBody'));
          refresh();
        }}
      />
      <ResetPasswordModal
        user={resetting}
        onClose={() => setResetting(null)}
        onDone={() => {
          setResetting(null);
          toast.success(t('toast.reset'), t('toast.resetBody'));
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        busy={del.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting.id)}
        message={<Trans t={t} i18nKey="confirmDelete" values={{ name: deleting?.username }} components={{ b: <strong /> }} />}
      />
    </>
  );
}

const blank = (u?: User): UserInput => ({
  id: u?.id,
  username: u?.username ?? '',
  full_name: u?.fullName ?? '',
  short_name: u?.shortName ?? '',
  email: u?.email ?? '',
  level: u?.level ?? 'staff',
  password: '',
  status: u?.status ?? 'Active',
});


/** Add New User (no user) / Edit User Details (with user). */
function UserModal({ open, hidden, user, onClose, onSaved, onResetPassword }: {
  open: boolean;
  hidden?: boolean;
  user?: User;
  onClose: () => void;
  onSaved: () => void;
  onResetPassword?: () => void;
}) {
  const { t } = useTranslation(['users', 'common']);
  const form = useServerForm({ ...blank(user), password_confirmation: '' });
  const [lastKey, setLastKey] = useState<string>('');
  // Re-seed the form each time the modal opens for a (different) user.
  const key = open ? `open:${user?.id ?? 'new'}` : 'closed';
  if (key !== lastKey) {
    setLastKey(key);
    if (open) form.reset({ ...blank(user), password_confirmation: '' });
  }
  const { values: v, set, errors: e } = form;
  const isEdit = !!user;

  const save = async () => {
    const payload: UserInput = isEdit
      ? { id: v.id, full_name: v.full_name, short_name: v.short_name, email: v.email, level: v.level, status: v.status }
      : { ...v, id: undefined };
    const ok = await form.submit(() => {
      if (!isEdit) confirmMatch(v.password ?? '', v.password_confirmation, 'password_confirmation', t('common:password.mismatch'));
      return api.saveUser(payload);
    });
    if (ok) onSaved();
  };

  return (
    <Modal open={open && !hidden} onClose={onClose} title={isEdit ? t('modal.editTitle') : t('modal.addTitle')} submitLabel={isEdit ? t('modal.save') : t('modal.create')} onSubmit={save} submitting={form.busy}>
      <div className="modal-grid" ref={form.ref}>
        {!isEdit && <Field label={t('modal.username')} required value={v.username} onChange={(x) => set('username', x.target.value)} error={e.username} autoComplete="off" />}
        <Field label={t('modal.fullName')} required value={v.full_name} onChange={(x) => set('full_name', x.target.value)} error={e.full_name} />
        <Field label={<Trans t={t} i18nKey="modal.shortName" components={{ opt: <span className="opt-lbl" /> }} />} value={v.short_name} onChange={(x) => set('short_name', x.target.value)} error={e.short_name} />
        <Field label={t('modal.email')} required type="email" value={v.email} onChange={(x) => set('email', x.target.value)} error={e.email} />
        <Field
          label={t('modal.level')}
          error={e.level}
          control={<Select aria-label={t('modal.level')} value={v.level} onChange={(x) => set('level', x as UserLevel)} options={(v.level === 'admin' ? (['admin'] as UserLevel[]) : LEVELS).map((l) => ({ value: l, label: t(`level.${l}`) }))} invalid={!!e.level} />}
        />
        {isEdit && v.level !== 'admin' && (
          <Field
            label={t('modal.status')}
            error={e.status}
            control={<Select aria-label={t('modal.status')} value={v.status ?? 'Active'} onChange={(x) => set('status', x)} options={[{ value: 'Active', label: t('status.Active') }, { value: 'Inactive', label: t('status.inactiveOption') }]} invalid={!!e.status} />}
          />
        )}
        {!isEdit && <Field label={t('modal.password')} required type="password" value={v.password} onChange={(x) => set('password', x.target.value)} error={e.password} autoComplete="new-password" />}
        {!isEdit && <Field label={t('modal.confirm')} required type="password" autoComplete="new-password" value={v.password_confirmation} onChange={(x) => set('password_confirmation', x.target.value)} error={e.password_confirmation} />}
        {isEdit && (
          <div className="span-2 pw-row">
            <Icon name="key" size={18} strokeWidth={1.8} />
            <span>
              <b>{t('modal.password')}</b>
              <small>{t('modal.passwordHint')}</small>
            </span>
            <button type="button" className="btn btn-md" onClick={onResetPassword}>{t('modal.resetPassword')}</button>
          </div>
        )}
      </div>
    </Modal>
  );
}

function ResetPasswordModal({ user, onClose, onDone }: { user: User | null; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation(['users', 'common']);
  const BLANK_PW = { password: '', password_confirmation: '' };
  const form = useServerForm(BLANK_PW);
  const [lastId, setLastId] = useState<number | null>(null);
  if ((user?.id ?? null) !== lastId) {
    setLastId(user?.id ?? null);
    form.reset(BLANK_PW);
  }
  const { values: v, set, errors: e } = form;
  const save = async () => {
    if (!user) return;
    const ok = await form.submit(async (x) => {
      confirmMatch(x.password, x.password_confirmation, 'password_confirmation', t('common:password.mismatch'));
      return api.resetPassword(user.id, x.password);
    });
    if (ok) onDone();
  };
  return (
    <Modal open={!!user} onClose={onClose} title={t('reset.title')} size="sm" submitLabel={t('reset.title')} onSubmit={save} submitting={form.busy}>
      <div ref={form.ref} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
          <Trans t={t} i18nKey="reset.intro" values={{ fullName: user?.fullName, username: user?.username }} components={{ b: <strong style={{ color: 'var(--text)' }} /> }} />
        </p>
        <Field label={t('reset.password')} required type="password" autoComplete="new-password" value={v.password} onChange={(x) => set('password', x.target.value)} error={e.password} />
        <Field label={t('reset.confirm')} required type="password" autoComplete="new-password" value={v.password_confirmation} onChange={(x) => set('password_confirmation', x.target.value)} error={e.password_confirmation} />
      </div>
    </Modal>
  );
}
