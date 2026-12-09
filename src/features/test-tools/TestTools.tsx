import { useState } from 'react';
import { PageHeader } from '@/components/layout/AppShell';
import { Pill } from '@/components/ui';
import '@/components/billing/billing.css';
import './test-tools.css';
import { BillingTab } from './BillingTab';
import { ParcelsTab } from './ParcelsTab';

// TEMPORARY test tools. Delete this folder plus its route and nav item when done.

const TABS = {
  billing: { label: 'Billing', desc: 'Invoices, payments, suspension' },
  parcels: { label: 'Parcels', desc: 'Fake parcels per location' },
} as const;
type Tab = keyof typeof TABS;

export default function TestTools() {
  const [tab, setTab] = useState<Tab>('billing');
  return (
    <>
      <PageHeader
        title={<span className="loc-h1">Test Tools <Pill tone="amber">TEMP</Pill></span>}
        sub="Create fake test data on the live backend to see how the app reacts. Test data is marked as test and can be deleted here."
      />
      <div role="tablist" aria-label="Test area" className="tt-tabs">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className="tt-tab" onClick={() => setTab(t)}>
            <b>{TABS[t].label}</b>
            <span>{TABS[t].desc}</span>
          </button>
        ))}
      </div>
      {tab === 'billing' ? <BillingTab /> : <ParcelsTab />}
    </>
  );
}
