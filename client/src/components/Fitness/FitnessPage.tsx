import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { App, Button } from 'antd';
import { AimOutlined, BellOutlined, CalendarOutlined, FireOutlined, HeartOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useAppData } from '../../context/AppContext';
import { useNow } from '../../hooks/useNow';
import { useResponsive } from '../../hooks/useResponsive';
import { Chip, EmptyState, ErrorState, GlassHeader, Skeleton } from '../ui';
import ReminderService from '../../services/ReminderService';
import { useFitnessModel } from './useFitnessModel';
import TodayHero, { HeroSkeleton, type SheetName } from './TodayHero';
import QuickBar from './QuickBar';
import CoachStrip from './CoachStrip';
import OnboardingCard from './OnboardingCard';
import PlanTimeline from './PlanTimeline';
import WeightCard from './WeightCard';
import WeekCard from './WeekCard';
import StepsSheet from './StepsSheet';
import WaterSheet from './WaterSheet';
import WeightSheet from './WeightSheet';
import DietSheet from './DietSheet';
import WorkoutSheet from './WorkoutSheet';
import TargetsSheet from './TargetsSheet';
import RemindersSheet from './RemindersSheet';
import { nextBestAction, type CoachCta } from '../../utils/fitnessHub';
import { DEFAULT_REMINDERS } from '../../constants/fitness';
import AreaGoals from '../Goals/AreaGoals';
import './fitness.css';

const SHEETS: SheetName[] = ['steps', 'water', 'weight', 'diet', 'workout', 'targets', 'reminders'];
const celebrated = new Set<string>();

function FitnessSkeleton() {
  const { t } = useTranslation();
  return (
    <div className="ft" aria-busy="true" data-testid="fitness-loading">
      <div role="status" aria-label={t('ui.loading')} className="ft-skel">
        <Skeleton />
        <div className="ft-card ft-hero"><HeroSkeleton /></div>
        <div className="pp-skeleton__card" style={{ height: 72 }} />
        <div className="pp-skeleton__card" style={{ height: 180 }} />
      </div>
    </div>
  );
}

