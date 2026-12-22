import { useMemo, useState } from 'react';
import { App, Button, DatePicker, InputNumber, Select, Switch } from 'antd';
import { useTranslation } from 'react-i18next';
import dayjs, { type Dayjs } from 'dayjs';
import { Chip, ResponsiveModal, SegmentedTabs } from '../ui';
import FormField from '../shared/FormField';
import type { FitnessModel } from './useFitnessModel';
import type { FitnessActivity, FitnessPrefs, FitnessSex } from '../../types';
import { calcCalorieTarget, calcWaterTarget, type MissingField } from '../../utils/nutrition/calories';
import { ACTIVITY_LEVELS, BMR_FORMULAS, DEFAULT_FORMULA_ID } from '../../utils/nutrition/formulas';
import { dayKey } from '../../utils/fitnessHub';
import { formatInt } from '../../utils/format';
import { DAILY_STEP_GOAL, FITNESS_LOG_KEEP_DAYS, WATER_ML_PER_KG } from '../../constants/fitness';

const FIELD_KEY: Record<MissingField, string> = {
  sex: 'fieldSex', age: 'fieldAge', heightCm: 'fieldHeight', weightKg: 'fieldWeight', activity: 'fieldActivity', bodyFatPct: 'fieldBodyFat',
};
const PACES = [{ v: 0.25, id: '025', key: 'paceGentle' }, { v: 0.5, id: '05', key: 'paceSteady' }, { v: 0.75, id: '075', key: 'paceBrisk' }] as const;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

interface Props { m: FitnessModel; now: Date; locale: string; onClose: () => void }

