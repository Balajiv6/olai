import { useCountUp } from '../../hooks/useCountUp';

export interface CountUpProps {
  value: number;
  /** Formats the number (currency, locale integer, percent). Symbols never live in this component. */
  format?: (n: number) => string;
  duration?: number;
  decimals?: number;
  className?: string;
}

/**
 * Animated number. Assistive technology (and tests) read the final value from a visually hidden twin;
 * the animated text is `aria-hidden`. While idle only one span is rendered.
 */
export default function CountUp({ value, format = (n) => String(n), duration, decimals, className }: CountUpProps) {
  const shown = useCountUp(value, { duration, decimals });
  if (shown === value) return <span className={className}>{format(value)}</span>;
  return (
    <>
      <span className={className} aria-hidden="true">{format(shown)}</span>
      <span className="pp-sr">{format(value)}</span>
    </>
  );
}
