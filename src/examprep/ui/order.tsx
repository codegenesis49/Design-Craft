// Quick Marks shows answer options in a different order in every test. The
// stored answer always uses the option's place in the question, so the order
// on screen never affects marking.
import { createContext, useContext, useMemo } from 'react';
import { shuffle } from '../support';

export const Seed = createContext('');

/** Orders that carry meaning stay as written: "Both of these", A B C, 1 2 3. */
const FIXED = /^(both|neither|all|none)\b|\b(of (these|the above)|above)\b/i;
export const keepsOrder = (options: string[]) =>
  options.some((o) => FIXED.test(o)) || options.every((o) => /^(figure |diagram |label |node )?[A-H]$/i.test(o)) || options.every((o) => /^[£$]?\d/.test(o));

export function useOrder(options: string[], name: string): number[] {
  const seed = useContext(Seed);
  return useMemo(() => {
    const plain = options.map((_, i) => i);
    return seed && !keepsOrder(options) ? shuffle(plain, `${seed}:${name}`) : plain;
  }, [options, name, seed]);
}
/** The same for a word bank. */
export function useMixed(words: string[] | undefined, name: string): string[] {
  const list = words ?? NONE;
  const order = useOrder(list, name);
  return useMemo(() => order.map((i) => list[i]), [order, list]);
}
const NONE: string[] = [];