export default function TargetsSheet({ m, now, locale, onClose }: Props) {
  const { message } = App.useApp();
  const { t } = useTranslation();
  const p = m.prefs;
  const prof = m.profile;
  const tg = m.targets;

  const [sex, setSex] = useState<FitnessSex | undefined>(prof.sex);
  const [birth, setBirth] = useState<Dayjs | null>(p.profile?.birthDate ? dayjs(p.profile.birthDate) : null);
  const [ageTyped, setAgeTyped] = useState<number | null>(prof.age ?? null);
  const [heightCm, setHeightCm] = useState<number | null>(prof.heightCm ?? null);
  const [activity, setActivity] = useState<FitnessActivity | undefined>(prof.activity);
  const [steps, setSteps] = useState<number>(tg.stepsPerDay ?? DAILY_STEP_GOAL);
  const [weightKg, setWeightKg] = useState<number | null>(tg.weightKg ?? null);
  const [pace, setPace] = useState<number>(tg.paceKgPerWeek ?? 0.5);
  const [waist, setWaist] = useState<number | null>(tg.waistCm ?? null);
  const [bodyFat, setBodyFat] = useState<number | null>(tg.bodyFatPct ?? null);
  const [perWeek, setPerWeek] = useState<number | null>(tg.workoutsPerWeek ?? null);
  const [waterAuto, setWaterAuto] = useState(tg.waterMl === undefined);
  const [waterMl, setWaterMl] = useState<number | null>(tg.waterMl ?? null);
  const [formulaId, setFormulaId] = useState(p.calories?.formulaId && BMR_FORMULAS[p.calories.formulaId] ? p.calories.formulaId : DEFAULT_FORMULA_ID);
  const [manualOn, setManualOn] = useState(p.calories?.mode === 'manual');
  const [manualKcal, setManualKcal] = useState<number | null>(p.calories?.manualKcal ?? null);

  const age = birth ? Math.max(0, dayjs(now).diff(birth, 'year')) : ageTyped;
  const weight = prof.weightKg;
  const result = useMemo(
    () => calcCalorieTarget(
      { sex, age: age ?? undefined, heightCm: heightCm ?? undefined, weightKg: weight, activity, bodyFatPct: bodyFat ?? prof.bodyFatPct },
      { targetWeightKg: weightKg ?? undefined, paceKgPerWeek: pace }, { formulaId },
    ),
    [sex, age, heightCm, weight, activity, bodyFat, prof.bodyFatPct, weightKg, pace, formulaId],
  );
  const autoWater = weight ? calcWaterTarget(weight) : null;

  const save = () => {
    const startsNow = weightKg !== null && tg.startWeightKg === undefined && weight;
    const targets: NonNullable<FitnessPrefs['targets']> = {
      ...tg,
      stepsPerDay: steps,
      weightKg: weightKg ?? undefined,
      paceKgPerWeek: weightKg !== null ? pace : undefined,
      waistCm: waist ?? undefined,
      bodyFatPct: bodyFat ?? undefined,
      workoutsPerWeek: perWeek ?? undefined,
      waterMl: waterAuto ? undefined : waterMl ?? undefined,
      startWeightKg: weightKg === null ? undefined : startsNow ? (weight as number) : tg.startWeightKg,
      startedOn: weightKg === null ? undefined : startsNow ? dayKey(now) : tg.startedOn,
    };
    void m.setPrefs({
      profile: { sex, birthDate: birth ? birth.format('YYYY-MM-DD') : ageTyped ? dayKey(new Date(now.getFullYear() - ageTyped, now.getMonth(), now.getDate())) : undefined, heightCm: heightCm ?? undefined, activity },
      targets,
      calories: { mode: manualOn ? 'manual' : 'auto', manualKcal: manualKcal ?? undefined, formulaId },
    });
    message.success(t('fitnessHub.saved'));
    onClose();
  };

  const num = (n: number) => formatInt(n, locale);

  return (
    <ResponsiveModal
      open onClose={onClose} title={t('fitnessHub.targetsTitle')} size="md" detents="full" testId="targets-sheet"
      footer={<div className="pp-form-actions"><Button onClick={onClose}>{t('common.cancel')}</Button><Button type="primary" onClick={save} data-testid="targets-save">{t('common.save')}</Button></div>}
    >
      <div className="ft-sheet pp-fit-form">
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
          <div className="pp-field-row">
            <FormField label={t('fitnessHub.heightCm')} htmlFor="t-height">
              <InputNumber id="t-height" min={50} max={260} value={heightCm} onChange={(v) => setHeightCm(typeof v === 'number' ? v : null)} inputMode="decimal" data-testid="t-height" />
            </FormField>
            <FormField label={t('fitnessHub.activity')} htmlFor="t-activity">
              <Select
                id="t-activity" value={activity} onChange={setActivity} placeholder={t('fitnessHub.activity')} data-testid="t-activity"
                options={ACTIVITY_LEVELS.map((a) => ({ value: a, label: t(`fitnessHub.activity${cap(a)}`) }))}
              />
            </FormField>
          </div>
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
          {weightKg !== null && (
            <FormField label={t('fitnessHub.pace')}>
              <SegmentedTabs
                size="sm" value={String(pace)} onChange={(v) => setPace(Number(v))}
                options={PACES.map((x) => ({ value: String(x.v), label: `${t(`fitnessHub.${x.key}`)} ${x.v}`, testId: `t-pace-${x.id}` }))}
              />
            </FormField>
          )}
          <div className="pp-field-row">
            <FormField label={t('fitnessHub.waist')} htmlFor="t-waist">
              <InputNumber id="t-waist" min={30} max={250} value={waist} onChange={(v) => setWaist(typeof v === 'number' ? v : null)} inputMode="decimal" data-testid="t-waist" />
            </FormField>
            <FormField label={t('fitnessHub.bodyFat')} htmlFor="t-bf">
              <InputNumber id="t-bf" min={2} max={70} value={bodyFat} onChange={(v) => setBodyFat(typeof v === 'number' ? v : null)} inputMode="decimal" data-testid="t-bf" />
            </FormField>
          </div>
          <FormField label={t('fitnessHub.workoutsPerWeek')} htmlFor="t-wpw">
            <InputNumber id="t-wpw" min={0} max={7} value={perWeek} onChange={(v) => setPerWeek(typeof v === 'number' ? v : null)} inputMode="numeric" data-testid="t-wpw" />
          </FormField>
          <div className="ft-sheet__inline">
            <Switch checked={waterAuto} onChange={setWaterAuto} aria-label={t('fitnessHub.waterAuto', { ml: WATER_ML_PER_KG })} data-testid="t-water-auto" />
            <span>{t('fitnessHub.waterAuto', { ml: WATER_ML_PER_KG })}{autoWater ? ` (${num(autoWater)} ml)` : ''}</span>
          </div>
          {!waterAuto && (
            <FormField label={t('fitnessHub.waterMl')} htmlFor="t-water">
              <InputNumber id="t-water" min={500} max={6000} step={50} value={waterMl} onChange={(v) => setWaterMl(typeof v === 'number' ? v : null)} inputMode="numeric" data-testid="t-water" />
            </FormField>
          )}
          <p className="ft-muted" data-testid="targets-prune-note">{t('fitnessHub.pruneNote', { days: FITNESS_LOG_KEEP_DAYS })}</p>
        </section>

        <section className="ft-sheet__group" data-testid="targets-calories">
          <h3 className="ft-sheet__h">{t('fitnessHub.ringCalories')}</h3>
          <div className="ft-calcard">
            {result.ok ? (
              <>
                <div className="ft-calcard__grid">
                  <div><span className="ft-muted">{t('fitnessHub.bmr')}</span><strong data-testid="cal-bmr">{num(result.value.bmr)}</strong></div>
                  <div><span className="ft-muted">{t('fitnessHub.tdee')}</span><strong data-testid="cal-tdee">{num(result.value.tdee)}</strong></div>
                  <div><span className="ft-muted">{t('fitnessHub.targetKcal')}</span><strong data-testid="cal-target">{num(manualOn && manualKcal ? manualKcal : result.value.targetKcal)} kcal</strong></div>
                </div>
                <div className="pp-fit__chips">
                  <Chip size="sm">{`${t('fitnessHub.macroP')} ${num(result.value.macros.proteinG)} g`}</Chip>
                  <Chip size="sm">{`${t('fitnessHub.macroC')} ${num(result.value.macros.carbsG)} g`}</Chip>
                  <Chip size="sm">{`${t('fitnessHub.macroF')} ${num(result.value.macros.fatG)} g`}</Chip>
                  {result.value.clamped.includes('floor') && <Chip size="sm" tone="warn">{t('fitnessHub.floorApplied')}</Chip>}
                  {(result.value.clamped.includes('rate') || result.value.clamped.includes('deficit')) && <Chip size="sm" tone="warn">{t('fitnessHub.rateCapped')}</Chip>}
                  {result.value.warnings.includes('targetBmiLow') && <Chip size="sm" tone="warn">{t('fitnessHub.bmiLow')}</Chip>}
                  {result.value.warnings.includes('targetBmiHigh') && <Chip size="sm" tone="warn">{t('fitnessHub.bmiHigh')}</Chip>}
                </div>
              </>
            ) : (
              <p className="ft-muted" data-testid="cal-missing">{t('fitnessHub.missingForCalories', { fields: result.missing.map((f) => t(`fitnessHub.${FIELD_KEY[f]}`)).join(', ') })}</p>
            )}
            <p className="ft-muted" data-testid="estimate-note">{t('fitnessHub.estimateNote')}</p>
          </div>
          <FormField label={t('fitnessHub.formula')} htmlFor="t-formula">
            <Select id="t-formula" value={formulaId} onChange={setFormulaId} options={Object.entries(BMR_FORMULAS).map(([id, f]) => ({ value: id, label: t(f.labelKey) }))} data-testid="t-formula" />
          </FormField>
          <div className="ft-sheet__inline">
            <Switch checked={manualOn} onChange={setManualOn} aria-label={t('fitnessHub.manualKcal')} data-testid="t-manual" />
            <span>{t('fitnessHub.manualKcal')}</span>
            {manualOn && <InputNumber min={800} max={6000} step={50} value={manualKcal} onChange={(v) => setManualKcal(typeof v === 'number' ? v : null)} aria-label="kcal" inputMode="numeric" data-testid="t-manual-kcal" />}
          </div>
        </section>
      </div>
    </ResponsiveModal>
  );
}
