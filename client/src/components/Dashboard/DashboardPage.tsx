import type { ReactNode } from 'react';
import { isModuleOn } from '../../utils/modules';
import {
  AimOutlined, CalendarOutlined, CheckCircleOutlined, ClockCircleOutlined, ExclamationCircleOutlined, FileTextOutlined,
  BankOutlined, UnorderedListOutlined, WalletOutlined, WarningOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAppData } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';
import { formatMoney } from '../../utils/currency';
import { useMask } from '../../context/PrivacyContext';
import { formatInt } from '../../utils/format';
import { monthKeyOf, monthPlanSpent } from '../../utils/expensesView';
import { DAILY_STEP_GOAL } from '../../constants/fitness';
import {
  buildAttention, goalsNeedingAttention, nextEmi, overdueTodos, stepsProgress, todaySteps, todosInAction, pickGoalsForTile,
} from '../../utils/dashboardOverview';
import { fillFraction } from '../../utils/visuals';
import { activeTodos } from '../../utils/todoView';
import { calendarContent, nextDaysItems } from '../../utils/calendar';
import { dayKey, stepGoalForDay } from '../../utils/fitnessHub';
import { Amount, Chip, CountUp, EmptyState, ErrorState, type Tone } from '../ui';
import { WalkingInCircleIcon } from '../Fitness/FitnessIcons';
import type { AppData } from '../../types';
import OverviewTile from './OverviewTile';
import AttentionTile from './AttentionTile';
import QuickAddButton from './QuickAddButton';
import MiniRing from './MiniRing';
import Vessel from '../visuals/Vessel';
import PlanSpentPouch from '../visuals/PlanSpentPouch';

import './dashboard.css';

export default function DashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data, loading, error, fetchData } = useAppData();

  if (!data) {
    if (loading) {
      return (
        <div className="pp-ov" aria-busy="true" data-testid="dashboard-loading">
          <div className="pp-skeleton__card pp-ov-skel-head" />
          <div className="pp-ov-grid pp-ov-grid--skel" role="status" aria-busy="true" aria-label={t('ui.loading')} data-testid="skeleton">
            {(['month', 'steps', 'todo', 'goals'] as const).map((k) => <div key={k} className="pp-skeleton__card" data-tile={k} data-testid="skeleton-card" />)}
          </div>
        </div>
      );
    }
    if (error) return <div className="pp-ov"><ErrorState message={t('dashboardUi.loadError')} onRetry={() => { void fetchData(); }} /></div>;
    return (
      <div className="pp-ov">
        <EmptyState icon={<FileTextOutlined />} title={t('dashboardUi.noDataTitle')} description={t('dashboardUi.noDataDesc')}
          actionLabel={t('dashboardUi.noDataAction')} onAction={() => navigate('/profile')} />
      </div>
    );
  }
  return <DashboardContent data={data} />;
}

