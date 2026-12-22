import { useState, type ReactElement } from 'react';
import { Button, DatePicker, Input, InputNumber } from 'antd';
import { AimOutlined, CheckCircleFilled, FlagOutlined, LockOutlined, ProfileOutlined, WalletOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import type { PlanStepKind } from '../../types';
import { ResponsiveModal, SegmentedTabs } from '../ui';
import type { StepInput, StepView } from '../../utils/goals';

type When = 'month' | 'date' | 'none';

export interface StepSheetProps {
  /** null = add. */
  step: StepView | null;
  /** Amount steps are for money goals only. */
  allowAmount: boolean;
  /** Unit hint for target steps. */
  unit?: string;
  /** Month preselected when adding (YYYY-MM). */
  defaultYm: string;
  onSave: (input: StepInput) => void;
  onDelete?: () => void;
  onClose: () => void;
}

const KINDS: { kind: PlanStepKind; icon: ReactElement; label: string; hint: string }[] = [
  { kind: 'step', icon: <FlagOutlined />, label: 'goals.kindStep', hint: 'goals.kindStepHint' },
  { kind: 'task', icon: <ProfileOutlined />, label: 'goals.kindTask', hint: 'goals.kindTaskHint' },
  { kind: 'amount', icon: <WalletOutlined />, label: 'goals.kindAmount', hint: 'goals.kindAmountHint' },
  { kind: 'target', icon: <AimOutlined />, label: 'goals.kindTarget', hint: 'goals.kindTargetHint' },
];

/** Add or edit one plan step (frame 15-D): title first, when (month, date, no date), kind, and the kind's own field. */
export default function StepSheet({ step, allowAmount, unit, defaultYm, onSave, onDelete, onClose }: StepSheetProps) {
  const { t } = useTranslation();
  const editing = !!step;
  const [title, setTitle] = useState(step?.title ?? '');
  const [kind, setKind] = useState<PlanStepKind>(step?.kind ?? 'step');
  const [when, setWhen] = useState<When>(step?.date ? 'date' : step?.ym ? 'month' : editing ? 'none' : 'month');
  const [ym, setYm] = useState(step?.ym ?? step?.date?.slice(0, 7) ?? defaultYm);
  const [date, setDate] = useState(step?.date ?? `${defaultYm}-01`);
  const [value, setValue] = useState<number | null>(step?.value ?? null);
  const [amount, setAmount] = useState<number | null>(step?.amount ?? null);
  const [error, setError] = useState('');

  const save = () => {
    if (kind !== 'amount' && !title.trim()) { setError(t('goals.stepTitleReq')); return; }
    if (kind === 'amount' && !(Number(amount) > 0)) { setError(t('goals.amountReq')); return; }
    if (kind === 'target' && value === null) { setError(t('goals.valueReq')); return; }
    const effYm = kind === 'amount' ? ym : when === 'month' ? ym : undefined;
    onSave({
      title: title.trim(), kind, ym: effYm, date: kind !== 'amount' && when === 'date' ? date : undefined,
      value: kind === 'target' ? Number(value) : undefined, amount: kind === 'amount' ? Number(amount) : undefined,
    });
  };

  const whenOptions = [
    { value: 'month', label: t('goals.whenMonth') },
    { value: 'date', label: t('goals.whenDate') },
    { value: 'none', label: t('goals.whenNone') },
  ];

  return (
    <ResponsiveModal
      open
      onClose={onClose}
      size="sm"
      testId="step-sheet"
      title={editing ? t('goals.editStep') : t('goals.addStep')}
      footer={(
        <>
          {editing && onDelete && <Button danger data-testid="step-delete" onClick={onDelete}>{t('common.delete')}</Button>}
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="primary" data-testid="step-save" onClick={save}>{editing ? t('common.save') : t('goals.addStep')}</Button>
        </>
      )}
    >
      <div className="gl-form">
        {kind !== 'amount' && (
          <label className="gl-field">
            <span className="gl-field__label">{t('goals.stepTitle')}</span>
            <Input data-testid="step-title" value={title} maxLength={120} placeholder={t('goals.stepTitlePh')} onChange={(e) => { setTitle(e.target.value); setError(''); }} autoFocus />
          </label>
        )}

        {kind !== 'amount' && (
          <div className="gl-field">
            <span className="gl-field__label">{t('goals.when')}</span>
            <SegmentedTabs ariaLabel={t('goals.when')} size="sm" value={when} onChange={(v) => setWhen(v as When)} options={whenOptions.map((o) => ({ ...o, testId: `step-when-${o.value}` }))} />
          </div>
        )}
        {(kind === 'amount' || when === 'month') && (
          <DatePicker picker="month" allowClear={false} value={dayjs(`${ym}-01`)} onChange={(d) => d && setYm(d.format('YYYY-MM'))} style={{ width: '100%' }} data-testid="step-month" />
        )}
        {kind !== 'amount' && when === 'date' && (
          <DatePicker allowClear={false} value={dayjs(date)} onChange={(d) => d && setDate(d.format('YYYY-MM-DD'))} style={{ width: '100%' }} data-testid="step-date" />
        )}

        {!editing && (
          <div className="gl-field" role="radiogroup" aria-label={t('goals.kind')}>
            <span className="gl-field__label">{t('goals.kind')}</span>
            <div className="gl-kinds">
              {KINDS.map((k) => {
                const locked = k.kind === 'amount' && !allowAmount;
                const on = kind === k.kind;
                return (
                  <button
                    key={k.kind}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={locked}
                    className={`gl-kind${on ? ' is-on' : ''}`}
                    data-testid={`step-kind-${k.kind}`}
                    onClick={() => { setKind(k.kind); setError(''); }}
                  >
                    <span className="gl-kind__icon" aria-hidden="true">{locked ? <LockOutlined /> : k.icon}</span>
                    <span className="gl-kind__text"><b>{t(k.label)}</b><small>{locked ? t('goals.kindAmountLocked') : t(k.hint)}</small></span>
                    {on && <CheckCircleFilled className="gl-kind__tick" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {kind === 'target' && (
          <label className="gl-field">
            <span className="gl-field__label">{t('goals.valueToReach')}{unit ? ` (${unit})` : ''}</span>
            <InputNumber data-testid="step-value" style={{ width: '100%' }} value={value} onChange={(v) => { setValue(v); setError(''); }} inputMode="decimal" />
          </label>
        )}
        {kind === 'amount' && (
          <label className="gl-field">
            <span className="gl-field__label">{t('goals.plannedAmount')}</span>
            <InputNumber data-testid="step-amount" style={{ width: '100%' }} min={0} value={amount} onChange={(v) => { setAmount(v); setError(''); }} inputMode="decimal" />
          </label>
        )}
        {kind === 'task' && <p className="gl-hint">{t('goals.kindTaskNote')}</p>}
        {error && <p className="gl-error" role="alert" data-testid="step-error">{error}</p>}
      </div>
    </ResponsiveModal>
  );
}
