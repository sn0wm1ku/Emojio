// Hand-rolled Option and Result, per the handbook's TypeScript style guide.

export type Option<T> = { readonly some: true; readonly value: T } | { readonly some: false };

export const some = <T>(value: T): Option<T> => ({ some: true, value });

export const none: Option<never> = { some: false };

// Boundary helper: converts a platform "maybe missing" value into an Option.
export const fromNullable = <T>(value: T | null | undefined): Option<T> =>
  value === null || value === undefined ? none : some(value);

// Errors are always a flat array; each layer appends its own context.
export type Result<T, E> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: readonly E[] };
