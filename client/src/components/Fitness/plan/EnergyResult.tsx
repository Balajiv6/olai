import { useTranslation } from 'react-i18next';
import type { CalcOutcome } from '../../../utils/diet/energy';
import { formatInt } from '../../../utils/format';

interface Props { result: CalcOutcome; goalLabel: string; locale: string }

/** BMR, NEAT, exercise, TEF, TDEE, the daily target and macros, warnings; or why there is no result yet. */
export default function EnergyResult({ result, goalLabel, locale }: Props) {
  const { t } = useTranslation();
  const n = (v: number) => formatInt(v, locale);
  if (!result.ok) {
    if (result.errors.age === 'minor') return <div className="pp-fit__warn" role="alert" data-testid="calc-minor">{t('dietPlan.minorBlocked')}</div>;
    return <p className="ft-muted" data-testid="calc-incomplete">{t('dietPlan.calcIncomplete')}</p>;
  }
  const r = result.value;
  return (
    <div className="ft-calcard" data-testid="calc-result" aria-live="polite">
      <dl className="fp-breakdown">
        {([['bmr', 'dietPlan.bmr'], ['neat', 'dietPlan.neat'], ['exercise', 'dietPlan.exerciseKcal'], ['tef', 'dietPlan.tef'], ['tdee', 'dietPlan.tdee']] as const).map(([k, label]) => (
          <div key={k} className={k === 'tdee' ? 'is-total' : ''}><dt>{t(label)}</dt><dd data-testid={`calc-${k}`}>{n(r[k])} kcal</dd></div>
        ))}
      </dl>
      <div className="fp-target">
        <span className="ft-muted">{t('dietPlan.targetFor', { goal: goalLabel })}</span>
        <strong data-testid="calc-target">{n(r.targetKcal)} kcal</strong>
      </div>
      <div className="ft-calcard__grid">
        <div><span className="ft-muted">{t('dietPlan.protein')}</span><strong data-testid="calc-protein">{n(r.macros.proteinG)} g</strong></div>
        <div><span className="ft-muted">{t('dietPlan.carbs')}</span><strong data-testid="calc-carbs">{n(r.macros.carbsG)} g</strong></div>
        <div><span className="ft-muted">{t('dietPlan.fat')}</span><strong data-testid="calc-fat">{n(r.macros.fatG)} g</strong></div>
      </div>
      {r.warnings.map((w) => <div key={w} className="pp-fit__warn" role="status" data-testid={`calc-warn-${w}`}>{t(`dietPlan.warn_${w}`, { kcal: n(r.floorKcal) })}</div>)}
      <p className="ft-muted">{t('dietPlan.useAsTargetsHint')}</p>
    </div>
  );
}
