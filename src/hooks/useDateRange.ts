import { useState } from 'react';
import { startOfDay, subDays } from 'date-fns';
import type { DateRange } from '@/components/ui';

/** Default filter window: the last 30 days up to today. */
export const defaultRange = (): DateRange => {
  const end = startOfDay(new Date());
  return { start: subDays(end, 30), end };
};

/** Draft range in the field; applied only on Filter. Reset restores and applies the default. */
export function useAppliedRange(initial: DateRange) {
  const [draft, setDraft] = useState(initial);
  const [applied, setApplied] = useState(initial);
  return {
    draft,
    setDraft,
    applied,
    apply: () => setApplied(draft),
    reset: () => {
      const r = defaultRange();
      setDraft(r);
      setApplied(r);
    },
  };
}
