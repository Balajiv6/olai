import { useState } from 'react';
import { App, Button, DatePicker, Form, Input, InputNumber, Select } from 'antd';
import { CalendarOutlined, CheckCircleOutlined, PlusOutlined, WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs, { type Dayjs } from 'dayjs';
import type { SavingsGoal } from '../../types';
import { Chip, ResponsiveModal, SegmentedTabs } from '../ui';
import { useTheme } from '../../context/ThemeContext';
import Vessel from '../visuals/Vessel';
import MonthTile from './MonthTile';
import PlanSection from '../Goals/PlanSection';
import { horizonOf } from '../../utils/goals';
import {
  addGoalPlanMonth, evenPlan, goalMonthCells, goalMonthRows, goalOutlook, removeGoalMonth, renameGoalMonth,
  setGoalActual, setGoalPlanned, type GoalMonthRow,
} from '../../utils/savingsPlan';
import { validateGoalName, validateTargetAmount, validateSavedAmount } from '../../utils/validation';

export interface GoalFormValues {
  title: string;
  targetAmount: number;
  priority?: number;
  currency?: string;
  amountSavedSoFar?: number;
  isAchieved?: boolean;
  horizon?: 'this-year' | 'long-term';
  /** YYYY-MM-DD */
  targetDate?: string;
}

export interface GoalSheetProps {
  /** null = add mode. */
  goal: SavingsGoal | null;
  fc: (amount: number, currency?: string) => string;
  baseCurrencyCode: string;
  secondaryCurrencyCode: string;
  onClose: () => void;
  onSave: (values: GoalFormValues, existing: SavingsGoal | null) => Promise<void> | void;
  onDelete: (id: string) => void;
  onGoalChange: (goal: SavingsGoal) => void;
}

const ymOf = (iso: string) => dayjs(iso).format('YYYY-MM');

/** Chip + one hint line describing when a goal is reached (or why it is not). */
export function OutlookChip({ goal, fc }: { goal: SavingsGoal; fc: GoalSheetProps['fc'] }) {
  const { t } = useTranslation();
  const o = goalOutlook(goal);
  if (o.kind === 'achieved') return <Chip tone="ok" icon={<CheckCircleOutlined />} size="sm">{t('savings.achieved')}</Chip>;
  if (o.kind === 'by') return <Chip tone="info" icon={<CalendarOutlined />} size="sm">{t('savings.byMonth', { month: dayjs(o.month).format('MMM YYYY') })}</Chip>;
  if (o.kind === 'noPlan') return <Chip tone="warn" icon={<WarningOutlined />} size="sm">{t('savings.noPlan')}</Chip>;
  return <Chip tone="warn" icon={<WarningOutlined />} size="sm">{t('savings.shortBy', { amount: fc(o.shortfall, goal.currency) })}</Chip>;
}

export function OutlookHint({ goal, fc }: { goal: SavingsGoal; fc: GoalSheetProps['fc'] }) {
  const { t } = useTranslation();
  const o = goalOutlook(goal);
  if (o.kind === 'by') return <p className="sv-sheet__hint">{t('savings.reachesBy', { amount: fc(o.amount, goal.currency), month: dayjs(o.month).format('MMM YYYY') })}</p>;
  if (o.kind === 'noPlan') return <p className="sv-sheet__hint">{t('savings.noPlanHint')}</p>;
  if (o.kind === 'short') return <p className="sv-sheet__hint">{t('savings.shortHint', { amount: fc(o.shortfall, goal.currency) })}</p>;
  return null;
}

function GoalEditForm({ goal, baseCurrencyCode, secondaryCurrencyCode, onSave, onDelete, onClose }: Pick<GoalSheetProps, 'goal' | 'baseCurrencyCode' | 'secondaryCurrencyCode' | 'onSave' | 'onDelete' | 'onClose'>) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const [form] = Form.useForm<GoalFormValues>();

  const submit = async (values: GoalFormValues) => {
    await onSave(values, goal);
    onClose();
  };
  const confirmDelete = () => {
    if (!goal) return;
    modal.confirm({ title: t('savings.deleteGoal'), okText: t('common.delete'), cancelText: t('common.cancel'), okButtonProps: { danger: true }, onOk: () => { onDelete(goal.id); onClose(); } });
  };

  return (
    <Form
      form={form}
      layout="vertical"
      onFinish={submit}
      data-testid="goal-form"
      initialValues={goal
        ? { title: goal.title, targetAmount: goal.targetAmount, priority: goal.priority, currency: goal.currency, amountSavedSoFar: goal.amountSavedSoFar, isAchieved: goal.isAchieved, horizon: horizonOf(goal, new Date()), targetDate: goal.targetDate }
        : { currency: baseCurrencyCode, priority: 0, horizon: 'this-year' }}
    >
      <Form.Item
        name="title"
        label={t('savings.goalName')}
        rules={[
          { required: true, message: t('savings.goalNameReq') },
          { validator: (_, value) => { if (!value) return Promise.resolve(); const r = validateGoalName(value); return r.isValid ? Promise.resolve() : Promise.reject(new Error(r.error)); } },
        ]}
      >
        <Input placeholder={t('savings.goalNamePh')} />
      </Form.Item>
      <Form.Item
        name="targetAmount"
        label={t('savings.target')}
        rules={[
          { required: true, message: t('savings.targetReq') },
          { validator: (_, value) => { if (value === undefined || value === null) return Promise.resolve(); const r = validateTargetAmount(value); return r.isValid ? Promise.resolve() : Promise.reject(new Error(r.error)); } },
        ]}
      >
        <InputNumber style={{ width: '100%' }} min={0} precision={2} inputMode="decimal" />
      </Form.Item>
      <Form.Item name="currency" label={t('savings.currency')}>
        <Select showSearch optionFilterProp="label" options={[baseCurrencyCode, secondaryCurrencyCode].map((code) => ({ value: code, label: code }))} />
      </Form.Item>
      <Form.Item name="horizon" label={t('goals.horizon')}>
        <Select data-testid="goal-horizon" options={[{ value: 'this-year', label: t('goals.thisYear') }, { value: 'long-term', label: t('goals.longTerm') }]} />
      </Form.Item>
      <Form.Item
        name="targetDate"
        label={t('goals.targetDateOptional')}
        getValueProps={(v: string | undefined) => ({ value: v ? dayjs(v) : null })}
        normalize={(d: Dayjs | null) => (d ? d.format('YYYY-MM-DD') : undefined)}
      >
        <DatePicker style={{ width: '100%' }} data-testid="goal-target-date" />
      </Form.Item>
      <Form.Item name="priority" label={t('savings.priority')}>
        <InputNumber style={{ width: '100%' }} min={0} max={10} precision={0} inputMode="numeric" />
      </Form.Item>
      {goal && (
        <>
          <Form.Item
            name="amountSavedSoFar"
            label={t('savings.savedSoFar')}
            rules={[{
              validator: (_, value) => {
                if (value === undefined || value === null) return Promise.resolve();
                const target = form.getFieldValue('targetAmount');
                if (target === undefined) return Promise.resolve();
                const r = validateSavedAmount(value, target);
                return r.isValid ? Promise.resolve() : Promise.reject(new Error(r.error));
              },
            }]}
          >
            <InputNumber style={{ width: '100%' }} min={0} precision={2} inputMode="decimal" />
          </Form.Item>
          <Form.Item name="isAchieved" label={t('savings.markAchieved')}>
            <Select options={[{ value: true, label: t('common.yes') }, { value: false, label: t('common.no') }]} />
          </Form.Item>
        </>
      )}
      <div className="sv-form-actions">
        {goal && <Button danger data-testid="goal-delete" onClick={confirmDelete}>{t('common.delete')}</Button>}
        <div className="sv-form-actions__main">
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="primary" htmlType="submit" data-testid="goal-save">{t('common.save')}</Button>
        </div>
      </div>
    </Form>
  );
}

