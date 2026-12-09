import { useState, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { Card, ConfirmDialog } from '@/components/ui';

/** A Test Tools card. `locked` greys it out and disables every control until the user picks something above. */
export function Section({ title, desc, locked, children }: { title: string; desc: ReactNode; locked?: string; children: ReactNode }) {
  return (
    <Card ruled title={title} className={locked ? 'tt-locked' : ''}>
      <p className="tt-desc">{desc}</p>
      {locked && (
        <p className="tt-lock">
          <Icon name="info" size={14} strokeWidth={2} />
          {locked}
        </p>
      )}
      <fieldset className="tt-fieldset" disabled={!!locked}>
        {children}
      </fieldset>
    </Card>
  );
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="tt-panel">
      <p className="tt-panel-head">{title}</p>
      {children}
    </div>
  );
}

export type PresetDef = { title: string; desc: string; run: () => void };

/** Presets and a custom form as two tabs. A preset asks for confirmation before it creates anything. */
export function CreatePanel({ presets, custom, target, busy }: { presets: PresetDef[]; custom: ReactNode; target: string; busy: boolean }) {
  const [mode, setMode] = useState<'presets' | 'custom'>('presets');
  const [pending, setPending] = useState<PresetDef | null>(null);
  return (
    <div className="tt-body">
      <div role="tablist" aria-label="How to create" className="tt-seg">
        {(['presets', 'custom'] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}>
            {m === 'presets' ? 'Presets' : 'Custom'}
          </button>
        ))}
      </div>
      {mode === 'presets' ? (
        <div className="tt-panel tt-presets">
          {presets.map((p) => (
            <button key={p.title} type="button" className="tt-preset" disabled={busy} onClick={() => setPending(p)}>
              <span className="tt-preset-text">
                <b>{p.title}</b>
                <span>{p.desc}</span>
              </span>
              <Icon name="plus" size={16} strokeWidth={2} />
            </button>
          ))}
        </div>
      ) : (
        <div className="tt-panel">{custom}</div>
      )}
      <ConfirmDialog
        open={!!pending}
        onCancel={() => setPending(null)}
        onConfirm={() => { pending?.run(); setPending(null); }}
        busy={busy}
        tone="warning"
        title={`Create "${pending?.title}"?`}
        confirmLabel="Yes, create it"
        message={<>{pending?.desc} This adds test data to <strong>{target}</strong>.</>}
      />
    </div>
  );
}
