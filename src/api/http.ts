import type { FieldErrors } from './types';

/** Base URL of the backend. In dev, /backend is proxied by Vite (see vite.config.ts). */
export const API_BASE = import.meta.env.VITE_API_BASE ?? '';

export class ApiError extends Error {
  status: number;
  /** First message per field from a 422 validation response. */
  fieldErrors: FieldErrors;
  /** Machine-readable reason, e.g. ACCOUNT_SUSPENDED. */
  code?: string;

  constructor(status: number, message: string, fieldErrors: FieldErrors = {}, code?: string) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.code = code;
  }
}

const TOKEN_KEY = 'pms_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

type Params = Record<string, string | number | boolean | undefined | null>;
type Body = Record<string, unknown> | unknown[] | FormData;
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

function qs(params?: Params) {
  if (!params) return '';
  const u = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') u.append(k, String(v));
  });
  const s = u.toString();
  return s ? `?${s}` : '';
}

/** Accepts both { errors: { field: ['msg'] } } and { errors: { field: 'msg' } }. */
function toFieldErrors(errors: unknown): FieldErrors {
  const out: FieldErrors = {};
  if (errors && typeof errors === 'object' && !Array.isArray(errors)) {
    Object.entries(errors as Record<string, unknown>).forEach(([k, v]) => {
      const msg = Array.isArray(v) ? v[0] : v;
      if (typeof msg === 'string') out[k] = msg;
    });
  }
  return out;
}

async function request<T>(method: Method, path: string, opts: { params?: Params; body?: Body } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let body: BodyInit | undefined;
  if (opts.body instanceof FormData) {
    body = opts.body; // browser sets the multipart boundary
  } else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }

  const res = await fetch(`${API_BASE}${path}${qs(opts.params)}`, { method, headers, body });
  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    if (res.status === 401) {
      setToken(null);
      window.dispatchEvent(new Event('pms:unauthenticated'));
    }
    if (res.status === 403 && data?.code === 'ACCOUNT_SUSPENDED') {
      window.dispatchEvent(new CustomEvent('pms:suspended', { detail: { message: data.message } }));
    }
    throw new ApiError(res.status, data?.message ?? res.statusText, toFieldErrors(data?.errors), data?.code);
  }
  return data as T;
}

// Identical GETs already in flight share one request (StrictMode double effects, panels reading the same endpoint).
const inflight = new Map<string, Promise<unknown>>();
function sharedGet<T>(path: string, params?: Params): Promise<T> {
  const key = `${getToken()}|${path}${qs(params)}`;
  let p = inflight.get(key) as Promise<T> | undefined;
  if (!p) {
    p = request<T>('GET', path, { params }).finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

export const http = {
  get: sharedGet,
  post: <T>(path: string, body?: Body) => request<T>('POST', path, { body }),
  put: <T>(path: string, body?: Body) => request<T>('PUT', path, { body }),
  patch: <T>(path: string, body?: Body) => request<T>('PATCH', path, { body }),
  delete: <T>(path: string, params?: Params) => request<T>('DELETE', path, { params }),
};