function DashboardContent({ data }: { data: AppData }) {
  const theme = useTheme();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();

  const today = new Date();
  const settings = data.settings;
  const locale = settings?.locale || i18n.language;
  const { mask } = useMask();
  const raw = (amount: number) => formatMoney(amount);
  const fc = (amount: number) => mask(raw(amount));

  // This month: planned vs spent, from the same rows the Expenses page lists. Actual months are "MMMM YYYY".
  const month = monthPlanSpent(data.expenses || [], data.actualExpenses || [], monthKeyOf(today));

  const todos = activeTodos(data.todos || []);
  const overdueList = overdueTodos(todos, today);
  const inAction = todosInAction(todos, today);

  const goals = data.savingsGoals || [];
  const attentionGoals = goalsNeedingAttention(goals, today);

  const emi = isModuleOn(data, 'loans') ? nextEmi(data.emiSchedule || [], today, data.homeLoan?.loanStartDate) : null;
  const stepGoal = stepGoalForDay(data.settings?.fitness?.targets, dayKey(today), DAILY_STEP_GOAL);
  const steps = todaySteps(data.walkSessions || [], today, data.fitnessLog);
  const progress = stepsProgress(steps, stepGoal);

  const name = settings?.nickname || settings?.userName || '';
  const hour = today.getHours();
  const greetKey = hour < 12 ? 'greetMorning' : hour < 18 ? 'greetAfternoon' : 'greetEvening';
  const dateLine = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(today);

  const openName = (label: string) => t('dashboardUi.openScreen', { name: label });
  const aria = (label: string, parts: string[], suffix: string, promoted = false) =>
    `${promoted ? `${t('dashboardUi.needsAttention')}: ` : ''}${label}: ${parts.filter(Boolean).join(', ')}. ${suffix}`;

  // ---- Attention rows
  const attention = buildAttention({ emi, overdueCount: overdueList.length });
  const attnView = (id: (typeof attention)[number]['id'], p: Record<string, string | number>) => {
    if (id === 'emiOverdue') return { icon: <ExclamationCircleOutlined />, title: t('dashboardUi.attnEmiOverdue', { days: Number(p.days) }), sub: undefined };
    if (id === 'todoOverdue') {
      const first = overdueList[0]?.name ?? '';
      const extra = overdueList.length - 1;
      return { icon: <ClockCircleOutlined />, title: t('dashboardUi.attnTodoOverdue', { count: Number(p.count) }), sub: extra > 0 ? `${first} ${t('dashboardUi.chipMore', { count: extra })}` : first };
    }
    return { icon: <BankOutlined />, title: p.days === 0 ? t('dashboardUi.attnEmiToday') : t('dashboardUi.attnEmiSoon', { days: Number(p.days) }), sub: undefined };
  };

  // ---- Steps
  const stepsText = formatInt(steps, locale);
  const goalText = t('dashboardUi.stepsOfGoal', { goal: formatInt(stepGoal, locale) });
  const stepsTone: Tone = progress.reached ? 'ok' : 'accent';
  const stepsPercent = Math.round(progress.fraction * 100);
  const stepsSub = steps > 0
    ? (<><span>{goalText}</span>{progress.reached && <Chip tone="ok" size="sm" icon={<CheckCircleOutlined />}>{t('dashboardUi.goalReached')}</Chip>}</>)
    : <span>{t('dashboardUi.noStepsYet')}</span>;
  const stepsAria = aria(t('dashboardUi.tileSteps'), [stepsText, steps > 0 ? goalText : t('dashboardUi.noStepsYet'), progress.reached ? t('dashboardUi.goalReached') : ''], openName(t('nav.steps')));

  // ---- To-do (list of up to 3, calm empty state)
  const timeFmt = new Intl.DateTimeFormat(locale, { timeStyle: 'short' });
  const timeOf = (hhmm?: string) => {
    const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || '');
    return m ? timeFmt.format(new Date(2000, 0, 1, Number(m[1]), Number(m[2]))) : '';
  };
  const todoHead = inAction.length > 0 ? t('dashboardUi.todoInAction', { count: inAction.length }) : t('dashboardUi.todoNoneInAction');
  const todoShown = inAction.slice(0, 3);
  const todoList = inAction.length > 0 ? (
    <span className="pp-ov-todolist">
      {todoShown.map((x) => (
        <span key={x.id} className="pp-ov-todoitem" data-priority={x.priority}>
          <i aria-hidden="true" />
          <span className="pp-ov-ellipsis">{x.name}</span>
          {x.isAppointment && x.appointmentTime && <small>{timeOf(x.appointmentTime)}</small>}
        </span>
      ))}
      {inAction.length > todoShown.length && <span className="pp-ov-todomore">{t('dashboardUi.todoMore', { count: inAction.length - todoShown.length })}</span>}
    </span>
  ) : undefined;

  // ---- Next 7 days (calendar)
  const weekItems = nextDaysItems(calendarContent(data.events, data.todos), dayKey(today));
  const weekShown = weekItems.slice(0, 3);
  const weekHead = weekItems.length > 0 ? t('calendar.monthDots', { count: weekItems.length }) : t('calendar.next7Empty');
  const weekWhen = (away: number, hhmm?: string) => (hhmm ? timeOf(hhmm) : away === 0 ? t('calendar.today') : away === 1 ? t('calendar.tomorrow') : t('calendar.inDays', { count: away }));
  const weekList = weekItems.length > 0 ? (
    <span className="pp-ov-todolist">
      {weekShown.map((x) => (
        <span key={`${x.event.id}-${x.date}`} className="pp-ov-todoitem">
          <i aria-hidden="true" />
          <span className="pp-ov-ellipsis">{x.event.title}</span>
          <small>{weekWhen(x.daysAway, x.daysAway === 0 ? x.time : undefined)}</small>
        </span>
      ))}
      {weekItems.length > weekShown.length && <span className="pp-ov-todomore">{t('calendar.next7More', { count: weekItems.length - weekShown.length })}</span>}
    </span>
  ) : undefined;

  // ---- This month (hero): planned, spent, left
  const monthStatus = month.status;
  const monthHead = monthStatus === 'none' ? t('dashboardUi.monthNone') : monthStatus === 'over' ? t('dashboardUi.monthOver') : month.hasActuals ? t('dashboardUi.monthWithin') : t('dashboardUi.monthNothingSpent');
  const bagLabel = t(monthStatus === 'none' ? 'dashboardUi.monthBagNone' : monthStatus === 'over' ? 'dashboardUi.monthBagOver' : 'dashboardUi.monthBagUnder');
  const pctText = (n: number) => `${n}%`;
  const leftLabel = month.left < 0 ? t('dashboardUi.monthOverBy') : t('dashboardUi.monthLeft');
  const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(today);
  const monthBody = (
    <span className="pp-ov-month" data-testid="month-figures" data-status={monthStatus}>
      <span className="pp-ov-month__period">{monthLabel}</span>
      <span className="pp-ov-month__basis">
        {monthStatus !== 'none' && <Chip size="sm" tone={month.hasActuals ? 'ok' : 'neutral'}>{month.hasActuals ? t('expensesPage.heroBasisActual') : t('expensesPage.heroBasisPlan')}</Chip>}
      </span>
      <span className="pp-ov-month__row">
        <span className="pp-ov-monthbag" data-state={monthStatus} data-testid="month-bag">
          <PlanSpentPouch planned={month.planned} spent={month.spent} label={bagLabel} size={72} />
        </span>
        {monthStatus === 'none' ? (
          <span className="pp-ov-month__line"><strong>{monthHead}</strong><small>{t('dashboardUi.monthNoneHint')}</small></span>
        ) : (
          <span className="pp-ov-month__figs">
            <span className={`pp-ov-month__fig pp-ov-month__fig--${monthStatus === 'over' ? 'over' : 'left'}`} data-testid="month-left">
              <small>{leftLabel}</small>
              <strong><Amount>{raw(Math.abs(month.left))}</Amount></strong>
            </span>
            <span className="pp-ov-month__fig pp-ov-month__fig--planned" data-testid="month-planned-fig">
              <small><i className="pp-ov-month__dot pp-ov-month__dot--planned" aria-hidden="true" />{t('dashboardUi.monthPlanned')}</small>
              <strong><Amount>{raw(month.planned)}</Amount></strong>
            </span>
            <span className="pp-ov-month__fig pp-ov-month__fig--spent" data-testid="month-spent-fig">
              <small><i className="pp-ov-month__dot pp-ov-month__dot--spent" aria-hidden="true" />{t('dashboardUi.monthSpent')}</small>
              <strong><Amount>{raw(month.spent)}</Amount></strong>
            </span>
          </span>
        )}
      </span>
    </span>
  );
  const monthTone: Tone = monthStatus === 'over' ? 'bad' : monthStatus === 'under' ? 'ok' : 'neutral';
  const monthAriaParts = monthStatus === 'none' ? [monthHead] : [monthHead, `${t('dashboardUi.monthPlanned')} ${fc(month.planned)}`, `${t('dashboardUi.monthSpent')} ${fc(month.spent)}`, `${leftLabel} ${fc(Math.abs(month.left))}`];

  // ---- Goals (wide, vessel row)
  const goalsAttn = attentionGoals.length > 0;
  const openGoals = goals.filter((g) => !g.isAchieved);
  const tileGoals = pickGoalsForTile(goals, attentionGoals, 4);
  const attentionIds = new Set(attentionGoals.map((g) => g.id));
  let goalsHead: string;
  let goalsSub: ReactNode;
  let goalsEmpty: ReactNode;
  let goalsExtra: ReactNode;
  if (goals.length === 0) {
    goalsHead = t('dashboardUi.goalsEmpty');
    goalsEmpty = (
      <span className="pp-ov-empty">
        <span className="pp-ov-empty__disc pp-ov-empty__disc--muted" aria-hidden="true"><AimOutlined /></span>
        <span className="pp-ov-empty__text"><strong>{goalsHead}</strong><span>{t('dashboardUi.goalsEmptyHint')}</span></span>
      </span>
    );
  } else if (openGoals.length === 0) {
    goalsHead = t('dashboardUi.goalsAllDone');
    goalsEmpty = (
      <span className="pp-ov-empty">
        <span className="pp-ov-empty__disc" aria-hidden="true"><CheckCircleOutlined /></span>
        <span className="pp-ov-empty__text"><strong>{goalsHead}</strong></span>
      </span>
    );
  } else {
    goalsHead = goalsAttn ? t('dashboardUi.goalsNeedAttention') : t('dashboardUi.goalsOnTrack');
    goalsSub = goalsAttn
      ? (<span className="pp-ov-chips">
          {attentionGoals.slice(0, 2).map((g) => <Chip key={g.id} tone="warn" size="sm">{g.title}</Chip>)}
          {attentionGoals.length > 2 && <Chip tone="warn" size="sm">{t('dashboardUi.chipMore', { count: attentionGoals.length - 2 })}</Chip>}
        </span>)
      : <span>{t('dashboardUi.goalsOnTrackHint')}</span>;
    goalsExtra = (
      <span className="pp-ov-vessels">
        {tileGoals.map((g) => {
          const pct = Math.round(fillFraction(g.amountSavedSoFar, g.targetAmount) * 100);
          return (
            <button key={g.id} type="button" className="pp-ov-vessel" data-testid={`goal-vessel-${g.id}`}
              aria-label={`${g.title}: ${pct}%. ${openName(t('nav.savings'))}`} onClick={() => navigate('/savings')}>
              <Vessel name={g.title} saved={g.amountSavedSoFar} target={g.targetAmount} skin={theme.config.skin} format={(n) => fc(n)} size={88} />
              <span className="pp-ov-vessel__title pp-ov-ellipsis">{g.title}</span>
              <span className="pp-ov-vessel__pct"><CountUp value={pct} format={pctText} /></span>
              {attentionIds.has(g.id) && <Chip tone="warn" size="sm">{t('dashboardUi.goalBehind')}</Chip>}
            </button>
          );
        })}
        <button type="button" className="pp-ov-viewall" data-testid="goals-view-all" onClick={() => navigate('/savings')}>{t('dashboardUi.goalsViewAll')}</button>
      </span>
    );
  }
  const goalsTone: Tone = goals.length === 0 ? 'neutral' : goalsAttn ? 'warn' : 'ok';
  const goalsEmptyCta = goals.length === 0
    ? <button type="button" className="pp-ov-cta" data-testid="goal-empty-add" onClick={() => navigate('/savings?add=1')}>{t('dashboardUi.goalsEmptyAdd')}</button>
    : undefined;

  const anyAttention = attention.length > 0 || goalsAttn || monthStatus === 'over';

  return (
    <div className="pp-ov" data-testid="dashboard-page">
      <header className="pp-ov-header">
        <div className="pp-ov-header__text">
          <h1 className="pp-ov-header__title">{t(`dashboardUi.${greetKey}`, { name: name ? `, ${name}` : '' })}</h1>
          <p className="pp-ov-header__date" data-testid="dashboard-date">{dateLine}</p>
        </div>
        <div className="pp-ov-header__actions">
          <QuickAddButton />
        </div>
      </header>

      <section className="pp-ov-grid pp-ov-grid--week" aria-label={t('calendar.next7')} data-testid="week-top">
        <OverviewTile
          testId="tile-week" tileKey="week" variant="wide" tone={weekItems.length > 0 ? 'accent' : 'neutral'} label={t('calendar.next7')} icon={<CalendarOutlined />} index={0}
          headline={weekHead} extra={weekList}
          empty={weekItems.length === 0 ? (
            <span className="pp-ov-empty">
              <span className="pp-ov-empty__disc pp-ov-empty__disc--muted" aria-hidden="true"><CalendarOutlined /></span>
              <span className="pp-ov-empty__text"><strong>{weekHead}</strong><span>{t('calendar.next7EmptyHint')}</span></span>
            </span>
          ) : undefined}
          ariaLabel={aria(t('calendar.next7'), [weekHead, weekShown.map((x) => x.event.title).join(', ')], openName(t('calendar.tabCalendar')))}
          onClick={weekItems.length > 0 ? () => navigate('/planner?tab=calendar') : undefined}
          action={weekItems.length === 0 ? <button type="button" className="pp-ov-cta" data-testid="week-empty-add" onClick={() => navigate('/planner?tab=calendar&add=1')}>{t('calendar.next7Add')}</button> : undefined}
        />
      </section>

      <section aria-labelledby="pp-ov-today-label">
        <h2 id="pp-ov-today-label" className="pp-ov-sectionlabel">{t('dashboardUi.sectionToday')}</h2>
        <div className="pp-ov-grid pp-ov-grid--today" data-month={monthStatus === 'none' ? 'none' : undefined}>
          <OverviewTile
            testId="tile-month" tileKey="month" tone={monthTone} label={t('dashboardUi.monthTitle')} index={0} attn={monthStatus === 'over'}
            icon={monthStatus === 'over' ? <WarningOutlined /> : <WalletOutlined />}
            headline={monthHead} empty={monthBody}
            ariaLabel={aria(t('dashboardUi.monthTitle'), [monthLabel, ...monthAriaParts], openName(t('nav.expenses')), monthStatus === 'over')}
            onClick={() => navigate('/expenses')}
          />
          <OverviewTile
            testId="tile-steps" tileKey="steps" tone={stepsTone} label={t('dashboardUi.tileSteps')} icon={<WalkingInCircleIcon />} index={1}
            headline={<CountUp value={steps} format={(n) => formatInt(n, locale)} />} subline={stepsSub}
            visual={<MiniRing value={progress.fraction} reached={progress.reached} centerLabel={<CountUp value={stepsPercent} format={pctText} />} />}
            ariaLabel={stepsAria}
            onClick={steps > 0 ? () => navigate('/fitness') : undefined}
            action={steps > 0 ? undefined : <button type="button" className="pp-ov-cta" data-testid="steps-start-walk" onClick={() => navigate('/fitness?sheet=steps')}>{t('dashboardUi.startWalk')}</button>}
          />
          <OverviewTile
            testId="tile-todo" tileKey="todo" tone={inAction.length > 0 ? 'accent' : 'ok'} label={t('dashboardUi.tileTodo')} index={2}
            icon={inAction.length > 0 ? <UnorderedListOutlined /> : <CheckCircleOutlined />}
            headline={todoHead} extra={todoList}
            empty={inAction.length === 0 ? (
              <span className="pp-ov-empty">
                <span className="pp-ov-empty__disc" aria-hidden="true"><CheckCircleOutlined /><i /><i /></span>
                <span className="pp-ov-empty__text"><strong className="pp-ov-tile__head">{todoHead}</strong><span>{t('dashboardUi.todoEmptyHint')}</span></span>
              </span>
            ) : undefined}
            ariaLabel={aria(t('dashboardUi.tileTodo'), [todoHead, inAction.map((x) => x.name).slice(0, 3).join(', ')], openName(t('dashboardUi.tileTodo')))}
            onClick={inAction.length > 0 ? () => navigate('/planner?tab=tasks') : undefined}
            action={inAction.length === 0 ? <button type="button" className="pp-ov-cta" data-testid="todo-empty-add" onClick={() => navigate('/planner?tab=tasks&add=1')}>{t('dashboardUi.todoEmptyAdd')}</button> : undefined}
          />
        </div>
      </section>

      {attention.length > 0 && (
        <section aria-labelledby="pp-ov-attn-label">
          <h2 id="pp-ov-attn-label" className="pp-ov-sectionlabel">{t('dashboardUi.sectionAttention')}</h2>
          <div className="pp-ov-attnlist">
            {attention.map((item, i) => {
              const v = attnView(item.id, item.params);
              return <AttentionTile key={item.id} testId={`attn-${item.id === 'emiOverdue' ? 'emi-overdue' : item.id === 'todoOverdue' ? 'todo-overdue' : 'emi-soon'}`} tone={item.tone} icon={v.icon} title={v.title} sub={v.sub} index={i} onClick={() => navigate(item.route)} />;
            })}
          </div>
        </section>
      )}
      {!anyAttention && (
        <div className="pp-ov-allclear pp-tone-ok" data-testid="all-clear">
          <span className="pp-attn__icon" aria-hidden="true"><CheckCircleOutlined /></span>
          <span className="pp-attn__text"><strong>{t('dashboardUi.allClearTitle')}</strong><span>{t('dashboardUi.allClearHint')}</span></span>
        </div>
      )}

      <section aria-label={t('dashboardUi.tileGoals')}>
        <div className="pp-ov-grid pp-ov-grid--goals">
          <OverviewTile
            testId="tile-goals" tileKey="goals" variant="wide" tone={goalsTone} label={t('dashboardUi.tileGoals')} icon={<AimOutlined />} index={3} attn={goalsAttn}
            headline={goalsHead} subline={goalsSub} extra={goalsExtra} empty={goalsEmpty} action={goalsEmptyCta}
            ariaLabel={aria(t('dashboardUi.tileGoals'), [goalsHead, goalsAttn ? attentionGoals.map((g) => g.title).join(', ') : ''], openName(t('nav.savings')), goalsAttn)}
          />
        </div>
      </section>
    </div>
  );
}
