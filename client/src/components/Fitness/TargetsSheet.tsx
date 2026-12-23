import { useState } from 'react';
import { App, Button, DatePicker, InputNumber, Select, Switch } from 'antd';
import { useTranslation } from 'react-i18next';
import dayjs, { type Dayjs } from 'dayjs';
import { Chip, ResponsiveModal, SegmentedTabs } from '../ui';
import FormField from '../shared/FormField';
import type { FitnessModel } from './useFitnessModel';
import type { DietGoal, FitnessPrefs, FitnessSex } from '../../types';
import { calcWaterTarget } from '../../utils/nutrition/calories';
import { dayKey } from '../../utils/fitnessHub';
import { appliesFromMonth, withPlanChange } from '../../utils/planHistory';
import AppliesFrom, { DEFAULT_APPLIES_FROM, type AppliesFromValue } from '../ui/AppliesFrom';
import { formatInt } from '../../utils/format';
import { DAILY_STEP_GOAL, FITNESS_LOG_KEEP_DAYS, WATER_ML_PER_KG } from '../../constants/fitness';
import { calculatePlan, metSessionKcal, CUT_DEFAULT, DIET_GOALS, STRENGTH_MET, type StrengthIntensity } from '../../utils/diet/energy';
import { targetsForDay, withTargetChange } from '../../utils/diet/plan';
import { usePlanData } from './plan/usePlanData';
import EnergyResult from './plan/EnergyResult';
import './plan/plans.css';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const CUTS = [0.1, 0.15, 0.2, 0.25];
const INTENSITIES: StrengthIntensity[] = ['light', 'moderate', 'vigorous'];
const DEFAULT_SESSION_KCAL = 300;

interface Props { m: FitnessModel; now: Date; locale: string; onClose: () => void }

/**
 * The one targets sheet: about you, daily targets (steps, weight, water, training) and the energy calculator, whose
 * result becomes the daily calorie and macro targets from today (earlier days keep theirs).
 */
