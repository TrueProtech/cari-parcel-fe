import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, type LocationStatus, type LocationSummary } from '@/api';
import { Field, Select, useToast } from '@/components/ui';
import { confirmMatch, useServerForm } from '@/hooks/useServerForm';
import { Drawer, DrawerHead } from './ParcelDrawer';
import './sa.css';

type Values = {
  name: string;
  short_name: string;
  status: LocationStatus;
  copy_from: string;
  client_code: string;
  platform_fee: string;
  admin_short_name: string;
  admin_full_name: string;
  admin_username: string;
  admin_email: string;
  admin_password: string;
  admin_password_confirmation: string;
};

const STATUS = [
  { value: 'Active', label: 'Active' },
  { value: 'Suspended', label: 'Suspended' },
  { value: 'Inactive', label: 'Inactive' },
];

const blank = (locations: LocationSummary[]): Values => ({
  name: '',
  short_name: '',
  status: 'Active',
  copy_from: String(locations[0]?.id ?? ''),
  client_code: '',
  platform_fee: '0.20',
  admin_short_name: '',
  admin_full_name: '',
  admin_username: '',
  admin_email: '',
  admin_password: '',
  admin_password_confirmation: '',
});

/**
 * Location drawer. Create (design SA-Locations "New location"): campus, starting setup copied from a site, first admin.
 * Edit (design SA-Location "Edit details", pass `edit`): campus name, short name and status only.
 */
export function LocationDrawer({ open, locations, edit, onClose }: { open: boolean; locations: LocationSummary[]; edit?: LocationSummary; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const seed = (): Values => (edit ? { ...blank(locations), name: edit.name, short_name: edit.shortName === edit.code ? '' : edit.shortName, status: edit.status ?? 'Active' } : blank(locations));
  const form = useServerForm<Values>(seed());
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) form.reset(seed());
  }
  const { values: v, set, errors: e } = form;

  const save = async () => {
    const ok = await form.submit((x) => {
      if (edit) return api.saUpdateLocation(edit.id, { name: x.name, short_name: x.short_name, status: x.status });
      confirmMatch(x.admin_password, x.admin_password_confirmation, 'admin_password_confirmation');
      return api.saCreateLocation({ ...x, copy_from: Number(x.copy_from) });
    });
    if (!ok) return;
    if (edit) toast.success('Location updated', 'The campus details have been saved.');
    else toast.success('Location added', 'The new campus is ready and its admin can now sign in.');
    qc.invalidateQueries({ queryKey: ['sa'] });
    onClose();
  };

  return (
    <Drawer open={open} onClose={onClose} labelledBy="lf-title">
      <DrawerHead kicker={edit ? 'Edit location details' : 'Onboard a new campus'} title={edit ? edit.name : 'New location'} titleId="lf-title" onClose={onClose} />
      <form
        className="drw-form"
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault();
          save();
        }}
      >
        <div className="drw-body" style={{ gap: 14 }} ref={form.ref}>
          <Field label="Campus Name" required placeholder="e.g. Kolej Matrikulasi Kelantan" value={v.name} onChange={(x) => set('name', x.target.value)} error={e.name} />
          <div className="drw-pair">
            <Field label="Short Name" placeholder="e.g. KM Kelantan" value={v.short_name} onChange={(x) => set('short_name', x.target.value)} error={e.short_name} />
            <Field label="Status" control={<Select aria-label="Status" value={v.status} onChange={(x) => set('status', x as LocationStatus)} options={STATUS} />} />
          </div>
          {!edit && (
            <div className="drw-pair">
              <Field label="Location Code" required placeholder="e.g. KMK" value={v.client_code} onChange={(x) => set('client_code', x.target.value)} error={e.client_code} />
              <Field label="Platform Fee (RM per parcel)" inputMode="decimal" value={v.platform_fee} onChange={(x) => set('platform_fee', x.target.value)} error={e.platform_fee} />
            </div>
          )}
          <p className="drw-note">
            The short name is used where space is tight. Suspended campuses can't sign in and aren't billed. The address and billing details are filled in by the system team.
          </p>
          {!edit && (<>
          <div className="drw-pw">
            <span className="drw-pw-head">
              <span>
                <b>Starting setup</b>
                <small>Parcel types, prices and storage rules for the new campus.</small>
              </span>
            </span>
            <Field
              label="Copy settings from"
              control={<Select aria-label="Copy settings from" value={v.copy_from} onChange={(x) => set('copy_from', x)} options={locations.map((l) => ({ value: String(l.id), label: l.name }))} />}
            />
          </div>
          <div className="drw-pw">
            <span className="drw-pw-head">
              <span>
                <b>First admin account</b>
                <small>This person signs in to manage the campus and can add more users.</small>
              </span>
            </span>
            <div className="drw-pair">
              <Field label="Full Name" required value={v.admin_full_name} onChange={(x) => set('admin_full_name', x.target.value)} error={e.admin_full_name} />
              <Field label="Username" required autoComplete="off" value={v.admin_username} onChange={(x) => set('admin_username', x.target.value)} error={e.admin_username} />
            </div>
            <Field label="Short Name" required placeholder="Shown as Added By on parcels" value={v.admin_short_name} onChange={(x) => set('admin_short_name', x.target.value)} error={e.admin_short_name} />
            <Field label="Email" required type="email" value={v.admin_email} onChange={(x) => set('admin_email', x.target.value)} error={e.admin_email} />
            <Field label="Password" required type="password" autoComplete="new-password" placeholder="Minimum 8 characters" value={v.admin_password} onChange={(x) => set('admin_password', x.target.value)} error={e.admin_password} />
            <Field label="Confirm Password" required type="password" autoComplete="new-password" value={v.admin_password_confirmation} onChange={(x) => set('admin_password_confirmation', x.target.value)} error={e.admin_password_confirmation} />
          </div>
          </>)}
        </div>
        <div className="drw-foot">
          <button type="button" className="btn" style={{ marginLeft: 'auto' }} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" style={{ padding: '0 20px' }} disabled={form.busy}>{edit ? 'Save changes' : 'Add location'}</button>
        </div>
      </form>
    </Drawer>
  );
}
