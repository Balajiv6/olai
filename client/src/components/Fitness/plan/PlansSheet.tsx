import { useState } from 'react';
import { App, Button } from 'antd';
import { CalculatorOutlined, FileTextOutlined, LeftOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { ResponsiveModal, SegmentedTabs } from '../../ui';
import type { FitnessModel } from '../useFitnessModel';
import { usePlanData } from './usePlanData';
import DietPlanView from './DietPlanView';
import WorkoutPlanView from './WorkoutPlanView';
import FoodPickerView from './FoodPickerView';
import MealFormView from './MealFormView';
import PlanFileView from './PlanFileView';
import { ExerciseFormView, TrainingDayFormView } from './TrainingForms';
import { newId } from '../../../utils/id';
import { useAppData } from '../../../context/AppContext';
import { hasDietPlan, hasTrainingPlan, legacyToPlan } from '../../../utils/diet/bridge';
import './plans.css';

export type PlansTab = 'diet' | 'workout';
type View =
  | { kind: 'main' }
  | { kind: 'file' }
  | { kind: 'food'; dayIdx: number; mealId: string; itemIdx: number | null }
  | { kind: 'meal'; dayIdx: number; mealId: string | null }
  | { kind: 'exercise'; dayId: string; exId: string | null }
  | { kind: 'tday'; dayId: string | null };

interface Props { m: FitnessModel; now: Date; locale: string; initialTab?: PlansTab; onClose: () => void; onOpenTargets: () => void }

/** Diet and workout plans in one sheet; every editor is a step inside it with a Back button (no stacked pop-ups). */
export default function PlansSheet({ m, now, locale, initialTab = 'diet', onClose, onOpenTargets }: Props) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const pd = usePlanData();
  const [tab, setTab] = useState<PlansTab>(initialTab);
  const [view, setView] = useState<View>({ kind: 'main' });
  const [dayIdx, setDayIdx] = useState<number | null>(null);
  const [weekday, setWeekday] = useState<number | null>(null);
  const main = () => setView({ kind: 'main' });
  const diet = pd.plan.diet;
  const training = pd.plan.training;
  const { data } = useAppData();
  const legacyMeals = data?.settings?.fitness?.meals ?? [];
  const legacyWorkouts = data?.workoutPlans ?? [];
  // Older meals and workouts are offered once for conversion, only while the new plan is empty.
  const legacy = !hasDietPlan(pd.plan) && !hasTrainingPlan(pd.plan) && (legacyMeals.length > 0 || legacyWorkouts.some((p) => p.workoutDays.length > 0));
  const convertLegacy = () => {
    void pd.setPlan((p) => ({ ...p, ...legacyToPlan(legacyMeals, legacyWorkouts, newId) }));
  };

  const titles: Record<View['kind'], string> = {
    main: t('dietPlan.title'), file: t('dietPlan.planFile'), food: t('dietPlan.addFood'),
    meal: t('dietPlan.meal'), exercise: t('dietPlan.exercise'), tday: t('dietPlan.trainingDay'),
  };
  const back = <button type="button" className="ft-back" onClick={main} data-testid="plans-back"><LeftOutlined aria-hidden="true" /> {t('fitnessHub.back')}</button>;

  let body: React.ReactNode;
  if (view.kind === 'file') {
    body = <PlanFileView pd={pd} now={now} onDone={main} />;
  } else if (view.kind === 'food') {
    const meal = diet?.days[view.dayIdx]?.meals.find((x) => x.id === view.mealId);
    const item = view.itemIdx === null ? undefined : meal?.items[view.itemIdx];
    const writeItems = (fn: (items: NonNullable<typeof meal>['items']) => NonNullable<typeof meal>['items']) => {
      void pd.setDiet((d) => ({
        ...d,
        days: d.days.map((day, i) => (i !== view.dayIdx ? day : { ...day, meals: day.meals.map((x) => (x.id !== view.mealId ? x : { ...x, items: fn(x.items) })) })),
      }));
      main();
    };
    body = (
      <FoodPickerView
        key={`${view.mealId}-${view.itemIdx}`} customFoods={diet?.customFoods} locale={locale} initial={item} makeId={newId}
        onSave={(foodId, grams) => writeItems((items) => (view.itemIdx === null ? [...items, { foodId, grams }] : items.map((it, k) => (k === view.itemIdx ? { foodId, grams } : it))))}
        onRemove={view.itemIdx === null ? undefined : () => writeItems((items) => items.filter((_, k) => k !== view.itemIdx))}
        onAddCustom={(f) => { void pd.setDiet((d) => ({ ...d, customFoods: [...(d.customFoods ?? []), f] })); }}
      />
    );
  } else if (view.kind === 'meal') {
    const meal = view.mealId ? diet?.days[view.dayIdx]?.meals.find((x) => x.id === view.mealId) : undefined;
    const writeMeals = (fn: (meals: NonNullable<typeof meal>[]) => NonNullable<typeof meal>[]) => {
      void pd.setDiet((d) => ({ ...d, days: d.days.map((day, i) => (i !== view.dayIdx ? day : { ...day, meals: fn(day.meals) })) }));
      main();
    };
    body = (
      <MealFormView
        initial={meal} onCancel={main}
        onSave={(v) => writeMeals((meals) => (meal ? meals.map((x) => (x.id === meal.id ? { ...x, name: v.name, time: v.time } : x)) : [...meals, { id: newId(), ...v, items: [] }]))}
        onDelete={meal ? () => modal.confirm({
          title: t('fitnessHub.deleteMealTitle'), okText: t('common.delete'), cancelText: t('common.cancel'), okButtonProps: { danger: true },
          onOk: () => writeMeals((meals) => meals.filter((x) => x.id !== meal.id)),
        }) : undefined}
      />
    );
  } else if (view.kind === 'exercise') {
    const day = training?.days.find((d) => d.id === view.dayId);
    const ex = view.exId ? day?.exercises.find((e) => e.id === view.exId) : undefined;
    const writeEx = (fn: (list: NonNullable<typeof day>['exercises']) => NonNullable<typeof day>['exercises']) => {
      void pd.setTraining((tr) => ({ ...tr, days: tr.days.map((d) => (d.id !== view.dayId ? d : { ...d, exercises: fn(d.exercises) })) }));
      main();
    };
    body = (
      <ExerciseFormView
        initial={ex} onCancel={main}
        onSave={(v) => writeEx((list) => (ex ? list.map((e) => (e.id === ex.id ? { ...v, id: ex.id } : e)) : [...list, { ...v, id: newId() }]))}
        onDelete={ex ? () => writeEx((list) => list.filter((e) => e.id !== ex.id)) : undefined}
      />
    );
  } else if (view.kind === 'tday') {
    const day = view.dayId ? training?.days.find((d) => d.id === view.dayId) : undefined;
    const writeDays = (fn: (days: NonNullable<typeof day>[]) => NonNullable<typeof day>[]) => {
      void pd.setTraining((tr) => ({ ...tr, days: fn(tr.days) }));
      main();
    };
    body = (
      <TrainingDayFormView
        initial={day} now={now} locale={locale} onCancel={main}
        onSave={(v) => writeDays((days) => (day ? days.map((d) => (d.id === day.id ? { ...d, ...v } : d)) : [...days, { id: newId(), ...v, exercises: [] }]))}
        onDelete={day ? () => modal.confirm({
          title: t('fitnessHub.deleteWorkoutTitle'), okText: t('common.delete'), cancelText: t('common.cancel'), okButtonProps: { danger: true },
          onOk: () => writeDays((days) => days.filter((d) => d.id !== day.id)),
        }) : undefined}
      />
    );
  } else {
    body = (
      <div className="ft-sheet">
        <SegmentedTabs
          ariaLabel={t('dietPlan.title')} value={tab} onChange={(v) => setTab(v as PlansTab)}
          options={[{ value: 'diet', label: t('dietPlan.tabDiet'), testId: 'plans-tab-diet' }, { value: 'workout', label: t('dietPlan.tabWorkout'), testId: 'plans-tab-workout' }]}
        />
        <div className="fp-toolbar">
          <Button icon={<CalculatorOutlined />} onClick={onOpenTargets} data-testid="plans-open-calc">{t('dietPlan.calculator')}</Button>
          <Button icon={<FileTextOutlined />} onClick={() => setView({ kind: 'file' })} data-testid="plans-open-file">{t('dietPlan.planFile')}</Button>
        </div>
        {legacy && (
          <div className="ft-calcard" data-testid="plans-legacy">
            <span>{t('dietPlan.legacyBody')}</span>
            <Button type="primary" onClick={convertLegacy} data-testid="plans-legacy-convert">{t('dietPlan.legacyConvert')}</Button>
          </div>
        )}
        {tab === 'diet' ? (
          <DietPlanView
            m={m} pd={pd} now={now} locale={locale}
            onEditItem={(dayIdx, mealId, itemIdx) => setView({ kind: 'food', dayIdx, mealId, itemIdx })}
            onEditMeal={(dayIdx, mealId) => setView({ kind: 'meal', dayIdx, mealId })}
            onCalc={onOpenTargets} onImport={() => setView({ kind: 'file' })}
            selected={dayIdx} onSelect={setDayIdx}
          />
        ) : (
          <WorkoutPlanView
            m={m} pd={pd} now={now} locale={locale}
            onEditExercise={(dayId, exId) => setView({ kind: 'exercise', dayId, exId })}
            onEditDay={(dayId) => setView({ kind: 'tday', dayId })}
            onImport={() => setView({ kind: 'file' })}
            weekday={weekday} onWeekday={setWeekday}
          />
        )}
        <p className="ft-muted" data-testid="plans-disclaimer">{t('dietPlan.disclaimer')}</p>
      </div>
    );
  }

  return (
    <ResponsiveModal open onClose={onClose} title={titles[view.kind]} size="md" detents="full" testId="plans-sheet">
      {view.kind !== 'main' && back}
      {body}
    </ResponsiveModal>
  );
}
