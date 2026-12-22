import { useState } from 'react';
import { AutoComplete, Button, DatePicker, Input, InputNumber, Select } from 'antd';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import type { Goal, GoalHorizon, GoalStyle } from '../../types';
import { newGoal, startYm, suggestCheckpoints } from '../../utils/goals';
import { ResponsiveModal, SegmentedTabs } from '../ui';

export interface GoalFormSheetProps {
  area: 'fitness' | 'personal';
  /** null = add. */
  goal: Goal | null;
  /** Personal categories already in use. */
  categories: string[];
  today: Date;
  onSave: (goal: Goal) => void;
  onDelete?: () => void;
  onClose: () => void;
}

const METRICS = [
  { value: 'weight', unit: 'kg' },
  { value: 'run', unit: 'km' },
  { value: 'custom', unit: '' },
];

/** Add / edit goal sheet for Fitness and Personal (frame 07-B): name, category or metric, style, horizon and date. */
export default function GoalFormSheet({ area, goal, categories, today, onSave, onDelete, onClose }: GoalFormSheetProps) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(goal?.title ?? '');
  const [category, setCategory] = useState(goal?.category ?? '');
  const [metric, setMetric] = useState(goal?.metric ?? (area === 'fitness' ? 'weight' : 'custom'));
  const [style, setStyle] = useState<GoalStyle>(goal?.style ?? (area === 'fitness' ? 'measured' : 'milestone'));
  const [horizon, setHorizon] = useState<GoalHorizon>(goal?.horizon ?? 'this-year');
  const [targetDate, setTargetDate] = useState<string | undefined>(goal?.targetDate);
  const [unit, setUnit] = useState(goal?.unit ?? (area === 'fitness' ? 'kg' : ''));
  const [startValue, setStartValue] = useState<number | null>(goal?.startValue ?? null);
  const [targetValue, setTargetValue] = useState<number | null>(goal?.targetValue ?? null);
  const [perWeek, setPerWeek] = useState<number | null>(goal?.habitPerWeek ?? 3);
  const [error, setError] = useState('');

  const save = () => {
    if (!title.trim()) { setError(t('goals.nameReq')); return; }
    if (horizon === 'long-term' && !targetDate) { setError(t('goals.dateReq')); return; }
    if (style === 'measured' && targetValue === null) { setError(t('goals.targetValueReq')); return; }
    const measured = style === 'measured';
    const base: Goal = goal ?? newGoal({ title, area, today, startDate: dayjs(today).format('YYYY-MM-DD') });
    const next: Goal = {
      ...base, title: title.trim(), style, horizon, targetDate: targetDate || undefined,
      category: area === 'personal' ? category.trim() || undefined : undefined,
      metric: area === 'fitness' ? metric : undefined,
      unit: measured ? unit.trim() || undefined : undefined,
      startValue: measured ? startValue ?? undefined : undefined,
      targetValue: measured ? targetValue ?? undefined : undefined,
      currentValue: measured ? base.currentValue ?? startValue ?? undefined : undefined,
      habitPerWeek: style === 'habit' ? perWeek ?? 3 : undefined,
    };
    const from = startYm(next);
    if (horizon === 'long-term' && measured && targetDate && from && targetValue !== null && !(next.checkpoints || []).length) {
      next.checkpoints = suggestCheckpoints(from, targetDate.slice(0, 7), targetValue - (startValue ?? 0)).map((c) => ({ ...c, value: c.value + (startValue ?? 0) }));
    }
    onSave(next);
  };

  return (
    <ResponsiveModal
      open
      onClose={onClose}
      size="md"
      testId="goal-form-sheet"
      title={goal ? t('goals.editGoal') : t('goals.addGoal')}
      footer={(
        <>
          {goal && onDelete && <Button danger data-testid="goal-form-delete" onClick={onDelete}>{t('common.delete')}</Button>}
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="primary" data-testid="goal-form-save" onClick={save}>{t('common.save')}</Button>
        </>
      )}
    >
      <div className="gl-form">
        <label className="gl-field">
          <span className="gl-field__label">{t('goals.name')}</span>
          <Input data-testid="goal-form-name" value={title} maxLength={80} placeholder={t(area === 'fitness' ? 'goals.namePhFitness' : 'goals.namePhPersonal')} onChange={(e) => { setTitle(e.target.value); setError(''); }} autoFocus />
        </label>

        {area === 'personal' && (
          <label className="gl-field">
            <span className="gl-field__label">{t('goals.category')}</span>
            <AutoComplete data-testid="goal-form-category" value={category} onChange={setCategory} options={categories.map((c) => ({ value: c }))} placeholder={t('goals.categoryPh')} />
          </label>
        )}
        {area === 'fitness' && (
          <label className="gl-field">
            <span className="gl-field__label">{t('goals.metric')}</span>
            <Select
              data-testid="goal-form-metric"
              value={metric}
              onChange={(v) => { setMetric(v); const m = METRICS.find((x) => x.value === v); if (m && m.unit) setUnit(m.unit); }}
              options={METRICS.map((m) => ({ value: m.value, label: t(`goals.metric_${m.value}`) }))}
            />
          </label>
        )}

        <div className="gl-field">
          <span className="gl-field__label">{t('goals.progressStyle')}</span>
          <SegmentedTabs
            ariaLabel={t('goals.progressStyle')}
            size="sm"
            value={style}
            onChange={(v) => setStyle(v as GoalStyle)}
            options={[
              { value: 'measured', label: t('goals.styleMeasured'), testId: 'goal-style-measured' },
              { value: 'milestone', label: t('goals.styleMilestone'), testId: 'goal-style-milestone' },
              { value: 'habit', label: t('goals.styleHabit'), testId: 'goal-style-habit' },
            ]}
          />
          <small className="gl-hint">{t(`goals.style_${style}_hint`)}</small>
        </div>

        {style === 'measured' && (
          <>
            <div className="gl-field-row">
              <label className="gl-field"><span className="gl-field__label">{t('goals.startValue')}</span>
                <InputNumber data-testid="goal-form-start" style={{ width: '100%' }} value={startValue} onChange={setStartValue} inputMode="decimal" />
              </label>
              <label className="gl-field"><span className="gl-field__label">{t('goals.targetValue')}</span>
                <InputNumber data-testid="goal-form-target" style={{ width: '100%' }} value={targetValue} onChange={(v) => { setTargetValue(v); setError(''); }} inputMode="decimal" />
              </label>
              <label className="gl-field"><span className="gl-field__label">{t('goals.unit')}</span>
                <Input data-testid="goal-form-unit" value={unit} maxLength={12} onChange={(e) => setUnit(e.target.value)} />
              </label>
            </div>
            {metric === 'weight' && area === 'fitness' && <small className="gl-hint">{t('goals.weightReads')}</small>}
          </>
        )}
        {style === 'habit' && (
          <label className="gl-field"><span className="gl-field__label">{t('goals.perWeek')}</span>
            <InputNumber data-testid="goal-form-perweek" style={{ width: '100%' }} min={1} max={7} precision={0} value={perWeek} onChange={setPerWeek} inputMode="numeric" />
          </label>
        )}

        <div className="gl-field">
          <span className="gl-field__label">{t('goals.horizon')}</span>
          <SegmentedTabs
            ariaLabel={t('goals.horizon')}
            size="sm"
            value={horizon}
            onChange={(v) => { setHorizon(v as GoalHorizon); setError(''); }}
            options={[{ value: 'this-year', label: t('goals.thisYear'), testId: 'goal-horizon-this-year' }, { value: 'long-term', label: t('goals.longTerm'), testId: 'goal-horizon-long-term' }]}
          />
        </div>
        <label className="gl-field">
          <span className="gl-field__label">{horizon === 'long-term' ? t('goals.targetDate') : t('goals.targetDateOptional')}</span>
          <DatePicker
            data-testid="goal-form-date"
            style={{ width: '100%' }}
            value={targetDate ? dayjs(targetDate) : null}
            allowClear={horizon !== 'long-term'}
            onChange={(d) => { setTargetDate(d ? d.format('YYYY-MM-DD') : undefined); setError(''); }}
          />
        </label>
        {error && <p className="gl-error" role="alert" data-testid="goal-form-error">{error}</p>}
      </div>
    </ResponsiveModal>
  );
}
