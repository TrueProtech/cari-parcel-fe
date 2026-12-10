import type { FormEvent, ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Icon } from '@/components/Icon';
import { useTranslation } from 'react-i18next';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  size?: 'md' | 'sm';
  /** Primary button label; when set the modal renders as a <form>. */
  submitLabel?: string;
  onSubmit?: () => void;
  submitting?: boolean;
  children: ReactNode;
}

/** Centred card, title + ✕, body, Close + primary footer (§5 Modals). Esc / overlay closes. */
export function Modal({ open, onClose, title, size = 'md', submitLabel, onSubmit, submitting, children }: ModalProps) {
  const { t } = useTranslation();
  const handle = (e: FormEvent) => {
    e.preventDefault();
    onSubmit?.();
  };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay">
          <Dialog.Content asChild aria-describedby={undefined}>
            <form className={`modal${size === 'sm' ? ' modal-sm' : ''}`} onSubmit={handle} noValidate>
              <div className="modal-head">
                <Dialog.Title asChild>
                  <h2>{title}</h2>
                </Dialog.Title>
                <Dialog.Close className="btn-icon plain" aria-label={t('actions.close')}>
                  <Icon name="close" size={16} strokeWidth={2} />
                </Dialog.Close>
              </div>
              <div className="modal-body">{children}</div>
              <div className="modal-foot">
                <button type="button" className="btn" onClick={onClose}>{t('actions.close')}</button>
                {submitLabel && (
                  <button type="submit" className="btn btn-primary" disabled={submitting}>
                    {submitLabel}
                  </button>
                )}
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface ConfirmProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  /** e.g. <>You are about to delete user '<strong>test</strong>'. This cannot be undone.</> */
  message: ReactNode;
  confirmLabel?: string;
  busy?: boolean;
  /** Default "Are you sure?" (delete). */
  title?: string;
  /** danger = red delete (default); warning = amber icon + primary button (bulk "Apply to all"). */
  tone?: 'danger' | 'warning';
}

/** "Are you sure?" dialog with the live SweetAlert wording (§5). */
export function ConfirmDialog({ open, onCancel, onConfirm, message, confirmLabel, busy, title, tone = 'danger' }: ConfirmProps) {
  const { t } = useTranslation();
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onCancel()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay">
          <Dialog.Content className="confirm" role="alertdialog">
            <span className={`confirm-ic${tone === 'warning' ? ' warn' : ''}`} aria-hidden="true">
              <Icon name="alert" size={24} strokeWidth={1.8} />
            </span>
            <Dialog.Title asChild>
              <h2>{title ?? t('confirm.title')}</h2>
            </Dialog.Title>
            <Dialog.Description asChild>
              <p>{message}</p>
            </Dialog.Description>
            <div className="confirm-actions">
              <button type="button" className="btn" onClick={onCancel} style={{ padding: '0 18px' }}>{t('actions.cancel')}</button>
              <button type="button" className={`btn ${tone === 'warning' ? 'btn-primary' : 'btn-danger'}`} onClick={onConfirm} disabled={busy} style={{ padding: '0 18px' }}>
                {confirmLabel ?? t('confirm.delete')}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
