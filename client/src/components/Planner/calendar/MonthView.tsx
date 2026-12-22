import { useMemo } from 'react';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { dayCounts, expandEvents, monthGrid, shiftMonth, type Occurrence } from '../../../utils/calendar';
import type { CalendarEvent, TodoItem } from '../../../types';
import { longDay, monthTitle, weekdayNames } from '../../../utils/calendarFormat';
import EventRow from './EventRow';

interface Props {
  events: CalendarEvent[];
  todos: TodoItem[];
  today: string;
  locale: string;
  weekStart: number;
  cursor: { year: number; month: number };
  onCursor: (c: { year: number; month: number }) => void;
  selected: string;
  onSelect: (key: string) => void;
  onOpen: (occ: Occurrence) => void;
  /** Hide the list of the selected day (the desktop layout shows Upcoming next to the grid instead). */
  showDay?: boolean;
}

const MAX_DOTS = 3;

/** Month grid with a dot per item (max 3), previous/next month, and the list of the selected day below. */
export default function MonthView({ events, todos, today, locale, weekStart, cursor, onCursor, selected, onSelect, onOpen, showDay = true }: Props) {
  const { t } = useTranslation();
  const grid = useMemo(() => monthGrid(cursor.year, cursor.month, weekStart), [cursor.year, cursor.month, weekStart]);
  const counts = useMemo(() => dayCounts(events, grid), [events, grid]);
  const names = weekdayNames(grid[0].map((c) => c.key), locale);
  const dayItems = useMemo(() => expandEvents(events, selected, selected), [events, selected]);
  const linked = (id: string) => todos.some((x) => x.eventId === id && x.status !== 'done');

  return (
    <div data-testid="calendar-month">
      <div className="pp-cal-card pp-cal-month">
        <div className="pp-cal-month__head">
          <button type="button" className="pp-cal-nav" aria-label={t('calendar.prevMonth')} data-testid="month-prev" onClick={() => onCursor(shiftMonth(cursor.year, cursor.month, -1))}><LeftOutlined /></button>
          <h3 data-testid="month-title">{monthTitle(cursor.year, cursor.month, locale)}</h3>
          <button type="button" className="pp-cal-nav" aria-label={t('calendar.nextMonth')} data-testid="month-next" onClick={() => onCursor(shiftMonth(cursor.year, cursor.month, 1))}><RightOutlined /></button>
        </div>
        <div className="pp-cal-grid" role="grid">
          {names.map((n, i) => <span key={i} className="pp-cal-wd" role="columnheader">{n}</span>)}
          {grid.flat().map((c) => {
            const n = counts.get(c.key) ?? 0;
            const cls = ['pp-cal-day', c.inMonth ? '' : 'is-out', c.key === today ? 'is-today' : '', c.key === selected ? 'is-selected' : ''].filter(Boolean).join(' ');
            return (
              <button
                key={c.key}
                type="button"
                role="gridcell"
                className={cls}
                data-testid={`day-${c.key}`}
                aria-selected={c.key === selected}
                aria-current={c.key === today ? 'date' : undefined}
                aria-label={`${longDay(c.key, locale)}${n > 0 ? `, ${t('calendar.monthDots', { count: n })}` : ''}`}
                onClick={() => onSelect(c.key)}
              >
                <span>{c.day}</span>
                <span className="pp-cal-dots" aria-hidden="true">{Array.from({ length: Math.min(n, MAX_DOTS) }, (_, i) => <i key={i} />)}</span>
              </button>
            );
          })}
        </div>
      </div>
      {showDay && (
        <>
          <h3 className="pp-cal-sh" data-testid="month-day-title">{longDay(selected, locale)}</h3>
          {dayItems.length === 0 ? (
            <p className="pp-cal-empty-line" data-testid="month-day-empty">{t('calendar.daysEmpty')}</p>
          ) : (
            <div className="pp-cal-card pp-cal-list" data-testid="month-day-list">
              {dayItems.map((o) => <EventRow key={`${o.event.id}-${o.date}`} occ={o} today={today} locale={locale} showDate={false} hasTodo={linked(o.event.id)} onOpen={onOpen} />)}
            </div>
          )}
        </>
      )}
    </div>
  );
}
