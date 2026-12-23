import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, message as antMessage } from 'antd';
import Icon, { CalendarOutlined, CheckOutlined, HeartOutlined, PlusOutlined, RightOutlined, AimOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useAppData } from '../../context/AppContext';
import { useNow } from '../../hooks/useNow';
import { EmptyState, ErrorState, GlassHeader, Skeleton } from '../ui';
import { useFitnessModel } from './useFitnessModel';
import { DumbbellIcon, WalkingInCircleIcon, DropletIcon } from './FitnessIcons';
import RemindersSheet from './RemindersSheet';
import PlansSheet from './plan/PlansSheet';
import GoalSheet, { useSaveGoal } from './simple/GoalSheet';
import GoalDetailsSheet from './simple/GoalDetailsSheet';
import PlanSheet, { toggleWorkout } from './simple/PlanSheet';
import WalkSheet from './simple/WalkSheet';
import TodayWeightSheet from './simple/TodayWeightSheet';
import { formatInt, formatKg, formatVolumeL } from './simple/format';
import { goalFraction, workoutKcal } from '../../utils/fitnessGoal';
import { dayNutrition, shownTargets } from '../../utils/diet/nutrition';
import { nutrientLine } from './simple/nutrientLine';
import { addDays, dayKey, isWorkoutDone, parseDayKey, plannedForDate, stepsForDay, weekKeys } from '../../utils/fitnessHub';
import './fitness.css';
import './simple/simple.css';

type Sheet = 'setup' | 'goal' | 'plan' | 'plans' | 'steps' | 'weight' | 'reminders';
/** Old links (dashboard, quick add, redirects, reminders) keep working. */
const ALIASES: Record<string, Sheet> = { setup: 'setup', goal: 'goal', targets: 'setup', plan: 'plan', plans: 'plans', diet: 'plans', workout: 'plans', steps: 'steps', weight: 'weight', reminders: 'reminders' };

const GlassOfWater = () => (
  <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 3h14l-1.8 17a1 1 0 0 1-1 .9H7.8a1 1 0 0 1-1-.9L5 3z" />
    <path d="M6.2 11c2-1.4 3.8 1.2 5.8 0s3.8-1.4 5.8 0" />
  </svg>
);
const Scale = () => (
  <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <path d="M7.5 10a6 6 0 0 1 9 0M12 11.5l2-3" />
  </svg>
);
const Plate = () => (
  <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="M6 3v7M4 3v4a2 2 0 0 0 4 0V3M6 10v11M18 3c-2 1-3 3.5-3 7h3v11" />
  </svg>
);
const bar = (fraction: number) => <span className="fs-bar" aria-hidden="true"><i style={{ width: `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%` }} /></span>;

