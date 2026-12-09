import { lazy, Suspense, type ComponentType, type MouseEvent, type ReactNode } from 'react';
import { createBrowserRouter, Navigate, useNavigate } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { useToast } from '@/components/ui';
import { ADMIN_NAV, SA_NAV, type NavItem } from '@/app/nav';
import { RequireRole, RootRedirect, initials, useAuth } from '@/app/auth';
import { isBillingOwner } from '@/app/authContext';
import { NotFound, RouteError } from '@/app/RouteError';
import { EnglishOnly } from '@/i18n/EnglishOnly';
import { useTranslation } from 'react-i18next';

// Pages are code-split; charts and export libs stay out of the first load.
const page = (load: () => Promise<{ default: ComponentType }>) => {
  const C = lazy(load);
  return (
    <Suspense fallback={null}>
      <C />
    </Suspense>
  );
};

function useLogout() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  return async () => {
    await logout();
    navigate('/login', { replace: true });
  };
}

function AdminLayout() {
  const { user } = useAuth();
  const toast = useToast();
  const { t } = useTranslation();
  const onLogout = useLogout();
  const name = user?.name ?? '';
  const nav = isBillingOwner(user) ? ADMIN_NAV : ADMIN_NAV.filter((n) => n.to !== '/billing');
  // A suspended owner can only reach Billing.
  const onNavClick = (item: NavItem, e: MouseEvent) => {
    if (!user?.suspended || item.to === '/billing') return;
    e.preventDefault();
    toast.error(t('toast.suspendedTitle'), t('toast.suspendedBody'));
  };
  return <AppShell nav={nav} subtitle={t('shell.subtitleAdmin')} homeTo="/dashboard" user={{ name, initials: initials(name) }} onLogout={onLogout} onNavClick={onNavClick} />;
}

function OwnerOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return isBillingOwner(user) ? children : <Navigate to="/dashboard" replace />;
}

function SuperAdminLayout() {
  const { t } = useTranslation();
  const onLogout = useLogout();
  return (
    <AppShell
      nav={SA_NAV}
      subtitle={t('shell.subtitleSa')}
      homeTo="/super-admin"
      user={{ name: 'Super Admin', initials: 'SA', caption: 'All locations' }}
      onLogout={onLogout}
    />
  );
}


export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <RootRedirect /> },
      { path: '/login', element: page(() => import('@/pages/auth/Login')) },
      { path: '/track', element: page(() => import('@/pages/public/Tracker')) },
      {
        element: <RequireRole role="admin" />,
        children: [
          {
            // ponytail: English until the merchant pages are translated (i18n phase 2)
            element: <EnglishOnly><AdminLayout /></EnglishOnly>,
            children: [
              { path: '/dashboard', element: page(() => import('@/pages/admin/Dashboard')) },
              { path: '/parcels', element: page(() => import('@/pages/admin/Parcels')) },
              { path: '/daily-report', element: page(() => import('@/pages/admin/DailyReport')) },
              { path: '/billing', element: <OwnerOnly>{page(() => import('@/pages/admin/Billing'))}</OwnerOnly> },
              { path: '/users', element: page(() => import('@/pages/admin/Users')) },
              { path: '/configuration', element: page(() => import('@/pages/admin/Configuration')) },
              ...(import.meta.env.DEV ? [{ path: '/dev/ui', element: page(() => import('@/pages/dev/UiGallery')) }] : []),
            ],
          },
        ],
      },
      {
        element: <RequireRole role="super_admin" />,
        children: [
          {
            path: '/super-admin',
            element: <EnglishOnly><SuperAdminLayout /></EnglishOnly>,
            children: [
              { index: true, element: page(() => import('@/pages/sa/Home')) },
              { path: 'locations', element: page(() => import('@/pages/sa/Locations')) },
              { path: 'locations/:id', element: page(() => import('@/pages/sa/Location')) },
              { path: 'parcels', element: page(() => import('@/pages/sa/Parcels')) },
              { path: 'daily-report', element: page(() => import('@/pages/sa/Report')) },
              { path: 'merchants', element: page(() => import('@/pages/sa/Merchants')) },
              { path: 'billing', element: page(() => import('@/pages/sa/Billing')) },
              { path: 'billing/:id', element: page(() => import('@/pages/sa/BillingAccount')) },
              { path: 'users', element: page(() => import('@/pages/sa/Users')) },
              { path: 'test-tools', element: page(() => import('@/features/test-tools/TestTools')) },
            ],
          },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
