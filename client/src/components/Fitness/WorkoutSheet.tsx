import { useMemo, useState } from 'react';
import { App, AutoComplete, Button, Checkbox, Input } from 'antd';
import { CheckOutlined, FilePdfOutlined, LeftOutlined, PlusOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useAppData } from '../../context/AppContext';
import { Chip, EmptyState, ResponsiveModal } from '../ui';
import FormField from '../shared/FormField';
import ExerciseEditor from './ExerciseEditor';
import { DumbbellIcon } from './FitnessIcons';
import type { FitnessModel } from './useFitnessModel';
import type { WorkoutExercise, WorkoutPlan } from '../../types';
import { saveJsPdfDoc } from '../../utils/pdfExport';
import {
  buildWeekSchedule, isoWeekday, isWorkoutDone, parseDayKey, unscheduledDays, weekdaysOf, weekKeys, withWeekdays, workoutHistory,
} from '../../utils/fitnessHub';

const CATEGORIES = ['Chest', 'Shoulders', 'Triceps', 'Back', 'Rear Delts', 'Biceps', 'Quads', 'Hamstrings', 'Glutes', 'Calves'];
const newId = () => Math.random().toString(36).substring(2, 10);

type View =
  | { kind: 'main' }
  | { kind: 'assign' }
  | { kind: 'new' }
  | { kind: 'exercise'; planId: string; dayId: string; index: number | null };

interface Props { m: FitnessModel; now: Date; locale: string; onClose: () => void }