export default function FitnessPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const { data, loading, error, fetchData } = useAppData();
  const now = useNow();
  const m = useFitnessModel(now);
  const saveGoal = useSaveGoal();
  const [toast, toastHolder] = antMessage.useMessage();

  if (!data) {
    if (loading) return <div className="ft" aria-busy="true" data-testid="fitness-loading"><Skeleton /></div>;
    if (error) return <div className="ft"><ErrorState message={t('fitnessHub.loadError')} onRetry={() => { void fetchData(); }} /></div>;
    return <div className="ft" data-testid="fitness-no-data"><EmptyState icon={<HeartOutlined />} title={t('fitnessPage.noData')} /></div>;
  }

  const locale = data.settings?.locale || i18n.language;
  const goal = m.prefs.goal;
  const sheet: Sheet | null = ALIASES[params.get('sheet') || ''] ?? null;
  const openSheet = (s: Sheet, day?: string) => {
    const next = new URLSearchParams(params);
    next.set('sheet', s);
    if (day) next.set('day', day); else next.delete('day');
    setParams(next, { state: { ppSheet: true }, replace: !!sheet });
  };
  const closeSheet = () => {
    if ((location.state as { ppSheet?: boolean } | null)?.ppSheet) { navigate(-1); return; }
    const next = new URLSearchParams(params);
    next.delete('sheet');
    next.delete('day');
    setParams(next, { replace: true });
  };

  const started = !!goal && goal.startDate <= m.key;
  const latest = [...m.entries].filter((e) => e.weight).sort((a, b) => b.date.localeCompare(a.date))[0];
  const nowKg = latest?.weight ?? goal?.currentKg ?? 0;
  const weighedToday = !!latest && dayKey(new Date(latest.date)) === m.key;
  const water = m.dayLog?.waterMl || 0;
  const meals = m.meals;
  const eaten = m.dayLog?.mealsDone || [];
  const food = dayNutrition(m.fitnessPlan?.diet, m.key, eaten);
  const target = shownTargets(m.fitnessPlan?.diet?.targets, m.key);
  const toEat = target?.kcal ?? food.planned.kcal;
  const eatenKcal = food.eaten.kcal + (m.dayLog?.extraKcal || 0);
  const burn = formatInt(workoutKcal(nowKg) * m.planned.length, locale);
  const dayParam = params.get('day') || '';
  const planDate = /^\d{4}-\d{2}-\d{2}$/.test(dayParam) ? dayParam : m.key;
  const tomorrow = dayKey(addDays(parseDayKey(m.key), 1));
  const longDate = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(now);

  const addGlass = () => {
    void m.setDay(m.key, (prev) => ({ waterMl: (prev.waterMl || 0) + m.glassMl }));
    void toast.success(t('fitnessHub.waterAdded', { ml: m.glassMl }));
  };

  const row = (id: string, icon: React.ReactNode, text: React.ReactNode, action: React.ReactNode) => (
    <li className="fs-row" data-testid={`row-${id}`}>
      <span className="fs-row__icon" aria-hidden="true">{icon}</span>
      <span className="fs-row__text">{text}</span>
      {action}
    </li>
  );
  const action = (id: string, label: string, icon: React.ReactNode, onClick: () => void, on = false) => (
    <Button shape="circle" className="fs-action" type={on ? 'primary' : 'default'} icon={icon} aria-label={label} title={label} data-testid={id} onClick={onClick} />
  );
  const planLink = (id: string, done: boolean, text: string) => (
    <button key={id} type="button" className="fs-link" data-testid={`plan-row-${id}`} onClick={() => openSheet('plan')}>
      <span>{done ? <CheckOutlined aria-label={t('fitGoal.done')} /> : '○'} {text}</span>
      <RightOutlined aria-hidden="true" />
    </button>
  );

  return (
    <div className="ft fs-page" data-testid="fitness-page">
      {toastHolder}
      <GlassHeader
        testId="fitness-header" className="ft-header" title={t('fitnessHub.title')}
        pill={<span className="ft-pill"><span className="ft-pill__date"><CalendarOutlined aria-hidden="true" /><span>{longDate}</span></span></span>}
      />

      {!goal && (
        <section className="ft-card fs-card fs-empty" data-testid="fitness-empty">
          <AimOutlined className="fs-empty__icon" aria-hidden="true" />
          <h2 className="ft-card__title">{t('fitGoal.noGoal')}</h2>
          <p className="ft-muted">{t('fitGoal.noGoalDesc')}</p>
          <Button type="primary" size="large" icon={<PlusOutlined />} onClick={() => openSheet('setup')} data-testid="goal-add">{t('fitGoal.addGoal')}</Button>
        </section>
      )}

      {goal && (
        <button type="button" className="ft-card fs-card fs-goal" data-testid="goal-card" onClick={() => openSheet('goal')}>
          <span className="fs-between">
            <b>{t(`fitGoal.title_${goal.kind}`, { kg: formatKg(Math.abs(goal.currentKg - goal.targetKg), locale) })}</b>
            <RightOutlined aria-hidden="true" />
          </span>
          <span className="ft-muted">{t('fitGoal.nowGoal', { now: formatKg(nowKg, locale), goal: formatKg(goal.targetKg, locale) })}</span>
          {goal.kind !== 'fit' && bar(goalFraction(goal, nowKg))}
        </button>
      )}

      {goal && !started && (
        <section className="ft-card fs-card fs-empty" data-testid="fitness-waiting">
          <p>{t('fitGoal.startsOn', { date: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(parseDayKey(goal.startDate)) })}</p>
          <Button onClick={() => { saveGoal({ ...goal, startDate: m.key }, false); }} data-testid="goal-start-today">{t('fitGoal.startNow')}</Button>
          <Button type="link" onClick={() => openSheet('plan', goal.startDate)} data-testid="plan-preview">{t('fitGoal.seePlan')}</Button>
        </section>
      )}

      {goal && started && (
        <>
          <section className="ft-card fs-card" data-testid="today-progress">
            <h2 className="ft-card__title">{t('fitGoal.progress')}</h2>
            <ul className="fs-rows">
              {row('steps', <WalkingInCircleIcon />,
                <>{t('fitGoal.stepsOf', { value: formatInt(m.steps.steps, locale), target: formatInt(m.stepGoal, locale) })}{bar(m.steps.steps / m.stepGoal)}</>,
                action('progress-walk', t('fitGoal.walk'), <WalkingInCircleIcon />, () => openSheet('steps')))}
              {row('water', <DropletIcon />,
                <>{formatVolumeL(water, locale)} / {formatVolumeL(m.waterTarget ?? 0, locale)}{bar(water / (m.waterTarget || 1))}</>,
                action('progress-water', t('fitGoal.glass'), <Icon component={GlassOfWater} />, addGlass))}
              {row('food', <Icon component={Plate} />,
                <>
                  {t('fitGoal.eatToday', { kcal: formatInt(Math.round(toEat), locale) })} · {t('fitGoal.eatenSoFar', { kcal: formatInt(Math.round(eatenKcal), locale) })}
                  {bar(eatenKcal / (toEat || 1))}
                  <span className="ft-muted fs-sub">{nutrientLine(t, food.eaten, target)}</span>
                </>,
                action('progress-food', t('fitGoal.plan'), <RightOutlined />, () => openSheet('plan')))}
              {row('gym', <DumbbellIcon />,
                m.planned.length
                  ? <>{m.planned.map((w) => w.name).join(', ')}<span className="ft-muted fs-sub">{t(m.workoutDone ? 'fitGoal.burned' : 'fitGoal.burns', { kcal: burn })}</span></>
                  : t('fitGoal.restDay'),
                m.planned.length ? action('progress-gym', t('fitGoal.markWorkout'), <CheckOutlined />, () => m.planned.forEach((w) => toggleWorkout(m, w.dayId)), m.workoutDone) : null)}
              {row('weight', <Icon component={Scale} />,
                <>{t('fitGoal.weightToday')}{weighedToday ? `: ${formatKg(nowKg, locale)} kg` : ''}</>,
                action('progress-weight', t('fitGoal.enter'), <Icon component={Scale} />, () => openSheet('weight')))}
            </ul>
          </section>

          <section className="ft-card fs-card" data-testid="today-plan">
            <h2 className="ft-card__title">{t('fitGoal.plan')}</h2>
            {meals.map((x) => planLink(x.id, eaten.includes(x.id), x.name))}
            {m.planned.map((w) => planLink(w.dayId, isWorkoutDone(m.dayLog, w), w.name))}
            <Button type="link" onClick={() => openSheet('plan', tomorrow)} data-testid="plan-tomorrow">{t('fitGoal.seeTomorrow')}</Button>
          </section>

          <section className="ft-card fs-card" data-testid="week-card">
            <h2 className="ft-card__title">{t('fitGoal.week')}</h2>
            <div className="fs-week">
              {weekKeys(now).map((key) => {
                const planned = plannedForDate(m.plans, parseDayKey(key));
                const log = m.log?.[key];
                const done = key >= goal.startDate && key <= m.key
                  && ((planned.length > 0 && planned.every((w) => isWorkoutDone(log, w))) || stepsForDay(log, m.sessions, key).steps >= m.stepGoal);
                return (
                  <button key={key} type="button" className={`${done ? 'done' : ''}${key === m.key ? ' today' : ''}`} data-testid={`week-${key}`}
                    aria-label={new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric' }).format(parseDayKey(key))} onClick={() => openSheet('plan', key)}>
                    {new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(parseDayKey(key))}
                  </button>
                );
              })}
            </div>
          </section>
          <p className="ft-note">{t('fitGoal.estimate')}</p>
        </>
      )}

      {sheet === 'setup' && <GoalSheet goal={goal} locale={locale} onClose={closeSheet} />}
      {sheet === 'goal' && goal && <GoalDetailsSheet m={m} goal={goal} nowKg={nowKg} locale={locale} onClose={closeSheet} onChange={() => openSheet('setup')} onReminders={() => openSheet('reminders')} />}
      {sheet === 'plan' && goal && <PlanSheet m={m} locale={locale} weightKg={nowKg} date={planDate} onDate={(d) => openSheet('plan', d)} onClose={closeSheet} onEdit={() => openSheet('plans')} />}
      {sheet === 'plans' && (
        <PlansSheet m={m} now={now} locale={locale} initialTab={params.get('sheet') === 'workout' || params.get('tab') === 'workout' ? 'workout' : 'diet'} onClose={closeSheet} onOpenTargets={() => openSheet('setup')} />
      )}
      {sheet === 'steps' && <WalkSheet m={m} locale={locale} onClose={closeSheet} />}
      {sheet === 'weight' && <TodayWeightSheet m={m} locale={locale} onClose={closeSheet} />}
      {sheet === 'reminders' && <RemindersSheet m={m} now={now} locale={locale} onClose={closeSheet} />}
    </div>
  );
}
