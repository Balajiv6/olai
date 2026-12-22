import { useState } from 'react';
import { App, Button, Input } from 'antd';
import { useTranslation } from 'react-i18next';
import FormField from '../shared/FormField';
import type { WorkoutExercise } from '../../types';

const { TextArea } = Input;

type Errors = Partial<Record<'exerciseName' | 'set' | 'reps', string>>;
interface Draft { exerciseName: string; weight: string; height: string; set: string; reps: string; executionNotes: string }

interface Props {
  initial?: WorkoutExercise;
  onSave: (exercise: WorkoutExercise) => void;
  onDelete?: () => void;
  onCancel: () => void;
}

/** The exercise form (same fields and validation as before), shown inside the Workout sheet instead of a second modal. */
export default function ExerciseEditor({ initial, onSave, onDelete, onCancel }: Props) {
  const { message } = App.useApp();
  const { t } = useTranslation();
  const [draft, setDraft] = useState<Draft>({
    exerciseName: initial?.type || '', weight: initial?.weight || '', height: initial?.height || '',
    set: initial?.sets || '', reps: initial?.reps || '', executionNotes: initial?.notes || '',
  });
  const [errors, setErrors] = useState<Errors>({});
  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const clear = (k: keyof Errors) => setErrors((e) => ({ ...e, [k]: undefined }));

  const save = () => {
    const next: Errors = {};
    if (!draft.exerciseName.trim()) next.exerciseName = t('fitnessPage.wNameRequired');
    if (!draft.set.trim()) next.set = t('fitnessPage.wSetRequired');
    if (!draft.reps.trim()) next.reps = t('fitnessPage.wRepsRequired');
    if (Object.keys(next).length > 0) {
      setErrors(next);
      message.error(t('fitnessPage.wFillRequired'));
      return;
    }
    onSave({ type: draft.exerciseName.trim(), weight: draft.weight || '', height: draft.height || '', sets: draft.set || '', reps: draft.reps || '', notes: draft.executionNotes || '' });
  };

  return (
    <div className="pp-fit-form" data-testid="exercise-form">
      <FormField label={t('fitnessPage.wExerciseName')} required error={errors.exerciseName} htmlFor="ex-name">
        <Input id="ex-name" value={draft.exerciseName} onChange={(e) => { patch({ exerciseName: e.target.value }); clear('exerciseName'); }} placeholder={t('fitnessPage.wExercisePlaceholder')} status={errors.exerciseName ? 'error' : undefined} />
      </FormField>
      <div className="pp-field-row">
        <FormField label={t('fitnessPage.wWeight')} htmlFor="ex-weight">
          <Input id="ex-weight" value={draft.weight} onChange={(e) => patch({ weight: e.target.value })} placeholder={t('fitnessPage.wWeightPlaceholder')} />
        </FormField>
        <FormField label={t('fitnessPage.wHeight')} htmlFor="ex-height">
          <Input id="ex-height" value={draft.height} onChange={(e) => patch({ height: e.target.value })} placeholder={t('fitnessPage.wHeightPlaceholder')} />
        </FormField>
      </div>
      <div className="pp-field-row">
        <FormField label={t('fitnessPage.wSet')} required error={errors.set} htmlFor="ex-set">
          <Input id="ex-set" value={draft.set} onChange={(e) => { patch({ set: e.target.value }); clear('set'); }} placeholder={t('fitnessPage.wSetPlaceholder')} status={errors.set ? 'error' : undefined} />
        </FormField>
        <FormField label={t('fitnessPage.wReps')} required error={errors.reps} htmlFor="ex-reps">
          <Input id="ex-reps" value={draft.reps} onChange={(e) => { patch({ reps: e.target.value }); clear('reps'); }} placeholder={t('fitnessPage.wRepsPlaceholder')} status={errors.reps ? 'error' : undefined} />
        </FormField>
      </div>
      <FormField label={t('fitnessPage.wNotes')} htmlFor="ex-notes">
        <TextArea id="ex-notes" rows={3} value={draft.executionNotes} onChange={(e) => patch({ executionNotes: e.target.value })} placeholder={t('fitnessPage.wNotesPlaceholder')} />
      </FormField>
      <div className="pp-form-actions">
        {onDelete && <Button danger className="pp-form-actions__danger" onClick={onDelete} data-testid="exercise-delete">{t('fitnessPage.wDelete')}</Button>}
        <Button onClick={onCancel}>{t('fitnessPage.cancel')}</Button>
        <Button type="primary" onClick={save} data-testid="exercise-save">{initial ? t('common.save') : t('common.add')}</Button>
      </div>
    </div>
  );
}
