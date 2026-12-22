import { useState } from 'react';
import { App, Button } from 'antd';
import { AimOutlined, AuditOutlined, PlusOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { Goal, GoalOutcome, TodoItem } from '../../types';
import { applyReviews, categoryNames, isReviewSeason, reviewCandidates } from '../../utils/goals';
import { EmptyState } from '../ui';
import GoalDetailSheet from './GoalDetailSheet';
import GoalFormSheet from './GoalFormSheet';
import GoalsView, { type GoalsViewMode } from './GoalsView';
import YearReviewSheet from './YearReviewSheet';
import { useGoalStore } from './useGoalStore';
import './goals.css';

export interface AreaGoalsProps {
  /** Fitness or personal; finance goals are managed on the Savings screen. */
  area: 'fitness' | 'personal';
  locale: string;
  /** Test hook / injected clock. */
  today?: Date;
}

/** One area's goals for Fitness and Planner > Goals: list or timeline, add, detail, review (G1 to G5). */
export default function AreaGoals({ area, locale, today = new Date() }: AreaGoalsProps) {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const store = useGoalStore();
  const [view, setView] = useState<GoalsViewMode>('list');
  const [detail, setDetail] = useState<string | null>(null);
  const [form, setForm] = useState<{ id: string | null } | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);

  const mine = store.goals.filter((g) => g.area === area);
  const editing = form?.id ? mine.find((g) => g.id === form.id) ?? null : null;
  const pending = reviewCandidates(mine, today).length;

  const saveGoal = async (g: Goal) => { await store.commit(g); setForm(null); message.success(t('common.done')); };
  const deleteGoal = (g: Goal) => {
    modal.confirm({
      title: t('goals.deleteGoal'), okText: t('common.delete'), cancelText: t('common.cancel'), okButtonProps: { danger: true },
      onOk: async () => {
        const kept: TodoItem[] = store.todos.map((x) => (x.goalId === g.id ? { ...x, goalId: undefined } : x));
        await store.updateData({ goals: store.goals.filter((x) => x.id !== g.id), todos: kept });
        setForm(null); setDetail(null);
      },
    });
  };
  const applyReview = async (decisions: Record<string, GoalOutcome>) => {
    await store.commitMany({ goals: applyReviews(store.goals, decisions, today) });
    setReviewOpen(false);
  };

  return (
    <div className="gl-area" data-testid={`area-goals-${area}`}>
      {mine.length > 0 && (
        <div className="gl-area__bar">
          <Button type="primary" icon={<PlusOutlined />} data-testid={`goals-add-${area}`} onClick={() => setForm({ id: null })}>{t('goals.addGoal')}</Button>
          <Button icon={<AuditOutlined />} data-testid={`goals-review-${area}`} onClick={() => setReviewOpen(true)}>
            {t('goals.reviewButton')}{pending > 0 && isReviewSeason(today) ? ` (${pending})` : ''}
          </Button>
        </div>
      )}

      {mine.length === 0 ? (
        <EmptyState icon={<AimOutlined />} title={t(area === 'fitness' ? 'goals.emptyFitness' : 'goals.emptyPersonal')} description={t('goals.emptyDesc')} actionLabel={t('goals.addGoal')} onAction={() => setForm({ id: null })} />
      ) : (
        <GoalsView
          goals={mine}
          today={today}
          locale={locale}
          ctxFor={store.ctxFor}
          view={view}
          onView={setView}
          onOpen={setDetail}
          group={area === 'personal' ? 'category' : 'horizon'}
          testId={`goals-view-${area}`}
        />
      )}

      {detail && <GoalDetailSheet goalId={detail} locale={locale} today={today} onEdit={(id) => { setDetail(null); setForm({ id }); }} onClose={() => setDetail(null)} />}
      {form && (
        <GoalFormSheet
          key={form.id ?? 'new'}
          area={area}
          goal={editing}
          categories={categoryNames(mine)}
          today={today}
          onSave={(g) => { void saveGoal(g); }}
          onDelete={editing ? () => deleteGoal(editing) : undefined}
          onClose={() => setForm(null)}
        />
      )}
      {reviewOpen && <YearReviewSheet goals={mine} today={today} onApply={(d) => { void applyReview(d); }} onClose={() => setReviewOpen(false)} />}
    </div>
  );
}
