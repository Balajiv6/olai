import { CheckOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { StatChip } from '../ui';
import type { FitnessModel } from './useFitnessModel';
import { buildWeekSchedule, parseDayKey } from '../../utils/fitnessHub';
import { formatInt } from '../../utils/format';

interface Props { m: FitnessModel; locale: string; onOpenDate: (key: string) => void }

const CAP = 1.4;

/** Seven step columns (Mon-Sun) with a goal line, plus the week's summary chips. */
export default function WeekCard({ m, locale, onOpenDate }: Props) {
  const { t } = useTranslation();
  const wk = m.week;
  const narrow = new Intl.DateTimeFormat(locale, { weekday: 'narrow' });
  const long = new Intl.DateTimeFormat(locale, { weekday: 'long' });
  const goalLine = Math.min(1, CAP) / CAP;
  const schedule = buildWeekSchedule(m.plans);
  const hasSplit = Object.values(schedule).some((x) => x.length > 0);

  return (
    <section className="ft-card ft-week" style={{ '--tone': 'var(--pp-ok)' } as React.CSSProperties} aria-labelledby="ft-week-h" data-testid="fitness-week">
      <h2 id="ft-week-h" className="ft-card__title">{t('fitnessHub.weekTitle')}</h2>
      <div className="ft-week__cols">
        <span className="ft-week__goal" style={{ bottom: `${goalLine * 100}%` }} aria-hidden="true" />
        {wk.days.map((d, i) => {
          const date = parseDayKey(d.key);
          const frac = m.stepGoal > 0 ? Math.min(CAP, d.steps / m.stepGoal) : 0;
          const label = `${long.format(date)}, ${t('fitnessHub.stepsCount', { steps: formatInt(d.steps, locale) })}${d.metGoal ? `, ${t('fitnessHub.goalMet')}` : ''}`;
          return (
            <button
              key={d.key} type="button" disabled={d.future} aria-label={label} data-testid={`week-col-${i + 1}`}
              className={`ft-week__col${d.key === m.key ? ' is-today' : ''}${d.future ? ' is-future' : ''}${d.metGoal ? ' is-met' : ''}${!d.future && !d.hasData ? ' is-missing' : ''}`}
              onClick={() => onOpenDate(d.key)}
            >
              <span className="ft-week__track">
                {d.metGoal && <CheckOutlined className="ft-week__check" aria-hidden="true" />}
                <span className="ft-week__bar" style={{ height: `${(frac / CAP) * 100}%` }} />
              </span>
              <span className="ft-week__day" aria-hidden="true">{narrow.format(date)}</span>
            </button>
          );
        })}
      </div>
      <ul className="ft-week__chips">
        <li><StatChip label={t('fitnessHub.wkAvgLabel')} value={t('fitnessHub.wkAvgSteps', { steps: formatInt(wk.avgSteps, locale) })} /></li>
        <li><StatChip label={t('fitnessHub.ringSteps')} value={t('fitnessHub.wkGoalDays', { n: wk.stepGoalDays })} tone={wk.stepGoalDays > 0 ? 'ok' : 'neutral'} /></li>
        {wk.workoutsPlanned > 0 && <li><StatChip label={t('fitnessHub.ringWorkout')} value={t('fitnessHub.wkWorkouts', { done: wk.workoutsDone, planned: wk.workoutsPlanned })} /></li>}
        {wk.dietAdherence !== null && <li><StatChip label={t('fitnessHub.dietTitle')} value={t('fitnessHub.wkDiet', { pct: wk.dietAdherence })} /></li>}
        {m.waterTarget ? <li><StatChip label={t('fitnessHub.ringWater')} value={t('fitnessHub.wkWater', { n: wk.waterGoalDays })} /></li> : null}
        {wk.weightChangeKg !== null && <li><StatChip label={t('fitnessHub.quickWeight')} value={`${wk.weightChangeKg > 0 ? '+' : ''}${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(wk.weightChangeKg)} kg`} /></li>}
      </ul>
      {hasSplit && (
        <ul className="ft-week__split" aria-label={t('dietPlan.weekSplit')} data-testid="week-split">
          {wk.days.map((d, i) => {
            const names = schedule[(i + 1) as 1].map((w) => w.name);
            return (
              <li key={d.key} className={d.key === m.key ? 'is-today' : ''}>
                <span className="ft-week__split-day">{new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(parseDayKey(d.key))}</span>
                <span className="ft-week__split-name">{names.length ? names.join(', ') : t('fitnessHub.restDay')}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
