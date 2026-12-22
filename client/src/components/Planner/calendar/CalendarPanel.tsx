import { forwardRef, useImperativeHandle, useMemo, useState, type ReactNode } from 'react';
import { App } from 'antd';
import { CalendarOutlined, ClockCircleOutlined, RightOutlined, StarOutlined, SyncOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useResponsive } from '../../../hooks/useResponsive';
import type { CalendarEvent, TodoItem } from '../../../types';
import {
  actionTodosToCreate, stampActionDates, calendarContent, datesView, isLegacyId, localeWeekStart, todosAfterEventEdited, todosAfterEventRemoved,
  upcomingGroups, type Occurrence, type UpcomingGroupKey,
} from '../../../utils/calendar';
import { dayKey, parseDayKey } from '../../../utils/fitnessHub';
import { newId } from '../../../utils/id';
import { longDay } from '../../../utils/calendarFormat';
import { EmptyState, ResponsiveModal, SegmentedTabs } from '../../ui';
import type { PanelHandle } from '../TaskBoard';
import EventForm, { blankEvent, formTitleKey, modeOf, type EventFormMode } from './EventForm';
import EventRow from './EventRow';
import MonthView from './MonthView';
import './calendar.css';

export type CalendarView = 'upcoming' | 'month' | 'dates';

export interface CalendarPanelProps {
  events: CalendarEvent[];
  todos: TodoItem[];
  locale: string;
  /** Injected clock; the page passes the real one. */
  now: Date;
  onSave: (patch: { events?: CalendarEvent[]; todos?: TodoItem[] }) => void;
  /** A legacy appointment lives on the Appointments board; open it there. */
  onOpenLegacy: () => void;
}

interface FormState { mode: EventFormMode; event: CalendarEvent; editing: boolean }

const GROUP_KEY: Record<UpcomingGroupKey, string> = { today: 'calendar.groupToday', week: 'calendar.groupWeek', month: 'calendar.groupMonth', later: 'calendar.groupLater' };

