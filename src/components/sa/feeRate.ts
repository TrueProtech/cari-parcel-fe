import { useQuery } from '@tanstack/react-query';
import { api } from '@/api';

/** Fallback system fee per parcel received (design: "× RM0.20"). */
export const DEFAULT_FEE_RATE = 0.2;

/** Current system fee per parcel (Billing settings) — drives the "System Revenue" KPI. */
export function useFeeRate(): number {
  const q = useQuery({ queryKey: ['sa', 'billing', 'settings'], queryFn: () => api.saBillingSettings(), staleTime: 60_000 });
  return q.data?.rate ?? DEFAULT_FEE_RATE;
}
