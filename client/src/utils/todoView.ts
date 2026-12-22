import dayjs from 'dayjs';
import type { TodoItem } from '../types';

export type TaskStatus = TodoItem['status'];

/** ISO dates (YYYY-MM-DD) for `count` consecutive days starting at `from`. */
export function nextDays(count: number, from: dayjs.Dayjs = dayjs()): string[] {
  return Array.from({ length: count }, (_, i) => from.add(i, 'day').format('YYYY-MM-DD'));
}

export const appointmentsOnDay = (appts: TodoItem[], isoDay: string) =>
  appts.filter((a) => a.appointmentDate && dayjs(a.appointmentDate).format('YYYY-MM-DD') === isoDay);

// ---------------------------------------------------------------------------------------------------------------------
// Planner board (design spec 18.6). Stored statuses are unchanged; the board folds them into three lanes.
// Every function below takes `today` explicitly: no clock reads.
// ---------------------------------------------------------------------------------------------------------------------

export type BoardColumn = 'planned' | 'progress' | 'done';
export const BOARD_COLUMNS: readonly BoardColumn[] = ['planned', 'progress', 'done'];

/** Lane of a stored status: blocked lives in the In progress lane (shown with a chip). */
export function columnOf(s: TaskStatus): BoardColumn {
  if (s === 'done') return 'done';
  if (s === 'in progress' || s === 'blocked') return 'progress';
  return 'planned';
}

/** Stored status for a lane; staying in the progress lane keeps `blocked`. */
export function statusForColumn(c: BoardColumn, current?: TaskStatus): TaskStatus {
  if (c === 'planned') return 'yet to start';
  if (c === 'done') return 'done';
  return current === 'blocked' ? 'blocked' : 'in progress';
}

/** One lane left (-1) or right (+1); null past either end (keyboard shortcut does not wrap). */
export function stepColumn(c: BoardColumn, dir: 1 | -1): BoardColumn | null {
  const i = BOARD_COLUMNS.indexOf(c) + dir;
  return i < 0 || i >= BOARD_COLUMNS.length ? null : BOARD_COLUMNS[i];
}

/** The status ring cycles planned -> progress -> done -> planned. */
export function nextForRing(c: BoardColumn): BoardColumn {
  return BOARD_COLUMNS[(BOARD_COLUMNS.indexOf(c) + 1) % BOARD_COLUMNS.length];
}

// ---- archive (design spec 20.A) --------------------------------------------------------------------------------------

/** Archived = has `archivedAt` AND is done; a stray flag on an open item is ignored. */
export const isArchived = (i: TodoItem): boolean => !!i.archivedAt && i.status === 'done';

export const activeTodos = (todos: TodoItem[]): TodoItem[] => todos.filter((i) => !isArchived(i));

/** Archived items of one kind, newest archive first. */
export function archivedOf(todos: TodoItem[], kind: 'task' | 'appointment'): TodoItem[] {
  const wantAppt = kind === 'appointment';
  return todos
    .filter((i) => isArchived(i) && !!i.isAppointment === wantAppt)
    .sort((a, b) => (b.archivedAt || '').localeCompare(a.archivedAt || ''));
}

/** Stamps `archivedAt` on done, not yet archived items with these ids. Same array when nothing changes. */
export function archiveItems(todos: TodoItem[], ids: string[], now: Date): TodoItem[] {
  const set = new Set(ids);
  let changed = false;
  const stamp = now.toISOString();
  const next = todos.map((i) => {
    if (!set.has(i.id) || i.status !== 'done' || i.archivedAt) return i;
    changed = true;
    return { ...i, archivedAt: stamp };
  });
  return changed ? next : todos;
}

/** Clears `archivedAt`; the item reappears in Completed with `completedAt` reset to `now` (a fresh grace period, so the sweep does not re-archive it). */
export function restoreItems(todos: TodoItem[], ids: string[], now: Date = new Date()): TodoItem[] {
  const set = new Set(ids);
  let changed = false;
  const stamp = now.toISOString();
  const next = todos.map((i) => {
    if (!set.has(i.id) || !i.archivedAt) return i;
    changed = true;
    const { archivedAt: _a, ...rest } = i;
    void _a;
    return { ...rest, completedAt: stamp } as TodoItem;
  });
  return changed ? next : todos;
}

export function removeItems(todos: TodoItem[], ids: string[]): TodoItem[] {
  const set = new Set(ids);
  return todos.some((i) => set.has(i.id)) ? todos.filter((i) => !set.has(i.id)) : todos;
}

/** The item with a new status: entering done stamps `completedAt` (an existing stamp is kept), leaving done clears both stamps. */
export function withStatus(item: TodoItem, status: TaskStatus, now: Date): TodoItem {
  if (status === 'done') return { ...item, status, completedAt: item.completedAt || now.toISOString() };
  const { completedAt: _c, archivedAt: _a, ...rest } = item;
  void _c; void _a;
  return { ...rest, status } as TodoItem;
}

/** Done, not archived items whose `completedAt` is at least `days` old. Legacy items without `completedAt` are never swept. */
export function autoArchiveIds(todos: TodoItem[], now: Date, days: number): string[] {
  if (!(days > 0)) return [];
  const cutoff = now.getTime() - days * 86_400_000;
  return todos
    .filter((i) => i.status === 'done' && !i.archivedAt && !!i.completedAt && new Date(i.completedAt).getTime() <= cutoff)
    .map((i) => i.id);
}

