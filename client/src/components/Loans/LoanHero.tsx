import { useTranslation } from 'react-i18next';
import LoanFlow from '../visuals/LoanFlow';
import { CountUp, StatChip } from '../ui';

export interface LoanHeroProps {
  state: 'active' | 'closed';
  paid: number;
  remaining: number;
  emi: number;
  /** Month the loan ends (active) or closed (closed), already formatted. */
  monthLabel: string;
  /** Final prepayment, when there is one (closed state sub line). */
  prepayAmount?: number;
  interestPaid: number;
  format: (n: number) => string;
  celebrate: boolean;
  onCelebrated: () => void;
  homeLabel?: string;
  bankLabel?: string;
  loanKind?: 'home' | 'other';
}

/** Hero card: the flow scene plus the facts. Closed loans show "Loan fully paid" instead of the monthly EMI. */
export default function LoanHero({ state, paid, remaining, emi, monthLabel, prepayAmount, interestPaid, format, celebrate, onCelebrated, homeLabel, bankLabel, loanKind }: LoanHeroProps) {
  const { t } = useTranslation();
  const closed = state === 'closed';
  const total = paid + remaining;
  const pct = total > 0 ? Math.round((paid / total) * 100) : 0;
  return (
    <section className={`ln-glass ln-hero pp-spot${closed ? ' is-ok' : ''}`} data-testid="loan-hero" aria-labelledby="ln-hero-h">
      <div className="ln-hero__scene">
        <LoanFlow
          paid={paid}
          remaining={remaining}
          emi={emi}
          format={format}
          state={state}
          celebrate={celebrate}
          onCelebrated={onCelebrated}
          homeLabel={homeLabel}
          bankLabel={bankLabel}
          loanKind={loanKind}
        />
      </div>
      <div className="ln-hero__facts">
        {closed ? (
          <>
            <h2 id="ln-hero-h" className="ln-hero__title">{t('loansV11.paidOffTitle')}</h2>
            <p className="ln-hero__sub">
              {prepayAmount && prepayAmount > 0
                ? t('loansV11.paidOffSub', { month: monthLabel, amount: format(prepayAmount) })
                : t('loansV11.paidOffSubPlain', { month: monthLabel })}
            </p>
            <div className="ln-stats">
              <StatChip label={t('loansV11.statTotalRepaid')} value={format(paid)} tone="ok" testId="loan-stat-paid" />
              <StatChip label={t('loansV11.statClosedOn')} value={monthLabel} testId="loan-stat-closed" />
              <StatChip label={t('loansV11.statInterestPaid')} value={format(interestPaid)} testId="loan-stat-interest" />
            </div>
          </>
        ) : (
          <>
            <h2 id="ln-hero-h" className="ln-hero__title">
              <CountUp value={pct} duration={700} format={(n) => t('loansV11.repaidPct', { pct: Math.round(n) })} />
            </h2>
            <div className="ln-stats">
              <StatChip label={t('loans.statEmi')} value={format(emi)} testId="loan-stat-emi" />
              <StatChip label={t('loans.statPaid')} value={format(paid)} tone="ok" testId="loan-stat-paid" />
              <StatChip label={t('loans.statRemaining')} value={format(remaining)} testId="loan-stat-remaining" />
            </div>
            <p className="ln-hero__sub">{t('loansV11.endsOn', { month: monthLabel })}</p>
          </>
        )}
      </div>
    </section>
  );
}
