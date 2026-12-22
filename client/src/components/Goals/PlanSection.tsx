import { Fragment, useState, type ReactElement } from 'react';
import { App, Button } from 'antd';
import { CheckOutlined, DownOutlined, PlusOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import {
  addStep, amountRuns, applyTemplate, groupStepsByMonth, isSavingsGoal, planProgress, planSteps, removeStep, toggleStep, updateStep,
  type AnyGoal, type StepInput, type StepView, type TemplateStep,
} from '../../utils/goals';
import { stepIcon } from './stepIcons';
import type { PlanStepKind } from '../../types';
import { Chip, SegmentedTabs } from '../ui';
import { KIND_KEY, formatValue, monthLabel, whenText } from './goalText';
import StepSheet from './StepSheet';
import TemplateSheet from './TemplateSheet';
import { useGoalMoney, useGoalStore } from './useGoalStore';

export interface PlanSectionProps {
  goal: AnyGoal;
  locale: string;
  today: Date;
}

const COLLAPSE_AFTER = 6;

/** The goal's Plan (frames 15-A to 15-C): steps with status circles, roadmap grouping, add step and templates. */
export default function PlanSection({ goal, locale, today }: PlanSectionProps) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const store = useGoalStore();
  const { fc } = useGoalMoney();
  const [view, setView] = useState<'steps' | 'roadmap'>('steps');
  const [sheet, setSheet] = useState<{ step: StepView | null } | null>(null);
  const [tplOpen, setTplOpen] = useState(false);
  const [openRuns, setOpenRuns] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);

  const finance = isSavingsGoal(goal);
  const ctx = store.ctxFor(goal);
  const steps = planSteps(goal, ctx);
  const progress = planProgress(goal, ctx);
  const curYm = dayjs(today).format('YYYY-MM');
  const stepKind: PlanStepKind = finance ? 'amount' : goal.style === 'measured' ? 'target' : 'step';
  const money = (n: number) => fc(n, finance ? goal.currency : undefined);
  const titleOf = (s: StepView) => s.title || t('goals.saveFor', { month: monthLabel(s.ym ?? '', locale) });

  const apply = async (next: AnyGoal, todos?: Parameters<typeof store.commit>[1]) => { await store.commit(next, todos); };

  const onSave = async (input: StepInput) => {
    const editing = sheet?.step;
    const r = editing ? updateStep(goal, store.todos, editing.id, input) : addStep(goal, store.todos, input);
    await apply(r.goal, r.todos !== store.todos ? r.todos : undefined);
    setSheet(null);
  };
  const onDelete = async () => {
    if (!sheet?.step) return;
    await apply(removeStep(goal, sheet.step.id));
    setSheet(null);
  };
  const onTick = async (s: StepView) => {
    if (s.derived) return;
    const r = toggleStep(goal, store.todos, s.id, new Date());
    await apply(r.goal, r.todos !== store.todos ? r.todos : undefined);
    if (!s.done) message.success(t('goals.stepDoneToast', { title: s.title, reason: s.kind === 'task' ? t('goals.reasonTask') : t('goals.reasonTicked') }));
  };
  const onTemplate = async (list: TemplateStep[], kind: PlanStepKind) => {
    const r = applyTemplate(goal, store.todos, list, kind);
    await apply(r.goal, r.todos !== store.todos ? r.todos : undefined);
    setTplOpen(false);
  };

  const renderStep = (s: StepView) => (
    <li key={s.id} className={`gl-step${s.done ? ' is-done' : ''}${progress.next?.id === s.id ? ' is-next' : ''}`} data-testid={`plan-step-${s.id}`}>
      <button
        type="button"
        className="gl-step__ring"
        role="checkbox"
        aria-checked={s.done}
        aria-label={t('goals.tickStep', { title: titleOf(s) })}
        disabled={!!s.derived}
        data-testid={`plan-tick-${s.id}`}
        onClick={() => { void onTick(s); }}
      >
        {s.done && <CheckOutlined aria-hidden="true" />}
      </button>
      <button type="button" className="gl-step__body" data-testid={`plan-open-${s.id}`} onClick={() => setSheet({ step: s })}>
        <span className="gl-step__title">{titleOf(s)}</span>
        <span className="gl-step__chips">
          <Chip size="sm">{whenText(s, locale, t)}</Chip>
          <Chip size="sm" tone={s.kind === 'task' ? 'info' : s.kind === 'amount' ? 'ok' : s.kind === 'target' ? 'accent' : 'neutral'} icon={stepIcon(s.kind)}>{t(KIND_KEY[s.kind])}</Chip>
          {s.kind === 'task' && <Chip size="sm" tone="info">{t('goals.todoLinked')}</Chip>}
        </span>
      </button>
      {s.kind === 'amount' && s.amount !== undefined && <span className="gl-step__value">{money(s.amount)}</span>}
      {s.kind === 'target' && s.value !== undefined && <span className="gl-step__value">{formatValue(s.value, goal.unit, locale)}</span>}
    </li>
  );

  // Steps view: stored steps, and for money goals one "monthly amount" rule row per run of equal months.
  const stored = steps.filter((s) => !s.derived);
  const runs = amountRuns(goal);
  const items: { key: string; sort: string; node: ReactElement }[] = [
    ...stored.map((s) => ({ key: s.id, sort: s.date ?? (s.ym ? `${s.ym}-00` : '9999'), node: renderStep(s) })),
    ...runs.map((r) => {
      const id = `${r.fromYm}`;
      const open = openRuns.includes(id);
      const months = steps.filter((s) => s.derived && s.ym && s.ym >= r.fromYm && s.ym <= r.toYm);
      return {
        key: `run-${id}`, sort: `${r.fromYm}-00`,
        node: (
          <li className="gl-run" data-testid={`plan-run-${id}`}>
            <button type="button" className="gl-run__head" aria-expanded={open} onClick={() => setOpenRuns((o) => (open ? o.filter((x) => x !== id) : [...o, id]))}>
              <span className="gl-run__title"><b>{t('goals.monthlyRule', { amount: money(r.amount) })}</b><small>{r.count === 1 ? monthLabel(r.fromYm, locale) : t('goals.runRange', { from: monthLabel(r.fromYm, locale), to: monthLabel(r.toYm, locale), count: r.count })}</small></span>
              <DownOutlined className={`gl-run__chev${open ? ' is-open' : ''}`} aria-hidden="true" />
            </button>
            {open && <ul className="gl-steps gl-steps--nested">{months.map((s) => renderStep(s))}</ul>}
          </li>
        ),
      };
    }),
  ].sort((a, b) => a.sort.localeCompare(b.sort));

  const groups = groupStepsByMonth(steps);
  const shownGroups = showAll ? groups : groups.filter((g, i) => g.ym === null || (g.ym >= curYm ? true : i >= groups.length - 1)).slice(0, COLLAPSE_AFTER + 1);

  return (
    <section className="gl-plan" data-testid="goal-plan">
      <header className="gl-plan__head">
        <h3 className="gl-plan__title">{t('goals.plan')}</h3>
        <Button size="small" icon={<ThunderboltOutlined />} data-testid="plan-template-open" onClick={() => setTplOpen(true)}>{t('goals.buildFromTemplate')}</Button>
      </header>

      <p className="gl-plan__sum" data-testid="plan-summary">
        {progress.total === 0 ? t('goals.planEmpty') : t('goals.planSummary', { done: progress.done, total: progress.total })}
        {progress.next && <span> · {t('goals.nextStepShort', { title: titleOf(progress.next) })}</span>}
      </p>
      {finance && <p className="gl-hint" data-testid="plan-amount-note">{t('goals.amountNote')}</p>}

      {progress.total > 0 && (
        <SegmentedTabs
          ariaLabel={t('goals.plan')}
          size="sm"
          value={view}
          onChange={(v) => setView(v as 'steps' | 'roadmap')}
          options={[{ value: 'steps', label: t('goals.viewSteps'), testId: 'plan-view-steps' }, { value: 'roadmap', label: t('goals.viewRoadmap'), testId: 'plan-view-roadmap' }]}
        />
      )}

      {view === 'steps' ? (
        <ul className="gl-steps" role="list">{items.map((i) => <Fragment key={i.key}>{i.node}</Fragment>)}</ul>
      ) : (
        <ol className="gl-road" data-testid="plan-roadmap">
          {shownGroups.map((g) => {
            const done = g.steps.filter((s) => s.done).length;
            return (
              <li key={g.ym ?? 'none'} className={`gl-road__month${g.ym === curYm ? ' is-current' : ''}${done === g.steps.length ? ' is-done' : ''}`}>
                <div className="gl-road__head"><b>{g.ym ? monthLabel(g.ym, locale) : t('goals.noDate')}</b><small>{t('goals.monthDone', { done, total: g.steps.length })}</small></div>
                <ul className="gl-steps">{g.steps.map((s) => renderStep(s))}</ul>
              </li>
            );
          })}
          {!showAll && shownGroups.length < groups.length && (
            <li><Button type="link" data-testid="plan-show-all" onClick={() => setShowAll(true)}>{t('goals.showAllMonths', { count: groups.length - shownGroups.length })}</Button></li>
          )}
        </ol>
      )}

      <Button type="primary" icon={<PlusOutlined />} block data-testid="plan-add-step" onClick={() => setSheet({ step: null })}>{t('goals.addStep')}</Button>

      {sheet && (
        <StepSheet
          key={sheet.step?.id ?? 'new'}
          step={sheet.step}
          allowAmount={finance}
          unit={goal.unit}
          defaultYm={curYm}
          onSave={(i) => { void onSave(i); }}
          onDelete={sheet.step ? () => { void onDelete(); } : undefined}
          onClose={() => setSheet(null)}
        />
      )}
      {tplOpen && <TemplateSheet stepKind={stepKind} defaultFromYm={curYm} unit={goal.unit} locale={locale} money={money} onCreate={(l, k) => { void onTemplate(l, k); }} onClose={() => setTplOpen(false)} />}
    </section>
  );
}

