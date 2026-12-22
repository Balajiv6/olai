import type { ReactNode } from 'react';
import { AutoComplete, Checkbox, DatePicker, Input, Select, Switch, TimePicker } from 'antd';
import { BellOutlined, CalendarOutlined, StarFilled } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import FormField from '../shared/FormField';
import type { TodoItem } from '../../types';

export interface TodoFormErrors { name: string; appointmentLocation: string; appointmentDateTime: string; due: string }
export const NO_ERRORS: TodoFormErrors = { name: '', appointmentLocation: '', appointmentDateTime: '', due: '' };

/** Fields the voice parser filled; each shows a small sparkle until the user edits it. */
export type VoiceField = 'name' | 'priority' | 'date' | 'time' | 'location';

interface Props {
  draft: TodoItem;
  onChange: (patch: Partial<TodoItem>) => void;
  errors: TodoFormErrors;
  onClearError: (key: keyof TodoFormErrors) => void;
  categories: string[];
  regionNames: string[];
  onSubmit?: () => void;
  /** Fields still marked "filled from voice". */
  voiceMarks?: VoiceField[];
  onUnmark?: (field: VoiceField) => void;
  /** Open goals the to-do can be linked to (any area); the picker is hidden when there are none. */
  goals?: { id: string; title: string }[];
}

