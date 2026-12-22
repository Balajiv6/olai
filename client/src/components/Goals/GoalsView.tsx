import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { groupByCategory, groupByHorizon, activeGoals, type AnyGoal, type PlanContext } from '../../utils/goals';
import { SegmentedTabs } from '../ui';
import GoalCard from './GoalCard';
import GoalTimeline from './GoalTimeline';

export type GoalsViewMode = 'list' | 'timeline';

export interface GoalsViewProps {
  goals: AnyGoal[];
  today: Date;
  locale: string;
  ctxFor: (g: AnyGoal) => PlanContext;
  view: GoalsViewMode;
  onView: (v: GoalsViewMode) => void;
  onOpen: (id: string) => void;
  /** Personal goals group by their own category; the others by horizon (headings only when a long-term goal exists). */
  group: 'horizon' | 'category';
  /** Replaces the default card (Finance keeps its savings jars). */
  renderCard?: (g: AnyGoal) => ReactNode;
  money?: (n: number) => string;
  testId?: string;
}

/** The area goal list with its List | Timeline switch (G1). Used by Finance, Fitness and Planner > Goals. */
export default function GoalsView({ goals, today, locale, ctxFor, view, onView, onOpen, group, renderCard, money, testId = 'goals-view' }: GoalsViewProps) {
  const { t } = useTranslation();
  const live = activeGoals(goals);
  const card = (g: AnyGoal) => renderCard?.(g) ?? <GoalCard key={g.id} goal={g} today={today} ctx={ctxFor(g)} locale={locale} money={money} onOpen={onOpen} />;
  const list = (items: AnyGoal[], label?: string, key?: string) => (
    <section key={key ?? label ?? 'all'} className="gl-group" data-testid={key ? `goal-group-${key}` : undefined}>
      {label && <h3 className="gl-group__title">{label}</h3>}
      <div className="gl-list">{items.map((g) => card(g))}</div>
    </section>
  );

  let body: ReactNode;
  if (view === 'timeline') {
    body = <GoalTimeline goals={live} today={today} ctxFor={ctxFor} locale={locale} onOpen={onOpen} />;
  } else if (group === 'category') {
    body = groupByCategory(live).map((c) => list(c.goals, c.category || t('goals.uncategorised'), `cat-${c.category || 'none'}`));
  } else {
    const g = groupByHorizon(live, today);
    body = g.longTerm.length === 0 ? list(g.thisYear) : (
      <>
        {g.thisYear.length > 0 && list(g.thisYear, t('goals.thisYear'), 'this-year')}
        {list(g.longTerm, t('goals.longTerm'), 'long-term')}
      </>
    );
  }

  return (
    <div className="gl-view" data-testid={testId}>
      <div className="gl-view__bar">
        <SegmentedTabs
          ariaLabel={t('goals.viewSwitch')}
          size="sm"
          block={false}
          value={view}
          onChange={(v) => onView(v as GoalsViewMode)}
          options={[{ value: 'list', label: t('goals.list'), testId: 'goals-view-list' }, { value: 'timeline', label: t('goals.timeline'), testId: 'goals-view-timeline' }]}
        />
      </div>
      {body}
    </div>
  );
}
