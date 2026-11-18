import { liveApi } from './live';
import { mockApi } from './mock';

/** VITE_USE_MOCK=false switches to the real Laravel endpoints. Mock is the default. */
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';

export const api: typeof mockApi = USE_MOCK ? mockApi : (liveApi as typeof mockApi);

export * from './types';
export { ApiError } from './http';
export { fillDays, daysSince, GRACE_DAYS } from './dates';
