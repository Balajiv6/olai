import { useMemo, useState } from 'react';
import { Button, Dropdown } from 'antd';
import { EditOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { SavingsGoal } from '../../types';
import { monthGoalLines, planStatus, relationOf, setGoalActualYm, setGoalPlannedYm, type GoalMonthLine } from '../../utils/savingsPlan';
import { Chip, ResponsiveModal } from '../ui';
import MoneyInput from './MoneyInput';
import { longMonth, STATUS_TONE, statusIcon, statusWords } from './MonthTile';

export interface MonthSheetProps {
  ym: string;
  goals: SavingsGoal[];
  today: Date;
  locale?: string;
  fc: (amount: number, currency?: string) => string;
  fmtBase: (amount: number) => string;
  toBase: (amount: number, currency: string) => number;
  onClose: () => void;
  /** Commits all staged edits as the new goals list. */
  onCommit: (goals: SavingsGoal[]) => void;
  /** Opens the goal sheet (Plan tab). */
  onOpenGoal: (goalId: string) => void;
  /** Opens the planned-amount editor for a goal in this month. */
  onEditPlanned: (goalId: string) => void;
}

/** One month, per goal: planned vs saved. Edits are staged and committed with Save. */
export default function MonthSheet({ ym, goals, today, locale, fc, fmtBase, toBase, onClose, onCommit, onOpenGoal, onEditPlanned }: MonthSheetProps) {
  const { t } = useTranslation();
  const relation = relationOf(ym, today);
  const future = relation === 'future';
  const lines = useMemo(() => monthGoalLines(goals, ym, today), [goals, ym, today]);
  const [saved, setSaved] = useState<Record<string, number>>({});
  const [planned, setPlanned] = useState<Record<string, number>>({});

  const rowsShown = lines.filter((l) => l.planned > 0 || l.actual > 0);
  const missing = lines.filter((l) => l.planned <= 0 && l.actual <= 0 && !l.achieved);
  const pl = (l: GoalMonthLine) => planned[l.goalId] ?? l.planned;
  const sv = (l: GoalMonthLine) => saved[l.goalId] ?? l.actual;

  const totalPlanned = rowsShown.reduce((s, l) => s + (future && l.achieved ? 0 : toBase(pl(l), l.currency)), 0);
  const totalSaved = rowsShown.reduce((s, l) => s + toBase(sv(l), l.currency), 0);
  const status = planStatus(totalPlanned, totalSaved, relation);
  const words = statusWords(t, status, fmtBase);

  const markAll = () => setSaved((s) => ({ ...s, ...Object.fromEntries(rowsShown.filter((l) => !l.achieved && pl(l) > 0).map((l) => [l.goalId, pl(l)])) }));

  const save = () => {
    const next = goals.map((g) => {
      let out = g;
      if (planned[g.id] !== undefined) out = setGoalPlannedYm(out, ym, planned[g.id]);
      if (saved[g.id] !== undefined) out = setGoalActualYm(out, ym, saved[g.id]);
      return out;
    });
    onCommit(next);
    onClose();
  };

  const addItems = missing.map((g) => ({ key: g.goalId, label: g.title, onClick: () => onEditPlanned(g.goalId) }));
  const addMenu = addItems.length > 0 && (
    <Dropdown menu={{ items: addItems }} trigger={['click']}>
      <Button type="text" data-testid="month-add-goal">{rowsShown.length === 0 ? t('savingsV10.planGoalForMonth') : t('savingsV10.addGoalToMonth')}</Button>
    </Dropdown>
  );

  return (
    <ResponsiveModal
      open
      onClose={onClose}
      size="md"
      testId="month-sheet"
      title={<span className="sv-msheet__title">{longMonth(ym, locale)} <Chip tone={STATUS_TONE[status.kind]} icon={statusIcon(status.kind)}>{words}</Chip></span>}
      footer={(
        <>
          {addMenu}
          {!future && rowsShown.length > 0 && <Button data-testid="month-all-full" onClick={markAll}>{t('savingsV10.markAllSaved')}</Button>}
          <Button type="primary" data-testid="month-save" onClick={save}>{t('common.save')}</Button>
        </>
      )}
    >
      <div className="sv-msheet">
        <div className="sv-msum">
          <div data-testid="month-planned"><small>{t('savings.planned')}</small><b>{fmtBase(totalPlanned)}</b></div>
          <div data-testid="month-saved"><small>{t('savings.saved')}</small><b>{fmtBase(totalSaved)}</b></div>
          <div data-testid="month-diff"><small>{t('savingsV10.diffLabel')}</small><b>{words}</b></div>
        </div>

        {rowsShown.length === 0 ? (
          <p className="sv-sheet__hint" data-testid="month-empty">{t('savingsV10.monthEmpty', { month: longMonth(ym, locale) })}</p>
        ) : (
          <ul className="sv-mrows">
            {rowsShown.map((l) => {
              const goal = goals.find((g) => g.id === l.goalId)!;
              const st = l.achieved ? { kind: 'completed' as const, diff: 0 } : planStatus(pl(l), sv(l), relation);
              return (
                <li key={l.goalId} className={`sv-mrow${l.achieved ? ' is-done' : ''}`} data-testid={`month-row-${l.goalId}`}>
                  <span className="sv-mrow__mono" aria-hidden="true">{l.title.slice(0, 1).toUpperCase()}</span>
                  <span className="sv-mrow__text">
                    <button type="button" className="sv-mrow__name" onClick={() => { onClose(); onOpenGoal(l.goalId); }}>{l.title}</button>
                    <small>{t('savingsV10.goalTotal', { saved: fc(goal.amountSavedSoFar, l.currency), target: fc(goal.targetAmount, l.currency) })}</small>
                  </span>
                  <span className="sv-mrow__amts">
                    {future ? (
                      <MoneyInput
                        size="large" min={0} inputMode="decimal" disabled={l.achieved}
                        value={pl(l)} aria-label={t('savingsV10.plannedFor', { goal: l.title })}
                        data-testid={`month-planned-${l.goalId}`}
                        onChange={(v) => setPlanned((p) => ({ ...p, [l.goalId]: v }))}
                      />
                    ) : (
                      <>
                        <span className="sv-mrow__plan">
                          {fc(pl(l), l.currency)}
                          <button type="button" className="sv-mrow__edit" aria-label={t('savingsV10.editPlanned')} data-testid={`month-edit-planned-${l.goalId}`} onClick={() => onEditPlanned(l.goalId)}><EditOutlined /></button>
                        </span>
                        <MoneyInput
                          size="large" min={0} inputMode="decimal" disabled={l.achieved}
                          value={sv(l)} aria-label={t('savingsV10.savedFor', { goal: l.title })}
                          data-testid={`month-saved-${l.goalId}`}
                          onChange={(v) => setSaved((s) => ({ ...s, [l.goalId]: v }))}
                        />
                        {!l.achieved && sv(l) < pl(l) && (
                          <Button type="text" size="small" data-testid={`month-full-${l.goalId}`} onClick={() => setSaved((s) => ({ ...s, [l.goalId]: pl(l) }))}>{t('savingsV10.savedInFull')}</Button>
                        )}
                      </>
                    )}
                  </span>
                  <Chip size="sm" tone={STATUS_TONE[st.kind]} icon={statusIcon(st.kind)}>{statusWords(t, st, (n) => fc(n, l.currency))}</Chip>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ResponsiveModal>
  );
}
