import { useEffect, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { Icon } from '@/components/Icon';
import { FieldError, Tooltip, useToast } from '@/components/ui';
import { useServerForm } from '@/hooks/useServerForm';
import { DayInput } from './DayInput';
import './config.css';

const HELP = {
  grace: 'Days a parcel can sit before late charges start.',
  cap: 'Late charge stops increasing after this many late days.',
};

interface Props {
  locationId?: number;
  /** Extra control before Save (Super Admin "Apply to all locations", §15.5). */
  extra?: ReactNode;
  /** Intercept save (Super Admin apply-to-all). Return true if handled; false runs the normal single save. */
  onSave?: (rules: { grace_days: number; max_late_days: number }) => boolean;
}

/** Slim Storage Rules bar: two day inputs with steppers + Save (§6 Configuration). */
export function StorageRulesBar({ locationId, extra, onSave }: Props) {
  const toast = useToast();
  const qc = useQueryClient();
  const rules = useQuery({ queryKey: ['storage-rules', locationId ?? 'own'], queryFn: () => api.storageRules(locationId) });
  const form = useServerForm({ grace_days: '', max_late_days: '' });

  useEffect(() => {
    if (rules.data) form.reset({ grace_days: String(rules.data.grace_days), max_late_days: String(rules.data.max_late_days) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rules.data]);

  const save = async () => {
    const payload = { grace_days: Number(form.values.grace_days || 0), max_late_days: Number(form.values.max_late_days || 0) };
    if (onSave?.(payload)) return;
    const ok = await form.submit(() => api.saveStorageRules(payload, locationId));
    if (ok) {
      toast.success('Storage rules saved', 'Free storage and max late days have been updated.');
      qc.invalidateQueries({ queryKey: ['storage-rules'] });
    }
  };

  // Help text as a hover tooltip on the label (design uses the label's title); screen readers get it via aria-describedby.
  const label = (text: string, id: string, help: string) => (
    <>
      <Tooltip content={help}>
        <span className="rules-lbl">{text}</span>
      </Tooltip>
      <span id={id} className="sr-only">{help}</span>
    </>
  );

  return (
    <form
      className="rules-bar"
      aria-labelledby="rules-title"
      aria-busy={rules.isPending || undefined}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <h2 id="rules-title" className="card-title">
        <Icon name="clock" size={14} strokeWidth={1.8} />
        Storage Rules
      </h2>
      <div className="rules-ctl" ref={form.ref}>
        {label('Free Storage Days (Grace Period)', 'grace-help', HELP.grace)}
        <DayInput label="Free storage days" value={form.values.grace_days} onChange={(v) => form.set('grace_days', v)} describedBy="grace-help" />
        {form.errors.grace_days && <FieldError>{form.errors.grace_days}</FieldError>}
      </div>
      <div className="rules-ctl">
        {label('Max Late Days (Charge Cap)', 'cap-help', HELP.cap)}
        <DayInput label="Max late days" value={form.values.max_late_days} onChange={(v) => form.set('max_late_days', v)} describedBy="cap-help" />
        {form.errors.max_late_days && <FieldError>{form.errors.max_late_days}</FieldError>}
      </div>
      <div className="rules-save">
        {extra}
        <button type="submit" className="btn btn-primary" style={{ height: 36 }} disabled={form.busy || rules.isPending}>
          Save Storage Rules
        </button>
      </div>
    </form>
  );
}
