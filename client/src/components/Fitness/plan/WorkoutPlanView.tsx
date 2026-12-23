import { App, Button } from 'antd';
import { CheckOutlined, MoonOutlined, PlusOutlined, RightOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { Chip, EmptyState } from '../../ui';
import { DumbbellIcon } from '../FitnessIcons';
import type { TrainingDay } from '../../../types';
import type { FitnessModel } from '../useFitnessModel';
import type { PlanData } from './usePlanData';
import { cardioFor, formatRest, sessionProgress, setsDone, toggleSet, trainingDaysFor } from '../../../utils/diet/plan';
import { buildWorkoutTemplate, WORKOUT_TEMPLATES, type WorkoutTemplateId } from '../../../utils/diet/templates';
import { PLAN_CAPS } from '../../../utils/diet/sanitize';
import { isoWeekday, parseDayKey, weekKeys } from '../../../utils/fitnessHub';
import { newId } from '../../../utils/id';

interface Props {
  m: FitnessModel;
  pd: PlanData;
  now: Date;
  locale: string;
  onEditExercise: (dayId: string, exerciseId: string | null) => void;
  onEditDay: (dayId: string | null) => void;
  onImport: () => void;
  /** Selected ISO weekday; null = today. Kept by the sheet so it survives the editors. */
  weekday: number | null;
  onWeekday: (wd: number) => void;
}

/** This week's split, the session of the chosen day with a tick per set (logged by date), and the cardio progression. */
export default function WorkoutPlanView({ m, pd, now, locale, onEditExercise, onEditDay, onImport, weekday, onWeekday }: Props) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const training = pd.plan.training;
  const days = training?.days ?? [];
  const week = weekKeys(now);
  const wd = weekday ?? isoWeekday(now);
  const setWd = onWeekday;
  const key = week[wd - 1];
  const future = key > m.key;
  const session = trainingDaysFor(training, key);
  const cardio = cardioFor(training, key);
  const fmt = (style: 'narrow' | 'short' | 'long', k: string) => new Intl.DateTimeFormat(locale, { weekday: style }).format(parseDayKey(k));

  const applyTemplate = (tid: WorkoutTemplateId) => {
    const run = () => { void pd.setTraining(() => buildWorkoutTemplate(tid, newId, t(`dietPlan.tpl_${tid}`), week[0])); };
    if (days.length === 0) { run(); return; }
    modal.confirm({ title: t('dietPlan.replaceWorkoutTitle'), content: t('dietPlan.replaceWorkoutBody'), okText: t('dietPlan.replace'), cancelText: t('common.cancel'), onOk: run });
  };
  const templates = (
    <div className="fp-actions" role="group" aria-label={t('dietPlan.templates')}>
      {WORKOUT_TEMPLATES.map((tid) => (
        <span key={tid} data-testid={`workout-template-${tid}`}><Chip onClick={() => applyTemplate(tid)}>{t(`dietPlan.tpl_${tid}`)}</Chip></span>
      ))}
    </div>
  );

  if (days.length === 0) {
    return (
      <div className="ft-sheet" data-testid="workout-plan-empty">
        <EmptyState icon={<DumbbellIcon />} title={t('dietPlan.noWorkoutTitle')} description={t('dietPlan.noWorkoutBody')} />
        <h3 className="ft-sheet__h">{t('dietPlan.startTemplate')}</h3>
        {templates}
        <div className="fp-actions">
          <Button icon={<PlusOutlined />} onClick={() => onEditDay(null)} data-testid="workout-add-day">{t('dietPlan.addTrainingDay')}</Button>
          <Button onClick={onImport} data-testid="workout-import">{t('dietPlan.importPlan')}</Button>
        </div>
      </div>
    );
  }

  const tick = (d: TrainingDay, exId: string, exName: string, set: number) => {
    if (future) return;
    void pd.setPlan((p) => ({ ...p, log: toggleSet(p.log, { date: key, dayId: d.id, exerciseId: exId, exercise: exName, set }) }));
  };

  return (
    <div className="ft-sheet" data-testid="workout-plan">
      <div className="ft-days" role="radiogroup" aria-label={t('fitnessHub.weekdayChooser')}>
        {week.map((k, i) => {
          const planned = trainingDaysFor(training, k).length > 0;
          return (
            <button key={k} type="button" role="radio" aria-checked={wd === i + 1} className={`ft-days__pill${wd === i + 1 ? ' is-on' : ''}`}
              aria-label={`${fmt('long', k)}${planned ? `, ${t('fitnessHub.ringWorkout')}` : ''}`} data-testid={`plan-wd-${i + 1}`} onClick={() => setWd(i + 1)}>
              <span aria-hidden="true">{fmt('narrow', k)}</span>
              <span className="ft-days__mark" aria-hidden="true">{planned ? <span className="ft-days__dot" /> : null}</span>
            </button>
          );
        })}
      </div>

      <section className="ft-sheet__group" data-testid="workout-session">
        {session.length === 0 && <EmptyState icon={<MoonOutlined />} title={t('fitnessHub.restDay')} />}
        {session.map((d) => {
          const prog = sessionProgress(pd.plan.log, key, d);
          return (
            <article key={d.id} className="ft-wcard" data-testid={`session-${d.id}`}>
              <div className="ft-sheet__row">
                <strong>{d.name}</strong>
                <Chip size="sm" tone={prog.total > 0 && prog.done >= prog.total ? 'ok' : 'neutral'}>{t('dietPlan.setsDone', { done: prog.done, total: prog.total })}</Chip>
              </div>
              {future && <p className="ft-muted">{t('dietPlan.futureNoTick')}</p>}
              <ul className="fp-exlist">
                {d.exercises.map((e) => {
                  const done = setsDone(pd.plan.log, key, d.id, e.id);
                  return (
                    <li key={e.id} className="fp-ex">
                      <button type="button" className="fp-row" onClick={() => onEditExercise(d.id, e.id)} data-testid={`ex-edit-${e.id}`}>
                        <span className="fp-row__main">
                          <span className="fp-row__name">{e.name}</span>
                          <span className="fp-row__sub">
                            {[t('dietPlan.setsReps', { sets: e.sets, reps: e.reps || '-' }), e.restSec ? t('dietPlan.rest', { time: formatRest(e.restSec) }) : ''].filter(Boolean).join(' \u00b7 ')}
                          </span>
                          {e.notes && <span className="fp-row__note">{e.notes}</span>}
                        </span>
                        <RightOutlined aria-hidden="true" className="fp-row__chev" />
                      </button>
                      <div className="fp-sets" role="group" aria-label={t('dietPlan.setsOf', { name: e.name })}>
                        {Array.from({ length: e.sets }, (_, s) => s + 1).map((s) => {
                          const on = done.has(s);
                          return (
                            <button
                              key={s} type="button" role="checkbox" aria-checked={on} disabled={future}
                              aria-label={t('dietPlan.setLabel', { n: s, name: e.name })}
                              className={`fp-set${on ? ' is-on' : ''}`} data-testid={`set-${e.id}-${s}`} onClick={() => tick(d, e.id, e.name, s)}
                            >{on ? <CheckOutlined aria-hidden="true" /> : s}</button>
                          );
                        })}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <Button type="text" icon={<PlusOutlined />} disabled={d.exercises.length >= PLAN_CAPS.exercisesPerDay} onClick={() => onEditExercise(d.id, null)} data-testid={`ex-add-${d.id}`}>
                {t('fitnessPage.wAddExercise')}
              </Button>
            </article>
          );
        })}
      </section>

      {(training?.cardio?.length ?? 0) > 0 && (
        <section className="ft-wcard" data-testid="cardio-card">
          <div className="ft-sheet__row">
            <h3 className="ft-sheet__h">{t('dietPlan.cardio')}</h3>
            {cardio && <Chip size="sm" tone="info">{t('dietPlan.cardioWeek', { n: cardio.week.week, total: training?.cardio?.length ?? 0 })}</Chip>}
          </div>
          {cardio ? (
            <p className="fp-cardio__now" data-testid="cardio-now">
              {[t('dietPlan.minutesN', { n: cardio.week.minutes }), cardio.week.speed !== undefined ? t('dietPlan.speed', { v: cardio.week.speed }) : '', cardio.week.incline !== undefined ? t('dietPlan.incline', { v: cardio.week.incline }) : ''].filter(Boolean).join(' \u00b7 ')}
            </p>
          ) : <p className="ft-muted">{t('dietPlan.cardioNotStarted')}</p>}
          {cardio?.week.notes && <p className="ft-muted">{cardio.week.notes}</p>}
          <ol className="fp-cardio">
            {[...(training?.cardio ?? [])].sort((a, b) => a.week - b.week).map((c, i) => (
              <li key={c.week} className={cardio?.index === i ? 'is-now' : ''} aria-current={cardio?.index === i ? 'step' : undefined}>
                <span>{t('dietPlan.weekN', { n: c.week })}</span><span>{t('dietPlan.minutesN', { n: c.minutes })}</span>
              </li>
            ))}
          </ol>
          <Button onClick={() => { void pd.setTraining((tr) => ({ ...tr, cardioStart: week[0] })); }} data-testid="cardio-restart">{t('dietPlan.cardioRestart')}</Button>
        </section>
      )}

      <section className="ft-sheet__group" data-testid="workout-split">
        <h3 className="ft-sheet__h">{training?.name || t('dietPlan.weekSplit')}</h3>
        <ul className="fp-list">
          {days.map((d) => (
            <li key={d.id}>
              <button type="button" className="fp-row" onClick={() => onEditDay(d.id)} data-testid={`split-${d.id}`}>
                <span className="fp-row__main">
                  <span className="fp-row__name">{d.name}</span>
                  <span className="fp-row__sub">
                    {[d.weekdays.length ? d.weekdays.map((x) => fmt('short', week[x - 1])).join(', ') : t('dietPlan.noWeekdays'), t('fitnessHub.exercisesCount', { count: d.exercises.length })].join(' \u00b7 ')}
                  </span>
                </span>
                <RightOutlined aria-hidden="true" className="fp-row__chev" />
              </button>
            </li>
          ))}
        </ul>
        <Button icon={<PlusOutlined />} disabled={days.length >= PLAN_CAPS.trainingDays} onClick={() => onEditDay(null)} data-testid="workout-add-day">{t('dietPlan.addTrainingDay')}</Button>
        {training?.notes && training.notes.length > 0 && (
          <ul className="fp-notes" data-testid="workout-notes">{training.notes.map((x, i) => <li key={i}>{x}</li>)}</ul>
        )}
        <h3 className="ft-sheet__h">{t('dietPlan.startTemplate')}</h3>
        {templates}
      </section>
    </div>
  );
}
