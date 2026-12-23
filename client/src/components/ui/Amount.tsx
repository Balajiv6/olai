import type { ReactNode } from 'react';
import { useMask } from '../../context/PrivacyContext';
import { MASK_TEXT } from '../../utils/privacy';

export interface AmountProps {
  /** The already formatted amount, for example the result of `formatCurrency`. */
  children: ReactNode;
  className?: string;
}

/** A money amount that shows the mask while privacy mode hides amounts. Use for every currency value. */
export default function Amount({ children, className }: AmountProps) {
  const { masked } = useMask();
  return (
    <span className={['pp-amount', className].filter(Boolean).join(' ')} data-masked={masked ? 'true' : undefined}>
      {masked ? MASK_TEXT : children}
    </span>
  );
}
