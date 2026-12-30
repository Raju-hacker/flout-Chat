import { useEffect, useState } from 'react';

/** Re-renders every few seconds so "last seen 2 min ago" stays current. */
export function useTick(ms = 15_000) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set(n => n + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}