export default function WorkoutSheet({ m, now, locale, onClose }: Props) {
  const { message, modal } = App.useApp();
  const { t } = useTranslation();
  const { data, updateData } = useAppData();
  const [wd, setWd] = useState<number>(isoWeekday(now));
  const [view, setView] = useState<View>({ kind: 'main' });
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newErr, setNewErr] = useState('');

  const plans: WorkoutPlan[] = m.plans;
  const week = useMemo(() => buildWeekSchedule(plans), [plans]);
  const keys = weekKeys(now);
  const selectedKey = keys[wd - 1];
  const dayLog = m.log?.[selectedKey];
  const todays = week[wd as 1];
  const future = selectedKey > m.key;
  const allDone = todays.length > 0 && todays.every((w) => isWorkoutDone(dayLog, w));
  const hasName = Boolean((data?.settings?.userName || '').trim());
  const personName = (data?.settings?.userName || '').trim() || 'Self';
  const weekdayFmt = (style: 'narrow' | 'long', key: string) => new Intl.DateTimeFormat(locale, { weekday: style }).format(parseDayKey(key));
  const history = useMemo(() => workoutHistory(now, m.log, plans), [now, m.log, plans]);
  const categories = Array.from(new Set([...CATEGORIES, ...plans.map((p) => p.category || '').filter(Boolean)]));

  const saveAll = (next: WorkoutPlan[]) => { void updateData({ workoutPlans: next }); };

  const toggleDone = () => {
    if (todays.length === 0) return;
    const list = dayLog?.workouts || [];
    const rest = list.filter((x) => !todays.some((w) => w.planId === x.planId && w.dayId === x.dayId));
    void m.setDay(selectedKey, { workouts: allDone ? rest : [...rest, ...todays.map((w) => ({ planId: w.planId, dayId: w.dayId }))] });
  };

  const setAssignment = (planId: string, dayId: string, assigned: boolean) => {
    const plan = plans.find((p) => p.id === planId);
    const day = plan?.workoutDays.find((d) => d.id === dayId);
    if (!plan || !day) return;
    const current = weekdaysOf(day);
    saveAll(withWeekdays(plans, planId, dayId, assigned ? [...current, wd] : current.filter((n) => n !== wd)));
  };

  const saveExercise = (planId: string, dayId: string, index: number | null, ex: WorkoutExercise) => {
    saveAll(plans.map((p) => (p.id !== planId ? p : {
      ...p,
      updatedAt: dayjs().toISOString(),
      workoutDays: p.workoutDays.map((d) => (d.id !== dayId ? d : {
        ...d, exercises: index === null ? [...(d.exercises || []), ex] : d.exercises.map((e, i) => (i === index ? ex : e)),
      })),
    })));
    message.success(t(index === null ? 'fitnessPage.wAdded' : 'fitnessPage.wUpdated'));
    setView({ kind: 'main' });
  };

  const deleteExercise = (planId: string, dayId: string, index: number) => {
    modal.confirm({
      title: t('fitnessPage.wDeleteTitle'), okText: t('common.delete'), cancelText: t('common.cancel'), okButtonProps: { danger: true },
      onOk: () => {
        saveAll(plans.map((p) => (p.id !== planId ? p : {
          ...p, updatedAt: dayjs().toISOString(),
          workoutDays: p.workoutDays.map((d) => (d.id !== dayId ? d : { ...d, exercises: d.exercises.filter((_, i) => i !== index) })),
        })));
        message.success(t('fitnessPage.wDeleted'));
        setView({ kind: 'main' });
      },
    });
  };

  const deleteDay = (planId: string, dayId: string) => {
    modal.confirm({
      title: t('fitnessHub.deleteWorkoutTitle'), okText: t('common.delete'), cancelText: t('common.cancel'), okButtonProps: { danger: true },
      onOk: () => saveAll(plans.map((p) => (p.id !== planId ? p : { ...p, workoutDays: p.workoutDays.filter((d) => d.id !== dayId) }))),
    });
  };

  const createDay = () => {
    const name = newName.trim();
    if (!name) { setNewErr(t('fitnessHub.workoutNameRequired')); return; }
    const category = (newCategory || name).trim();
    const day = { id: newId(), name, weekdays: [wd], exercises: [] as WorkoutExercise[] };
    const existing = plans.find((p) => (p.category || p.planName || '').toLowerCase() === category.toLowerCase());
    if (existing) {
      saveAll(plans.map((p) => (p.id === existing.id ? { ...p, updatedAt: dayjs().toISOString(), workoutDays: [...p.workoutDays, day] } : p)));
    } else {
      saveAll([...plans, {
        id: newId(), person: personName, planName: category, category, description: '', workoutDays: [day],
        createdAt: dayjs().toISOString(), updatedAt: dayjs().toISOString(),
      }]);
    }
    setNewName(''); setNewCategory(''); setNewErr('');
    message.success(t('fitnessPage.wAdded'));
    setView({ kind: 'main' });
  };

  const handleExportPdf = async () => {
    try {
      const rows = plans.flatMap((p) => p.workoutDays.flatMap((d) => (d.exercises || []).map((e) => [p.category || p.planName, e.type, e.weight || '-', e.height || '-', e.sets || '-', e.reps || '-', e.notes || '-'])));
      if (!rows.length) { message.warning(t('fitnessPage.wPdfNone')); return; }
      const { default: jsPDF } = await import('jspdf');
      const { default: autoTable } = await import('jspdf-autotable');
      const doc = new jsPDF();
      doc.setFontSize(18);
      doc.text('Workout Plan Categories: All', 14, 20);
      doc.setFontSize(11);
      doc.text(`Person: ${personName}`, 14, 28);
      doc.setFontSize(9);
      doc.text(`Generated: ${dayjs().format('DD MMM YYYY HH:mm')}`, 14, 34);
      autoTable(doc, {
        startY: 40, head: [['Category', 'Exercise', 'Weight', 'Height', 'Set', 'Reps', 'Execution Notes']], body: rows,
        styles: { fontSize: 7.5 }, headStyles: { fillColor: [102, 126, 234] }, columnStyles: { 0: { cellWidth: 28 }, 6: { cellWidth: 58 } }, margin: { left: 14, right: 14 },
      });
      await saveJsPdfDoc(doc, `Workout_All_Categories_${dayjs().format('YYYY-MM-DD')}.pdf`);
      message.success(t('fitnessPage.pdfOk'));
    } catch {
      message.error(t('fitnessPage.pdfFailed'));
    }
  };

  const back = <button type="button" className="ft-back" onClick={() => setView({ kind: 'main' })} data-testid="workout-back"><LeftOutlined aria-hidden="true" /> {t('fitnessHub.back')}</button>;

  if (view.kind === 'exercise') {
    const day = plans.find((p) => p.id === view.planId)?.workoutDays.find((d) => d.id === view.dayId);
    const initial = view.index === null ? undefined : day?.exercises[view.index];
    return (
      <ResponsiveModal open onClose={onClose} title={t(initial ? 'fitnessPage.wEditExercise' : 'fitnessPage.wAddExercise')} size="md" detents="full" testId="workout-sheet">
        {back}
        <ExerciseEditor
          key={`${view.dayId}-${view.index}`} initial={initial}
          onSave={(ex) => saveExercise(view.planId, view.dayId, view.index, ex)}
          onDelete={view.index !== null ? () => deleteExercise(view.planId, view.dayId, view.index as number) : undefined}
          onCancel={() => setView({ kind: 'main' })}
        />
      </ResponsiveModal>
    );
  }

  if (view.kind === 'assign') {
    return (
      <ResponsiveModal open onClose={onClose} title={t('fitnessHub.assignTitle', { day: weekdayFmt('long', selectedKey) })} size="md" detents="full" testId="workout-sheet">
        {back}
        {plans.every((p) => p.workoutDays.length === 0) ? <p className="ft-muted">{t('fitnessHub.noWorkoutDays')}</p> : (
          <ul className="ft-assign">
            {plans.flatMap((p) => p.workoutDays.map((d) => (
              <li key={`${p.id}-${d.id}`}>
                <Checkbox checked={weekdaysOf(d).includes(wd)} onChange={(e) => setAssignment(p.id, d.id, e.target.checked)} data-testid={`workout-assign-${p.id}-${d.id}`}>
                  {d.name || p.planName}
                </Checkbox>
              </li>
            )))}
          </ul>
        )}
        <div className="pp-form-actions"><Button type="primary" onClick={() => setView({ kind: 'main' })} data-testid="workout-assign-done">{t('common.save')}</Button></div>
      </ResponsiveModal>
    );
  }

  if (view.kind === 'new') {
    return (
      <ResponsiveModal open onClose={onClose} title={t('fitnessHub.newWorkout')} size="md" detents="full" testId="workout-sheet">
        {back}
        <div className="pp-fit-form">
          <FormField label={t('fitnessHub.workoutName')} required error={newErr || undefined} htmlFor="wk-name">
            <Input id="wk-name" value={newName} onChange={(e) => { setNewName(e.target.value); setNewErr(''); }} status={newErr ? 'error' : undefined} data-testid="workout-new-name" />
          </FormField>
          <FormField label={t('fitnessPage.wCategory')} htmlFor="wk-cat">
            <AutoComplete id="wk-cat" value={newCategory} onChange={setNewCategory} options={categories.map((c) => ({ value: c }))} placeholder={t('fitnessPage.wCategoryPlaceholder')} />
          </FormField>
          <div className="pp-form-actions"><Button type="primary" onClick={createDay} data-testid="workout-new-save">{t('common.add')}</Button></div>
        </div>
      </ResponsiveModal>
    );
  }

  const unscheduled = unscheduledDays(plans);
  const exercisesOf = (planId: string, dayId: string) => plans.find((p) => p.id === planId)?.workoutDays.find((d) => d.id === dayId)?.exercises || [];

  return (
    <ResponsiveModal open onClose={onClose} title={t('fitnessHub.workoutTitle')} size="md" detents="full" testId="workout-sheet">
      <div className="ft-sheet">
        {!hasName && <div className="pp-fit__warn" data-testid="fitness-name-warning">{t('fitnessPage.setNameWarn')}</div>}
        <div className="ft-days" role="radiogroup" aria-label={t('fitnessHub.weekdayChooser')}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
            e.preventDefault();
            setWd((w) => ((w - 1 + (e.key === 'ArrowRight' ? 1 : 6)) % 7) + 1);
          }}>
          {keys.map((k, i) => {
            const n = i + 1;
            const planned = week[n as 1].length > 0;
            const done = planned && week[n as 1].every((w) => isWorkoutDone(m.log?.[k], w));
            return (
              <button
                key={k} type="button" role="radio" aria-checked={wd === n} tabIndex={wd === n ? 0 : -1}
                aria-label={`${weekdayFmt('long', k)}${done ? `, ${t('fitnessHub.workoutDone')}` : planned ? `, ${t('fitnessHub.ringWorkout')}` : ''}`}
                className={`ft-days__pill${wd === n ? ' is-on' : ''}`} data-testid={`workout-day-${n}`} onClick={() => setWd(n)}
              >
                <span aria-hidden="true">{weekdayFmt('narrow', k)}</span>
                <span className="ft-days__mark" aria-hidden="true">{done ? <CheckOutlined /> : planned ? <span className="ft-days__dot" /> : null}</span>
              </button>
            );
          })}
        </div>

        <section className="ft-sheet__group">
          {todays.length === 0 ? (
            <EmptyState icon={<DumbbellIcon />} title={t('fitnessHub.restDay')} />
          ) : todays.map((w) => {
            const ex = exercisesOf(w.planId, w.dayId);
            return (
              <article key={`${w.planId}-${w.dayId}`} className="ft-wcard" data-testid={`workout-card-${w.planId}-${w.dayId}`}>
                <div className="ft-sheet__row">
                  <div>
                    <strong>{w.name}</strong>
                    <span className="ft-muted"> {t('fitnessHub.exercisesCount', { count: w.exercises })}</span>
                  </div>
                  <Button type="text" size="small" onClick={() => deleteDay(w.planId, w.dayId)} data-testid={`workout-delete-${w.dayId}`}>{t('common.delete')}</Button>
                </div>
                <ul className="ft-wcard__list">
                  {ex.map((e, i) => (
                    <li key={`${i}-${e.type}`}>
                      <button type="button" className="ft-wcard__ex" data-testid={`exercise-card-${w.planId}-${w.dayId}-${i}`} onClick={() => setView({ kind: 'exercise', planId: w.planId, dayId: w.dayId, index: i })}>
                        <span>{e.type}</span>
                        <Chip size="sm" tone="accent">{t('fitnessPage.wSetsReps', { sets: e.sets || '-', reps: e.reps || '-' })}</Chip>
                      </button>
                    </li>
                  ))}
                </ul>
                <Button icon={<PlusOutlined />} onClick={() => setView({ kind: 'exercise', planId: w.planId, dayId: w.dayId, index: null })} data-testid={`exercise-add-${w.dayId}`}>{t('fitnessPage.wAddExercise')}</Button>
              </article>
            );
          })}
          <div className="ft-sheet__inline">
            {todays.length > 0 && (
              <Button type="primary" size="large" disabled={future} onClick={toggleDone} data-testid="workout-done">
                {allDone ? t('fitnessHub.doneUndo') : t('fitnessHub.markWorkoutDone')}
              </Button>
            )}
            <Button onClick={() => setView({ kind: 'assign' })} data-testid="workout-assign">{t('fitnessHub.assignWorkout')}</Button>
            <Button onClick={() => setView({ kind: 'new' })} data-testid="workout-new">{t('fitnessHub.newWorkout')}</Button>
          </div>
        </section>

        {unscheduled.length > 0 && (
          <section className="ft-sheet__group">
            <h3 className="ft-sheet__h">{t('fitnessHub.unscheduled')}</h3>
            <div className="pp-fit__chips">
              {unscheduled.map((u) => (
                <span key={`${u.planId}-${u.dayId}`} data-testid={`workout-pick-${u.dayId}`}>
                  <Chip tone="accent" onClick={() => setAssignment(u.planId, u.dayId, true)}>{`${u.name}: ${t('fitnessHub.weekdayPickDays')}`}</Chip>
                </span>
              ))}
            </div>
          </section>
        )}

        <section className="ft-sheet__group" data-testid="workout-history">
          <div className="ft-sheet__row">
            <h3 className="ft-sheet__h">{t('fitnessHub.workoutHistory')}</h3>
            <Chip size="sm">{t('fitnessHub.wkWorkouts', { done: m.week.workoutsDone, planned: m.week.workoutsPlanned })}</Chip>
            <Button type="text" icon={<FilePdfOutlined />} onClick={handleExportPdf} aria-label={t('fitnessPage.pdf')} title={t('fitnessPage.pdf')} data-testid="workout-export-pdf" />
          </div>
          <div className="ft-hist" role="table" aria-label={t('fitnessHub.workoutHistory')}>
            {history.map((row, r) => (
              <div key={r} className="ft-hist__row" role="row">
                {row.map((c) => (
                  <span
                    key={c.key} role="cell"
                    aria-label={`${c.key}: ${c.done ? t('fitnessHub.workoutDone') : c.planned ? t('fitnessHub.ringWorkout') : t('fitnessHub.restDay')}`}
                    className={`ft-hist__cell${c.done ? ' is-done' : c.planned && !c.future ? ' is-missed' : c.planned ? ' is-planned' : ''}`}
                  >
                    {c.done ? <CheckOutlined aria-hidden="true" /> : null}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </section>
      </div>
    </ResponsiveModal>
  );
}
