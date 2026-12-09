import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, type Merchant, type MerchantPatch } from '@/api';
import { Field, Select, useToast } from '@/components/ui';
import { confirmMatch, useServerForm } from '@/hooks/useServerForm';
import { Drawer, DrawerHead } from './ParcelDrawer';
import './sa.css';

const STATUS = [
  { value: 'Active', label: 'Active' },
  { value: 'Inactive', label: 'Inactive (can’t sign in)' },
];

type Values = Required<MerchantPatch> & { password: string; password_confirmation: string };

const toValues = (m: Merchant | null): Values => ({
  name: m?.name ?? '',
  platform_fee: m ? m.platformFee.toFixed(2) : '',
  username: m?.admin?.username ?? '',
  full_name: m?.admin?.fullName ?? '',
  short_name: m?.admin?.shortName ?? '',
  email: m?.admin?.email ?? '',
  status: m?.admin?.status ?? 'Active',
  password: '',
  password_confirmation: '',
});

/** Edit a merchant: location name and fee, its admin's details and status, and an optional new password. */
export function MerchantDrawer({ merchant, onClose }: { merchant: Merchant | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const form = useServerForm<Values>(toValues(merchant));
  const [shown, setShown] = useState<Merchant | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  if (merchant !== shown) {
    setShown(merchant);
    if (merchant) {
      form.reset(toValues(merchant));
      setPwOpen(false);
    }
  }
  const { values: v, set, errors: e } = form;
  const m = merchant ?? shown;

  const save = async () => {
    if (!m) return;
    const before = toValues(m);
    // Backend takes a partial update and rejects an empty one.
    const patch: MerchantPatch = Object.fromEntries(
      (Object.keys(before) as (keyof Values)[]).filter((k) => k !== 'password' && k !== 'password_confirmation' && v[k].trim() !== before[k]).map((k) => [k, v[k].trim()]),
    );
    const changed = Object.keys(patch).length > 0;
    const reset = pwOpen && !!v.password;
    if (!changed && !reset) return onClose();
    const ok = await form.submit(async (x) => {
      if (reset) confirmMatch(x.password, x.password_confirmation);
      if (changed) await api.saUpdateMerchant(m.id, patch);
      if (reset) await api.saMerchantPassword(m.id, x.password);
    });
    if (!ok) return;
    toast.success('Merchant updated', reset ? 'Details saved and the password was reset.' : 'The merchant details have been saved.');
    qc.invalidateQueries({ queryKey: ['sa'] });
    onClose();
  };

  return (
    <Drawer open={!!merchant} onClose={onClose} labelledBy="mf-title">
      <DrawerHead kicker={m ? m.code : 'Merchant'} title={m?.name ?? ''} titleId="mf-title" onClose={onClose} />
      <form
        className="drw-form"
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault();
          save();
        }}
      >
        <div className="drw-body" ref={form.ref}>
          <div className="drw-pair">
            <Field label="Location Name" required value={v.name} onChange={(x) => set('name', x.target.value)} error={e.name} />
            <Field label="Platform Fee (RM per parcel)" inputMode="decimal" value={v.platform_fee} onChange={(x) => set('platform_fee', x.target.value)} error={e.platform_fee} />
          </div>
          <p className="drw-note">A new fee applies to parcels checked in from now on.</p>
          {m?.admin ? (
            <>
              <div className="drw-pw">
                <span className="drw-pw-head">
                  <span>
                    <b>Admin and billing owner</b>
                    <small>Signs in to manage the location and pays its bill.</small>
                  </span>
                </span>
                <div className="drw-pair">
                  <Field label="Full Name" required value={v.full_name} onChange={(x) => set('full_name', x.target.value)} error={e.full_name} />
                  <Field label="Username" required autoComplete="off" value={v.username} onChange={(x) => set('username', x.target.value)} error={e.username} />
                </div>
                <Field label="Short Name" required placeholder="Shown as Added By on parcels" value={v.short_name} onChange={(x) => set('short_name', x.target.value)} error={e.short_name} />
                <Field label="Email" required type="email" value={v.email} onChange={(x) => set('email', x.target.value)} error={e.email} />
                <Field label="Status" control={<Select aria-label="Status" value={v.status} onChange={(x) => set('status', x)} options={STATUS} />} />
              </div>
              <div className="drw-pw">
                <span className="drw-pw-head">
                  <span>
                    <b>Password</b>
                    <small>Set a new password for this admin.</small>
                  </span>
                  <button type="button" className="btn btn-md" onClick={() => { setPwOpen((o) => !o); set('password', ''); set('password_confirmation', ''); }}>
                    {pwOpen ? 'Cancel' : 'Reset Password'}
                  </button>
                </span>
                {pwOpen && (
                  <>
                    <Field label="New Password" required type="password" autoComplete="new-password" placeholder="Minimum 8 characters" value={v.password} onChange={(x) => set('password', x.target.value)} error={e.password} />
                    <Field label="Confirm New Password" required type="password" autoComplete="new-password" value={v.password_confirmation} onChange={(x) => set('password_confirmation', x.target.value)} error={e.password_confirmation} />
                  </>
                )}
              </div>
            </>
          ) : (
            <p className="drw-note">This location has no admin, so it has no billing owner.</p>
          )}
        </div>
        <div className="drw-foot">
          <button type="button" className="btn" style={{ marginLeft: 'auto' }} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" style={{ padding: '0 20px' }} disabled={form.busy}>Save changes</button>
        </div>
      </form>
    </Drawer>
  );
}
