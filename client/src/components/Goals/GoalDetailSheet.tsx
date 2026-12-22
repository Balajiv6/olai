import { useState } from 'react';
import { Button, InputNumber } from 'antd';
import { CheckCircleOutlined, EditOutlined, FireOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { areaOf, goalProgress, linkedTodos, styleOf, toggleHabitDay } from '../../utils/goals';
import { Chip, ResponsiveModal } from '../ui';
import { HorizonChip } from './GoalCard';
import { STYLE_ICON } from './stepIcons';
import PlanSection from './PlanSection';
import { progressLine } from './goalText';
import { useGoalStore } from './useGoalStore';

export interface GoalDetailSheetProps {
  goalId: string;
  locale: string;
  today: Date;
  onEdit: (goalId: string) => void;
  onClose: () => void;
}

/** Goal detail for Fitness and Personal (frames 06-B, 08-C, 08-D): chips, progress, update, Plan, linked tasks. */
export default function GoalDetailSheet({ goalId, locale, today, onEdit, onClose }: GoalDetailSheetProps) {
  const { t } = useTranslation();
  const store = useGoalStore();
  const goal = store.goals.find((g) => g.id === goalId);
  const [draft, setDraft] = useState<number | null>(null);
  if (!goal) return null;

  const ctx = store.ctxFor(goal);
  const p = goalProgress(goal, today, ctx);
  const pct = Math.round(p.fraction * 100);
  const style = styleOf(goal);
  const todos = linkedTodos(goal, store.todos);
  const day = dayjs(today).format('YYYY-MM-DD');

  const saveValue = async () => {
    if (draft === null) return;
    await store.commit({ ...goal, currentValue: draft });
    setDraft(null);
  };

  return (
    <ResponsiveModal open onClose={onClose} size="lg" testId="goal-detail" title={goal.title}>
      <div className="gl-detail">
        <div className="gl-detail__chips">
          <Chip size="sm" icon={STYLE_ICON[style]}>{t(`goals.area_${areaOf(goal)}`)}</Chip>
          {goal.category && <Chip size="sm">{goal.category}</Chip>}
          <HorizonChip goal={goal} today={today} locale={locale} />
          {goal.isAchieved && <Chip size="sm" tone="ok" icon={<CheckCircleOutlined />}>{t('goals.achieved')}</Chip>}
        </div>

        <div className="gl-detail__progress" data-testid="goal-progress">
          <div className="gl-detail__pct">{pct}%</div>
          <span className="gl-bar gl-bar--lg" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={goal.title}><span className="gl-bar__fill" style={{ width: `${pct}%` }} /></span>
          <p className="gl-hint" data-testid="goal-progress-line">{progressLine(p, locale, t)}</p>
          {p.steps.total > 0 && style !== 'milestone' && <p className="gl-hint">{t('goals.stepsLine', { done: p.steps.done, total: p.steps.total })}</p>}
        </div>

        {style === 'measured' && goal.metric !== 'weight' && (
          <div className="gl-update" data-testid="goal-update">
            <InputNumber
              data-testid="goal-update-input"
              aria-label={t('goals.updateProgress')}
              style={{ width: '100%' }}
              value={draft ?? goal.currentValue ?? null}
              onChange={setDraft}
              addonAfter={goal.unit || undefined}
              inputMode="decimal"
            />
            <Button type="primary" disabled={draft === null} data-testid="goal-update-save" onClick={() => { void saveValue(); }}>{t('goals.updateProgress')}</Button>
          </div>
        )}
        {style === 'measured' && goal.metric === 'weight' && <p className="gl-hint">{t('goals.weightReads')}</p>}
        {style === 'habit' && p.habit && (
          <div className="gl-update" data-testid="goal-habit">
            <Button type={p.habit.loggedToday ? 'default' : 'primary'} icon={<FireOutlined />} data-testid="goal-habit-log" onClick={() => { void store.commit(toggleHabitDay(goal, day)); }}>
              {p.habit.loggedToday ? t('goals.unlogToday') : t('goals.logToday')}
            </Button>
            <span className="gl-hint">{t('goals.habitLine', { count: p.habit.weekCount, per: p.habit.perWeek })} · {t('goals.streak', { count: p.habit.streak })}</span>
          </div>
        )}

        <PlanSection goal={goal} locale={locale} today={today} />

        <section className="gl-linked" data-testid="goal-linked">
          <h3 className="gl-plan__title">{t('goals.linkedTasks')}</h3>
          {todos.length === 0 ? <p className="gl-hint">{t('goals.noTodos')}</p> : (
            <ul className="gl-linked__list">
              {todos.map((x) => (
                <li key={x.id} className={x.status === 'done' ? 'is-done' : ''}><span>{x.name}</span>{x.status === 'done' && <Chip size="sm" tone="ok">{t('goals.done')}</Chip>}</li>
              ))}
            </ul>
          )}
        </section>

        <div className="gl-detail__actions">
          <Button icon={<EditOutlined />} data-testid="goal-detail-edit" onClick={() => onEdit(goal.id)}>{t('goals.editGoal')}</Button>
          <Button data-testid="goal-detail-achieve" onClick={() => { void store.commit({ ...goal, isAchieved: !goal.isAchieved }); }}>
            {goal.isAchieved ? t('goals.reopen') : t('goals.markAchieved')}
          </Button>
        </div>
      </div>
    </ResponsiveModal>
  );
}