export default function TargetsSheet({ m, now, locale, onClose }: Props) {
  const { message } = App.useApp();
  const { t } = useTranslation();
  const pd = usePlanData();
  const p = m.prefs;
  const prof = m.profile;
  const tg = m.targets;
  const calc = pd.plan.diet?.calc;

  const [sex, setSex] = useState<FitnessSex | undefined>(prof.sex);
  const [birth, setBirth] = useState<Dayjs | null>(p.profile?.birthDate ? dayjs(p.profile.birthDate) : null);
  const [ageTyped, setAgeTyped] = useState<number | null>(prof.age ?? null);
  const [heightCm, setHeightCm] = useState<number | null>(prof.heightCm ?? null);
  const [steps, setSteps] = useState<number>(m.stepGoal);
  const [applies, setApplies] = useState<AppliesFromValue>(DEFAULT_APPLIES_FROM);
  const [weightKg, setWeightKg] = useState<number | null>(tg.weightKg ?? null);
  const [waist, setWaist] = useState<number | null>(tg.waistCm ?? null);
  const [bodyFat, setBodyFat] = useState<number | null>(tg.bodyFatPct ?? null);
  const [perWeek, setPerWeek] = useState<number | null>(tg.workoutsPerWeek ?? calc?.sessionsPerWeek ?? null);
  const [waterAuto, setWaterAuto] = useState(tg.waterMl === undefined);
  const [waterMl, setWaterMl] = useState<number | null>(tg.waterMl ?? null);
  const [kcalPerSession, setKcalPerSession] = useState<number | null>(calc?.kcalPerSession ?? DEFAULT_SESSION_KCAL);
  const [goal, setGoal] = useState<DietGoal>(calc?.goal ?? m.dietTarget?.goal ?? 'recomp');
  const [cutPct, setCutPct] = useState<number>(calc?.cutPct ?? CUT_DEFAULT);
  const [minutes, setMinutes] = useState<number | null>(60);
  const [intensity, setIntensity] = useState<StrengthIntensity>('moderate');

  const age = birth ? Math.max(0, dayjs(now).diff(birth, 'year')) : ageTyped;
  const weight = prof.weightKg;
  const result = calculatePlan({
    sex, age: age ?? undefined, heightCm: heightCm ?? undefined, weightKg: weight,
    steps, sessionsPerWeek: perWeek ?? 0, kcalPerSession: kcalPerSession ?? 0, goal, cutPct,
  });
  const autoWater = weight ? calcWaterTarget(weight) : null;
  const thisIso = dayKey(now).slice(0, 7);
  const num = (n: number) => formatInt(n, locale);

  const save = () => {
    // An existing goal that changes is a dated change: the stored original and earlier days keep their goal.
    const stepsChanged = steps !== m.stepGoal;
    const stepFields: Pick<NonNullable<FitnessPrefs['targets']>, 'stepsPerDay' | 'stepsPerDayHistory'> = tg.stepsPerDay !== undefined && stepsChanged
      ? { stepsPerDay: tg.stepsPerDay, stepsPerDayHistory: withPlanChange(tg.stepsPerDayHistory, appliesFromMonth(applies.choice, thisIso, applies.picked), steps) }
      : tg.stepsPerDay !== undefined ? { stepsPerDay: tg.stepsPerDay, stepsPerDayHistory: tg.stepsPerDayHistory } : { stepsPerDay: steps };
    const startsNow = weightKg !== null && tg.startWeightKg === undefined && weight;
    const targets: NonNullable<FitnessPrefs['targets']> = {
      ...tg,
      ...stepFields,
      weightKg: weightKg ?? undefined,
      waistCm: waist ?? undefined,
      bodyFatPct: bodyFat ?? undefined,
      workoutsPerWeek: perWeek ?? undefined,
      waterMl: waterAuto ? undefined : waterMl ?? undefined,
      startWeightKg: weightKg === null ? undefined : startsNow ? (weight as number) : tg.startWeightKg,
      startedOn: weightKg === null ? undefined : startsNow ? dayKey(now) : tg.startedOn,
    };
    void m.setPrefs({
      profile: { ...p.profile, sex, birthDate: birth ? birth.format('YYYY-MM-DD') : ageTyped ? dayKey(new Date(now.getFullYear() - ageTyped, now.getMonth(), now.getDate())) : undefined, heightCm: heightCm ?? undefined },
      targets,
      ...(result.ok ? { calories: { ...(p.calories || {}), mode: 'manual' as const, manualKcal: result.value.targetKcal } } : {}),
    });
    if (result.ok) {
      const r = result.value;
      const change = { from: m.key, kcal: r.targetKcal, proteinG: r.macros.proteinG, carbsG: r.macros.carbsG, fatG: r.macros.fatG, goal };
      void pd.setDiet((d) => {
        const cur = targetsForDay(d.targets, m.key);
        const same = cur && cur.kcal === change.kcal && cur.proteinG === change.proteinG && cur.carbsG === change.carbsG && cur.fatG === change.fatG && cur.goal === goal;
        return {
          ...d,
          ...(same ? {} : { targets: withTargetChange(d.targets, change) }),
          calc: { steps, sessionsPerWeek: perWeek ?? undefined, kcalPerSession: kcalPerSession ?? undefined, goal, cutPct },
        };
      });
    }
    message.success(t('fitnessHub.saved'));
    onClose();
  };

  return (
    <ResponsiveModal
      open onClose={onClose} title={t('fitnessHub.targetsTitle')} size="md" detents="full" testId="targets-sheet"
      footer={<div className="pp-form-actions"><Button onClick={onClose}>{t('common.cancel')}</Button><Button type="primary" onClick={save} data-testid="targets-save">{t('common.save')}</Button></div>}
    >
      <div className="ft-sheet pp-fit-form fp-form">
        <section className="ft-sheet__group">
          <h3 className="ft-sheet__h">{t('fitnessHub.aboutYou')}</h3>
          <FormField label={t('fitnessPage.mGender')}>
            <div className="pp-fit__chips" role="radiogroup" aria-label={t('fitnessPage.mGender')}>
              {(['male', 'female'] as const).map((s) => (
                <span key={s} data-testid={`t-sex-${s}`} role="radio" aria-checked={sex === s}>
                  <Chip selected={sex === s} onClick={() => setSex(s)}>{t(`fitnessHub.sex${cap(s)}`)}</Chip>
                </span>
              ))}
            </div>
          </FormField>
          <div className="pp-field-row">
            <FormField label={t('fitnessHub.birthDate')} htmlFor="t-birth">
              <DatePicker id="t-birth" value={birth} onChange={setBirth} disabledDate={(d) => d.isAfter(dayjs(now))} data-testid="t-birth" />
            </FormField>
            <FormField label={t('fitnessPage.mAge')} htmlFor="t-age">
              <InputNumber id="t-age" min={1} max={120} value={age ?? null} disabled={!!birth} onChange={(v) => setAgeTyped(typeof v === 'number' ? v : null)} inputMode="numeric" data-testid="t-age" />
            </FormField>
          </div>
          <FormField label={t('fitnessHub.heightCm')} htmlFor="t-height">
            <InputNumber id="t-height" min={50} max={260} value={heightCm} onChange={(v) => setHeightCm(typeof v === 'number' ? v : null)} inputMode="decimal" data-testid="t-height" />
          </FormField>
          <p className="ft-muted" data-testid="t-weight-now">{weight ? t('dietPlan.weightNow', { kg: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(weight) }) : t('dietPlan.weightMissing')}</p>
        </section>

        <section className="ft-sheet__group">
          <h3 className="ft-sheet__h">{t('fitnessHub.targets')}</h3>
          <div className="pp-field-row">
            <FormField label={t('fitnessHub.ringSteps')} htmlFor="t-steps">
              <InputNumber id="t-steps" min={1000} max={50000} step={500} value={steps} onChange={(v) => setSteps(typeof v === 'number' ? v : DAILY_STEP_GOAL)} inputMode="numeric" data-testid="t-steps" />
            </FormField>
            <FormField label={t('fitnessHub.targetWeight')} htmlFor="t-weight">
              <InputNumber id="t-weight" min={20} max={400} step={0.5} precision={1} value={weightKg} onChange={(v) => setWeightKg(typeof v === 'number' ? v : null)} inputMode="decimal" data-testid="t-weight" />
            </FormField>
          </div>
          {tg.stepsPerDay !== undefined && steps !== m.stepGoal && (
            <AppliesFrom viewedIso={thisIso} value={applies} onChange={setApplies} locale={locale} idPrefix="steps-applies" />
          )}
          <div className="pp-field-row">
            <FormField label={t('fitnessHub.waist')} htmlFor="t-waist">
              <InputNumber id="t-waist" min={30} max={250} value={waist} onChange={(v) => setWaist(typeof v === 'number' ? v : null)} inputMode="decimal" data-testid="t-waist" />
            </FormField>
            <FormField label={t('fitnessHub.bodyFat')} htmlFor="t-bf">
              <InputNumber id="t-bf" min={2} max={70} value={bodyFat} onChange={(v) => setBodyFat(typeof v === 'number' ? v : null)} inputMode="decimal" data-testid="t-bf" />
            </FormField>
          </div>
          <div className="ft-sheet__inline">
            <Switch checked={waterAuto} onChange={setWaterAuto} aria-label={t('fitnessHub.waterAuto', { ml: WATER_ML_PER_KG })} data-testid="t-water-auto" />
            <span>{t('fitnessHub.waterAuto', { ml: WATER_ML_PER_KG })}{autoWater ? ` (${num(autoWater)} ml)` : ''}</span>
          </div>
          {!waterAuto && (
            <FormField label={t('fitnessHub.waterMl')} htmlFor="t-water">
              <InputNumber id="t-water" min={500} max={6000} step={50} value={waterMl} onChange={(v) => setWaterMl(typeof v === 'number' ? v : null)} inputMode="numeric" data-testid="t-water" />
            </FormField>
          )}
        </section>

        <section className="ft-sheet__group" data-testid="targets-calories">
          <h3 className="ft-sheet__h">{t('dietPlan.energyTitle')}</h3>
          <FormField label={t('dietPlan.goal')}>
            <SegmentedTabs
              ariaLabel={t('dietPlan.goal')} value={goal} onChange={(v) => setGoal(v as DietGoal)} size="sm"
              options={DIET_GOALS.map((g) => ({ value: g, label: t(`dietPlan.goal_${g}`), testId: `calc-goal-${g}` }))}
            />
          </FormField>
          {goal === 'cut' && (
            <FormField label={t('dietPlan.cutPct')} htmlFor="calc-cut">
              <Select id="calc-cut" value={cutPct} onChange={setCutPct} data-testid="calc-cut" options={CUTS.map((c) => ({ value: c, label: `${Math.round(c * 100)}%` }))} />
            </FormField>
          )}
          <div className="pp-field-row">
            <FormField label={t('dietPlan.sessions')} htmlFor="t-wpw">
              <InputNumber id="t-wpw" min={0} max={14} value={perWeek} onChange={(v) => setPerWeek(typeof v === 'number' ? v : null)} inputMode="numeric" data-testid="t-wpw" />
            </FormField>
            <FormField label={t('dietPlan.sessionKcal')} htmlFor="t-session-kcal">
              <InputNumber id="t-session-kcal" min={0} max={1500} step={10} value={kcalPerSession} onChange={(v) => setKcalPerSession(typeof v === 'number' ? v : null)} inputMode="numeric" data-testid="t-session-kcal" />
            </FormField>
          </div>
          <details className="fp-details">
            <summary>{t('dietPlan.estimateSession')}</summary>
            <div className="pp-field-row">
              <FormField label={t('dietPlan.minutes')} htmlFor="calc-minutes">
                <InputNumber id="calc-minutes" value={minutes} min={0} max={300} step={5} onChange={(v) => setMinutes(typeof v === 'number' ? v : null)} />
              </FormField>
              <FormField label={t('dietPlan.intensity')} htmlFor="calc-intensity">
                <Select id="calc-intensity" value={intensity} onChange={setIntensity}
                  options={INTENSITIES.map((i) => ({ value: i, label: t(`dietPlan.intensity_${i}`, { met: STRENGTH_MET[i] }) }))} />
              </FormField>
            </div>
            <Button disabled={!weight || !minutes} data-testid="calc-apply-met"
              onClick={() => setKcalPerSession(Math.round(metSessionKcal(STRENGTH_MET[intensity], weight ?? 0, minutes ?? 0)))}>{t('dietPlan.useEstimate')}</Button>
          </details>
          <EnergyResult result={result} goalLabel={t(`dietPlan.goal_${goal}`)} locale={locale} />
          <p className="ft-muted" data-testid="estimate-note">{t('dietPlan.disclaimer')}</p>
          <p className="ft-muted" data-testid="targets-prune-note">{t('fitnessHub.pruneNote', { days: FITNESS_LOG_KEEP_DAYS })}</p>
        </section>
      </div>
    </ResponsiveModal>
  );
}
