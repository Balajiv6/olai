import { useState } from 'react';
import { Button } from 'antd';
import { MinusOutlined, PlusOutlined, WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { SavingsGoal } from '../../types';
import { allocatableGoals, canSaveFor, clearAllocations, monthAllocation, setCanSave, splitEvenly, type Convert } from '../../utils/allocation';
import { ResponsiveModal } from '../ui';
import MoneyInput from './MoneyInput';
import { monthLabel } from '../Goals/goalText';

export interface AllocateSheetProps {
  ym: string;
  goals: SavingsGoal[];
  /** Typed "I can save" per month, and the suggestion (income minus planned expenses) in the base currency. */
  typed: Record<string, number> | undefined;
  suggested: number;
  locale: string;
  toBase: Convert;
  fromBase: Convert;
  /** Formats an amount in the base currency / in a goal's currency. */
  format: (n: number) => string;
  formatGoal: (n: number, currency: string) => string;
  onSave: (amounts: Record<string, number>, typed: Record<string, number>) => void;
  onClose: () => void;
}

const stepFor = (n: number) => (n >= 1000 ? 100 : n >= 100 ? 25 : 10);

/** Allocate the month's "I can save" over the goals (frames 14-B, 14-B2, 14-C). Over-allocation only warns. */
export default function AllocateSheet({ ym, goals, typed, suggested, locale, toBase, fromBase, format, formatGoal, onSave, onClose }: AllocateSheetProps) {
  const { t } = useTranslation();
  const open = allocatableGoals(goals);
  const [canSave, setCan] = useState<number>(canSaveFor(typed, ym, suggested).amount);
  const [amounts, setAmounts] = useState<Record<string, number>>(() => Object.fromEntries(monthAllocation(open, ym, { amount: 0, typed: false }, toBase).lines.map((l) => [l.goalId, l.amount])));

  // Preview through the same pure function the card uses: the draft amounts applied to copies of the goals.
  const draftGoals = open.map((g) => ({ ...g, monthlyPlan: [{ month: `${ym}-01`, amount: amounts[g.id] ?? 0 }], actualPlan: [] }));
  const a = monthAllocation(draftGoals, ym, { amount: canSave, typed: true }, toBase);
  const set = (id: string, v: number) => setAmounts((m) => ({ ...m, [id]: Math.max(0, Math.round(v * 100) / 100) }));

  return (
    <ResponsiveModal
      open
      onClose={onClose}
      size="md"
      testId="allocate-sheet"
      title={t('goals.allocateTitle', { month: monthLabel(ym, locale) })}
      footer={(
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="primary" data-testid="allocate-save" onClick={() => onSave(amounts, setCanSave(typed, ym, canSave))}>{t('common.save')}</Button>
        </>
      )}
    >
      <div className="gl-form">
        <label className="gl-field">
          <span className="gl-field__label">{t('goals.iCanSave')}</span>
          <MoneyInput data-testid="allocate-cansave" style={{ width: '100%' }} min={0} value={canSave} onChange={setCan} inputMode="decimal" />
          <small className="gl-hint">{t('goals.suggested', { amount: format(suggested) })}{' '}
            <Button type="link" size="small" onClick={() => setCan(Math.round(suggested * 100) / 100)} data-testid="allocate-use-suggestion">{t('goals.useSuggestion')}</Button>
          </small>
        </label>

        <div className="gl-alloc-actions">
          <Button data-testid="allocate-split" disabled={open.length === 0} onClick={() => setAmounts(splitEvenly(goals, canSave, fromBase))}>{t('goals.splitEvenly')}</Button>
          <Button data-testid="allocate-clear" disabled={open.length === 0} onClick={() => setAmounts(clearAllocations(goals))}>{t('goals.clearAll')}</Button>
        </div>

        {open.length === 0 ? <p className="gl-hint">{t('goals.noOpenGoals')}</p> : (
          <ul className="gl-alloc-list">
            {open.map((g) => (
              <li key={g.id} className="gl-alloc-row" data-testid={`allocate-row-${g.id}`}>
                <span className="gl-alloc-row__name"><b>{g.title}</b><small>{g.currency}</small></span>
                <span className="gl-stepper">
                  <Button shape="circle" size="small" icon={<MinusOutlined />} aria-label={t('goals.less', { title: g.title })} data-testid={`allocate-minus-${g.id}`} onClick={() => set(g.id, (amounts[g.id] ?? 0) - stepFor(amounts[g.id] ?? 0))} />
                  <MoneyInput aria-label={g.title} data-testid={`allocate-input-${g.id}`} min={0} value={amounts[g.id] ?? 0} onChange={(v) => set(g.id, v)} inputMode="decimal" style={{ width: 110 }} />
                  <Button shape="circle" size="small" icon={<PlusOutlined />} aria-label={t('goals.more', { title: g.title })} data-testid={`allocate-plus-${g.id}`} onClick={() => set(g.id, (amounts[g.id] ?? 0) + stepFor(amounts[g.id] ?? 0))} />
                </span>
                <small className="gl-alloc-row__hint">{formatGoal(amounts[g.id] ?? 0, g.currency)}</small>
              </li>
            ))}
          </ul>
        )}

        <div className={`gl-alloc-sum${a.over > 0 ? ' is-over' : ''}`} data-testid="allocate-summary" aria-live="polite">
          <span>{t('goals.allocatedOf', { allocated: format(a.allocated), total: format(canSave) })}</span>
          {a.over > 0
            ? <b className="gl-alloc-sum__warn" role="alert" data-testid="allocate-over"><WarningOutlined /> {t('goals.overBy', { amount: format(a.over) })}</b>
            : <b data-testid="allocate-left">{t('goals.leftToAllocate', { amount: format(a.unallocated) })}</b>}
        </div>
        {a.over > 0 && <p className="gl-hint">{t('goals.overHint')}</p>}
      </div>
    </ResponsiveModal>
  );
}
