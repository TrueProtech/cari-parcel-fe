import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import { api, ApiError, type User, type UserInput, type UserLevel } from '@/api';
import { PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import { Card, ConfirmDialog, DataTable, Field, Modal, Pill, Select, useToast, ExportActions } from '@/components/ui';
import { useServerForm } from '@/hooks/useServerForm';
import { useAuth } from '@/app/authContext';
import { copyRows, exportExcel, type ExportSpec } from '@/lib/exportTable';

// Admins are created by CariParcel; an admin row keeps its level.
export const LEVEL_OPTIONS: { value: UserLevel; label: string }[] = [
  { value: 'staff', label: 'Staff' },
  { value: 'manager', label: 'Manager' },
];
const ADMIN_LEVEL: { value: UserLevel; label: string }[] = [{ value: 'admin', label: 'Admin' }];
// Only the admin may edit their own row; nobody here can deactivate it.
const adminRow = (u: User) => u.level === 'admin';
const ADMIN_LOCKED = 'Admins are managed by CariParcel.';

type Row = User & { n: number };
const col = createColumnHelper<Row>();

export default function Users() {
  const qc = useQueryClient();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [resetting, setResetting] = useState<User | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);
  const isAdmin = useAuth().user?.level === 'admin';

  const list = useQuery({ queryKey: ['users'], queryFn: api.users });
  const rows: Row[] = useMemo(() => (list.data ?? []).map((u, i) => ({ ...u, n: i + 1 })), [list.data]);
  const refresh = () => qc.invalidateQueries({ queryKey: ['users'] });

  const del = useMutation({
    mutationFn: (id: number) => api.deleteUser(id),
    onSuccess: () => {
      toast.success('User deleted', 'The user can no longer log in.');
      refresh();
    },
    onError: (err) => toast.error(undefined, err instanceof ApiError && err.status === 403 ? err.message : undefined),
    onSettled: () => setDeleting(null),
  });

  const columns = useMemo(
    () => [
      col.accessor('n', { header: '#', meta: { width: 48, lo: true, pri: true }, cell: (c) => <span className="num" style={{ color: 'var(--muted)' }}>{c.getValue()}</span> }),
      col.accessor('username', { header: 'Username', cell: (c) => <span style={{ fontWeight: 700 }}>{c.getValue()}</span> }),
      col.accessor('fullName', { header: 'Full Name' }),
      col.accessor('level', { header: 'Level', cell: (c) => <Pill tone="accent">{c.getValue()}</Pill> }),
      col.accessor('email', { header: 'Email', cell: (c) => <span style={{ color: 'var(--muted)' }}>{c.getValue()}</span> }),
      col.accessor('status', { header: 'Status', meta: { lo: true }, cell: (c) => <Pill tone={c.getValue() === 'Inactive' ? 'red' : 'green'} dot>{c.getValue()}</Pill> }),
      col.display({
        id: 'action',
        meta: { act: true, label: 'Action' },
        header: () => <span style={{ display: 'block', textAlign: 'right' }}>Action</span>,
        cell: (c) => (
          <div className="row-actions">
            <button type="button" className="btn-icon" aria-label={`Edit user ${c.row.original.username}`} title={adminRow(c.row.original) && !isAdmin ? ADMIN_LOCKED : 'Edit'} disabled={adminRow(c.row.original) && !isAdmin} onClick={() => setEditing(c.row.original)}>
              <Icon name="edit" size={15} strokeWidth={1.8} />
            </button>
            <button type="button" className="btn-icon danger" aria-label={`Delete user ${c.row.original.username}`} title={adminRow(c.row.original) ? ADMIN_LOCKED : 'Delete'} disabled={adminRow(c.row.original)} onClick={() => setDeleting(c.row.original)}>
              <Icon name="trash" size={15} strokeWidth={1.8} />
            </button>
          </div>
        ),
      }),
    ],
    [isAdmin],
  );

  // Copy / Excel act on the rows matching the search (DataTables client-side behaviour).
  const exportSpec = (): ExportSpec<Row> => {
    const q = search.trim().toLowerCase();
    const visible = q ? rows.filter((u) => [u.username, u.fullName, u.level, u.email, u.status].some((v) => v.toLowerCase().includes(q))) : rows;
    return {
      title: 'User List',
      filename: 'users',
      rows: visible,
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
      const n = await copyRows(exportSpec());
      toast.success('Copied to clipboard', `${n} user row${n === 1 ? '' : 's'} copied. Paste it into a spreadsheet or document.`);
    } catch {
      toast.error("Couldn't copy", 'Your browser blocked clipboard access.');
    }
  };

  return (
    <>
      <PageHeader crumb="Parcel / User List" title="User List">
        <button type="button" className="btn btn-primary btn-lg" onClick={() => setAdding(true)}>
          <Icon name="plus" size={16} strokeWidth={2} />
          Add New User
        </button>
      </PageHeader>

      <Card
        title="Users"
        icon="users"
        ruled
        id="users"
        action={
          <div className="tbl-tools">
            <label className="search">
              <Icon name="search" size={14} strokeWidth={1.8} />
              <span className="sr-only">Search</span>
              <input type="search" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
            <span className="vsep" aria-hidden="true" />
            <ExportActions onCopy={copy} onExcel={() => exportExcel(exportSpec()).catch(() => toast.error('Export failed', 'Something went wrong. Please try again.'))} />
          </div>
        }
      >
        <DataTable columns={columns} data={rows} globalFilter={search} pageSize={10} loading={list.isPending} minWidth={820} responsive />
      </Card>

      <UserModal
        open={adding}
        onClose={() => setAdding(false)}
        onSaved={() => {
          setAdding(false);
          toast.success('User created', 'The new user can now log in.');
          refresh();
        }}
      />
      <UserModal
        open={!!editing}
        user={editing ?? undefined}
        onClose={() => setEditing(null)}
        onResetPassword={() => setResetting(editing)}
        onSaved={() => {
          setEditing(null);
          toast.success('User updated', 'Changes to the user details have been saved.');
          refresh();
        }}
      />
      <ResetPasswordModal
        user={resetting}
        onClose={() => setResetting(null)}
        onDone={() => {
          setResetting(null);
          toast.success('Password reset', 'The new password is now active for this user.');
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        busy={del.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting.id)}
        message={<>You are about to delete user '<strong>{deleting?.username}</strong>'. This cannot be undone.</>}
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

const STATUS_OPTIONS = [
  { value: 'Active', label: 'Active' },
  { value: 'Inactive', label: "Inactive (can't sign in)" },
];

/** Add New User (no user) / Edit User Details (with user). */
function UserModal({ open, user, onClose, onSaved, onResetPassword }: {
  open: boolean;
  user?: User;
  onClose: () => void;
  onSaved: () => void;
  onResetPassword?: () => void;
}) {
  const form = useServerForm(blank(user));
  const [lastKey, setLastKey] = useState<string>('');
  // Re-seed the form each time the modal opens for a (different) user.
  const key = open ? `open:${user?.id ?? 'new'}` : 'closed';
  if (key !== lastKey) {
    setLastKey(key);
    if (open) form.reset(blank(user));
  }
  const { values: v, set, errors: e } = form;
  const isEdit = !!user;

  const save = async () => {
    const payload: UserInput = isEdit
      ? { id: v.id, full_name: v.full_name, short_name: v.short_name, email: v.email, level: v.level, status: v.status }
      : { ...v, id: undefined };
    if (await form.submit(() => api.saveUser(payload))) onSaved();
  };

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? 'Edit User Details' : 'Add New User'} submitLabel={isEdit ? 'Save Changes' : 'Create User'} onSubmit={save} submitting={form.busy}>
      <div className="modal-grid" ref={form.ref}>
        {!isEdit && <Field label="Username" required value={v.username} onChange={(x) => set('username', x.target.value)} error={e.username} autoComplete="off" />}
        <Field label="Full Name" required value={v.full_name} onChange={(x) => set('full_name', x.target.value)} error={e.full_name} />
        <Field label={<>Short Name <span className="opt-lbl">(optional)</span></>} value={v.short_name} onChange={(x) => set('short_name', x.target.value)} error={e.short_name} />
        <Field label="Email" required type="email" value={v.email} onChange={(x) => set('email', x.target.value)} error={e.email} />
        <Field
          label="Level"
          error={e.level}
          control={<Select aria-label="Level" value={v.level} onChange={(x) => set('level', x as UserLevel)} options={v.level === 'admin' ? ADMIN_LEVEL : LEVEL_OPTIONS} invalid={!!e.level} />}
        />
        {isEdit && v.level !== 'admin' && (
          <Field
            label="Status"
            error={e.status}
            control={<Select aria-label="Status" value={v.status ?? 'Active'} onChange={(x) => set('status', x)} options={STATUS_OPTIONS} invalid={!!e.status} />}
          />
        )}
        {!isEdit && <Field label="Password" required type="password" value={v.password} onChange={(x) => set('password', x.target.value)} error={e.password} autoComplete="new-password" />}
        {isEdit && (
          <div className="span-2 pw-row">
            <Icon name="key" size={18} strokeWidth={1.8} />
            <span>
              <b>Password</b>
              <small>Set a new password for this user.</small>
            </span>
            <button type="button" className="btn btn-md" onClick={onResetPassword}>Reset Password</button>
          </div>
        )}
      </div>
    </Modal>
  );
}

function ResetPasswordModal({ user, onClose, onDone }: { user: User | null; onClose: () => void; onDone: () => void }) {
  const form = useServerForm({ password: '' });
  const [lastId, setLastId] = useState<number | null>(null);
  if ((user?.id ?? null) !== lastId) {
    setLastId(user?.id ?? null);
    form.reset({ password: '' });
  }
  const save = async () => {
    if (user && (await form.submit((v) => api.resetPassword(user.id, v.password)))) onDone();
  };
  return (
    <Modal open={!!user} onClose={onClose} title="Reset Password" size="sm" submitLabel="Reset Password" onSubmit={save} submitting={form.busy}>
      <div ref={form.ref}>
        <Field label="Password" required type="password" autoComplete="new-password" value={form.values.password} onChange={(x) => form.set('password', x.target.value)} error={form.errors.password} />
      </div>
    </Modal>
  );
}