/** Task / appointment form body shown inside a ResponsiveModal. */
export default function TodoForm({ draft, onChange, errors, onClearError, categories, regionNames, onSubmit, voiceMarks = [], onUnmark, goals = [] }: Props) {
  const { t } = useTranslation();
  const priorityOptions = [
    { value: 'high', label: t('todoPage.priorityHigh') },
    { value: 'medium', label: t('todoPage.priorityMedium') },
    { value: 'low', label: t('todoPage.priorityLow') },
  ];
  const statusOptions = [
    { value: 'yet to start', label: t('todoPage.groupYetToStart') },
    { value: 'in progress', label: t('todoPage.groupInProgress') },
    { value: 'blocked', label: t('todoPage.groupBlocked') },
    { value: 'done', label: t('todoPage.groupDone') },
  ];
  const locationOptions = [{ value: '', label: t('todoPage.noLocation') }, ...regionNames.map((r) => ({ value: r, label: r }))];

  const spark = (field: VoiceField): ReactNode => (voiceMarks.includes(field) ? (
    <span className="pp-kb-spark" role="img" aria-label={t('planner.fromVoice')} title={t('planner.fromVoice')} data-testid={`voice-mark-${field}`}><StarFilled /></span>
  ) : null);
  const edited = (field: VoiceField) => { if (voiceMarks.includes(field)) onUnmark?.(field); };

  return (
    <div data-testid="todo-form">
      <FormField label={<>{t('todoPage.taskName')}{spark('name')}</>} required error={errors.name} htmlFor="todo-name">
        <Input
          id="todo-name"
          data-testid="todo-name-input"
          value={draft.name}
          onChange={(e) => { onChange({ name: e.target.value }); onClearError('name'); edited('name'); }}
          placeholder={t('todoPage.taskNamePlaceholder')}
          onPressEnter={onSubmit}
          autoFocus
          status={errors.name ? 'error' : undefined}
        />
      </FormField>

      <FormField label={t('todoPage.category')}>
        <AutoComplete
          value={draft.category}
          onChange={(v) => onChange({ category: v })}
          options={categories.map((c) => ({ value: c }))}
          placeholder={t('todoPage.categoryPlaceholder')}
        />
      </FormField>

      {!draft.isAppointment && goals.length > 0 && (
        <FormField label={t('goals.linkToGoal')}>
          <Select
            allowClear
            value={draft.goalId}
            onChange={(v) => onChange({ goalId: v || undefined })}
            options={goals.map((g) => ({ value: g.id, label: g.title }))}
            placeholder={t('goals.noGoal')}
            data-testid="todo-goal-select"
          />
        </FormField>
      )}

      <div className="pp-field-row">
        <FormField label={<>{t('todoPage.priority')}{spark('priority')}</>}>
          <Select value={draft.priority} onChange={(v) => { onChange({ priority: v }); edited('priority'); }} options={priorityOptions} />
        </FormField>
        <FormField label={t('todoPage.status')}>
          <Select value={draft.status} onChange={(v) => onChange({ status: v })} options={statusOptions} />
        </FormField>
      </div>

      {!draft.isAppointment && (
        <>
          <FormField label={t('todoPage.country')}>
            <Select value={draft.location} onChange={(v) => onChange({ location: v })} options={locationOptions} />
          </FormField>
          <div className="pp-field-row">
            <FormField label={<>{t('planner.dueDate')}{spark('date')}</>} error={errors.due}>
              <DatePicker
                value={draft.dueDate ? dayjs(draft.dueDate) : null}
                allowClear
                onChange={(date) => {
                  onChange(date ? { dueDate: date.format('YYYY-MM-DD') } : { dueDate: undefined, dueTime: undefined });
                  onClearError('due');
                  edited('date');
                }}
                placeholder={t('todoPage.selectDate')}
                status={errors.due ? 'error' : undefined}
                data-testid="todo-due-date"
              />
            </FormField>
            <FormField label={<>{t('planner.dueTime')}{spark('time')}</>}>
              <TimePicker
                format="HH:mm"
                allowClear
                disabled={!draft.dueDate}
                value={draft.dueTime ? dayjs(draft.dueTime, 'HH:mm') : null}
                onChange={(time) => { onChange({ dueTime: time ? time.format('HH:mm') : undefined }); onClearError('due'); edited('time'); }}
                placeholder={t('todoPage.selectTime')}
              />
            </FormField>
          </div>
        </>
      )}

      <div className="pp-field-panel">
        <div className="pp-todo__toggle-row">
          <CalendarOutlined aria-hidden="true" />
          <span>{t('todoPage.makeAppointment')}</span>
          <Switch
            checked={draft.isAppointment}
            onChange={(checked) => onChange({ isAppointment: checked })}
            aria-label={t('todoPage.makeAppointment')}
            data-testid="todo-appointment-switch"
          />
        </div>

        {draft.isAppointment && (
          <>
            <div className="pp-field-row">
              <FormField label={<>{t('todoPage.date')}{spark('date')}</>} required>
                <DatePicker
                  value={draft.appointmentDate ? dayjs(draft.appointmentDate) : null}
                  onChange={(date) => { onChange({ appointmentDate: date ? date.format('YYYY-MM-DD') : undefined }); onClearError('appointmentDateTime'); edited('date'); }}
                  placeholder={t('todoPage.selectDate')}
                  status={errors.appointmentDateTime ? 'error' : undefined}
                />
              </FormField>
              <FormField label={<>{t('todoPage.time')}{spark('time')}</>} required error={errors.appointmentDateTime}>
                <TimePicker
                  format="HH:mm"
                  value={draft.appointmentTime ? dayjs(draft.appointmentTime, 'HH:mm') : null}
                  onChange={(time) => { onChange({ appointmentTime: time ? time.format('HH:mm') : undefined }); onClearError('appointmentDateTime'); edited('time'); }}
                  placeholder={t('todoPage.selectTime')}
                  status={errors.appointmentDateTime ? 'error' : undefined}
                />
              </FormField>
            </div>
            <FormField label={<>{t('todoPage.location')}{spark('location')}</>} required error={errors.appointmentLocation}>
              <AutoComplete
                value={draft.appointmentLocation || ''}
                onChange={(v) => { onChange({ appointmentLocation: v }); onClearError('appointmentLocation'); edited('location'); }}
                options={regionNames.map((r) => ({ value: r }))}
                placeholder={t('planner.locationPlaceholder')}
                status={errors.appointmentLocation ? 'error' : undefined}
              />
            </FormField>
            <FormField label={<span><BellOutlined aria-hidden="true" /> {t('todoPage.alerts')}</span>}>
              <div className="pp-todo__checks">
                <Checkbox checked={!!draft.alertDayBefore} onChange={(e) => onChange({ alertDayBefore: e.target.checked })}>{t('todoPage.alertDay')}</Checkbox>
                <Checkbox checked={!!draft.alert30MinsBefore} onChange={(e) => onChange({ alert30MinsBefore: e.target.checked })}>{t('todoPage.alert30')}</Checkbox>
                <Checkbox checked={!!draft.alert15MinsBefore} onChange={(e) => onChange({ alert15MinsBefore: e.target.checked })}>{t('todoPage.alert15')}</Checkbox>
              </div>
            </FormField>
          </>
        )}
      </div>
    </div>
  );
}
