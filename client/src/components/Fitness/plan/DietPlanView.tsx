import { useMemo } from 'react';
import { App, Button, InputNumber } from 'antd';
import { CalculatorOutlined, CoffeeOutlined, CopyOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { Chip, EmptyState, SegmentedTabs } from '../../ui';
import type { PlanDay } from '../../../types';
import type { FitnessModel } from '../useFitnessModel';
import type { PlanData } from './usePlanData';
import MacroBars from './MacroBars';
import { nutrientLine } from '../simple/nutrientLine';
import { dayTotals, foodIndex, mealTotals, roundTotals } from '../../../utils/diet/foods';
import { fibreOf, fibreTarget, mealNutrients, shownTargets } from '../../../utils/diet/nutrition';
import { duplicateDay, planDayIndex, scaleDays } from '../../../utils/diet/plan';
import { buildDietTemplate } from '../../../utils/diet/templates';
import { PLAN_CAPS } from '../../../utils/diet/sanitize';
import { addDays, dayKey, formatClock, hhmmToMinutes, parseDayKey, weekKeys } from '../../../utils/fitnessHub';
import { formatInt } from '../../../utils/format';
import { newId } from '../../../utils/id';

interface Props {
  m: FitnessModel;
  pd: PlanData;
  now: Date;
  locale: string;
  onEditItem: (dayIdx: number, mealId: string, itemIdx: number | null) => void;
  onEditMeal: (dayIdx: number, mealId: string | null) => void;
  onCalc: () => void;
  onImport: () => void;
  /** Selected plan day index; null = today's day. Kept by the sheet so it survives the editors. */
  selected: number | null;
  onSelect: (i: number) => void;
}

/** One plan day at a time: meals with their foods in grams, the day's totals against the targets, and day tools. */
export default function DietPlanView({ m, pd, now, locale, onEditItem, onEditMeal, onCalc, onImport, selected, onSelect }: Props) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const diet = pd.plan.diet;
  const days = diet?.days ?? [];
  const todayIdx = planDayIndex(diet, m.key);
  const sel = selected ?? Math.max(0, todayIdx);
  const setSel = onSelect;
  const idx = Math.min(sel, Math.max(0, days.length - 1));
  const day = days[idx];
  const index = useMemo(() => foodIndex(diet?.customFoods), [diet?.customFoods]);
  const dated = shownTargets(diet?.targets, m.key);
  const target = dated ?? (m.kcalTarget ? { kcal: m.kcalTarget } : null);
  const n = (v: number) => formatInt(Math.round(v), locale);
  const week = weekKeys(now);
  const wdName = (wd: number) => new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(parseDayKey(week[wd - 1]));
  const dayLabel = (d: PlanDay | undefined, i: number) => d?.name || t('dietPlan.dayN', { n: i + 1 });

  const labels = {
    breakfast: t('fitnessHub.mealBreakfast'), snack: t('fitnessHub.mealSnack'), lunch: t('fitnessHub.mealLunch'), dinner: t('fitnessHub.mealDinner'),
    day: (k: number) => t('dietPlan.dayN', { n: k }),
  };
  const applyTemplate = () => {
    const run = () => {
      const tpl = buildDietTemplate(newId, labels);
      const scaled = target?.kcal ? scaleDays(tpl, (d) => dayTotals(d, index).kcal, target.kcal) : tpl;
      void pd.setDiet((d) => ({ ...d, days: scaled, mapping: 'weekday' }));
      setSel(Math.max(0, planDayIndex({ days: scaled }, m.key)));
    };
    if (days.length === 0) { run(); return; }
    modal.confirm({ title: t('dietPlan.replaceDietTitle'), content: t('dietPlan.replaceDietBody'), okText: t('dietPlan.replace'), cancelText: t('common.cancel'), onOk: run });
  };

  if (days.length === 0) {
    return (
      <div className="ft-sheet" data-testid="diet-plan-empty">
        <EmptyState icon={<CoffeeOutlined />} title={t('dietPlan.noDietTitle')} description={t('dietPlan.noDietBody')} />
        <div className="fp-actions">
          <Button type="primary" onClick={applyTemplate} data-testid="diet-template">{t('dietPlan.startTemplate')}</Button>
          <Button onClick={() => { void pd.setDiet((d) => ({ ...d, days: [{ id: newId(), meals: [] }] })); setSel(0); }} data-testid="diet-add-day">{t('dietPlan.addDay')}</Button>
          <Button onClick={onImport} data-testid="diet-import">{t('dietPlan.importPlan')}</Button>
          <Button icon={<CalculatorOutlined />} onClick={onCalc} data-testid="diet-calc">{t('dietPlan.calculator')}</Button>
        </div>
      </div>
    );
  }

  const totals = roundTotals(dayTotals(day, index));
  const meals = [...(day?.meals ?? [])].sort((a, b) => (hhmmToMinutes(a.time) ?? 1e6) - (hhmmToMinutes(b.time) ?? 1e6));
  const weekdaysOfIdx = (i: number) => [1, 2, 3, 4, 5, 6, 7].filter((wd) => (wd - 1) % days.length === i);

  const removeDay = () => modal.confirm({
    title: t('dietPlan.deleteDayTitle', { name: dayLabel(day, idx) }), okText: t('common.delete'), cancelText: t('common.cancel'), okButtonProps: { danger: true },
    onOk: () => { void pd.setDiet((d) => ({ ...d, days: d.days.filter((_, i) => i !== idx) })); setSel(Math.max(0, idx - 1)); },
  });
  const setMapping = (v: string) => {
    void pd.setDiet((d) => (v === 'rotate'
      // The shown day becomes today's day of the cycle.
      ? { ...d, mapping: 'rotate', cycleStart: dayKey(addDays(parseDayKey(m.key), -idx)) }
      : { ...d, mapping: 'weekday' }));
  };

  return (
    <div className="ft-sheet" data-testid="diet-plan">
      <section className="ft-sheet__group">
        <div className="ft-sheet__row">
          <span className="ft-sheet__h" data-testid="diet-target">
            {target ? t('dietPlan.targetLine', { kcal: n(target.kcal) }) : t('dietPlan.noTarget')}
          </span>
          <Button icon={<CalculatorOutlined />} onClick={onCalc} data-testid="diet-calc">{t('dietPlan.calculator')}</Button>
        </div>
        {dated?.from && <p className="ft-muted">{t('dietPlan.targetSince', { date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(parseDayKey(dated.from)) })}</p>}
      </section>

      <div className="fp-days" role="radiogroup" aria-label={t('dietPlan.planDays')}>
        {days.map((d, i) => (
          <button
            key={d.id} type="button" role="radio" aria-checked={i === idx} className={`fp-days__pill${i === idx ? ' is-on' : ''}`}
            data-testid={`diet-day-${i + 1}`} onClick={() => setSel(i)}
            aria-label={`${dayLabel(d, i)}${i === todayIdx ? `, ${t('dietPlan.today')}` : ''}`}
          >
            <span className="fp-days__n">{i + 1}</span>
            {i === todayIdx && <span className="fp-days__today" aria-hidden="true">{t('dietPlan.today')}</span>}
          </button>
        ))}
      </div>

      <section className="ft-sheet__group">
        <div className="ft-sheet__row">
          <div>
            <h3 className="ft-sheet__h" data-testid="diet-day-title">{dayLabel(day, idx)}</h3>
            {(diet?.mapping ?? 'weekday') === 'weekday' && <span className="ft-muted">{weekdaysOfIdx(idx).map(wdName).join(', ')}</span>}
          </div>
          <div className="fp-actions">
            <Button icon={<CopyOutlined />} disabled={days.length >= PLAN_CAPS.days} aria-label={t('dietPlan.duplicateDay')} title={t('dietPlan.duplicateDay')} data-testid="diet-duplicate"
              onClick={() => { void pd.setDiet((d) => ({ ...d, days: duplicateDay(d.days, idx, newId) })); setSel(idx + 1); }} />
            <Button icon={<DeleteOutlined />} aria-label={t('dietPlan.deleteDay')} title={t('dietPlan.deleteDay')} onClick={removeDay} data-testid="diet-delete-day" />
          </div>
        </div>

        <ul className="fp-meals">
          {meals.map((meal) => {
            const mt = roundTotals(mealTotals(meal, index));
            return (
              <li key={meal.id} className="fp-meal" data-testid={`diet-meal-${meal.id}`}>
                <button type="button" className="fp-meal__head" onClick={() => onEditMeal(idx, meal.id)} data-testid={`diet-meal-edit-${meal.id}`}>
                  <span className="fp-meal__time">{meal.time ? formatClock(meal.time, locale) : ''}</span>
                  <span className="fp-meal__name">{meal.name}</span>
                  <span className="fp-meal__kcal">{n(mt.kcal)} kcal</span>
                </button>
                <span className="fp-meal__macros">{nutrientLine(t, mealNutrients(meal, diet?.customFoods))}</span>
                <ul className="fp-items">
                  {meal.items.map((it, k) => {
                    const f = index.get(it.foodId);
                    return (
                      <li key={`${it.foodId}-${k}`}>
                        <button type="button" className="fp-row" onClick={() => onEditItem(idx, meal.id, k)} data-testid={`diet-item-${meal.id}-${k}`}>
                          <span className="fp-row__main">
                            <span className="fp-row__name">{f?.name ?? t('dietPlan.unknownFood')}</span>
                            <span className="fp-row__sub">{`${n(it.grams)} g`}</span>
                            {f && <span className="fp-row__sub">{nutrientLine(t, { kcal: 0, proteinG: (f.proteinG * it.grams) / 100, carbsG: (f.carbsG * it.grams) / 100, fatG: (f.fatG * it.grams) / 100, fibreG: fibreOf(f.id, it.grams) })}</span>}
                          </span>
                          <span className="fp-row__kcal">{f ? `${n((f.kcal * it.grams) / 100)} kcal` : ''}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <Button type="text" icon={<PlusOutlined />} disabled={meal.items.length >= PLAN_CAPS.itemsPerMeal} onClick={() => onEditItem(idx, meal.id, null)} data-testid={`diet-add-food-${meal.id}`}>
                  {t('dietPlan.addFood')}
                </Button>
              </li>
            );
          })}
        </ul>
        {meals.length === 0 && <p className="ft-muted" data-testid="diet-no-meals">{t('dietPlan.noMeals')}</p>}
        <Button icon={<PlusOutlined />} disabled={meals.length >= PLAN_CAPS.mealsPerDay} onClick={() => onEditMeal(idx, null)} data-testid="diet-add-meal">{t('dietPlan.addMeal')}</Button>
      </section>

      <section className="ft-sheet__group" data-testid="diet-day-totals">
        <div className="ft-sheet__row">
          <h3 className="ft-sheet__h">{t('dietPlan.dayTotals')}</h3>
          {target && <Chip size="sm" tone={Math.abs(totals.kcal - target.kcal) <= target.kcal * 0.1 ? 'ok' : 'warn'}>{`${totals.kcal - target.kcal > 0 ? '+' : ''}${n(totals.kcal - target.kcal)} kcal`}</Chip>}
        </div>
        <MacroBars totals={totals} target={target} locale={locale} />
        <p className="ft-muted" data-testid="diet-fibre">{`${t('fitGoal.fibre')} ${n((day?.meals ?? []).reduce((sum, x) => sum + mealNutrients(x, diet?.customFoods).fibreG, 0))}${target?.kcal ? ` / ${n(fibreTarget(target.kcal))}` : ''} g`}</p>
        {idx === todayIdx && (
          <div className="ft-sheet__inline">
            <label htmlFor="diet-extra" className="ft-muted">{t('fitnessHub.extraKcal')}</label>
            <InputNumber id="diet-extra" min={0} max={10000} step={50} value={m.dayLog?.extraKcal || 0} inputMode="numeric" data-testid="diet-extra-kcal"
              onChange={(v) => { void m.setDay(m.key, { extraKcal: typeof v === 'number' ? Math.max(0, Math.round(v)) : 0 }); }} />
          </div>
        )}
      </section>

      <section className="ft-sheet__group">
        <h3 className="ft-sheet__h">{t('dietPlan.daysFollow')}</h3>
        <SegmentedTabs
          ariaLabel={t('dietPlan.daysFollow')} size="sm" value={diet?.mapping ?? 'weekday'} onChange={setMapping}
          options={[{ value: 'weekday', label: t('dietPlan.mapWeekday'), testId: 'diet-map-weekday' }, { value: 'rotate', label: t('dietPlan.mapRotate'), testId: 'diet-map-rotate' }]}
        />
        <p className="ft-muted">{t((diet?.mapping ?? 'weekday') === 'weekday' ? 'dietPlan.mapWeekdayHint' : 'dietPlan.mapRotateHint')}</p>
        <div className="fp-actions">
          <Button icon={<PlusOutlined />} disabled={days.length >= PLAN_CAPS.days} data-testid="diet-add-day"
            onClick={() => { void pd.setDiet((d) => ({ ...d, days: [...d.days, { id: newId(), meals: [] }] })); setSel(days.length); }}>{t('dietPlan.addDay')}</Button>
          <Button onClick={applyTemplate} data-testid="diet-template">{t('dietPlan.startTemplate')}</Button>
        </div>
      </section>
      <p className="ft-muted">{t('dietPlan.approximateNote')}</p>
    </div>
  );
}
