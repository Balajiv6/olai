import { CalendarOutlined, CheckCircleOutlined, FireOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { PlanContext } from '../../utils/goals';
import { areaOf, goalProgress, horizonOf, styleOf, targetYm, yearOfTotal, type AnyGoal } from '../../utils/goals';
import { Chip, ItemCard } from '../ui';
import { monthLabel, progressLine, whenText } from './goalText';
import { STYLE_ICON } from './stepIcons';

export interface GoalCardProps {
  goal: AnyGoal;
  today: Date;
  ctx: PlanContext;
  locale: string;
  money?: (n: number) => string;
  onOpen: (id: string) => void;
}

/** Horizon chip text: "This year" or "Long term, year 1 of 3". */
export function HorizonChip({ goal, today, locale }: { goal: AnyGoal; today: Date; locale: string }) {
  const { t } = useTranslation();
  if (horizonOf(goal, today) === 'this-year') return <Chip size="sm" icon={<CalendarOutlined />}>{t('goals.thisYear')}</Chip>;
  const { year, of } = yearOfTotal(goal, today);
  const due = targetYm(goal);
  return <Chip size="sm" tone="info" icon={<CalendarOutlined />}>{due ? t('goals.longTermBy', { month: monthLabel(due, locale), year, of }) : t('goals.longTerm')}</Chip>;
}

/** Card of the area goal list (non-finance areas; finance keeps its jar cards). */
export default function GoalCard({ goal, today, ctx, locale, money, onOpen }: GoalCardProps) {
  const { t } = useTranslation();
  const p = goalProgress(goal, today, ctx);
  const pct = Math.round(p.fraction * 100);
  const style = styleOf(goal);
  const area = areaOf(goal);
  return (
    <ItemCard
      testId={`goal-card-${goal.id}`}
      flipId={goal.id}
      tone={goal.isAchieved ? 'ok' : area === 'fitness' ? 'accent' : 'info'}
      leading={STYLE_ICON[style]}
      title={goal.title}
      subtitle={progressLine(p, locale, t, money)}
      value={`${pct}%`}
      onClick={() => onOpen(goal.id)}
      visual={(
        <div className="gl-card__vis">
          <span className="gl-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={goal.title}><span className="gl-bar__fill" style={{ width: `${pct}%` }} /></span>
          <span className="gl-card__chips">
            {goal.category && <Chip size="sm">{goal.category}</Chip>}
            <HorizonChip goal={goal} today={today} locale={locale} />
            {goal.isAchieved && <Chip size="sm" tone="ok" icon={<CheckCircleOutlined />}>{t('goals.achieved')}</Chip>}
            {p.habit && p.habit.streak > 0 && <Chip size="sm" tone="warn" icon={<FireOutlined />}>{t('goals.streak', { count: p.habit.streak })}</Chip>}
          </span>
          {p.next && !goal.isAchieved && (
            <span className="gl-card__next">{t('goals.nextStep', { title: p.next.title || t('goals.saveFor', { month: monthLabel(p.next.ym ?? '', locale) }), when: whenText(p.next, locale, t) })}</span>
          )}
        </div>
      )}
    />
  );
}
