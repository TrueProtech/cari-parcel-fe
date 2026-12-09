import { createContext, useContext } from 'react';
import type { AuthUser } from '@/api';

interface AuthApi {
  user: AuthUser | null;
  ready: boolean;
  /** Suspension message for a user who is not the billing owner; null when not blocked. */
  suspended: string | null;
  login: (username: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  /** Re-read the signed-in user, e.g. after a suspension is lifted. */
  refresh: () => Promise<void>;
}

/** Only the admin who owns the bill sees Billing. */
export const isBillingOwner = (u: AuthUser | null) => !!u && u.level === 'admin' && u.billingOwner;

// Kept apart from auth.tsx so hot reloads don't recreate the context.
export const AuthCtx = createContext<AuthApi | null>(null);

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
