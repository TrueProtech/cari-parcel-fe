import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type SaUser, type UserLevel } from '@/api';
import { initials } from '@/app/auth';
import { ConfirmDialog, Field, Pill, Select, useToast } from '@/components/ui';
import { useServerForm } from '@/hooks/useServerForm';
import { Drawer, Kv } from './ParcelDrawer';
import './sa.css';

const LEVELS: { value: UserLevel; label: string }[] = [
  { value: 'staff', label: 'Staff' },
  { value: 'manager', label: 'Manager' },
  { value: 'admin', label: 'Admin' },
];
const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type UserDrawerTarget = { kind: 'view'; user: SaUser } | { kind: 'create'; locationId: number } | null;

type Values = {
  id?: number;
  username: string;
  full_name: string;
  short_name: string;
  email: string;
  level: UserLevel;
  location_id: string;
  password: string;
};

const toValues = (t: UserDrawerTarget): Values =>
  t?.kind === 'view'
    ? { id: t.user.id, username: t.user.username, full_name: t.user.fullName, short_name: t.user.shortName ?? '', email: t.user.email, level: t.user.level, location_id: String(t.user.locationId), password: '' }
    : { username: '', full_name: '', short_name: '', email: '', level: 'staff', location_id: String(t?.kind === 'create' ? t.locationId : ''), password: '' };

/**
 * User drawer (§15.3): details → "Edit user" switches to a form; create mode for "Add User".
 * Username is locked when editing; Reset Password is inline in the Password section.
 */
