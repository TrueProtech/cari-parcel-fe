import { useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, daysSince, GRACE_DAYS, type SaParcel } from '@/api';
import { Icon } from '@/components/Icon';
import { ConfirmDialog, StatusPill, useToast } from '@/components/ui';
import './sa.css';

/** Right-side drawer shell (460px; full width on phone). Esc or overlay click closes (§15.3). */
export function Drawer({ open, onClose, labelledBy, children }: { open: boolean; onClose: () => void; labelledBy: string; children: ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="drw-ov" />
        <Dialog.Content className="drw" aria-labelledby={labelledBy} aria-describedby={undefined}>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function DrawerHead({ kicker, title, titleId, sub, onClose }: { kicker: string; title: ReactNode; titleId: string; sub?: ReactNode; onClose: () => void }) {
  return (
    <div className="drw-head">
      <div>
        <span className="kvl">{kicker}</span>
        <Dialog.Title asChild>
          <h2 id={titleId}>{title}</h2>
        </Dialog.Title>
        {sub}
      </div>
      <button type="button" className="drw-x" onClick={onClose} aria-label="Close">
        <Icon name="close" size={16} strokeWidth={2} />
      </button>
    </div>
  );
}

const dash = (v: string | null | undefined) => v || '—';

/** Parcel drawer: status, overdue banner, timeline, 10-field grid, Delete / Close (§15.3). */
export function ParcelDrawer({ parcel, onClose }: { parcel: SaParcel | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const del = useMutation({
    mutationFn: (id: number) => api.saDeleteParcel(id),
    onSuccess: () => {
      toast.success('Parcel deleted', 'The parcel record has been removed.');
      qc.invalidateQueries({ queryKey: ['sa'] });
      setConfirm(false);
      onClose();
    },
    onError: () => toast.error(),
  });

  const p = parcel;
  const days = p ? daysSince(p.dateAdded) : 0;
  const overdue = !!p && p.status === 'Collection' && days >= GRACE_DAYS;
  const done = p?.status === 'Completed';

  return (
    <>
      <Drawer open={!!p} onClose={onClose} labelledBy="dp-title">
        {p && (
          <>
            <DrawerHead
              kicker="Parcel details"
              title={<span className="num" style={{ color: 'var(--link)' }}>{p.trackingNum}</span>}
              titleId="dp-title"
              onClose={onClose}
              sub={
                <span className="drw-sub">
                  <StatusPill status={p.status} />
                  <span>{p.locationName} · ID {p.id}</span>
                </span>
              }
            />
            <div className="drw-body">
              {overdue && (
                <div role="note" className="drw-alert">
                  <Icon name="alert" size={16} strokeWidth={1.8} />
                  <span>In collection for {days} days, past the {GRACE_DAYS}-day grace period. Late charges apply.</span>
                </div>
              )}
              <div className="drw-tl">
                <span className="kvl">Timeline</span>
                <div>
                  <span className="rail"><span className="dot" /><span className="line" /></span>
                  <span className="txt"><b>Added</b><small className="num">{p.dateAdded} · by {p.addedBy}</small></span>
                </div>
                <div>
                  <span className="rail"><span className={`dot ${done ? 'done' : 'wait'}`} /></span>
                  <span className="txt">
                    <b>{done ? 'Received' : 'Awaiting collection'}</b>
                    <small className="num">{done ? `${p.dateProcessed} · by ${dash(p.processedBy)}` : days ? `${days} days in collection` : 'Added today'}</small>
                  </span>
                </div>
              </div>
              <div className="drw-grid">
                <Kv k="Parcel ID" v={p.id} />
                <Kv k="Location" v={p.locationName} />
                <Kv k="Shelf Location" v={p.location} />
                <Kv k="Matric No." v={dash(p.matricNum)} />
                <Kv k="Amount (RM)" v={p.amount.toFixed(2)} />
                <Kv k="Total Paid (RM)" v={p.paid.toFixed(2)} />
                <Kv k="Added By" v={p.addedBy} />
                <Kv k="Processed By" v={dash(p.processedBy)} />
                <Kv k="Date Added" v={p.dateAdded} />
                <Kv k="Date Processed" v={dash(p.dateProcessed)} />
              </div>
            </div>
            <div className="drw-foot">
              <button type="button" className="btn" style={{ color: 'var(--red)' }} onClick={() => setConfirm(true)}>Delete parcel</button>
              <button type="button" className="btn btn-primary" style={{ marginLeft: 'auto', padding: '0 20px' }} onClick={onClose}>Close</button>
            </div>
          </>
        )}
      </Drawer>
      <ConfirmDialog
        open={confirm}
        busy={del.isPending}
        onCancel={() => setConfirm(false)}
        onConfirm={() => p && del.mutate(p.id)}
        message={<>You are about to delete parcel '<strong>{p?.trackingNum}</strong>'. This cannot be undone.</>}
      />
    </>
  );
}

export function Kv({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="kv">
      <span className="kvl">{k}</span>
      <span className="kvv">{v}</span>
    </div>
  );
}
