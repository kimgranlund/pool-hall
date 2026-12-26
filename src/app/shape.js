// Checks for data read back from the device (JSON), built from the type they must match. Fields written as
// `@satisfies {Fields<T>}` need exactly one check per field of T, optional ones included, so a field added to or taken
// from a saved type fails `npm run check` until its reader follows. A check only answers yes or no; the caller decides
// what a refused save means.

/** Whether a value read from JSON is a T. @template T @typedef {(v: any) => v is T} Is */
/** One check for every field of T. @template T @typedef {{ [K in keyof T]-?: Is<T[K]> }} Fields */

export const num = /** @type {Is<number>} */ (v => typeof v === 'number' && Number.isFinite(v));
/** A count: a finite number of 0 or more. */
export const count = /** @type {Is<number>} */ (v => num(v) && v >= 0);
export const str = /** @type {Is<string>} */ (v => typeof v === 'string');
export const bool = /** @type {Is<boolean>} */ (v => typeof v === 'boolean');
export const nil = /** @type {Is<null>} */ (v => v === null);

/** One of these values, compared exactly. @template {string | number} T @param {...T} xs */
export const lit = (...xs) => /** @type {Is<T>} */ (v => xs.includes(v));
/** A key of a table, so a union with a Record over it is covered whole. @template {string} K @param {Readonly<Record<K, unknown>>} table */
export const keyOf = table => /** @type {Is<K>} */ (v => typeof v === 'string' && Object.hasOwn(table, v));
/** @template T @param {Is<T>} is */
export const nullable = is => /** @type {Is<T | null>} */ (v => v === null || is(v));
/** May be missing. @template T @param {Is<T>} is */
export const optional = is => /** @type {Is<T | undefined>} */ (v => v === undefined || is(v));
/** @template T @param {Is<T>} is */
export const list = is => /** @type {Is<T[]>} */ (v => Array.isArray(v) && v.every(is));
/** A list of exactly these, in order. @template {unknown[]} T @param {{ [K in keyof T]: Is<T[K]> }} each */
export const tuple = (...each) => /** @type {Is<T>} */ (v => Array.isArray(v) && v.length === each.length && each.every((is, i) => is(v[i])));
/** An object with every field of T checked; fields T does not have are ignored. @template {object} T @param {Fields<T>} fields */
export const obj = fields => /** @type {Is<T>} */ (v => !!v && typeof v === 'object' && Object.entries(fields).every(([k, is]) => is(v[k])));
/** A check, then a rule its type cannot say. @template T @param {Is<T>} is @param {(v: T) => boolean} rule */
export const where = (is, rule) => /** @type {Is<T>} */ (v => is(v) && rule(v));
