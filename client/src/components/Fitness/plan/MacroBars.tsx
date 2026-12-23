import { useTranslation } from 'react-i18next';
import { formatInt } from '../../../utils/format';
import type { Totals } from '../../../utils/diet/foods';

interface Props {
  totals: Totals;
  target?: Partial<Totals> | null;
  locale: string;
  testId?: string;
}

const ROWS: { key: keyof Totals; label: string; unit: string }[] = [
  { key: 'kcal', label: 'dietPlan.kcal', unit: 'kcal' },
  { key: 'proteinG', label: 'dietPlan.protein', unit: 'g' },
  { key: 'carbsG', label: 'dietPlan.carbs', unit: 'g' },
  { key: 'fatG', label: 'dietPlan.fat', unit: 'g' },
];

/** Planned (or eaten) amounts against the day's targets: one bar per value, the over-run said in words, not only colour. */
export default function MacroBars({ totals, target, locale, testId = 'plan-macro-bars' }: Props) {
  const { t } = useTranslation();
  const n = (v: number) => formatInt(Math.round(v), locale);
  return (
    <ul className="fp-bars" data-testid={testId}>
      {ROWS.map((r) => {
        const value = totals[r.key];
        const goal = target?.[r.key];
        const has = typeof goal === 'number' && goal > 0;
        const pct = has ? Math.round((value / (goal as number)) * 100) : 0;
        const over = has && value > (goal as number) * 1.1;
        return (
          <li key={r.key} className={`fp-bars__row fp-bars__row--${r.key}${over ? ' is-over' : ''}`}>
            <div className="fp-bars__head">
              <span className="fp-bars__label">{t(r.label)}</span>
              <span className="fp-bars__value">
                {has ? t('dietPlan.ofTarget', { value: n(value), target: n(goal as number), unit: r.unit }) : `${n(value)} ${r.unit}`}
              </span>
            </div>
            {has && (
              <div
                className="fp-bars__track" role="meter" aria-label={t(r.label)}
                aria-valuemin={0} aria-valuemax={Math.round(goal as number)} aria-valuenow={Math.round(value)}
                aria-valuetext={`${pct}%`}
              >
                <span className="fp-bars__fill" style={{ inlineSize: `${Math.min(100, pct)}%` }} />
              </div>
            )}
            {over && <span className="fp-bars__over">{t('dietPlan.overBy', { value: n(value - (goal as number)), unit: r.unit })}</span>}
          </li>
        );
      })}
    </ul>
  );
}
