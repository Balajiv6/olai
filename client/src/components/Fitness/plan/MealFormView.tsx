import { useState } from 'react';
import { Button, Input, TimePicker } from 'antd';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import FormField from '../../shared/FormField';
import type { PlanMeal } from '../../../types';
import { PLAN_CAPS } from '../../../utils/diet/sanitize';

interface Props { initial?: PlanMeal; onSave: (meal: { name: string; time?: string }) => void; onDelete?: () => void; onCancel: () => void }

/** Meal name and clock time; foods are edited from the meal list. */
export default function MealFormView({ initial, onSave, onDelete, onCancel }: Props) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial?.name ?? '');
  const [time, setTime] = useState<string | undefined>(initial?.time ?? '12:00');
  const [err, setErr] = useState('');
  const save = () => {
    const nm = name.trim().slice(0, PLAN_CAPS.name);
    if (!nm) { setErr(t('dietPlan.errMealName')); return; }
    onSave({ name: nm, ...(time ? { time } : {}) });
  };
  return (
    <div className="ft-sheet fp-form" data-testid="meal-form">
      <FormField label={t('dietPlan.mealName')} htmlFor="mf-name" required error={err || undefined}>
        <Input id="mf-name" value={name} maxLength={PLAN_CAPS.name} status={err ? 'error' : undefined} data-testid="mf-name"
          onChange={(e) => { setErr(''); setName(e.target.value); }} />
      </FormField>
      <FormField label={t('dietPlan.mealTime')} htmlFor="mf-time">
        <TimePicker id="mf-time" format="HH:mm" minuteStep={5} needConfirm={false} data-testid="mf-time"
          value={time ? dayjs(`2000-01-01 ${time}`) : null} onChange={(v) => setTime(v ? v.format('HH:mm') : undefined)} />
      </FormField>
      <div className="pp-form-actions">
        {onDelete && <Button danger className="pp-form-actions__danger" onClick={onDelete} data-testid="mf-delete">{t('common.delete')}</Button>}
        <Button onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="primary" onClick={save} data-testid="mf-save">{t('common.save')}</Button>
      </div>
    </div>
  );
}
