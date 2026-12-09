import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { api, type AuthUser, type Role } from '@/api';
import { AuthCtx as Ctx, useAuth } from './authContext';
import { EnglishOnly } from '@/i18n/EnglishOnly';
import { Suspended } from './RouteError';

export { useAuth };

/** Where each role lands after sign-in (HANDOVER §15.1). */
export const homeFor = (u: Pick<AuthUser, 'role' | 'suspended' | 'billingOwner'>) =>
  u.role === 'super_admin' ? '/super-admin' : u.suspended && u.billingOwner ? '/billing' : '/dashboard';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);
  const [suspended, setSuspended] = useState<string | null>(null);
  const qc = useQueryClient();

  useEffect(() => {
    api.me().then((u) => {
      setUser(u);
      setReady(true);
    });
    const onExpired = () => {
      setUser(null);
      setSuspended(null);
    };
    // The owner keeps access to Billing; everyone else gets the suspended screen.
    const onSuspended = (e: Event) => {
      const message = (e as CustomEvent<{ message: string }>).detail.message;
      setUser((u) => (u?.billingOwner ? { ...u, suspended: true } : u));
      setSuspended((cur) => cur ?? message);
    };
    window.addEventListener('pms:unauthenticated', onExpired);
    window.addEventListener('pms:suspended', onSuspended);
    return () => {
      window.removeEventListener('pms:unauthenticated', onExpired);
      window.removeEventListener('pms:suspended', onSuspended);
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const u = await api.login(username, password);
    // Drop the previous account's cached data and suspension.
    qc.clear();
    setSuspended(null);
    setUser(u);
    return u;
  }, [qc]);

  const logout = useCallback(async () => {
    await api.logout();
    qc.clear();
    setUser(null);
    setSuspended(null);
  }, [qc]);

  const refresh = useCallback(async () => {
    setUser(await api.me());
  }, []);

  return <Ctx.Provider value={{ user, ready, suspended, login, logout, refresh }}>{children}</Ctx.Provider>;
}

/** Route guard: signed in + correct role, else redirect. A suspended owner only gets Billing. */
export function RequireRole({ role }: { role: Role }) {
  const { user, ready, suspended, logout } = useAuth();
  const location = useLocation();
  if (!ready) return null;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (user.role !== role) return <Navigate to={homeFor(user)} replace />;
  if (user.suspended && user.billingOwner) {
    if (location.pathname !== '/billing') return <Navigate to="/billing" replace />;
  } else if (suspended) {
    const screen = <Suspended message={suspended} onSignOut={logout} />;
    return role === 'super_admin' ? <EnglishOnly>{screen}</EnglishOnly> : screen;
  }
  return <Outlet />;
}

export function RootRedirect() {
  const { user, ready } = useAuth();
  if (!ready) return null;
  return <Navigate to={user ? homeFor(user) : '/login'} replace />;
}

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
