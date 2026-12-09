import { lazy, Suspense, type ComponentType } from 'react';
import { createBrowserRouter, useNavigate } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { ADMIN_NAV, SA_NAV } from '@/app/nav';
import { RequireRole, RootRedirect, initials, useAuth } from '@/app/auth';
import { NotFound, RouteError } from '@/app/RouteError';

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
  const onLogout = useLogout();
  const name = user?.name ?? '';
  return <AppShell nav={ADMIN_NAV} subtitle="Parcel Management KM" homeTo="/dashboard" user={{ name, initials: initials(name) }} onLogout={onLogout} />;
}

function SuperAdminLayout() {
  const onLogout = useLogout();
  return (
    <AppShell
      nav={SA_NAV}
      subtitle="Super Admin"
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
            element: <AdminLayout />,
            children: [
              { path: '/dashboard', element: page(() => import('@/pages/admin/Dashboard')) },
              { path: '/parcels', element: page(() => import('@/pages/admin/Parcels')) },
              { path: '/daily-report', element: page(() => import('@/pages/admin/DailyReport')) },
              { path: '/billing', element: page(() => import('@/pages/admin/Billing')) },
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
            element: <SuperAdminLayout />,
            children: [
              { index: true, element: page(() => import('@/pages/sa/Home')) },
              { path: 'locations', element: page(() => import('@/pages/sa/Locations')) },
              { path: 'locations/:id', element: page(() => import('@/pages/sa/Location')) },
              { path: 'parcels', element: page(() => import('@/pages/sa/Parcels')) },
              { path: 'daily-report', element: page(() => import('@/pages/sa/Report')) },
              { path: 'billing', element: page(() => import('@/pages/sa/Billing')) },
              { path: 'users', element: page(() => import('@/pages/sa/Users')) },
            ],
          },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
