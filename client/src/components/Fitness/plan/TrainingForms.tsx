import { useState } from 'react';
import { Button, Checkbox, Input, InputNumber } from 'antd';
import { useTranslation } from 'react-i18next';
import FormField from '../../shared/FormField';
import type { TrainingDay, TrainingExercise } from '../../../types';
import { PLAN_CAPS } from '../../../utils/diet/sanitize';
import { parseDayKey, weekKeys } from '../../../utils/fitnessHub';

interface ExProps { initial?: TrainingExercise; onSave: (e: Omit<TrainingExercise, 'id'>) => void; onDelete?: () => void; onCancel: () => void }

/** Exercise: name, sets, reps (text such as 8-12), rest in seconds, notes. */
export function ExerciseFormView({ initial, onSave, onDelete, onCancel }: ExProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial?.name ?? '');
  const [sets, setSets] = useState<number | null>(initial?.sets ?? 3);
  const [reps, setReps] = useState(initial?.reps ?? '8-12');
  const [rest, setRest] = useState<number | null>(initial?.restSec ?? 90);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [err, setErr] = useState('');
  const save = () => {
    const nm = name.trim().slice(0, PLAN_CAPS.name);
    if (!nm) { setErr(t('dietPlan.errExerciseName')); return; }
    if (!sets || sets < 1 || sets > 20) { setErr(t('dietPlan.errSets')); return; }
    onSave({
      name: nm, sets: Math.round(sets), reps: reps.trim().slice(0, PLAN_CAPS.reps),
      ...(rest && rest > 0 ? { restSec: Math.min(900, Math.round(rest)) } : {}),
      ...(notes.trim() ? { notes: notes.trim().slice(0, PLAN_CAPS.note) } : {}),
      ...(initial?.group ? { group: initial.group } : {}),
    });
  };
  return (
    <div className="ft-sheet fp-form" data-testid="exercise-form">
      <FormField label={t('dietPlan.exerciseName')} htmlFor="ex-name" required>
        <Input id="ex-name" value={name} maxLength={PLAN_CAPS.name} data-testid="ex-name" onChange={(e) => { setErr(''); setName(e.target.value); }} />
      </FormField>
      <div className="fp-grid">
        <FormField label={t('dietPlan.sets')} htmlFor="ex-sets">
          <InputNumber id="ex-sets" value={sets} min={1} max={20} inputMode="numeric" data-testid="ex-sets" onChange={(v) => { setErr(''); setSets(typeof v === 'number' ? v : null); }} />
        </FormField>
        <FormField label={t('dietPlan.reps')} htmlFor="ex-reps">
          <Input id="ex-reps" value={reps} maxLength={PLAN_CAPS.reps} data-testid="ex-reps" onChange={(e) => setReps(e.target.value)} />
        </FormField>
        <FormField label={t('dietPlan.restSec')} htmlFor="ex-rest">
          <InputNumber id="ex-rest" value={rest} min={0} max={900} step={15} inputMode="numeric" suffix="s" data-testid="ex-rest" onChange={(v) => setRest(typeof v === 'number' ? v : null)} />
        </FormField>
      </div>
      <FormField label={t('dietPlan.notes')} htmlFor="ex-notes">
        <Input.TextArea id="ex-notes" value={notes} maxLength={PLAN_CAPS.note} autoSize={{ minRows: 2, maxRows: 4 }} data-testid="ex-notes" onChange={(e) => setNotes(e.target.value)} />
      </FormField>
      {err && <span className="ft-err" role="alert" data-testid="ex-error">{err}</span>}
      <p className="ft-muted">{t('dietPlan.historyKept')}</p>
      <div className="pp-form-actions">
        {onDelete && <Button danger className="pp-form-actions__danger" onClick={onDelete} data-testid="ex-delete">{t('common.delete')}</Button>}
        <Button onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="primary" onClick={save} data-testid="ex-save">{t('common.save')}</Button>
      </div>
    </div>
  );
}

interface DayProps { initial?: TrainingDay; now: Date; locale: string; onSave: (d: { name: string; weekdays: number[] }) => void; onDelete?: () => void; onCancel: () => void }

/** Training day: name and the weekdays it is planned on. */
export function TrainingDayFormView({ initial, now, locale, onSave, onDelete, onCancel }: DayProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial?.name ?? '');
  const [weekdays, setWeekdays] = useState<number[]>(initial?.weekdays ?? []);
  const [err, setErr] = useState('');
  const week = weekKeys(now);
  const save = () => {
    const nm = name.trim().slice(0, PLAN_CAPS.name);
    if (!nm) { setErr(t('fitnessHub.workoutNameRequired')); return; }
    onSave({ name: nm, weekdays: [...weekdays].sort((a, b) => a - b) });
  };
  return (
    <div className="ft-sheet fp-form" data-testid="tday-form">
      <FormField label={t('fitnessHub.workoutName')} htmlFor="td-name" required error={err || undefined}>
        <Input id="td-name" value={name} maxLength={PLAN_CAPS.name} data-testid="td-name" onChange={(e) => { setErr(''); setName(e.target.value); }} />
      </FormField>
      <fieldset className="fp-fieldset">
        <legend className="pp-field__label">{t('dietPlan.plannedOn')}</legend>
        <ul className="ft-assign">
          {week.map((k, i) => (
            <li key={k}>
              <Checkbox checked={weekdays.includes(i + 1)} data-testid={`td-wd-${i + 1}`}
                onChange={(e) => setWeekdays((w) => (e.target.checked ? [...w, i + 1] : w.filter((x) => x !== i + 1)))}>
                {new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(parseDayKey(k))}
              </Checkbox>
            </li>
          ))}
        </ul>
      </fieldset>
      <div className="pp-form-actions">
        {onDelete && <Button danger className="pp-form-actions__danger" onClick={onDelete} data-testid="td-delete">{t('common.delete')}</Button>}
        <Button onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="primary" onClick={save} data-testid="td-save">{t('common.save')}</Button>
      </div>
    </div>
  );
}
