import { liveApi } from './live';
import { mockApi } from './mock';

/** The real backend by default; VITE_USE_MOCK=true opts into mock data for local work. */
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

// Never mixes in mock data: on live, anything the backend does not serve shows as empty.
export const api: typeof liveApi = USE_MOCK ? mockApi : liveApi;

export * from './types';
export { ApiError } from './http';
export { fillDays, daysSince, GRACE_DAYS } from './dates';
