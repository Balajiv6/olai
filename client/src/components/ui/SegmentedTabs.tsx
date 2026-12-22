import { useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';

export interface SegmentedOption { value: string; label: ReactNode; testId?: string }
export interface SegmentedTabsProps {
  options: SegmentedOption[];
  value: string;
  onChange: (value: string) => void;
  size?: 'sm' | 'md';
  /** Full width (default). Set false for a compact inline control. */
  block?: boolean;
  ariaLabel?: string;
}

export default function SegmentedTabs({ options, value, onChange, size = 'md', block = true, ariaLabel }: SegmentedTabsProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const idx = Math.max(0, options.findIndex((o) => o.value === value));

  const move = (to: number) => {
    const n = options.length;
    const next = (to + n) % n;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); move(idx + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); move(idx - 1); }
    else if (e.key === 'Home') { e.preventDefault(); move(0); }
    else if (e.key === 'End') { e.preventDefault(); move(options.length - 1); }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`pp-seg pp-seg--${size}${block ? '' : ' pp-seg--inline'}`}
      style={{ '--n': options.length, '--i': idx } as CSSProperties}
      data-testid="segmented-tabs"
      onKeyDown={onKey}
    >
      <span className="pp-seg__thumb" aria-hidden="true" />
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => { refs.current[i] = el; }}
          type="button"
          role="tab"
          className="pp-seg__item"
          aria-selected={i === idx}
          tabIndex={i === idx ? 0 : -1}
          data-testid={o.testId ?? `segmented-tab-${o.value}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
