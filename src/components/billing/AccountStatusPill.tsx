import type { BillingAccount } from '@/api';
import { Pill } from '@/components/ui';
import { accountStatus } from './format';

export function AccountStatusPill({ a }: { a: BillingAccount }) {
  const tone = a.suspended ? 'red' : a.outstanding > 0 ? 'amber' : 'green';
  return (
    <Pill tone={tone} dot>
      {accountStatus(a)}
    </Pill>
  );
}