interface MonthEditProps {
  goal: SavingsGoal;
  /** null = add a new month. */
  row: GoalMonthRow | null;
  /** Month (ISO) preselected when adding. */
  defaultMonth?: string;
  fc: GoalSheetProps['fc'];
  onClose: () => void;
  onChange: (goal: SavingsGoal) => void;
}

export function MonthEditModal({ goal, row, defaultMonth, fc, onClose, onChange }: MonthEditProps) {
  const { t } = useTranslation();
  const { modal, message } = App.useApp();
  const [month, setMonth] = useState<Dayjs | null>(row ? dayjs(row.month) : defaultMonth ? dayjs(defaultMonth) : dayjs().startOf('month'));
  const [planned, setPlanned] = useState<number>(row?.planned ?? 0);
  const [actual, setActual] = useState<number>(row?.actual ?? 0);

  const save = () => {
    if (!month) { message.warning(t('savings.selectMonth')); return; }
    let next = goal;
    if (row) {
      if (planned !== row.planned) next = setGoalPlanned(next, row.month, planned);
      if (actual !== row.actual) next = setGoalActual(next, row.month, actual);
      if (month.format('YYYY-MM') !== ymOf(row.month)) next = renameGoalMonth(next, row.month, month.startOf('month').toISOString());
    } else {
      next = addGoalPlanMonth(next, month.startOf('month').toISOString(), planned);
    }
    onChange(next);
    onClose();
  };
  const remove = () => {
    if (!row) return;
    modal.confirm({
      title: t('savings.removeMonth'), okText: t('common.delete'), cancelText: t('common.cancel'), okButtonProps: { danger: true },
      onOk: () => { onChange(removeGoalMonth(goal, row.month)); onClose(); },
    });
  };

  return (
    <ResponsiveModal
      open
      onClose={onClose}
      size="sm"
      testId="goal-month-edit"
      title={row ? t('savings.planFor', { month: dayjs(row.month).format('MMM YYYY') }) : t('savings.addMonth')}
      footer={(
        <>
          {row && <Button danger data-testid="goal-month-delete" onClick={remove}>{t('common.delete')}</Button>}
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="primary" data-testid="goal-month-save" onClick={save}>{t('common.save')}</Button>
        </>
      )}
    >
      <Form layout="vertical">
        <Form.Item label={t('savings.month')}>
          <DatePicker picker="month" allowClear={false} value={month} onChange={setMonth} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item label={t('savings.plannedAmount')}>
          <InputNumber data-testid="goal-month-planned" style={{ width: '100%' }} min={0} value={planned} onChange={(v) => setPlanned(v ?? 0)} inputMode="decimal" />
        </Form.Item>
        {row && (
          <Form.Item label={t('savings.savedAmount')} extra={fc(actual, goal.currency)}>
            <InputNumber data-testid="goal-month-actual" style={{ width: '100%' }} min={0} value={actual} onChange={(v) => setActual(v ?? 0)} inputMode="decimal" />
          </Form.Item>
        )}
      </Form>
    </ResponsiveModal>
  );
}

