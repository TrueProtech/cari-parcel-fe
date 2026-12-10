export type Lang = 'en' | 'ms';

export const LANGS: readonly Lang[] = ['en', 'ms'];

/** Every leaf of T becomes a string: Malay files must have exactly the English keys. */
export type Messages<T> = { [K in keyof T]: T[K] extends string ? string : Messages<T[K]> };