/** Planner > Calendar: Upcoming, Month and Dates views, one add sheet with three choices, and the event form. */
const CalendarPanel = forwardRef<PanelHandle, CalendarPanelProps>(function CalendarPanel({ events, todos, locale, now, onSave, onOpenLegacy }, ref) {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const { isDesktop } = useResponsive();
  const today = dayKey(now);
  const [view, setView] = useState<CalendarView>('upcoming');
  const [cursor, setCursor] = useState(() => { const d = parseDayKey(today); return { year: d.getFullYear(), month: d.getMonth() + 1 }; });
  const [selected, setSelected] = useState(today);
  const [choiceOpen, setChoiceOpen] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);

  useImperativeHandle(ref, () => ({ openAdd: () => setChoiceOpen(true), openFromVoice: () => undefined }), []);

  const content = useMemo(() => calendarContent(events, todos), [events, todos]);
  const groups = useMemo(() => upcomingGroups(content, today), [content, today]);
  const dates = useMemo(() => datesView(content, today), [content, today]);
  const weekStart = useMemo(() => localeWeekStart(locale), [locale]);
  const linked = (id: string) => todos.some((x) => x.eventId === id && x.status !== 'done');
  // Wide screens show Upcoming and the month side by side, so "Month" is not a separate view there.
  const shown: CalendarView = isDesktop && view === 'month' ? 'upcoming' : view;

  const open = (occ: Occurrence) => {
    if (isLegacyId(occ.event.id)) { onOpenLegacy(); return; }
    const stored = events.find((e) => e.id === occ.event.id);
    if (stored) setForm({ mode: modeOf(stored), event: stored, editing: true });
  };
  const startAdd = (mode: EventFormMode) => {
    setChoiceOpen(false);
    setForm({ mode, event: blankEvent(mode, view === 'month' || isDesktop ? selected : today), editing: false });
  };

  const save = (ev: CalendarEvent) => {
    const editing = !!form?.editing;
    // An edit resets the stamp: its unstarted to-dos are dropped and recreated for the (possibly new) date when due.
    const { actionDate: _stale, ...fresh } = editing ? ev : { ...ev, id: newId() };
    void _stale;
    let nextTodos = editing ? (fresh.needsAction ? todosAfterEventEdited(todos, fresh) : todosAfterEventRemoved(todos, fresh.id)) : todos;
    const made = actionTodosToCreate([fresh], nextTodos, today);
    const saved = stampActionDates([fresh], made)[0];
    const nextEvents = editing ? events.map((e) => (e.id === saved.id ? saved : e)) : [...events, saved];
    nextTodos = [...nextTodos, ...made];
    onSave({ events: nextEvents, todos: nextTodos });
    setForm(null);
    message.success(t('calendar.saved'));
  };
  const remove = () => {
    const ev = form?.event;
    if (!ev) return;
    modal.confirm({
      title: t('calendar.deleteConfirm', { title: ev.title }),
      content: ev.needsAction ? t('calendar.deleteConfirmHint') : undefined,
      okText: t('calendar.delete'),
      cancelText: t('calendar.cancel'),
      okButtonProps: { danger: true },
      onOk: () => {
        onSave({ events: events.filter((e) => e.id !== ev.id), todos: todosAfterEventRemoved(todos, ev.id) });
        setForm(null);
        message.success(t('calendar.deleted'));
      },
    });
  };

  const row = (o: Occurrence, withDate = true) => <EventRow key={`${o.event.id}-${o.date}`} occ={o} today={today} locale={locale} showDate={withDate} hasTodo={linked(o.event.id)} onOpen={open} />;

  const upcoming = groups.length === 0 ? (
    <EmptyState icon={<CalendarOutlined />} title={t('calendar.empty')} description={t('calendar.emptyHint')} actionLabel={t('calendar.add')} onAction={() => setChoiceOpen(true)} />
  ) : (
    <div data-testid="calendar-upcoming">
      {groups.map((g) => (
        <section key={g.key} data-testid={`group-${g.key}`}>
          <h3 className="pp-cal-sh">{g.key === 'today' ? `${t(GROUP_KEY.today)} \u00b7 ${longDay(today, locale)}` : t(GROUP_KEY[g.key])}</h3>
          <div className="pp-cal-card pp-cal-list">{g.items.map((o) => row(o))}</div>
        </section>
      ))}
    </div>
  );

  const month = (showDay: boolean) => (
    <MonthView
      events={content} todos={todos} today={today} locale={locale} weekStart={weekStart}
      cursor={cursor} onCursor={setCursor} selected={selected} onSelect={setSelected} onOpen={open} showDay={showDay}
    />
  );

  const datesList = dates.repeating.length === 0 && dates.once.length === 0 ? (
    <EmptyState icon={<StarOutlined />} title={t('calendar.emptyDates')} description={t('calendar.emptyHint')} actionLabel={t('calendar.add')} onAction={() => setChoiceOpen(true)} />
  ) : (
    <div data-testid="calendar-dates">
      {dates.repeating.length > 0 && (
        <section data-testid="dates-repeating">
          <h3 className="pp-cal-sh">{t('calendar.datesRepeating')}</h3>
          <div className="pp-cal-card pp-cal-list">{dates.repeating.map((o) => row(o))}</div>
        </section>
      )}
      {dates.once.length > 0 && (
        <section data-testid="dates-once">
          <h3 className="pp-cal-sh">{t('calendar.datesOnce')}</h3>
          <div className="pp-cal-card pp-cal-list">{dates.once.map((o) => row(o))}</div>
        </section>
      )}
    </div>
  );

  const options = [
    { value: 'upcoming', label: t('calendar.viewUpcoming'), testId: 'cal-view-upcoming' },
    ...(isDesktop ? [] : [{ value: 'month', label: t('calendar.viewMonth'), testId: 'cal-view-month' }]),
    { value: 'dates', label: t('calendar.viewDates'), testId: 'cal-view-dates' },
  ];
  const choices: { mode: EventFormMode; icon: ReactNode; tone: string; title: string; hint: string }[] = [
    { mode: 'appointment', icon: <ClockCircleOutlined />, tone: 'info', title: t('calendar.optAppointment'), hint: t('calendar.optAppointmentHint') },
    { mode: 'important', icon: <StarOutlined />, tone: 'accent', title: t('calendar.optImportant'), hint: t('calendar.optImportantHint') },
    { mode: 'repeating', icon: <SyncOutlined />, tone: 'ok', title: t('calendar.optRepeating'), hint: t('calendar.optRepeatingHint') },
  ];

  return (
    <div className="pp-cal" data-testid="calendar-panel">
      <SegmentedTabs size="sm" ariaLabel={t('calendar.viewsAria')} value={shown} onChange={(v) => setView(v as CalendarView)} options={options} />
      {shown === 'upcoming' && (isDesktop ? <div className="pp-cal-split"><div>{upcoming}</div><div>{month(true)}</div></div> : upcoming)}
      {shown === 'month' && month(true)}
      {shown === 'dates' && datesList}

      <ResponsiveModal open={choiceOpen} onClose={() => setChoiceOpen(false)} title={t('calendar.addTitle')} size="sm" testId="calendar-add-sheet">
        <div className="pp-cal-choices">
          {choices.map((c) => (
            <button key={c.mode} type="button" className="pp-cal-opt" data-testid={`add-${c.mode}`} onClick={() => startAdd(c.mode)}>
              <span className={`pp-cal-opt__ic pp-tone-${c.tone}`} aria-hidden="true">{c.icon}</span>
              <span className="pp-cal-opt__tx"><b>{c.title}</b><small>{c.hint}</small></span>
              <RightOutlined aria-hidden="true" />
            </button>
          ))}
        </div>
      </ResponsiveModal>

      <ResponsiveModal open={!!form} onClose={() => setForm(null)} title={form ? t(formTitleKey(form.mode, form.editing)) : ''} size="md" testId="event-modal">
        {form && <EventForm key={form.event.id || 'new'} mode={form.mode} initial={form.event} editing={form.editing} onSave={save} onDelete={remove} />}
      </ResponsiveModal>
    </div>
  );
});

export default CalendarPanel;
