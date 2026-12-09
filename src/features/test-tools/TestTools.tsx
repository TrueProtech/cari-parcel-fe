import { useState } from 'react';
import { PageHeader } from '@/components/layout/AppShell';
import { Pill } from '@/components/ui';
import '@/components/billing/billing.css';
import { BillingTab } from './BillingTab';
import { ParcelsTab } from './ParcelsTab';

// TEMPORARY test tools. Delete this folder plus its route and nav item when done.

const TABS = { billing: 'Billing', parcels: 'Parcels' } as const;
type Tab = keyof typeof TABS;

export default function TestTools() {
  const [tab, setTab] = useState<Tab>('billing');
  return (
    <>
      <PageHeader crumb="Super Admin / Test Tools" title="Test Tools" sub={<Pill tone="amber">TEMP</Pill>}>
        <div role="tablist" style={{ display: 'flex', gap: 8, alignSelf: 'center' }}>
          {(Object.keys(TABS) as Tab[]).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} className={`btn${tab === t ? ' btn-primary' : ''}`} onClick={() => setTab(t)}>
              {TABS[t]}
            </button>
          ))}
        </div>
      </PageHeader>
      {tab === 'billing' ? <BillingTab /> : <ParcelsTab />}
    </>
  );
}
