import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { api, type ChangePasswordInput } from '@/api';
import { Field, Modal, useToast } from '@/components/ui';
import { confirmMatch, useServerForm } from '@/hooks/useServerForm';

const BLANK: ChangePasswordInput = { current_password: '', password: '', password_confirmation: '' };

/** Sidebar key button → "Change password" (design: every screen's `acctOn` dialog). */
export function ChangePasswordModal({ open, name, onClose }: { open: boolean; name: string; onClose: () => void }) {
  const toast = useToast();
  const { t } = useTranslation();
  const form = useServerForm<ChangePasswordInput>(BLANK);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) form.reset(BLANK);
  }
  const { values: v, set, errors: e } = form;

  const save = async () => {
    if (await form.submit((x) => {
      confirmMatch(x.password, x.password_confirmation, 'password_confirmation', t('password.mismatch'));
      return api.changePassword(x);
    })) {
      onClose();
      toast.success(t('password.updated'), t('password.updatedBody'));
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('password.title')} size="sm" submitLabel={t('password.submit')} onSubmit={save} submitting={form.busy}>
      <div ref={form.ref} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
          <Trans i18nKey="password.signedInAs" values={{ name }} components={{ b: <strong style={{ color: 'var(--text)' }} /> }} />
        </p>
        <Field label={t('password.current')} required type="password" autoComplete="current-password" value={v.current_password} onChange={(x) => set('current_password', x.target.value)} error={e.current_password} />
        <Field label={t('password.new')} required type="password" autoComplete="new-password" value={v.password} onChange={(x) => set('password', x.target.value)} error={e.password} />
        <Field label={t('password.confirm')} required type="password" autoComplete="new-password" value={v.password_confirmation} onChange={(x) => set('password_confirmation', x.target.value)} error={e.password_confirmation} />
      </div>
    </Modal>
  );
}
