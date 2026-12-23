import { useState, type ReactNode } from 'react';
import { Button, Input, InputNumber } from 'antd';
import { useTranslation } from 'react-i18next';
import { useAppData } from '../../../context/AppContext';
import { ResponsiveModal } from '../../ui';
import type { FitnessCuisine, FitnessEntry, FitnessFood, FitnessGoal, FitnessSex } from '../../../types';
import { buildGoalPlan, defaultStartDate, goalNumbers, menuOf, type MealNames } from '../../../utils/fitnessGoal';
import { fibreTarget } from '../../../utils/diet/nutrition';
import { recalcEntry } from '../../../utils/fitnessCalc';
import { addDays, dayKey, parseDayKey } from '../../../utils/fitnessHub';
import { formatInt, formatVolumeL } from './format';

const newId = () => Math.random().toString(36).slice(2, 10);

export function useMealNames(): MealNames {
  const { t } = useTranslation();
  return { breakfast: t('fitGoal.breakfast'), lunch: t('fitGoal.lunch'), snack: t('fitGoal.snack'), dinner: t('fitGoal.dinner'), cheat: t('fitGoal.cheatMeal') };
}

/** Stores the goal and the plan built from it in one write. */
export function useSaveGoal() {
  const { data, updateData } = useAppData();
  const names = useMealNames();
  return (goal: FitnessGoal, logWeight: boolean): boolean => {
    if (!data?.settings) return false;
    const now = new Date();
    const built = buildGoalPlan(goal, data.settings.fitness || {}, data.fitnessPlan, names, now, newId);
    if (!built) return false;
    const entries = data.fitnessEntries || [];
    // Measurements are typed in cm; entries store inches.
    const inches = (cm?: number) => (cm ? Math.round((cm / 2.54) * 10) / 10 : undefined);
    const entry: FitnessEntry = recalcEntry({
      id: newId(), person: (data.settings.userName || '').trim() || 'Self', date: now.toISOString(), age: goal.age, gender: goal.sex,
      height: inches(goal.heightCm), weight: goal.currentKg, waist: inches(goal.waistCm), chest: inches(goal.chestCm), customFields: [],
    });
    void updateData({
      settings: { ...data.settings, fitness: built.prefs },
      fitnessPlan: built.fitnessPlan,
      ...(logWeight ? { fitnessEntries: [...entries, entry] } : {}),
    });
    return true;
  };
}