/** Archived items grouped by the month of `archivedAt`, newest month first; labels come from Intl (never hardcoded). */
export function archiveGroups(items: TodoItem[], locale: string): { key: string; label: string; items: TodoItem[] }[] {
  const fmt = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });
  const map = new Map<string, TodoItem[]>();
  items.forEach((i) => {
    const d = dayjs(i.archivedAt);
    const key = d.isValid() ? d.format('YYYY-MM') : '0000-00';
    map.set(key, [...(map.get(key) || []), i]);
  });
  return Array.from(map.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, list]) => ({ key, label: key === '0000-00' ? '' : fmt.format(dayjs(`${key}-01`).toDate()), items: list }));
}

/** Immutable move of one todo to a lane. Returns the same array when nothing changes. With `now`, completion stamps are kept in step. */
export function moveTodo(todos: TodoItem[], id: string, to: BoardColumn, now?: Date): TodoItem[] {
  const item = todos.find((x) => x.id === id);
  if (!item) return todos;
  const status = statusForColumn(to, item.status);
  if (status === item.status) return todos;
  return todos.map((x) => (x.id === id ? (now ? withStatus(x, status, now) : { ...x, status }) : x));
}

/** Blocked -> in progress; planned or in progress -> blocked; done is left alone. */
export function toggleBlocked(todos: TodoItem[], id: string): TodoItem[] {
  const item = todos.find((x) => x.id === id);
  if (!item || item.status === 'done') return todos;
  const status: TaskStatus = item.status === 'blocked' ? 'in progress' : 'blocked';
  return todos.map((x) => (x.id === id ? { ...x, status } : x));
}

export interface BoardFilters {
  priority: 'all' | TodoItem['priority'];
  category: string; // '' = any
  blockedOnly: boolean;
  day: string | null; // YYYY-MM-DD, appointments strip
}
export const NO_FILTERS: BoardFilters = { priority: 'all', category: '', blockedOnly: false, day: null };

export function activeFilterCount(f: BoardFilters): number {
  return (f.priority !== 'all' ? 1 : 0) + (f.category ? 1 : 0) + (f.blockedOnly ? 1 : 0) + (f.day ? 1 : 0);
}

const PRIORITY_RANK: Record<TodoItem['priority'], number> = { high: 0, medium: 1, low: 2 };
const dateOf = (a: TodoItem) => (a.appointmentDate ? dayjs(a.appointmentDate).format('YYYY-MM-DD') : '');
const taskDue = (t: TodoItem) => (t.dueDate ? `${t.dueDate.slice(0, 10)} ${t.dueTime || ''}` : '');

/** Lane order without a persisted order field: blocked first, then (tasks) priority, due date, name; (appointments) date, time, undated last. */
export function sortForColumn(items: TodoItem[], kind: 'task' | 'appointment'): TodoItem[] {
  return [...items].sort((a, b) => {
    const blocked = Number(b.status === 'blocked') - Number(a.status === 'blocked');
    if (blocked) return blocked;
    if (kind === 'appointment') {
      const da = dateOf(a);
      const db = dateOf(b);
      if (da !== db) {
        if (!da) return 1;
        if (!db) return -1;
        return da.localeCompare(db);
      }
      const ta = a.appointmentTime || '';
      const tb = b.appointmentTime || '';
      if (ta !== tb) {
        if (!ta) return 1;
        if (!tb) return -1;
        return ta.localeCompare(tb);
      }
      return a.name.localeCompare(b.name);
    }
    const pr = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (pr) return pr;
    const ka = taskDue(a);
    const kb = taskDue(b);
    if (ka !== kb) {
      if (!ka) return 1;
      if (!kb) return -1;
      return ka.localeCompare(kb);
    }
    return a.name.localeCompare(b.name);
  });
}

/** Items of one kind, filtered, folded into lanes and sorted. */
export function boardColumns(items: TodoItem[], kind: 'task' | 'appointment', f: BoardFilters, _today: Date): Record<BoardColumn, TodoItem[]> {
  const wantAppt = kind === 'appointment';
  const out: Record<BoardColumn, TodoItem[]> = { planned: [], progress: [], done: [] };
  items.forEach((it) => {
    if (isArchived(it)) return;
    if (!!it.isAppointment !== wantAppt) return;
    if (f.priority !== 'all' && it.priority !== f.priority) return;
    if (f.category && (it.category || 'General') !== f.category) return;
    if (f.blockedOnly && it.status !== 'blocked') return;
    if (f.day && dateOf(it) !== f.day) return;
    out[columnOf(it.status)].push(it);
  });
  BOARD_COLUMNS.forEach((c) => { out[c] = sortForColumn(out[c], kind); });
  return out;
}

export type DueState = 'overdue' | 'today' | 'tomorrow' | 'week' | 'later' | 'none';

/** Where an item's date sits relative to `today` (appointmentDate for appointments, dueDate for tasks). Done = none. */
export function dueState(item: TodoItem, today: Date): DueState {
  if (item.status === 'done') return 'none';
  const raw = item.isAppointment ? item.appointmentDate : item.dueDate;
  if (!raw) return 'none';
  const diff = dayjs(raw).startOf('day').diff(dayjs(today).startOf('day'), 'day');
  if (diff < 0) return 'overdue';
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  return diff <= 7 ? 'week' : 'later';
}
