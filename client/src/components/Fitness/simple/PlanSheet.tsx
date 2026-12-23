import { Button } from 'antd';
import { CheckOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { ResponsiveModal } from '../../ui';
import { foodIndex } from '../../../utils/diet/foods';
import { planDayFor, trainingDaysFor } from '../../../utils/diet/plan';
import { dayNutrition, mealNutrients, shownTargets } from '../../../utils/diet/nutrition';
import { PLAN_WORKOUT_ID } from '../../../utils/diet/bridge';
import { workoutKcal } from '../../../utils/fitnessGoal';
import { addDays, dayKey, parseDayKey } from '../../../utils/fitnessHub';
import type { FitnessModel } from '../useFitnessModel';
import { nutrientLine } from './nutrientLine';
import { formatInt } from './format';

/** Ticks or unticks a planned workout for one day. */
export function toggleWorkout(m: FitnessModel, dayId: string, key: string = m.key) {
  void m.setDay(key, (prev) => {
    const list = prev.workouts || [];
    const same = (w: { planId: string; dayId: string }) => w.planId === PLAN_WORKOUT_ID && w.dayId === dayId;
    return { workouts: list.some(same) ? list.filter((w) => !same(w)) : [...list, { planId: PLAN_WORKOUT_ID, dayId }] };
  });
}

interface Props { m: FitnessModel; locale: string; weightKg: number; date: string; onDate: (key: string) => void; onClose: () => void; onEdit: () => void }

/** Meals and workout of one day. Today or earlier can be ticked; later days are for preparing. */
export default function PlanSheet({ m, locale, weightKg, date, onDate, onClose, onEdit }: Props) {
  const { t } = useTranslation();
  const diet = m.fitnessPlan?.diet;
  const day = planDayFor(diet, date);
  const foods = foodIndex(diet?.customFoods);
  const workouts = trainingDaysFor(m.fitnessPlan?.training, date);
  const log = m.log?.[date];
  const eaten = log?.mealsDone || [];
  const past = date <= m.key;
  const today = parseDayKey(m.key);
  const upcoming = Array.from({ length: 7 }, (_, i) => dayKey(addDays(today, i)));
  const dayName = (key: string, i: number) => (i === 0 ? t('fitGoal.today') : i === 1 ? t('fitGoal.tomorrow') : new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(parseDayKey(key)));
  const toggleMeal = (id: string) => void m.setDay(date, (prev) => {
    const list = prev.mealsDone || [];
    return { mealsDone: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] };
  });
  const { planned } = dayNutrition(diet, date);
  const target = shownTargets(diet?.targets, date);
  const kcal = (v: number) => formatInt(Math.round(v), locale);

  return (
    <ResponsiveModal open onClose={onClose} title={date === m.key ? t('fitGoal.plan') : new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(parseDayKey(date))} size="md" detents="full" testId="plan-sheet">
      <div className="fs-sheet">
        <div className="fs-chips" role="group">
          {upcoming.map((key, i) => (
            <button key={key} type="button" className={`fs-chip${key === date ? ' on' : ''}`} aria-pressed={key === date} data-testid={`plan-day-${i}`} onClick={() => onDate(key)}>
              {dayName(key, i)}
            </button>
          ))}
        </div>

        <section className="fs-block" data-testid="plan-total">
          <div className="fs-between"><b>{t('fitGoal.dayTotal')}</b><span>{kcal(planned.kcal)}{target ? ` / ${kcal(target.kcal)}` : ''} kcal</span></div>
          <p className="ft-muted">{nutrientLine(t, planned, target)}</p>
        </section>

        {(day?.meals || []).map((meal) => {
          const done = eaten.includes(meal.id);
          const n = mealNutrients(meal, diet?.customFoods);
          return (
            <section className="fs-block" key={meal.id} data-testid="plan-meal">
              <div className="fs-between"><b>{meal.name}</b><span className="ft-muted">{kcal(n.kcal)} kcal</span></div>
              <p>{meal.items.map((i) => `${foods.get(i.foodId)?.name || i.foodId} ${i.grams} g`).join(' · ')}</p>
              <p className="ft-muted">{nutrientLine(t, n)}</p>
              {past && (
                <Button size="small" type={done ? 'primary' : 'default'} icon={<CheckOutlined />} aria-pressed={done} data-testid="plan-meal-eaten" onClick={() => toggleMeal(meal.id)}>
                  {done ? t('fitGoal.eaten') : t('fitGoal.markEaten')}
                </Button>
              )}
            </section>
          );
        })}
        {workouts.length === 0 && <section className="fs-block" data-testid="plan-rest">{t('fitGoal.restDay')}</section>}
        {workouts.map((w) => {
          const done = (log?.workouts || []).some((x) => x.planId === PLAN_WORKOUT_ID && x.dayId === w.id);
          return (
            <section className="fs-block" key={w.id} data-testid="plan-workout">
              <div className="fs-between"><b>{w.name}</b><span className="ft-muted">{t('fitGoal.burns', { kcal: kcal(workoutKcal(weightKg)) })}</span></div>
              <ul className="fs-list">{w.exercises.map((e) => <li key={e.id}><span>{e.name}</span><span className="ft-muted">{e.sets} × {e.reps}</span></li>)}</ul>
              {past && (
                <Button size="small" type={done ? 'primary' : 'default'} icon={<CheckOutlined />} aria-pressed={done} data-testid="plan-workout-done" onClick={() => toggleWorkout(m, w.id, date)}>
                  {done ? t('fitGoal.workoutDone') : t('fitGoal.markWorkout')}
                </Button>
              )}
            </section>
          );
        })}
        <Button type="link" onClick={onEdit} data-testid="plan-edit">{t('fitGoal.editPlan')}</Button>
      </div>
    </ResponsiveModal>
  );
}
