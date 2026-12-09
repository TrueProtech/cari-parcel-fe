import { useState } from 'react';
import { api, type ChangePasswordInput } from '@/api';
import { Field, Modal, useToast } from '@/components/ui';
import { confirmMatch, useServerForm } from '@/hooks/useServerForm';

const BLANK: ChangePasswordInput = { current_password: '', password: '', password_confirmation: '' };

/** Sidebar key button → "Change password" (design: every screen's `acctOn` dialog). */
export function ChangePasswordModal({ open, name, onClose }: { open: boolean; name: string; onClose: () => void }) {
  const toast = useToast();
  const form = useServerForm<ChangePasswordInput>(BLANK);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) form.reset(BLANK);
  }
  const { values: v, set, errors: e } = form;

  const save = async () => {
    if (await form.submit((x) => {
      confirmMatch(x.password, x.password_confirmation);
      return api.changePassword(x);
    })) {
      onClose();
      toast.success('Password updated', 'Use your new password next time you sign in.');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Change password" size="sm" submitLabel="Update password" onSubmit={save} submitting={form.busy}>
      <div ref={form.ref} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
          Signed in as <strong style={{ color: 'var(--text)' }}>{name}</strong>. You’ll stay signed in on this device.
        </p>
        <Field label="Current password" required type="password" autoComplete="current-password" value={v.current_password} onChange={(x) => set('current_password', x.target.value)} error={e.current_password} />
        <Field label="New password" required type="password" autoComplete="new-password" value={v.password} onChange={(x) => set('password', x.target.value)} error={e.password} />
        <Field label="Confirm new password" required type="password" autoComplete="new-password" value={v.password_confirmation} onChange={(x) => set('password_confirmation', x.target.value)} error={e.password_confirmation} />
      </div>
    </Modal>
  );
}
