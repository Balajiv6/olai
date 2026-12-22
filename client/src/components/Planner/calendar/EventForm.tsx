import { useState } from 'react';
import { Button, DatePicker, Input, Switch, TimePicker } from 'antd';
import { LinkOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import FormField from '../../shared/FormField';
import { Chip, SegmentedTabs } from '../../ui';
import type { CalendarEvent, EventRepeat } from '../../../types';
import { REMIND_CHOICES, sortReminders, validateEvent } from '../../../utils/calendar';

export type EventFormMode = 'appointment' | 'important' | 'repeating';

/** The form variant an existing event is edited with. */
export const modeOf = (ev: Pick<CalendarEvent, 'kind' | 'repeat'>): EventFormMode =>
  ev.kind === 'appointment' ? 'appointment' : ev.repeat !== 'none' ? 'repeating' : 'important';

/** A new event for a form variant: sensible reminder defaults (on the day + 1 day for appointments). */
export const blankEvent = (mode: EventFormMode, date: string): CalendarEvent => ({
  id: '',
  title: '',
  kind: mode === 'appointment' ? 'appointment' : 'important',
  date,
  repeat: mode === 'repeating' ? 'yearly' : 'none',
  remindDays: mode === 'appointment' ? [0, 1] : [1],
});

const TITLE_KEY: Record<EventFormMode, string> = { appointment: 'calendar.newAppointment', important: 'calendar.newImportant', repeating: 'calendar.newRepeating' };
export const formTitleKey = (mode: EventFormMode, editing: boolean) => (editing ? 'calendar.editEvent' : TITLE_KEY[mode]);
export const saveLabelKey = (mode: EventFormMode) => (mode === 'appointment' ? 'calendar.saveAppointment' : mode === 'important' ? 'calendar.saveImportant' : 'calendar.save');

interface Props {
  mode: EventFormMode;
  initial: CalendarEvent;
  editing: boolean;
  onSave: (ev: CalendarEvent) => void;
  onDelete?: () => void;
}

/** Add/edit body shown inside a ResponsiveModal: title, date (and time), repeat, reminders, "needs an action". */
export default function EventForm({ mode, initial, editing, onSave, onDelete }: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<CalendarEvent>(initial);
  const [error, setError] = useState('');
  const patch = (p: Partial<CalendarEvent>) => { setDraft((d) => ({ ...d, ...p })); setError(''); };

  const toggleRemind = (days: number) => patch({
    remindDays: sortReminders(draft.remindDays.includes(days) ? draft.remindDays.filter((d) => d !== days) : [...draft.remindDays, days]),
  });
  const submit = () => {
    const key = validateEvent(draft);
    if (key) { setError(key); return; }
    const clean: CalendarEvent = { ...draft, title: draft.title.trim(), remindDays: sortReminders(draft.remindDays) };
    if (clean.kind !== 'appointment') { delete clean.time; delete clean.location; }
    else if (!clean.location) delete clean.location;
    if (!clean.time) delete clean.time;
    onSave(clean);
  };

  return (
    <div className="pp-cal-form" data-testid="event-form">
      <FormField label={t('calendar.fieldTitle')} required htmlFor="event-title" error={error === 'calendar.errTitle' ? t(error) : undefined}>
        <Input id="event-title" data-testid="event-title-input" value={draft.title} onChange={(e) => patch({ title: e.target.value })} onPressEnter={submit} autoFocus status={error === 'calendar.errTitle' ? 'error' : undefined} />
      </FormField>

      <div className="pp-field-row">
        <FormField label={t(mode === 'repeating' ? 'calendar.fieldFirstDate' : 'calendar.fieldDate')} required error={error === 'calendar.errDate' ? t(error) : undefined}>
          <DatePicker
            allowClear={false}
            value={draft.date ? dayjs(draft.date) : null}
            onChange={(d) => patch({ date: d ? d.format('YYYY-MM-DD') : '' })}
            status={error === 'calendar.errDate' ? 'error' : undefined}
            data-testid="event-date"
          />
        </FormField>
        {mode === 'appointment' && (
          <FormField label={t('calendar.fieldTime')} error={error === 'calendar.errTime' ? t(error) : undefined}>
            <TimePicker
              format="HH:mm"
              value={draft.time ? dayjs(draft.time, 'HH:mm') : null}
              onChange={(v) => patch({ time: v ? v.format('HH:mm') : undefined })}
              data-testid="event-time"
            />
          </FormField>
        )}
      </div>

      {mode === 'appointment' && (
        <FormField label={t('calendar.fieldLocation')} htmlFor="event-location">
          <Input id="event-location" data-testid="event-location" value={draft.location ?? ''} onChange={(e) => patch({ location: e.target.value })} />
        </FormField>
      )}

      {mode === 'repeating' && (
        <FormField label={t('calendar.fieldRepeats')}>
          <SegmentedTabs
            ariaLabel={t('calendar.fieldRepeats')}
            value={draft.repeat}
            onChange={(v) => patch({ repeat: v as EventRepeat })}
            options={[
              { value: 'yearly', label: t('calendar.repeatYearly'), testId: 'event-repeat-yearly' },
              { value: 'monthly', label: t('calendar.repeatMonthly'), testId: 'event-repeat-monthly' },
              { value: 'weekly', label: t('calendar.repeatWeekly'), testId: 'event-repeat-weekly' },
            ]}
          />
        </FormField>
      )}

      <FormField label={t('calendar.fieldRemind')}>
        <div className="pp-cal-chips" role="group" aria-label={t('calendar.fieldRemind')} data-testid="event-reminders">
          {REMIND_CHOICES.map((d) => (
            <span key={d} data-testid={`event-remind-${d}`}>
              <Chip selected={draft.remindDays.includes(d)} tone={draft.remindDays.includes(d) ? 'accent' : 'neutral'} onClick={() => toggleRemind(d)}>
                {draft.remindDays.includes(d) ? '\u2713 ' : ''}{t(`calendar.remind${d}`)}
              </Chip>
            </span>
          ))}
        </div>
      </FormField>

      <div className="pp-cal-action" data-testid="event-action-row">
        <span className="pp-cal-action__icon" aria-hidden="true"><LinkOutlined /></span>
        <span className="pp-cal-action__text"><strong>{t('calendar.needsAction')}</strong><small>{t('calendar.needsActionHint')}</small></span>
        <Switch checked={!!draft.needsAction} onChange={(v) => patch({ needsAction: v })} aria-label={t('calendar.needsAction')} data-testid="event-needs-action" />
      </div>
      {draft.needsAction && (
        <div className="pp-cal-nest" data-testid="event-action-preview">
          <span>{t('calendar.todoPrefix', { title: draft.title.trim() || t('calendar.fieldTitle') })}</span>
          <small>{t('calendar.todoDue')}</small>
        </div>
      )}

      <div className="pp-cal-form__foot">
        <Button type="primary" size="large" block onClick={submit} data-testid="event-save">{t(saveLabelKey(mode))}</Button>
        {editing && onDelete && <Button danger size="large" block onClick={onDelete} data-testid="event-delete">{t('calendar.delete')}</Button>}
      </div>
    </div>
  );
}