export default function FitnessPage() {
  const { t, i18n } = useTranslation();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const { data, loading, error, fetchData } = useAppData();
  const { isMobile, isTablet } = useResponsive();
  const now = useNow();
  const m = useFitnessModel(now);
  const [needsPermission, setNeedsPermission] = useState(false);

  const master = !!m.prefs.reminders?.master;
  useEffect(() => {
    let alive = true;
    if (!master) { setNeedsPermission(false); return undefined; }
    ReminderService.checkPermission().then((p) => { if (alive) setNeedsPermission(p === 'prompt' || p === 'denied'); });
    return () => { alive = false; };
  }, [master]);

  const raw = params.get('sheet');
  const sheet = (SHEETS as string[]).includes(raw || '') ? (raw as SheetName) : null;
  const rawDate = params.get('date');
  const dateKey = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) && rawDate <= m.key ? rawDate : m.key;

  const openSheet = (s: SheetName, date?: string) => {
    const next = new URLSearchParams(params);
    next.set('sheet', s);
    if (date) next.set('date', date); else next.delete('date');
    setParams(next, { state: { ppSheet: true } });
  };
  const closeSheet = () => {
    if ((location.state as { ppSheet?: boolean } | null)?.ppSheet) { navigate(-1); return; }
    const next = new URLSearchParams(params);
    next.delete('sheet');
    next.delete('date');
    setParams(next, { replace: true });
  };

  const addGlass = () => {
    const amount = m.glassMl;
    void m.setDay(m.key, (prev) => ({ waterMl: (prev.waterMl || 0) + amount }));
    message.open({
      key: 'ft-water', duration: 5, type: 'success',
      content: (
        <span>
          {t('fitnessHub.waterAdded', { ml: amount })}{' '}
          <Button type="link" size="small" data-testid="water-toast-undo" onClick={() => { void m.setDay(m.key, (prev) => ({ waterMl: Math.max(0, (prev.waterMl || 0) - amount) })); message.destroy('ft-water'); }}>
            {t('fitnessHub.undo')}
          </Button>
        </span>
      ),
    });
  };

  // One success message per ring per day when a target is first reached while the page is open.
  const p = m.progress;
  const reached = { steps: (p.steps.fraction ?? 0) >= 1, water: (p.water.fraction ?? 0) >= 1, workout: p.workout.done };
  const prev = useRef<typeof reached | null>(null);
  useEffect(() => {
    if (prev.current) {
      (Object.keys(reached) as (keyof typeof reached)[]).forEach((k) => {
        const id = `${m.key}:${k}`;
        if (reached[k] && !prev.current?.[k] && !celebrated.has(id)) {
          celebrated.add(id);
          message.success(t('fitnessHub.goalReached', { name: t(`fitnessHub.ring${k[0].toUpperCase()}${k.slice(1)}`) }));
        }
      });
    }
    prev.current = reached;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `reached` is derived from the three booleans below
  }, [reached.steps, reached.water, reached.workout, m.key]);

  if (!data) {
    if (loading) return <FitnessSkeleton />;
    if (error) return <div className="ft"><ErrorState message={t('fitnessHub.loadError')} onRetry={() => { void fetchData(); }} /></div>;
    return <div className="ft" data-testid="fitness-no-data"><EmptyState icon={<HeartOutlined />} title={t('fitnessPage.noData')} /></div>;
  }

  const locale = data.settings?.locale || i18n.language;
  const ringSize = isMobile ? 148 : isTablet ? 176 : 200;
  const dateLabel = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  const prof = m.profile;
  const hasProfile = !!(prof.sex && prof.age && prof.heightCm);
  const onboarding = !m.hasTargets && !m.prefs.profile && m.entries.length === 0;
  const wTimes = m.prefs.reminders?.water;
  const enabledFractions = [p.steps.fraction, p.water.fraction, p.calories.fraction !== null && (m.meals.length > 0 || p.calories.value > 0) ? Math.min(p.calories.fraction, p.calories.over ? 0 : 1) : null, p.workout.fraction];
  const enabled = enabledFractions.filter((f): f is number => f !== null);
  const action = nextBestAction({
    now, hasTargets: m.hasTargets, hasProfile,
    workout: { planned: m.planned.length > 0, done: m.workoutDone, name: m.planned.map((w) => w.name).join(', '), time: m.prefs.reminders?.workout?.time ?? DEFAULT_REMINDERS.workout.time },
    waterFraction: p.water.fraction,
    steps: { fraction: p.steps.fraction, remaining: Math.max(0, m.stepGoal - p.steps.value) },
    meals: m.meals.map((x) => ({ id: x.id, name: x.name, time: x.time, done: (m.dayLog?.mealsDone || []).includes(x.id) })),
    allMet: enabled.length > 0 && enabled.every((f) => f >= 1),
    window: wTimes?.start && wTimes.end ? { start: wTimes.start, end: wTimes.end } : undefined,
  });

  const onCta = (cta: CoachCta) => {
    if (cta === 'targets') openSheet('targets');
    else if (cta === 'workout') openSheet('workout');
    else if (cta === 'drink') addGlass();
    else if (cta === 'walk') openSheet('steps');
    else openSheet('diet');
  };

  const pill = (
    <span className="ft-pill">
      <span className="ft-pill__date"><CalendarOutlined aria-hidden="true" /><span>{dateLabel}</span></span>
      {m.streak > 0 && (
        <span data-testid="fitness-streak"><Chip tone="accent" icon={<FireOutlined />}>{t('fitnessHub.streak', { count: m.streak })}</Chip></span>
      )}
    </span>
  );

  const actions = (
    <>
      <button type="button" className="ft-hdrbtn pp-expbtn" aria-label={t('fitnessHub.reminders')} title={t('fitnessHub.reminders')} data-testid="fitness-reminders-open" onClick={() => openSheet('reminders')}>
        <BellOutlined />
        <span className="pp-expbtn__label">{t('fitnessHub.reminders')}</span>
        {needsPermission && <span className="ft-hdrbtn__dot" aria-hidden="true" />}
        {needsPermission && <span className="pp-sr">{t('fitnessHub.remNeedsPermission')}</span>}
      </button>
      <button type="button" className="ft-hdrbtn pp-expbtn" aria-label={t('fitnessHub.targets')} title={t('fitnessHub.targets')} data-testid="fitness-targets-open" onClick={() => openSheet('targets')}>
        <AimOutlined />
        <span className="pp-expbtn__label">{t('fitnessHub.targets')}</span>
      </button>
    </>
  );

  return (
    <div className="ft" data-testid="fitness-page">
      <GlassHeader testId="fitness-header" className="ft-header" title={t('fitnessHub.title')} pill={pill} actions={actions} />
      <div className="ft-quickwrap">
        <QuickBar onWater={addGlass} onWaterSheet={() => openSheet('water')} onWalk={() => openSheet('steps')} onWeight={() => openSheet('weight')} onMeal={() => openSheet('diet')} />
      </div>
      <TodayHero m={m} locale={locale} ringSize={ringSize} onOpen={openSheet} />
      {onboarding
        ? <OnboardingCard done={{ profile: hasProfile, targets: m.hasTargets, reminders: master }} onOpen={openSheet} />
        : <CoachStrip action={action} locale={locale} onCta={onCta} />}
      <PlanTimeline m={m} locale={locale} onOpen={openSheet} />
      <WeightCard m={m} now={now} locale={locale} onOpen={openSheet} />
      <WeekCard m={m} locale={locale} onOpenDate={(k) => openSheet('steps', k)} />
      <section className="ft-goals" data-testid="fitness-goals">
        <h2 className="ft-goals__title">{t('goals.fitnessTitle')}</h2>
        <AreaGoals area="fitness" locale={locale} />
      </section>
      <p className="ft-note" data-testid="fitness-estimate-note">{t('fitnessHub.estimateNote')}</p>

      {sheet === 'steps' && <StepsSheet m={m} dateKey={dateKey} locale={locale} onClose={closeSheet} />}
      {sheet === 'water' && <WaterSheet m={m} locale={locale} onClose={closeSheet} onOpenSheet={openSheet} />}
      {sheet === 'weight' && <WeightSheet m={m} locale={locale} onClose={closeSheet} />}
      {sheet === 'diet' && <DietSheet m={m} now={now} locale={locale} onClose={closeSheet} onOpenSheet={openSheet} />}
      {sheet === 'workout' && <WorkoutSheet m={m} now={now} locale={locale} onClose={closeSheet} />}
      {sheet === 'targets' && <TargetsSheet m={m} now={now} locale={locale} onClose={closeSheet} />}
      {sheet === 'reminders' && <RemindersSheet m={m} now={now} locale={locale} onClose={closeSheet} />}
    </div>
  );
}
