import { CheckCircleFilled, BulbOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import type { CoachAction, CoachCta } from '../../utils/fitnessHub';
import { formatInt } from '../../utils/format';

const TEXT: Record<CoachAction['kind'], string> = {
  setup: 'fitnessHub.coachSetup', workout: 'fitnessHub.coachWorkout', water: 'fitnessHub.coachWater', steps: 'fitnessHub.coachSteps',
  meal: 'fitnessHub.coachMeal', done: 'fitnessHub.coachDone', idle: 'fitnessHub.coachIdle',
};
const CTA: Record<CoachCta, string> = {
  targets: 'fitnessHub.ctaTargets', workout: 'fitnessHub.ctaWorkout', drink: 'fitnessHub.ctaDrink', walk: 'fitnessHub.ctaWalk', meal: 'fitnessHub.ctaMeal',
};

interface Props { action: CoachAction; locale: string; onCta: (cta: CoachCta) => void }

/** One sentence and one button: the next best thing to do. A polite live region, so a changed sentence is announced once. */
export default function CoachStrip({ action, locale, onCta }: Props) {
  const { t } = useTranslation();
  const { count, ...rest } = action.params;
  const params = { ...rest, ...(typeof count === 'number' ? { steps: formatInt(count, locale) } : {}) };
  return (
    <section className="ft-card ft-coach" style={{ '--tone': 'var(--pp-a)' } as React.CSSProperties} role="status" aria-live="polite" data-testid="fitness-coach">
      <span className="ft-coach__icon" aria-hidden="true"><BulbOutlined /></span>
      <p className="ft-coach__text">{t(TEXT[action.kind], params)}</p>
      {action.cta
        ? <Button type="primary" size="large" className="ft-coach__cta" data-testid="coach-cta" onClick={() => onCta(action.cta as CoachCta)}>{t(CTA[action.cta])}</Button>
        : action.kind === 'done' && <span className="ft-coach__done" data-testid="coach-done" aria-hidden="true"><CheckCircleFilled /></span>}
    </section>
  );
}
