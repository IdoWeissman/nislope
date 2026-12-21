/**
 * The shape a translation must have: every key of the English strings, with any string allowed
 * where English has one, and functions taking the same arguments.
 */
export type Translation<T> = T extends string
  ? string
  : T extends (...args: infer A) => string
    ? (...args: A) => string
    : T extends readonly (infer U)[]
      ? readonly Translation<U>[]
      : { [K in keyof T]: Translation<T[K]> };