export function UserDrawer({ target, onClose }: { target: UserDrawerTarget; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const locations = useQuery({ queryKey: ['sa', 'locations', 'all'], queryFn: () => api.saLocations() });
  const form = useServerForm<Values>(toValues(target));
  const [editing, setEditing] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [seeded, setSeeded] = useState<UserDrawerTarget>(null);

  // Re-seed whenever a different user / create request opens the drawer.
  if (target !== seeded) {
    setSeeded(target);
    form.reset(toValues(target));
    setEditing(target?.kind === 'create');
    setPwOpen(target?.kind === 'create');
  }

  const del = useMutation({
    mutationFn: (id: number) => api.saDeleteUser(id),
    onSuccess: () => {
      toast.success('User deleted', 'The user can no longer log in.');
      qc.invalidateQueries({ queryKey: ['sa'] });
      setConfirm(false);
      onClose();
    },
    onError: () => toast.error(),
  });

  if (!target) return <Drawer open={false} onClose={onClose} labelledBy="du-title">{null}</Drawer>;

  const isNew = target.kind === 'create';
  const user = target.kind === 'view' ? target.user : null;
  const { values: v, set, errors: e } = form;
  const locOptions = (locations.data ?? []).map((l) => ({ value: String(l.id), label: l.name }));

  const save = async () => {
    const ok = await form.submit(async (x) => {
      await api.saSaveUser({
        id: isNew ? undefined : x.id,
        username: isNew ? x.username : undefined,
        full_name: x.full_name,
        short_name: x.short_name,
        email: x.email,
        level: x.level,
        password: isNew ? x.password : undefined,
        location_id: Number(x.location_id),
      });
      if (!isNew && pwOpen) await api.resetPassword(x.id!, x.password);
    });
    if (!ok) return;
    toast.success(isNew ? 'User created' : 'User updated', isNew ? 'The new user can now log in.' : 'Changes to the user details have been saved.');
    qc.invalidateQueries({ queryKey: ['sa'] });
    onClose();
  };

  const name = isNew ? v.full_name || 'New user' : user!.fullName;

  return (
    <>
      <Drawer open onClose={onClose} labelledBy="du-title">
        <div className="drw-head" style={{ alignItems: 'center' }}>
          <span className="drw-avatar" aria-hidden="true">{isNew ? '+' : initials(user!.fullName)}</span>
          <div style={{ gap: 4 }}>
            <span className="kvl">{isNew ? 'Add new user' : editing ? 'Edit user details' : 'User details'}</span>
            <h2 id="du-title">{name}</h2>
            {!isNew && (
              <span className="drw-sub">
                <Pill tone="accent">{title(user!.level)}</Pill>
                <Pill tone="green" dot>{user!.status}</Pill>
              </span>
            )}
          </div>
          <DrawerHeadClose onClose={onClose} />
        </div>

        {!editing && user ? (
          <>
            <div className="drw-body" style={{ gap: 14 }}>
              <div className="drw-grid">
                <Kv k="Full Name" v={user.fullName} />
                <Kv k="Short Name" v={user.shortName || '—'} />
                <Kv k="Username" v={user.username} />
                <Kv k="Level" v={title(user.level)} />
                <Kv k="Location" v={user.locationName} />
                <Kv k="Status" v={user.status} />
              </div>
              <div className="drw-grid" style={{ gridTemplateColumns: '1fr' }}>
                <Kv k="Email" v={user.email} />
              </div>
            </div>
            <div className="drw-foot">
              <button type="button" className="btn" style={{ color: 'var(--red)' }} onClick={() => setConfirm(true)}>Delete</button>
              <button type="button" className="btn btn-primary" style={{ marginLeft: 'auto', padding: '0 20px' }} onClick={() => setEditing(true)}>Edit user</button>
            </div>
          </>
        ) : (
          <form
            className="drw-form"
            noValidate
            onSubmit={(ev) => {
              ev.preventDefault();
              save();
            }}
          >
            <div className="drw-body" style={{ gap: 14 }} ref={form.ref}>
              <Field label="Full Name" required value={v.full_name} onChange={(x) => set('full_name', x.target.value)} error={e.full_name} />
              <div className="drw-pair">
                <Field label="Short Name" value={v.short_name} onChange={(x) => set('short_name', x.target.value)} error={e.short_name} />
                <Field label="Username" required={isNew} value={v.username} disabled={!isNew} onChange={(x) => set('username', x.target.value)} error={e.username} autoComplete="off" />
              </div>
              <Field label="Email" required type="email" value={v.email} onChange={(x) => set('email', x.target.value)} error={e.email} />
              <div className="drw-pair">
                <Field label="Level" control={<Select aria-label="Level" value={v.level} onChange={(x) => set('level', x as UserLevel)} options={LEVELS} />} />
                <Field label="Location" error={e.location_id} control={<Select aria-label="Location" value={v.location_id} onChange={(x) => set('location_id', x)} options={locOptions} invalid={!!e.location_id} />} />
              </div>
              <div className="drw-pw">
                <span className="drw-pw-head">
                  <span>
                    <b>Password</b>
                    <small>{isNew ? 'Set the password this user will sign in with.' : 'Set a new password for this user.'}</small>
                  </span>
                  {!isNew && (
                    <button type="button" className="btn btn-md" onClick={() => { setPwOpen((o) => !o); set('password', ''); }}>
                      {pwOpen ? 'Cancel' : 'Reset Password'}
                    </button>
                  )}
                </span>
                {pwOpen && (
                  <Field label={isNew ? 'Password' : 'New Password'} required type="password" autoComplete="new-password" placeholder="Minimum 8 characters" value={v.password} onChange={(x) => set('password', x.target.value)} error={e.password} />
                )}
              </div>
            </div>
            <div className="drw-foot">
              <button type="button" className="btn" style={{ marginLeft: 'auto' }} onClick={() => (isNew ? onClose() : (setEditing(false), form.reset(toValues(target)), setPwOpen(false)))}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" style={{ padding: '0 20px' }} disabled={form.busy}>
                {isNew ? 'Create user' : 'Save changes'}
              </button>
            </div>
          </form>
        )}
      </Drawer>
      <ConfirmDialog
        open={confirm}
        busy={del.isPending}
        onCancel={() => setConfirm(false)}
        onConfirm={() => user && del.mutate(user.id)}
        message={<>You are about to delete user '<strong>{user?.username}</strong>'. This cannot be undone.</>}
      />
    </>
  );
}

function DrawerHeadClose({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" className="drw-x" onClick={onClose} aria-label="Close">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>
  );
}

