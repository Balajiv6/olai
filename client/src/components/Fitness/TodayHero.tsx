import type { CSSProperties, ReactNode } from 'react';
import { FireOutlined, MoonOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import TodayRings, { type RingSpec } from './TodayRings';
import { DropletIcon, DumbbellIcon, FootprintsIcon, WeightScaleIcon } from './FitnessIcons';
import { Chip, Skeleton } from '../ui';
import { formatInt } from '../../utils/format';
import { buildWeekSchedule, formatClock, formatVolume } from '../../utils/fitnessHub';
import { DEFAULT_REMINDERS } from '../../constants/fitness';
import type { FitnessModel } from './useFitnessModel';

export type SheetName = 'steps' | 'water' | 'weight' | 'diet' | 'workout' | 'targets' | 'reminders' | 'plans';

export function HeroSkeleton() {
  return (
    <div className="ft-hero__skeleton" aria-hidden="true">
      <div className="pp-skeleton__card" style={{ width: 148, height: 148, borderRadius: '50%' }} />
      <div style={{ flex: 1, display: 'grid', gap: 8 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} />)}</div>
    </div>
  );
}

interface Props { m: FitnessModel; locale: string; ringSize: number; onOpen: (s: SheetName) => void }

/** Four rings plus one legend row per ring (the real content; the rings are the glance). */
export default function TodayHero({ m, locale, ringSize, onOpen }: Props) {
  const { t } = useTranslation();
  const p = m.progress;
  const hasSchedule = Object.values(buildWeekSchedule(m.plans)).some((d) => d.length > 0);
  const workoutName = m.planned.map((w) => w.name).join(', ');
  const workoutTime = m.prefs.reminders?.workout?.time ?? DEFAULT_REMINDERS.workout.time;
  const workoutChip = m.planned.length === 0
    ? (hasSchedule
      ? <Chip size="sm" icon={<MoonOutlined />}>{t('fitnessHub.restDay')}</Chip>
      : <Chip size="sm">{t('fitnessHub.notPlanned')}</Chip>)
    : m.workoutDone
      ? <Chip size="sm" tone="ok">{t('fitnessHub.workoutDone')}</Chip>
      : <Chip size="sm" tone="info">{t('fitnessHub.workoutPlanned', { time: formatClock(workoutTime, locale) })}</Chip>;

  const kgFmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const rings: RingSpec[] = [
    { key: 'steps', fraction: p.steps.fraction, icon: <FootprintsIcon /> },
    { key: 'water', fraction: p.water.fraction, icon: <DropletIcon /> },
    { key: 'calories', fraction: p.calories.fraction, over: p.calories.over, icon: <FireOutlined /> },
    { key: 'workout', fraction: p.workout.fraction, icon: <DumbbellIcon /> },
  ];

  const stepsText = `${formatInt(p.steps.value, locale)} / ${formatInt(m.stepGoal, locale)}`;
  const waterText = `${formatVolume(p.water.value, locale)}${m.waterTarget ? ` / ${formatVolume(m.waterTarget, locale)}` : ''}`;
  const calText = `${formatInt(p.calories.value, locale)}${m.kcalTarget ? ` / ${formatInt(m.kcalTarget, locale)} kcal` : ''}`;
  const workoutText = m.planned.length === 0 ? t('fitnessHub.notPlanned') : m.workoutDone ? t('fitnessHub.workoutDone') : t('fitnessHub.workoutPlanned', { time: formatClock(workoutTime, locale) });

  const row = ({ id, icon, label, big, small, sheet, setTarget }: { id: string; icon: ReactNode; label: string; big: string; small?: string; sheet: SheetName; setTarget?: boolean }) => (
    <li>
      <button type="button" className="ft-legend__row" data-testid={`hero-${id}`} onClick={() => onOpen(setTarget ? 'targets' : sheet)}>
        <span className="ft-legend__icon" aria-hidden="true">{icon}</span>
        <span className="ft-legend__text">
          <span className="ft-legend__label">{label}</span>
          <span className="ft-legend__big">{big}</span>
        </span>
        {setTarget ? <span className="ft-legend__link">{t('fitnessHub.setTarget')}</span> : small && <span className="ft-legend__small">{small}</span>}
      </button>
    </li>
  );

  return (
    <section className="ft-card ft-hero" style={{ '--tone': 'var(--pp-a)' } as CSSProperties} aria-labelledby="ft-hero-h" data-testid="fitness-hero">
      <h2 id="ft-hero-h" className="ft-card__title ft-hero__title">{t('dietPlan.progressTitle')}</h2>
      <TodayRings
        rings={rings} score={p.score} size={ringSize} dayKey={m.key}
        ariaLabel={t('fitnessHub.ringsAria', { steps: stepsText, water: waterText, calories: calText, workout: workoutText })}
      />
      <ul className="ft-legend">
        {row({ id: 'steps', icon: <FootprintsIcon />, label: t('fitnessHub.ringSteps'), big: formatInt(p.steps.value, locale), small: t('fitnessHub.ofTarget', { target: formatInt(m.stepGoal, locale) }), sheet: 'steps' })}
        {row({ id: 'water', icon: <DropletIcon />, label: t('fitnessHub.ringWater'), big: formatVolume(p.water.value, locale), small: m.waterTarget ? t('fitnessHub.ofTarget', { target: formatVolume(m.waterTarget, locale) }) : undefined, sheet: 'water', setTarget: !m.waterTarget })}
        <li>
          <button type="button" className="ft-legend__row" data-testid="hero-calories" onClick={() => onOpen(m.kcalTarget ? 'diet' : 'targets')}>
            <span className="ft-legend__icon" aria-hidden="true"><FireOutlined /></span>
            <span className="ft-legend__text">
              <span className="ft-legend__label">{t('fitnessHub.ringCalories')}</span>
              <span className="ft-legend__big">{formatInt(p.calories.value, locale)}</span>
            </span>
            {m.kcalTarget
              ? <span className="ft-legend__small">{t('fitnessHub.ofKcal', { target: formatInt(m.kcalTarget, locale) })}</span>
              : <span className="ft-legend__link">{t('fitnessHub.setTarget')}</span>}
            {p.calories.over && <Chip size="sm" tone="warn">{t('fitnessHub.overBy', { kcal: formatInt(p.calories.overBy, locale) })}</Chip>}
          </button>
        </li>
        <li>
          <button type="button" className="ft-legend__row" data-testid="hero-workout" onClick={() => onOpen('workout')}>
            <span className="ft-legend__icon" aria-hidden="true"><DumbbellIcon /></span>
            <span className="ft-legend__text">
              <span className="ft-legend__label">{t('fitnessHub.ringWorkout')}</span>
              <span className="ft-legend__big ft-legend__big--name">{workoutName || t('fitnessHub.ringWorkout')}</span>
            </span>
            {workoutChip}
          </button>
        </li>
        <li>
          <button type="button" className="ft-legend__row" data-testid="hero-weight" onClick={() => onOpen('weight')}>
            <span className="ft-legend__icon" aria-hidden="true"><WeightScaleIcon /></span>
            <span className="ft-legend__text">
              <span className="ft-legend__label">{t('fitnessHub.quickWeight')}</span>
              <span className="ft-legend__big">{m.weight.currentKg !== null ? `${kgFmt.format(m.weight.currentKg)} kg` : '—'}</span>
            </span>
            {m.weight.currentKg === null
              ? <span className="ft-legend__link">{t('dietPlan.logWeight')}</span>
              : m.weight.targetKg !== null && <span className="ft-legend__small">{t('dietPlan.weightTarget', { kg: kgFmt.format(m.weight.targetKg) })}</span>}
          </button>
        </li>
      </ul>
    </section>
  );
}
