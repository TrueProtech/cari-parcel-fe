import { liveApi } from './live';

/** The real backend by default; VITE_USE_MOCK=true opts into mock data for local work. */
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

// Never mixes in mock data: on live, anything the backend does not serve shows as empty.
// Loaded only in mock mode, so a live build does not ship the mock module.
export const api: typeof liveApi = USE_MOCK ? (await import('./mock')).mockApi : liveApi;

export * from './types';
export { ApiError } from './http';
export { fillDays, daysSince, GRACE_DAYS } from './dates';
