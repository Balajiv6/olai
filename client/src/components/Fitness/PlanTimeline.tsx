import { CheckOutlined, MoonOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { Chip, EmptyState } from '../ui';
import { DumbbellIcon } from './FitnessIcons';
import type { SheetName } from './TodayHero';
import type { FitnessModel } from './useFitnessModel';
import { buildWeekSchedule, formatClock, hhmmToMinutes, isWorkoutDone } from '../../utils/fitnessHub';
import { formatInt } from '../../utils/format';
import { DEFAULT_REMINDERS } from '../../constants/fitness';

interface Row { id: string; kind: 'meal' | 'workout'; name: string; sub: string; time?: string; done: boolean; sheet: SheetName; toggle: () => void }

interface Props { m: FitnessModel; locale: string; onOpen: (s: SheetName) => void }

/** Today's meals and workout in time order, each with a tick; the connector fills as items are done. */
export default function PlanTimeline({ m, locale, onOpen }: Props) {
  const { t } = useTranslation();
  const day = m.dayLog;
  const workoutTime = m.prefs.reminders?.workout?.time ?? DEFAULT_REMINDERS.workout.time;
  const mealsDone = day?.mealsDone || [];

  const rows: Row[] = [
    ...m.planned.map((w): Row => ({
      id: `w-${w.planId}-${w.dayId}`, kind: 'workout', name: w.name, sub: t('fitnessHub.exercisesCount', { count: w.exercises }), time: workoutTime,
      done: isWorkoutDone(day, w), sheet: 'workout',
      toggle: () => {
        const list = day?.workouts || [];
        void m.setDay(m.key, { workouts: isWorkoutDone(day, w) ? list.filter((x) => !(x.planId === w.planId && x.dayId === w.dayId)) : [...list, { planId: w.planId, dayId: w.dayId }] });
      },
    })),
    ...m.meals.map((meal): Row => ({
      id: `m-${meal.id}`, kind: 'meal', name: meal.name, sub: `${formatInt(meal.kcal, locale)} kcal`, time: meal.time,
      done: mealsDone.includes(meal.id), sheet: 'diet',
      toggle: () => { void m.setDay(m.key, { mealsDone: mealsDone.includes(meal.id) ? mealsDone.filter((x) => x !== meal.id) : [...mealsDone, meal.id] }); },
    })),
  ].sort((a, b) => (hhmmToMinutes(a.time) ?? 1e6) - (hhmmToMinutes(b.time) ?? 1e6));

  const hasSchedule = Object.values(buildWeekSchedule(m.plans)).some((d) => d.length > 0);
  const rest = m.planned.length === 0 && hasSchedule;
  const doneCount = rows.filter((r) => r.done).length;
  const empty = rows.length === 0 && !hasSchedule;

  return (
    <section className="ft-card ft-plan" style={{ '--tone': 'var(--pp-muted)' } as React.CSSProperties} aria-labelledby="ft-plan-h" data-testid="fitness-plan">
      <div className="ft-card__head">
        <h2 id="ft-plan-h" className="ft-card__title">{t('fitnessHub.planTitle')}</h2>
        {rows.length > 0 && <Chip size="sm" tone={doneCount === rows.length ? 'ok' : 'neutral'}>{t('fitnessHub.planCount', { done: doneCount, total: rows.length })}</Chip>}
      </div>
      {empty ? (
        <div>
          <EmptyState icon={<DumbbellIcon />} title={t('fitnessHub.planEmptyTitle')} />
          <div className="ft-plan__empty-actions">
            <Button type="primary" onClick={() => onOpen('diet')} data-testid="plan-empty-diet">{t('fitnessHub.createDiet')}</Button>
            <Button onClick={() => onOpen('workout')} data-testid="plan-empty-workout">{t('fitnessHub.planWorkouts')}</Button>
          </div>
        </div>
      ) : (
        <>
          <ul className="ft-timeline">
            {rows.map((r) => (
              <li key={r.id} className={`ft-timeline__row${r.done ? ' is-done' : ''}`}>
                <span className="ft-timeline__time">{r.time ? formatClock(r.time, locale) : ''}</span>
                <span className="ft-timeline__dot" aria-hidden="true" />
                <button type="button" className="ft-timeline__body" onClick={() => onOpen(r.sheet)}>
                  <span className="ft-timeline__name">{r.name}</span>
                  <span className="ft-timeline__sub">{r.sub}</span>
                </button>
                <button
                  type="button" role="checkbox" aria-checked={r.done} aria-label={t('fitnessHub.markDone', { name: r.name })}
                  className={`ft-timeline__tick${r.done ? ' is-on' : ''}`} data-testid={`plan-tick-${r.id}`} onClick={r.toggle}
                >
                  {r.done && <CheckOutlined aria-hidden="true" />}
                </button>
              </li>
            ))}
            {rest && (
              <li className="ft-timeline__row ft-timeline__row--rest">
                <span className="ft-timeline__time" />
                <span className="ft-timeline__dot" aria-hidden="true" />
                <span className="ft-timeline__body"><span className="ft-timeline__name"><MoonOutlined aria-hidden="true" /> {t('fitnessHub.restDay')}</span></span>
              </li>
            )}
          </ul>
          <div className="ft-plan__foot">
            <Button type="text" onClick={() => onOpen('diet')} data-testid="plan-edit-diet">{t('fitnessHub.editDiet')}</Button>
            <Button type="text" onClick={() => onOpen('workout')} data-testid="plan-edit-workout">{t('fitnessHub.editWorkout')}</Button>
          </div>
        </>
      )}
    </section>
  );
}
