import { useState } from 'react';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import type { GoalOutcome } from '../../types';
import { reviewCandidates, reviewHistory, reviewYear, type AnyGoal } from '../../utils/goals';
import { ResponsiveModal, SegmentedTabs } from '../ui';

export interface YearReviewSheetProps {
  /** Goals of one area (or all). */
  goals: AnyGoal[];
  today: Date;
  /** Receives one decision per reviewed goal. */
  onApply: (decisions: Record<string, GoalOutcome>) => void;
  onClose: () => void;
}

const OUTCOMES: GoalOutcome[] = ['achieved', 'carried', 'dropped'];

/** Year-end review (frames 07-C, 07-D): achieved, carry over or drop for each open goal, and the history. */
export default function YearReviewSheet({ goals, today, onApply, onClose }: YearReviewSheetProps) {
  const { t } = useTranslation();
  const year = reviewYear(today);
  const candidates = reviewCandidates(goals, today);
  const [tab, setTab] = useState<'review' | 'history'>('review');
  const [choice, setChoice] = useState<Record<string, GoalOutcome>>(() => Object.fromEntries(candidates.map((g) => [g.id, 'carried' as GoalOutcome])));
  const history = reviewHistory(goals);

  return (
    <ResponsiveModal
      open
      onClose={onClose}
      size="md"
      testId="year-review"
      title={t('goals.reviewTitle', { year })}
      footer={tab === 'review' ? (
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="primary" disabled={candidates.length === 0} data-testid="review-apply" onClick={() => onApply(choice)}>{t('goals.reviewApply')}</Button>
        </>
      ) : undefined}
    >
      <div className="gl-form">
        <SegmentedTabs
          ariaLabel={t('goals.reviewTitle', { year })}
          size="sm"
          value={tab}
          onChange={(v) => setTab(v as 'review' | 'history')}
          options={[{ value: 'review', label: t('goals.reviewTab'), testId: 'review-tab' }, { value: 'history', label: t('goals.historyTab'), testId: 'history-tab' }]}
        />
        {tab === 'review' ? (
          candidates.length === 0 ? <p className="gl-hint" data-testid="review-empty">{t('goals.reviewNothing')}</p> : (
            <ul className="gl-review" data-testid="review-list">
              {candidates.map((g) => (
                <li key={g.id} className="gl-review__row">
                  <b className="gl-review__name">{g.title}</b>
                  <SegmentedTabs
                    ariaLabel={g.title}
                    size="sm"
                    value={choice[g.id]}
                    onChange={(v) => setChoice((c) => ({ ...c, [g.id]: v as GoalOutcome }))}
                    options={OUTCOMES.map((o) => ({ value: o, label: t(`goals.outcome_${o}`), testId: `review-${g.id}-${o}` }))}
                  />
                </li>
              ))}
            </ul>
          )
        ) : history.length === 0 ? <p className="gl-hint" data-testid="history-empty">{t('goals.historyEmpty')}</p> : (
          <ul className="gl-history" data-testid="history-list">
            {history.map((h) => (
              <li key={`${h.goalId}-${h.year}`}><b>{h.year}</b><span>{h.title}</span><span className={`gl-history__out is-${h.outcome}`}>{t(`goals.outcome_${h.outcome}`)}</span></li>
            ))}
          </ul>
        )}
      </div>
    </ResponsiveModal>
  );
}
