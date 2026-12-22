import { useEffect, useState } from 'react';
import './slimBar.css';

export interface SlimBarProps {
  planned: number;
  /** null = not entered yet (dashed track with the plan tick only). */
  actual: number | null;
  label: string;
  height?: number;
}

/** Thin planned-vs-actual bar: ok fill up to the plan, bad fill beyond it, ink tick at the plan. */
export default function SlimBar({ planned, actual, label, height = 6 }: SlimBarProps) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 40);
    return () => clearTimeout(id);
  }, []);
  const scale = Math.max(planned, actual ?? 0, 1);
  const pct = (n: number) => `${Math.max(0, Math.min(100, (n / scale) * 100))}%`;
  const pending = actual === null;
  const within = pending ? 0 : Math.min(actual, planned);
  const beyond = pending ? 0 : Math.max(0, actual - planned);
  return (
    <span
      className={`pp-slimbar${pending ? ' is-pending' : ''}${ready ? ' is-ready' : ''}`}
      role="img"
      aria-label={label}
      title={label}
      style={{ height }}
    >
      {!pending && (
        <>
          <span className="pp-slimbar__fill pp-slimbar__fill--ok" data-part="ok" style={{ width: pct(within) }} />
          {beyond > 0 && <span className="pp-slimbar__fill pp-slimbar__fill--bad" data-part="bad" style={{ insetInlineStart: pct(planned), width: pct(beyond) }} />}
        </>
      )}
      <span className="pp-slimbar__tick" style={{ insetInlineStart: pct(planned) }} />
    </span>
  );
}
