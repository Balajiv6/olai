import { Button } from 'antd';
import { CheckOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { ResponsiveModal } from '../../ui';
import { foodIndex, mealTotals } from '../../../utils/diet/foods';
import { planDayFor, trainingDaysFor } from '../../../utils/diet/plan';
import { PLAN_WORKOUT_ID } from '../../../utils/diet/bridge';
import type { FitnessModel } from '../useFitnessModel';
import { formatInt } from './format';

/** Ticks or unticks a planned workout for one day. */
export function toggleWorkout(m: FitnessModel, dayId: string) {
  void m.setDay(m.key, (prev) => {
    const list = prev.workouts || [];
    const same = (w: { planId: string; dayId: string }) => w.planId === PLAN_WORKOUT_ID && w.dayId === dayId;
    return { workouts: list.some(same) ? list.filter((w) => !same(w)) : [...list, { planId: PLAN_WORKOUT_ID, dayId }] };
  });
}

/** Today's meals and workout on one sheet. */
export default function PlanSheet({ m, locale, onClose, onEdit }: { m: FitnessModel; locale: string; onClose: () => void; onEdit: () => void }) {
  const { t } = useTranslation();
  const day = planDayFor(m.fitnessPlan?.diet, m.key);
  const foods = foodIndex(m.fitnessPlan?.diet?.customFoods);
  const workouts = trainingDaysFor(m.fitnessPlan?.training, m.key);
  const eaten = m.dayLog?.mealsDone || [];
  const toggleMeal = (id: string) => void m.setDay(m.key, (prev) => {
    const list = prev.mealsDone || [];
    return { mealsDone: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] };
  });

  return (
    <ResponsiveModal open onClose={onClose} title={t('fitGoal.plan')} size="md" detents="full" testId="plan-sheet">
      <div className="fs-sheet">
        {(day?.meals || []).map((meal) => {
          const done = eaten.includes(meal.id);
          return (
            <section className="fs-block" key={meal.id} data-testid="plan-meal">
              <div className="fs-between"><b>{meal.name}</b><span className="ft-muted">{formatInt(Math.round(mealTotals(meal, foods).kcal), locale)} kcal</span></div>
              <p className="ft-muted">{meal.items.map((i) => `${foods.get(i.foodId)?.name || i.foodId} ${i.grams} g`).join(' · ')}</p>
              <Button size="small" type={done ? 'primary' : 'default'} icon={<CheckOutlined />} aria-pressed={done} data-testid="plan-meal-eaten" onClick={() => toggleMeal(meal.id)}>
                {done ? t('fitGoal.eaten') : t('fitGoal.markEaten')}
              </Button>
            </section>
          );
        })}
        {workouts.length === 0 && <section className="fs-block" data-testid="plan-rest">{t('fitGoal.restDay')}</section>}
        {workouts.map((w) => {
          const done = (m.dayLog?.workouts || []).some((x) => x.planId === PLAN_WORKOUT_ID && x.dayId === w.id);
          return (
            <section className="fs-block" key={w.id} data-testid="plan-workout">
              <b>{w.name}</b>
              <ul className="fs-list">{w.exercises.map((e) => <li key={e.id}><span>{e.name}</span><span className="ft-muted">{e.sets} × {e.reps}</span></li>)}</ul>
              <Button size="small" type={done ? 'primary' : 'default'} icon={<CheckOutlined />} aria-pressed={done} data-testid="plan-workout-done" onClick={() => toggleWorkout(m, w.id)}>
                {done ? t('fitGoal.workoutDone') : t('fitGoal.markWorkout')}
              </Button>
            </section>
          );
        })}
        <Button type="link" onClick={onEdit} data-testid="plan-edit">{t('fitGoal.editPlan')}</Button>
      </div>
    </ResponsiveModal>
  );
}
