import { useEffect, useRef } from 'react';

export interface CoveredTickProps {
  state: 'all' | 'some' | 'none';
  label: string;
  testId: string;
  onChange: (covered: boolean) => void;
}

/** 44px "Paid as planned" checkbox that sits beside a row or group header (never inside its button). `some` shows indeterminate. */
export default function CoveredTick({ state, label, testId, onChange }: CoveredTickProps) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = state === 'some'; }, [state]);
  return (
    <label className="pp-exp-tick" title={label}>
      <input
        ref={ref}
        type="checkbox"
        className="pp-exp-tick__box"
        data-testid={testId}
        aria-label={label}
        aria-checked={state === 'some' ? 'mixed' : state === 'all'}
        checked={state === 'all'}
        onChange={() => onChange(state !== 'all')}
      />
    </label>
  );
}