export function Chips<T extends string | number>({ options, selected, onToggle, testId }: {
  options: { value: T; label: ReactNode }[]; selected: T[]; onToggle: (v: T) => void; testId: string;
}) {
  return (
    <div className="fs-chips" role="group">
      {options.map((o) => (
        <button key={o.value} type="button" className={`fs-chip${selected.includes(o.value) ? ' on' : ''}`} aria-pressed={selected.includes(o.value)} data-testid={`${testId}-${o.value}`} onClick={() => onToggle(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const Label = ({ children }: { children: ReactNode }) => <div className="fs-label">{children}</div>;

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

interface Draft {
  kind: FitnessGoal['kind']; currentKg: number | null; targetKg: number | null; sex: FitnessSex | null; age: number | null; heightCm: number | null;
  waistCm: number | null; chestCm: number | null; startDate: string; gymDays: number[]; walk: FitnessGoal['walk']; cuisines: FitnessCuisine[];
  foods: FitnessFood[]; diet: FitnessGoal['diet']; avoid: string; sameDaily: boolean; menu: NonNullable<FitnessGoal['menu']>; cheatDay?: number;
}

function toGoal(d: Draft): FitnessGoal {
  return {
    ...d,
    sameDaily: d.menu === 'same',
    currentKg: d.currentKg ?? NaN,
    targetKg: d.kind === 'fit' ? d.currentKg ?? NaN : d.targetKg ?? NaN,
    sex: d.sex as FitnessSex,
    age: d.age ?? NaN,
    heightCm: d.heightCm ?? NaN,
    waistCm: d.waistCm ?? undefined,
    chestCm: d.chestCm ?? undefined,
  };
}

/** Add or change the goal: three short steps, then the daily target. */
export default function GoalSheet({ goal, locale, onClose }: { goal?: FitnessGoal; locale: string; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSaveGoal();
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');
  const today = new Date();
  const [d, setD] = useState<Draft>(() => (goal ? { ...goal, menu: menuOf(goal), waistCm: goal.waistCm ?? null, chestCm: goal.chestCm ?? null } : {
    kind: 'lose', currentKg: null, targetKg: null, sex: null, age: null, heightCm: null, waistCm: null, chestCm: null,
    startDate: defaultStartDate(today), gymDays: [1, 3, 5], walk: 'some', cuisines: ['western'], foods: ['chicken', 'fish', 'eggs', 'dairy'], diet: 'any', avoid: '', sameDaily: true, menu: 'same',
  }));
  const set = (patch: Partial<Draft>) => { setD((p) => ({ ...p, ...patch })); setError(''); };

  const outcome = goalNumbers(toGoal(d));
  const next = () => {
    if (step === 1 && !outcome.ok) {
      const e = outcome.errors;
      if (e.age === 'minor') setError(t('fitGoal.errMinor'));
      else if (e.targetKg) setError(t('fitGoal.errTarget'));
      else setError(Object.values(e).includes('required') ? t('fitGoal.errAge') : t('fitGoal.errCheck'));
      return;
    }
    setError('');
    setStep(step + 1);
  };
  const start = () => { if (save(toGoal(d), !goal || goal.currentKg !== d.currentKg)) onClose(); };

  const num = (id: string, label: string, value: number | null, unit: string, onChange: (v: number | null) => void) => (
    <div>
      <Label>{label}</Label>
      <InputNumber className="fs-input" inputMode="decimal" value={value} addonAfter={unit} aria-label={label} data-testid={id} onChange={(v) => onChange(typeof v === 'number' ? v : null)} />
    </div>
  );
  const starts = [defaultStartDate(today), dayKey(today)].filter((v, i, a) => a.indexOf(v) === i);
  if (!starts.includes(d.startDate)) starts.unshift(d.startDate);
  const dateText = (key: string) => (key === dayKey(today) ? t('fitGoal.today') : new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(parseDayKey(key)));
  const monday = parseDayKey('2024-01-01');
  const weekdays = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: n, label: new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(addDays(monday, n - 1)) }));

  const footer = step < 4 ? (
    <div className="fs-foot">
      {step > 1 && <Button onClick={() => setStep(step - 1)} data-testid="goal-back">{t('fitGoal.back')}</Button>}
      <Button type="primary" block onClick={next} data-testid="goal-next">{step === 3 ? t('fitGoal.create') : t('fitGoal.next')}</Button>
    </div>
  ) : (
    <div className="fs-foot">
      <Button onClick={() => setStep(1)} data-testid="goal-change">{t('fitGoal.change')}</Button>
      <Button type="primary" block onClick={start} data-testid="goal-start">{t('fitGoal.start')}</Button>
    </div>
  );

  return (
    <ResponsiveModal open onClose={onClose} title={step === 4 ? t('fitGoal.targetTitle') : t('fitGoal.stepTitle')} footer={footer} size="md" detents="full" testId="goal-sheet">
      <div className="fs-sheet">
        {step < 4 && <div className="fs-dots" aria-hidden="true">{[1, 2, 3].map((i) => <i key={i} className={i <= step ? 'on' : ''} />)}</div>}

        {step === 1 && (
          <>
            <Chips testId="goal-kind" selected={[d.kind]} onToggle={(kind) => set({ kind })} options={(['lose', 'gain', 'fit'] as const).map((k) => ({ value: k, label: t(`fitGoal.kind_${k}`) }))} />
            <div className="fs-two">
              {num('goal-current', t('fitGoal.currentWeight'), d.currentKg, 'kg', (currentKg) => set({ currentKg }))}
              {d.kind !== 'fit' && num('goal-target', t('fitGoal.goalWeight'), d.targetKg, 'kg', (targetKg) => set({ targetKg }))}
            </div>
            <Chips testId="goal-sex" selected={d.sex ? [d.sex] : []} onToggle={(sex) => set({ sex })} options={(['male', 'female'] as const).map((k) => ({ value: k, label: t(`fitGoal.${k}`) }))} />
            <div className="fs-two">
              {num('goal-age', t('fitGoal.age'), d.age, '', (age) => set({ age }))}
              {num('goal-height', t('fitGoal.height'), d.heightCm, 'cm', (heightCm) => set({ heightCm }))}
            </div>
            <Label>{t('fitGoal.measurements')}</Label>
            <div className="fs-two">
              {num('goal-waist', t('fitGoal.waist'), d.waistCm, 'cm', (waistCm) => set({ waistCm }))}
              {num('goal-chest', t('fitGoal.chest'), d.chestCm, 'cm', (chestCm) => set({ chestCm }))}
            </div>
            <Label>{t('fitGoal.startOn')}</Label>
            <Chips testId="goal-date" selected={[d.startDate]} onToggle={(startDate) => set({ startDate })} options={starts.map((v) => ({ value: v, label: dateText(v) }))} />
          </>
        )}

        {step === 2 && (
          <>
            <Label>{t('fitGoal.gymDays')}</Label>
            <Chips testId="goal-day" selected={d.gymDays} onToggle={(n) => set({ gymDays: toggle(d.gymDays, n).sort((a, b) => a - b) })} options={weekdays} />
            <p className="ft-muted">{d.gymDays.length > 0 ? t('fitGoal.gymCount', { count: d.gymDays.length }) : t('fitGoal.gymNone')}</p>
            <Label>{t('fitGoal.walkNow')}</Label>
            <Chips testId="goal-walk" selected={[d.walk]} onToggle={(walk) => set({ walk })} options={(['little', 'some', 'lot'] as const).map((k) => ({ value: k, label: t(`fitGoal.walk_${k}`) }))} />
          </>
        )}

        {step === 3 && (
          <>
            <Label>{t('fitGoal.foodLike')}</Label>
            <Chips testId="goal-cuisine" selected={d.cuisines} onToggle={(c) => set({ cuisines: toggle(d.cuisines, c) })} options={(['western', 'indian', 'mediterranean'] as const).map((k) => ({ value: k, label: t(`fitGoal.${k}`) }))} />
            <Label>{t('fitGoal.foodEat')}</Label>
            <Chips testId="goal-food" selected={d.foods} onToggle={(f) => set({ foods: toggle(d.foods, f) })} options={(['chicken', 'fish', 'eggs', 'redMeat', 'dairy'] as const).map((k) => ({ value: k, label: t(`fitGoal.${k}`) }))} />
            <Chips testId="goal-diet" selected={[d.diet]} onToggle={(diet) => set({ diet })} options={[{ value: 'any' as const, label: t('fitGoal.dietAny') }, { value: 'vegetarian' as const, label: t('fitGoal.vegetarian') }, { value: 'vegan' as const, label: t('fitGoal.vegan') }]} />
            <Label>{t('fitGoal.avoid')}</Label>
            <Input value={d.avoid} maxLength={120} placeholder={t('fitGoal.avoidHint')} aria-label={t('fitGoal.avoid')} data-testid="goal-avoid" onChange={(e) => set({ avoid: e.target.value })} />
            <Label>{t('fitGoal.menu')}</Label>
            <Chips testId="goal-menu" selected={[d.menu]} onToggle={(menu) => set({ menu })} options={(['same', 'mix', 'varied'] as const).map((k) => ({ value: k, label: t(`fitGoal.menu_${k}`) }))} />
            <p className="ft-muted">{t('fitGoal.repeatNote')}</p>
            <Label>{t('fitGoal.cheatDay')}</Label>
            <Chips testId="goal-cheat" selected={[d.cheatDay ?? 0]} onToggle={(n) => set({ cheatDay: n || undefined })} options={[{ value: 0, label: t('fitGoal.cheatNone') }, ...weekdays]} />
          </>
        )}

        {step === 4 && outcome.ok && (
          <>
            <dl className="fs-facts" data-testid="goal-result">
              <div><dt>{t('fitGoal.steps')}</dt><dd>{formatInt(outcome.value.stepsPerDay, locale)}</dd></div>
              <div><dt>{t('fitGoal.water')}</dt><dd>{formatVolumeL(outcome.value.waterMl, locale)}</dd></div>
              <div><dt>{t('fitGoal.kcalNow')}</dt><dd>{formatInt(outcome.value.currentKcal, locale)}</dd></div>
              <div><dt>{t('fitGoal.kcalTarget')}</dt><dd data-testid="goal-kcal">{formatInt(outcome.value.targetKcal, locale)}</dd></div>
              <div><dt>{t('fitGoal.protein')}</dt><dd>{outcome.value.macros.proteinG} g</dd></div>
              <div><dt>{t('fitGoal.carbs')}</dt><dd>{outcome.value.macros.carbsG} g</dd></div>
              <div><dt>{t('fitGoal.fat')}</dt><dd>{outcome.value.macros.fatG} g</dd></div>
              <div><dt>{t('fitGoal.fibre')}</dt><dd>{fibreTarget(outcome.value.targetKcal)} g</dd></div>
              <div><dt>{d.gymDays.length ? t('fitGoal.gym') : t('fitGoal.home')}</dt><dd>{weekdays.filter((w) => (d.gymDays.length ? d.gymDays : [1, 3, 5]).includes(w.value)).map((w) => w.label).join(', ')}</dd></div>
            </dl>
            <p className="ft-muted">
              {outcome.value.weeks !== null && `${t('fitGoal.weeks', { count: outcome.value.weeks, kg: d.targetKg })} `}
              {t('fitGoal.estimate')}
            </p>
          </>
        )}
        {error && <div className="pp-fit__warn" role="alert">{error}</div>}
      </div>
    </ResponsiveModal>
  );
}
