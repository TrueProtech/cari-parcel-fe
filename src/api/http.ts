import type { FieldErrors } from './types';

/** Base URL of the Laravel app. Empty = same origin (use the Vite proxy in dev). */
export const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '';

export class ApiError extends Error {
  status: number;
  /** First message per field from a Laravel 422 response. */
  fieldErrors: FieldErrors;

  constructor(status: number, message: string, fieldErrors: FieldErrors = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

function readCookie(name: string) {
  const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : null;
}

let csrfReady: Promise<void> | null = null;
/** Laravel Sanctum: fetch the XSRF-TOKEN cookie once before the first write. */
function ensureCsrf() {
  csrfReady ??= fetch(`${API_BASE}/sanctum/csrf-cookie`, { credentials: 'include' }).then(() => undefined);
  return csrfReady;
}

type Params = Record<string, string | number | boolean | undefined | null>;

function qs(params?: Params) {
  if (!params) return '';
  const u = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') u.append(k, String(v));
  });
  const s = u.toString();
  return s ? `?${s}` : '';
}

async function request<T>(method: 'GET' | 'POST', path: string, opts: { params?: Params; body?: Record<string, unknown> } = {}): Promise<T> {
  if (method !== 'GET') await ensureCsrf();
  const headers: Record<string, string> = { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
  const xsrf = readCookie('XSRF-TOKEN');
  if (xsrf) headers['X-XSRF-TOKEN'] = xsrf;
  let body: BodyInit | undefined;
  if (opts.body) {
    // Live endpoints read classic form posts.
    const fd = new FormData();
    Object.entries(opts.body).forEach(([k, v]) => v !== undefined && v !== null && fd.append(k, String(v)));
    body = fd;
  }

  const res = await fetch(`${API_BASE}${path}${qs(opts.params)}`, { method, headers, body, credentials: 'include' });
  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    const fieldErrors: FieldErrors = {};
    if (res.status === 422 && data?.errors) {
      Object.entries(data.errors as Record<string, string[]>).forEach(([k, v]) => (fieldErrors[k] = v[0]));
    }
    if (res.status === 401 || res.status === 419) window.dispatchEvent(new Event('pms:unauthenticated'));
    throw new ApiError(res.status, data?.message ?? res.statusText, fieldErrors);
  }
  return data as T;
}

export const http = {
  get: <T>(path: string, params?: Params) => request<T>('GET', path, { params }),
  post: <T>(path: string, body?: Record<string, unknown>) => request<T>('POST', path, { body }),
};
