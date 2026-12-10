import type { IconName } from '@/components/Icon';
import type { common } from '@/i18n/locales/en/common';

export interface NavItem {
  to: string;
  labelKey: `nav.${keyof typeof common.nav}`;
  /** Shared icon name, or 'receipt' (Billing; drawn by AppShell). */
  icon: IconName | 'receipt';
  badge?: string;
}

/** Admin area — HANDOVER §5 (+ Billing, design-source Billing.dc.html). */
export const ADMIN_NAV: NavItem[] = [
  { to: '/dashboard', labelKey: 'nav.dashboard', icon: 'dashboard' },
  { to: '/parcels', labelKey: 'nav.parcels', icon: 'parcel' },
  { to: '/daily-report', labelKey: 'nav.dailyReport', icon: 'report' },
  { to: '/billing', labelKey: 'nav.billing', icon: 'receipt' },
  { to: '/users', labelKey: 'nav.users', icon: 'users' },
  { to: '/configuration', labelKey: 'nav.configuration', icon: 'config' },
];

/** Super Admin area — HANDOVER §15.2 (+ Billing, design-source SA-Billing.dc.html). */
export const SA_NAV: NavItem[] = [
  { to: '/super-admin', labelKey: 'nav.home', icon: 'home' },
  { to: '/super-admin/locations', labelKey: 'nav.locations', icon: 'pin' },
  { to: '/super-admin/parcels', labelKey: 'nav.parcels', icon: 'parcel' },
  { to: '/super-admin/daily-report', labelKey: 'nav.dailyReport', icon: 'report' },
  { to: '/super-admin/merchants', labelKey: 'nav.merchants', icon: 'pin' },
  { to: '/super-admin/billing', labelKey: 'nav.billing', icon: 'receipt' },
  { to: '/super-admin/users', labelKey: 'nav.users', icon: 'users' },
  { to: '/super-admin/test-tools', labelKey: 'nav.testTools', icon: 'config', badge: 'TEMP' },
];
