import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

/** Runs `run` once when the URL has `?<key>=1` (dashboard quick actions), then clears that param. Other params stay. */
export function useActionFromQuery(key: string, run: () => void): void {
  const [params, setParams] = useSearchParams();
  const runRef = useRef(run);
  runRef.current = run;
  const wanted = params.get(key) === '1';
  useEffect(() => {
    if (!wanted) return;
    runRef.current();
    const next = new URLSearchParams(params);
    next.delete(key);
    setParams(next, { replace: true });
  }, [wanted, key, params, setParams]);
}
