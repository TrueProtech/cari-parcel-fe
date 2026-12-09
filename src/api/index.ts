import { liveApi } from './live';
import { mockApi } from './mock';

/** VITE_USE_MOCK=false switches to the real backend. Mock is the default. */
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';

// Methods the backend does not serve yet fall back to mock data (shown with <SampleTag/>).
export const api: typeof mockApi = USE_MOCK ? mockApi : { ...mockApi, ...liveApi };

export * from './types';
export { ApiError } from './http';
export { fillDays, daysSince, GRACE_DAYS } from './dates';
