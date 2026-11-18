import type { IconName } from '@/components/Icon';

export interface NavItem {
  to: string;
  label: string;
  icon: IconName;
}

/** Admin area — HANDOVER §5. */
export const ADMIN_NAV: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/parcels', label: 'Parcels', icon: 'parcel' },
  { to: '/daily-report', label: 'Daily Report', icon: 'report' },
  { to: '/users', label: 'Users', icon: 'users' },
  { to: '/configuration', label: 'Configuration', icon: 'config' },
];

/** Super Admin area — HANDOVER §15.2. */
export const SA_NAV: NavItem[] = [
  { to: '/super-admin', label: 'Home', icon: 'home' },
  { to: '/super-admin/locations', label: 'Locations', icon: 'pin' },
  { to: '/super-admin/parcels', label: 'Parcels', icon: 'parcel' },
  { to: '/super-admin/daily-report', label: 'Daily Report', icon: 'report' },
  { to: '/super-admin/users', label: 'Users', icon: 'users' },
];
