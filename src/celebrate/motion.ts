import { useEffect, useState } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';
const matches = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.(QUERY).matches;

/** Follows the device's "reduce motion" setting. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(matches);
  useEffect(() => {
    const m = window.matchMedia?.(QUERY);
    if (!m) return;
    const change = () => setReduced(m.matches);
    m.addEventListener('change', change);
    return () => m.removeEventListener('change', change);
  }, []);
  return reduced;
}
