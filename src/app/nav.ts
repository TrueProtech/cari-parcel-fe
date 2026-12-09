import type { IconName } from '@/components/Icon';

export interface NavItem {
  to: string;
  label: string;
  /** Shared icon name, or 'receipt' (Billing; drawn by AppShell). */
  icon: IconName | 'receipt';
  badge?: string;
}

/** Admin area — HANDOVER §5 (+ Billing, design-source Billing.dc.html). */
export const ADMIN_NAV: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/parcels', label: 'Parcels', icon: 'parcel' },
  { to: '/daily-report', label: 'Daily Report', icon: 'report' },
  { to: '/billing', label: 'Billing', icon: 'receipt' },
  { to: '/users', label: 'Users', icon: 'users' },
  { to: '/configuration', label: 'Configuration', icon: 'config' },
];

/** Super Admin area — HANDOVER §15.2 (+ Billing, design-source SA-Billing.dc.html). */
export const SA_NAV: NavItem[] = [
  { to: '/super-admin', label: 'Home', icon: 'home' },
  { to: '/super-admin/locations', label: 'Locations', icon: 'pin' },
  { to: '/super-admin/parcels', label: 'Parcels', icon: 'parcel' },
  { to: '/super-admin/daily-report', label: 'Daily Report', icon: 'report' },
  { to: '/super-admin/merchants', label: 'Merchants', icon: 'pin' },
  { to: '/super-admin/billing', label: 'Billing', icon: 'receipt' },
  { to: '/super-admin/users', label: 'Users', icon: 'users' },
  { to: '/super-admin/test-tools', label: 'Test Tools', icon: 'config', badge: 'TEMP' },
];
