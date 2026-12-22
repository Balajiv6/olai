import { useState } from 'react';
import { App, Button, Input, InputNumber, TimePicker } from 'antd';
import { CheckOutlined, PlusOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { Chip, ResponsiveModal } from '../ui';
import type { FitnessModel } from './useFitnessModel';
import type { SheetName } from './TodayHero';
import type { MealSlot } from '../../types';
import { DEFAULT_MEALS, MAX_MEALS } from '../../constants/fitness';
import { dietAdherence, eatenKcal, suggestMealSplit } from '../../utils/nutrition/calories';
import { formatClock, hhmmToMinutes, parseDayKey, weekKeys } from '../../utils/fitnessHub';
import { formatInt } from '../../utils/format';

const newId = () => Math.random().toString(36).substring(2, 10);
interface Edit { meal: MealSlot; isNew: boolean }
interface Props { m: FitnessModel; now: Date; locale: string; onClose: () => void; onOpenSheet: (s: SheetName) => void }

export default function DietSheet({ m, now, locale, onClose, onOpenSheet }: Props) {
  const { message, modal } = App.useApp();
  const { t } = useTranslation();
  const [edit, setEdit] = useState<Edit | null>(null);
  const [err, setErr] = useState('');

  const meals = m.meals;
  const done = m.dayLog?.mealsDone || [];
  const extra = m.dayLog?.extraKcal || 0;
  const target = m.kcalTarget;
  const planTotal = meals.reduce((s, x) => s + (x.kcal || 0), 0);
  const eaten = eatenKcal(meals, done, extra);
  const sorted = [...meals].sort((a, b) => (hhmmToMinutes(a.time) ?? 1e6) - (hhmmToMinutes(b.time) ?? 1e6));
  const macros = m.calorie.ok ? m.calorie.value.macros : null;
  const num = (n: number) => formatInt(n, locale);

  const saveMeals = (next: MealSlot[]) => { void m.setPrefs({ meals: next }); };
  const tick = (id: string) => { void m.setDay(m.key, { mealsDone: done.includes(id) ? done.filter((x) => x !== id) : [...done, id] }); };

  const applyTemplate = (n: 3 | 4 | 5) => {
    const slots = DEFAULT_MEALS[n];
    const split = suggestMealSplit(target ?? 0, slots.map((s) => s.id));
    const generated: MealSlot[] = slots.map((s, i) => ({
      id: newId(), name: t(`fitnessHub.meal${s.id[0].toUpperCase()}${s.id.slice(1)}`), time: s.time, kcal: split[i],
    }));
    const apply = () => saveMeals(generated);
    if (meals.length === 0) { apply(); return; }
    modal.confirm({ title: t('fitnessHub.replaceMealsTitle'), content: t('fitnessHub.replaceMealsBody'), okText: t('common.save'), cancelText: t('common.cancel'), onOk: apply });
  };

  const addMeal = () => {
    if (meals.length >= MAX_MEALS) { message.warning(t('fitnessHub.maxMeals', { count: MAX_MEALS })); return; }
    setErr('');
    setEdit({ isNew: true, meal: { id: newId(), name: '', time: '12:00', kcal: 0 } });
  };

  const saveEdit = () => {
    if (!edit) return;
    if (!edit.meal.name.trim()) { setErr(t('fitnessHub.mealNameRequired')); return; }
    const meal = { ...edit.meal, name: edit.meal.name.trim() };
    saveMeals(edit.isNew ? [...meals, meal] : meals.map((x) => (x.id === meal.id ? meal : x)));
    setEdit(null);
  };

  const removeMeal = (id: string) => {
    modal.confirm({
      title: t('fitnessHub.deleteMealTitle'), okText: t('common.delete'), cancelText: t('common.cancel'), okButtonProps: { danger: true },
      onOk: () => { saveMeals(meals.filter((x) => x.id !== id)); setEdit(null); },
    });
  };

  const keys = weekKeys(now);
  const weekDots = keys.map((k) => {
    const d = m.log?.[k];
    const a = dietAdherence({ meals, done: d?.mealsDone || [], extraKcal: d?.extraKcal, targetKcal: target });
    const state = k > m.key ? 'future' : a === null ? 'missed' : a >= 80 ? 'followed' : a >= 40 ? 'partly' : 'missed';
    return { k, state };
  });
  const adherenceWeek = m.week.dietAdherence;

  return (
    <ResponsiveModal open onClose={onClose} title={t('fitnessHub.dietTitle')} size="md" detents="full" testId="diet-sheet">
      <div className="ft-sheet">
        <section className="ft-sheet__group">
          <div className="ft-sheet__row">
            <span className="ft-sheet__h">{target ? t('fitnessHub.dietTarget', { kcal: num(target) }) : t('fitnessHub.noKcalTarget')}</span>
            {!target && <Button size="small" onClick={() => onOpenSheet('targets')} data-testid="diet-set-targets">{t('fitnessHub.ctaTargets')}</Button>}
          </div>
          {macros && target && (
            <div className="pp-fit__chips">
              <Chip size="sm">{`${t('fitnessHub.macroP')} ${num(macros.proteinG)} g`}</Chip>
              <Chip size="sm">{`${t('fitnessHub.macroC')} ${num(macros.carbsG)} g`}</Chip>
              <Chip size="sm">{`${t('fitnessHub.macroF')} ${num(macros.fatG)} g`}</Chip>
            </div>
          )}
          <p className="ft-muted" data-testid="diet-estimate-note">{t('fitnessHub.estimateNote')}</p>
        </section>

        <section className="ft-sheet__group">
          <div className="ft-sheet__row">
            <h3 className="ft-sheet__h">{t('fitnessHub.dietMeals')}</h3>
            <Button icon={<PlusOutlined />} onClick={addMeal} disabled={meals.length >= MAX_MEALS} data-testid="diet-add-meal">{t('fitnessHub.addMeal')}</Button>
          </div>
          <div className="pp-fit__chips" role="group" aria-label={t('fitnessHub.templates')}>
            {([3, 4, 5] as const).map((n) => (
              <span key={n} data-testid={`diet-template-${n}`}><Chip onClick={() => applyTemplate(n)}>{t('fitnessHub.mealsN', { count: n })}</Chip></span>
            ))}
          </div>

          <ul className="ft-meals">
            {sorted.map((meal) => {
              const open = edit && !edit.isNew && edit.meal.id === meal.id;
              return (
                <li key={meal.id} className="ft-meals__row">
                  <button
                    type="button" role="checkbox" aria-checked={done.includes(meal.id)} aria-label={t('fitnessHub.markDone', { name: meal.name })}
                    className={`ft-timeline__tick${done.includes(meal.id) ? ' is-on' : ''}`} data-testid={`diet-tick-${meal.id}`} onClick={() => tick(meal.id)}
                  >{done.includes(meal.id) && <CheckOutlined aria-hidden="true" />}</button>
                  <button type="button" className="ft-meals__body" data-testid={`diet-row-${meal.id}`} onClick={() => { setErr(''); setEdit(open ? null : { isNew: false, meal: { ...meal } }); }}>
                    <span className="ft-timeline__name">{meal.name}</span>
                    <span className="ft-timeline__sub">{meal.time ? `${formatClock(meal.time, locale)} \u00b7 ` : ''}{num(meal.kcal)} kcal</span>
                  </button>
                  {open && edit && renderEditor(edit)}
                </li>
              );
            })}
            {edit?.isNew && <li className="ft-meals__row">{renderEditor(edit)}</li>}
          </ul>
        </section>

        <section className="ft-sheet__group">
          <div className="ft-sheet__row">
            <span>{t('fitnessHub.planTotal', { total: num(planTotal), target: target ? num(target) : '-' })}</span>
            {target ? <Chip size="sm" tone={Math.abs(planTotal - target) <= target * 0.1 ? 'ok' : 'warn'}>{`${planTotal - target > 0 ? '+' : ''}${num(planTotal - target)} kcal`}</Chip> : null}
          </div>
          <div className="ft-sheet__inline">
            <label htmlFor="diet-extra" className="ft-muted">{t('fitnessHub.extraKcal')}</label>
            <InputNumber id="diet-extra" min={0} max={10000} step={50} value={extra} inputMode="numeric" data-testid="diet-extra-kcal"
              onChange={(v) => { void m.setDay(m.key, { extraKcal: typeof v === 'number' ? Math.max(0, Math.round(v)) : 0 }); }} />
          </div>
          <p className="ft-muted">{t('fitnessHub.eatenToday', { kcal: num(eaten) })}</p>
        </section>

        <section className="ft-sheet__group" data-testid="diet-adherence">
          <div className="ft-sheet__row">
            <h3 className="ft-sheet__h">{t('fitnessHub.adherence')}</h3>
            <span>{adherenceWeek === null ? '\u2014' : t('fitnessHub.wkDiet', { pct: adherenceWeek })}</span>
          </div>
          <ul className="ft-adh">
            {weekDots.map((d) => (
              <li key={d.k} className={`ft-adh__dot is-${d.state}`} aria-label={`${new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(parseDayKey(d.k))}: ${t(`fitnessHub.adh_${d.state}`)}`}>
                {d.state === 'followed' ? <CheckOutlined aria-hidden="true" /> : null}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </ResponsiveModal>
  );

  function renderEditor(e: Edit) {
    const id = e.meal.id;
    return (
      <div className="ft-meals__edit">
        <Input value={e.meal.name} placeholder={t('fitnessHub.mealName')} aria-label={t('fitnessHub.mealName')} status={err ? 'error' : undefined} data-testid={`diet-name-${id}`}
          onChange={(ev) => { setErr(''); setEdit({ ...e, meal: { ...e.meal, name: ev.target.value } }); }} />
        {err && <span className="ft-err" role="alert">{err}</span>}
        <div className="ft-sheet__inline">
          <TimePicker
            format="HH:mm" minuteStep={5} needConfirm={false} allowClear={false} aria-label={t('fitnessHub.mealTime')}
            value={e.meal.time ? dayjs(`2000-01-01 ${e.meal.time}`) : null} data-testid={`diet-time-${id}`}
            onChange={(v) => setEdit({ ...e, meal: { ...e.meal, time: v ? v.format('HH:mm') : undefined } })}
          />
          <InputNumber min={0} max={5000} step={10} value={e.meal.kcal} aria-label="kcal" inputMode="numeric" data-testid={`diet-kcal-${id}`}
            onChange={(v) => setEdit({ ...e, meal: { ...e.meal, kcal: typeof v === 'number' ? v : 0 } })} />
        </div>
        <Input value={e.meal.note} placeholder={t('fitnessHub.mealNote')} aria-label={t('fitnessHub.mealNote')} onChange={(ev) => setEdit({ ...e, meal: { ...e.meal, note: ev.target.value } })} />
        <div className="pp-form-actions">
          {!e.isNew && <Button danger className="pp-form-actions__danger" onClick={() => removeMeal(id)} data-testid={`diet-delete-${id}`}>{t('common.delete')}</Button>}
          <Button onClick={() => setEdit(null)}>{t('common.cancel')}</Button>
          <Button type="primary" onClick={saveEdit} data-testid={`diet-save-${id}`}>{t('common.save')}</Button>
        </div>
      </div>
    );
  }
}