export default function GoalSheet(props: GoalSheetProps) {
  const { goal, fc, onClose, onGoalChange } = props;
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [tab, setTab] = useState<'plan' | 'edit'>('plan');
  const [monthEdit, setMonthEdit] = useState<{ row: GoalMonthRow | null; defaultMonth?: string } | null>(null);

  const today = new Date();
  const locale = i18n.language;
  const rows = goal ? goalMonthRows(goal) : [];
  const cells = goal ? goalMonthCells(goal, today) : [];
  const outlook = goal ? goalOutlook(goal) : null;
  let needed: { amount: number; month: string } | null = null;
  if (goal && outlook?.kind === 'by') {
    const cur = dayjs(today).format('YYYY-MM');
    const by = dayjs(outlook.month).format('YYYY-MM');
    const n = Math.max(1, dayjs(`${by}-01`).diff(dayjs(`${cur}-01`), 'month') + 1);
    const first = evenPlan(goal.remainingAmount, cur, n)[0];
    if (first) needed = { amount: first.amount, month: dayjs(outlook.month).format('MMM YYYY') };
  }

  return (
    <>
      <ResponsiveModal open onClose={onClose} size="lg" testId="goal-sheet" title={goal ? goal.title : t('savings.addGoal')}>
        <div className="sv-sheet">
          {goal && (
            <SegmentedTabs
              ariaLabel={goal.title}
              value={tab}
              onChange={(v) => setTab(v as 'plan' | 'edit')}
              options={[{ value: 'plan', label: t('savings.planTab') }, { value: 'edit', label: t('savings.editTab') }]}
            />
          )}

          {(!goal || tab === 'edit') ? (
            <GoalEditForm goal={goal} baseCurrencyCode={props.baseCurrencyCode} secondaryCurrencyCode={props.secondaryCurrencyCode} onSave={props.onSave} onDelete={props.onDelete} onClose={onClose} />
          ) : (
            <>
              <div className="sv-sheet__summary" data-testid="goal-summary">
                <div className="sv-sheet__vessel">
                  <Vessel name={goal.title} saved={goal.amountSavedSoFar} target={goal.targetAmount} skin={theme.config.skin} format={(n) => fc(n, goal.currency)} size={120} />
                </div>
                <div className="sv-sheet__summarytext">
                  <span>{fc(goal.amountSavedSoFar, goal.currency)} / {fc(goal.targetAmount, goal.currency)}</span>
                  <div><OutlookChip goal={goal} fc={fc} /></div>
                  <OutlookHint goal={goal} fc={fc} />
                  {needed && <p className="sv-sheet__hint" data-testid="goal-needed">{t('savingsV10.neededPerMonth', { amount: fc(needed.amount, goal.currency), month: needed.month })}</p>}
                </div>
              </div>

              <div className="sv-sheet__row">
                <h3 className="sv-sheet__title">{t('savings.planChart')}</h3>
              </div>

              {rows.length === 0 && <p className="sv-sheet__hint" data-testid="goal-no-months">{t('savings.noMonths')}</p>}
              <div data-testid="goal-plan-chart">
                <ul role="list" className="sv-tiles sv-tiles--goal is-ready">
                  {cells.map((c, i) => (
                    <MonthTile
                      key={c.ym}
                      cell={c}
                      scope="goal"
                      locale={locale}
                      format={(n) => fc(n, goal.currency)}
                      index={i}
                      testId={`goal-plan-tile-${c.ym}`}
                      onOpen={(ym) => setMonthEdit({ row: rows.find((r) => ymOf(r.month) === ym) ?? null, defaultMonth: dayjs(`${ym}-01`).startOf('month').toISOString() })}
                    />
                  ))}
                  <li className="sv-tiles__item">
                    <button type="button" className="sv-tile sv-tile--add" data-testid="goal-add-month" aria-label={t('savings.addMonth')} onClick={() => setMonthEdit({ row: null })}>
                      <PlusOutlined />
                    </button>
                  </li>
                </ul>
              </div>

              <PlanSection goal={goal} locale={locale} today={today} />
            </>
          )}
        </div>
      </ResponsiveModal>
      {goal && monthEdit && (
        <MonthEditModal key={monthEdit.row?.month ?? monthEdit.defaultMonth ?? 'new'} goal={goal} row={monthEdit.row} defaultMonth={monthEdit.defaultMonth} fc={fc} onClose={() => setMonthEdit(null)} onChange={onGoalChange} />
      )}
    </>
  );
}
