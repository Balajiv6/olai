import StatTile from './StatTile';

export interface HeroStatsProps {
  income: number;
  spent: number;
  /** "Actual" when real expenses were entered for the month, otherwise "Planned". */
  spentBasis: 'Actual' | 'Planned';
  format: (amount: number) => string;
  labels?: { income?: string; spent?: string; saved?: string };
}

/** Savings rate as a whole percentage, clamped to 0-100 (0 when there is no income). */
export function savingsRate(income: number, spent: number): number {
  if (!(income > 0)) return 0;
  const rate = Math.round(((income - spent) / income) * 100);
  return Math.max(0, Math.min(100, rate));
}

/** Three glossy tiles: income, spent, and what is left to save this month. */
export default function HeroStats({ income, spent, spentBasis, format, labels }: HeroStatsProps) {
  const saved = income - spent;
  const rate = savingsRate(income, spent);
  const overspent = saved < 0;

  return (
    <div className="pp-hero-stats" data-testid="hero-stats">
      <StatTile
        testId="hero-income"
        tone="brand"
        label={labels?.income ?? 'Income'}
        value={format(income)}
        hint="per month"
      />
      <StatTile
        testId="hero-spent"
        tone={overspent ? 'danger' : 'warning'}
        label={labels?.spent ?? 'Spent'}
        value={format(spent)}
        hint={income > 0 ? `${Math.round((spent / income) * 100)}% of income` : undefined}
        badge={spentBasis}
      />
      <StatTile
        testId="hero-saved"
        tone={overspent ? 'danger' : 'success'}
        label={labels?.saved ?? (overspent ? 'Overspent' : 'Left to save')}
        value={format(Math.abs(saved))}
        hint={overspent ? 'over income' : `${rate}% savings rate`}
      />
    </div>
  );
}
