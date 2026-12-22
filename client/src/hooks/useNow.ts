import { useEffect, useState } from 'react';

/** The current time, refreshed every `everyMs` (recursive `setTimeout`, cleaned up on unmount). */
export function useNow(everyMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let id: number;
    const tick = () => { setNow(new Date()); id = window.setTimeout(tick, everyMs); };
    id = window.setTimeout(tick, everyMs);
    return () => window.clearTimeout(id);
  }, [everyMs]);
  return now;
}
