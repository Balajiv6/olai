import { useMemo, useState } from 'react';
import { Button, Checkbox } from 'antd';
import { useTranslation } from 'react-i18next';
import type { SavingsGoal } from '../../types';
import { monthGoalLines, type GoalMonthLine } from '../../utils/savingsPlan';
import { ResponsiveModal } from '../ui';
import MoneyInput from './MoneyInput';

export interface QuickSaveSheetProps {
  goals: SavingsGoal[];
  ym: string;
  today: Date;
  /** Formats an amount in the goal's own currency. */
  fc: (amount: number, currency?: string) => string;
  /** Formats a base-currency amount (totals). */
  fmtBase: (amount: number) => string;
  toBase: (amount: number, currency: string) => number;
  onClose: () => void;
  onSave: (entries: { goalId: string; amount: number }[]) => void;
  onPlanMonth: () => void;
}

interface RowState { checked: boolean; amount: number }

/** "I saved this month": one row per unfinished goal, prefilled with what is still planned. Saving ADDS to the month. */
export default function QuickSaveSheet({ goals, ym, today, fc, fmtBase, toBase, onClose, onSave, onPlanMonth }: QuickSaveSheetProps) {
  const { t } = useTranslation();
  const lines = useMemo(() => monthGoalLines(goals, ym, today).filter((l) => !l.achieved), [goals, ym, today]);
  const planned = lines.filter((l) => l.planned > 0);
  const notPlanned = lines.filter((l) => l.planned <= 0);
  const [rows, setRows] = useState<Record<string, RowState>>(() => Object.fromEntries(
    lines.map((l) => [l.goalId, { checked: l.remaining > 0, amount: l.remaining }]),
  ));
  const get = (id: string): RowState => rows[id] ?? { checked: false, amount: 0 };
  const patch = (id: string, p: Partial<RowState>) => setRows((r) => ({ ...r, [id]: { ...get(id), ...p } }));
  const entries = lines.map((l) => ({ goalId: l.goalId, amount: get(l.goalId).checked ? get(l.goalId).amount : 0, currency: l.currency })).filter((e) => e.amount > 0);
  const total = entries.reduce((s, e) => s + toBase(e.amount, e.currency), 0);

  const renderRow = (l: GoalMonthLine) => {
    const r = get(l.goalId);
    return (
      <li key={l.goalId} className="sv-qrow" data-testid={`quick-row-${l.goalId}`}>
        <Checkbox
          className="sv-qrow__check"
          checked={r.checked}
          aria-label={l.title}
          data-testid={`quick-check-${l.goalId}`}
          onChange={(e) => patch(l.goalId, { checked: e.target.checked })}
        />
        <span className="sv-qrow__text">
          <b>{l.title}</b>
          <small>{t('savingsV10.quickRowSub', { planned: fc(l.planned, l.currency), saved: fc(l.actual, l.currency) })}</small>
        </span>
        <MoneyInput
          className="sv-qrow__input"
          size="large"
          min={0}
          inputMode="decimal"
          value={r.amount}
          aria-label={t('savingsV10.savedFor', { goal: l.title })}
          data-testid={`quick-amount-${l.goalId}`}
          onChange={(v) => patch(l.goalId, { amount: v, checked: v > 0 ? true : r.checked })}
        />
      </li>
    );
  };

  return (
    <ResponsiveModal
      open
      onClose={onClose}
      size="sm"
      testId="quick-save-sheet"
      title={t('savingsV10.quickTitle')}
      footer={(
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="primary" data-testid="quick-save" disabled={total <= 0} onClick={() => onSave(entries.map(({ goalId, amount }) => ({ goalId, amount })))}>
            {t('savingsV10.quickSave', { amount: fmtBase(total) })}
          </Button>
        </>
      )}
    >
      {lines.length === 0 ? (
        <p className="sv-sheet__hint">{t('savingsV10.quickEmpty')}</p>
      ) : (
        <div className="sv-quick">
          {planned.length > 0 ? <ul className="sv-qlist">{planned.map(renderRow)}</ul> : (
            <Button onClick={onPlanMonth} data-testid="quick-plan-month">{t('savingsV10.planAMonth')}</Button>
          )}
          {notPlanned.length > 0 && (
            <>
              <h3 className="sv-sheet__title sv-quick__fold">{t('savingsV10.quickNotPlanned')}</h3>
              <ul className="sv-qlist">{notPlanned.map(renderRow)}</ul>
            </>
          )}
        </div>
      )}
    </ResponsiveModal>
  );
}
