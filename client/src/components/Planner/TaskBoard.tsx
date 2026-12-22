import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { App, Button, Dropdown } from 'antd';
import { AudioOutlined, CalendarOutlined, CheckSquareOutlined, InboxOutlined, PlusOutlined } from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { Chip, EmptyState, ResponsiveModal, SegmentedTabs } from '../ui';
import { useFlipList } from '../../hooks/useFlipList';
import { useResponsive } from '../../hooks/useResponsive';
import { useLocale } from '../../hooks/useLocale';
import { NotificationService } from '../../services/NotificationService';
import { newId } from '../../utils/id';
import { formatDate } from '../../utils/format';
import { prefersReducedMotion } from '../../utils/motion';
import { validateTaskName, validateAppointmentTitle, validateAppointmentLocation, validateAppointmentDateTime, validateTaskDue } from '../../utils/validation';
import {
  BOARD_COLUMNS, activeFilterCount, appointmentsOnDay, archiveItems, boardColumns, columnOf, moveTodo, nextDays, nextForRing, restoreItems,
  statusForColumn, stepColumn, toggleBlocked, withStatus, type BoardColumn, type BoardFilters,
} from '../../utils/todoView';
import type { VoiceDraft, VoiceKind } from '../../utils/voiceCommand';
import { draftFromVoice } from '../../utils/voiceDraft';
import type { TodoItem } from '../../types';
import { useAppData } from '../../context/AppContext';
import TodoForm, { NO_ERRORS, type TodoFormErrors, type VoiceField } from './TodoForm';
import TaskCard from './TaskCard';
import MoveSheet, { COLUMN_ICON, COLUMN_LABEL } from './MoveSheet';
import VoiceConfirmBar from './VoiceConfirmBar';
import { useBoardDrag } from './useBoardDrag';
import { useLaneSwipe } from './useLaneSwipe';

/** What a tab panel exposes to the page (design spec 18.2). */
export interface PanelHandle {
  openAdd(initial?: Partial<TodoItem>): void;
  openFromVoice(d: VoiceDraft, heard: string): void;
}

export interface VoiceBarCallbacks {
  onKind(kind: VoiceKind, heard: string): void;
  onRedo(): void;
}

export interface TaskBoardProps {
  kind: 'task' | 'appointment';
  todos: TodoItem[];
  regionNames: string[];
  categories: string[];
  filters: BoardFilters;
  onFiltersChange: (next: BoardFilters) => void;
  onChange: (next: TodoItem[]) => void;
  /** Called after saving an item that now belongs to the other tab. */
  onKindChanged: (kind: 'task' | 'appointment') => void;
  voice: VoiceBarCallbacks;
  onDictate: () => void;
  /** Number of archived items of this kind (lane footer link). */
  archivedCount?: number;
  onOpenArchive?: () => void;
}

const LANE_TONE: Record<BoardColumn, string> = { planned: 'neutral', progress: 'accent', done: 'ok' };
const DONE_PREVIEW = 6;
const LEAVE_MS = 180;
const HINT_ID = 'pp-kb-hint';

const blankDraft = (isAppointment: boolean): TodoItem => ({
  id: '', name: '', priority: 'medium', status: 'yet to start', location: '', category: 'General', isAppointment,
  appointmentDate: undefined, appointmentTime: undefined, appointmentLocation: '',
  alertDayBefore: false, alert30MinsBefore: false, alert15MinsBefore: false,
});

const VOICE_FIELD: Record<string, VoiceField> = { title: 'name', date: 'date', time: 'time', priority: 'priority', location: 'location' };
const hasAlerts = (t: TodoItem) => !!(t.alertDayBefore || t.alert30MinsBefore || t.alert15MinsBefore);

/** Kanban board for tasks or appointments: three lanes, one shared card, several ways to move a card (design spec 18.3-18.5). */
const TaskBoard = forwardRef<PanelHandle, TaskBoardProps>(function TaskBoard(
  { kind, todos, regionNames, categories, filters, onFiltersChange, onChange, onKindChanged, voice, onDictate, archivedCount = 0, onOpenArchive }, ref,
) {
  const { message, modal } = App.useApp();
  const { t, i18n } = useTranslation();
  const { isDesktop } = useResponsive();
  const { data: appData } = useAppData();
  const allGoals = useMemo(() => [...(appData?.savingsGoals ?? []), ...(appData?.goals ?? [])], [appData?.savingsGoals, appData?.goals]);
  const goalTitles = useMemo(() => new Map(allGoals.map((g) => [g.id, g.title])), [allGoals]);
  const openGoals = useMemo(() => allGoals.filter((g) => !g.isAchieved && !g.droppedAt).map((g) => ({ id: g.id, title: g.title })), [allGoals]);
  const locale = useLocale();
  const isAppt = kind === 'appointment';
  const today = useMemo(() => new Date(), [todos]); // eslint-disable-line react-hooks/exhaustive-deps

  const rootRef = useRef<HTMLElement>(null);
  const todosRef = useRef(todos);
  todosRef.current = todos;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => { const list = timers.current; return () => list.forEach(clearTimeout); }, []);

  const [activeCol, setActiveCol] = useState<BoardColumn>('planned');
  const [draft, setDraft] = useState<TodoItem | null>(null);
  const [isNew, setIsNew] = useState(true);
  const [errors, setErrors] = useState<TodoFormErrors>(NO_ERRORS);
  const [voiceInfo, setVoiceInfo] = useState<{ heard: string; kind: VoiceKind; low: boolean; marks: VoiceField[] } | null>(null);
  const [sheetItem, setSheetItem] = useState<TodoItem | null>(null);
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const [freshId, setFreshId] = useState<string | null>(null);
  const [focusReq, setFocusReq] = useState<{ id: string; col: BoardColumn } | null>(null);
  const [live, setLive] = useState('');
  const [showAllDone, setShowAllDone] = useState(false);

  const ofKind = useMemo(() => todos.filter((x) => !!x.isAppointment === isAppt), [todos, isAppt]);
  const cols = useMemo(() => boardColumns(todos, kind, filters, today), [todos, kind, filters, today]);
  const orderKey = BOARD_COLUMNS.map((c) => cols[c].map((i) => `${i.id}`).join(',')).join('|');
  useFlipList(rootRef, orderKey, { axis: 'xy' });
  const colLabel = (c: BoardColumn) => t(COLUMN_LABEL[c]);
  const fmt = useCallback((d: string) => formatDate(d, { day: 'numeric', month: 'short', year: undefined }, locale), [locale]);

  // ---- moving ----------------------------------------------------------------------------------------------------
  const commitMove = useCallback((id: string, to: BoardColumn) => {
    const current = todosRef.current;
    const item = current.find((x) => x.id === id);
    if (!item) return;
    const next = moveTodo(current, id, to, new Date());
    if (next === current) return;
    const previous: TodoItem = item; // whole item: completedAt / archivedAt come back with it
    onChange(next);
    setFreshId(id);
    setFocusReq({ id, col: to });
    const count = next.filter((x) => !!x.isAppointment === isAppt && columnOf(x.status) === to).length;
    setLive(t('planner.movedAnnounce', { name: item.name, column: colLabel(to), count }));
    const toLane = rootRef.current?.querySelector(`[data-col="${to}"]`);
    const laneHidden = !!toLane && getComputedStyle(toLane).display === 'none';
    const key = 'board-move';
    const undo = () => {
      onChange(todosRef.current.map((x) => (x.id === id ? previous : x)));
      setFocusReq({ id, col: columnOf(previous.status) });
      message.destroy(key);
    };
    message.open({
      key,
      type: 'success',
      duration: 5,
      content: (
        <span data-testid="board-undo" className="pp-kb-toast">
          {t('planner.moved', { column: colLabel(to) })}
          <Button type="link" size="small" data-testid="board-undo-btn" onClick={undo}>{t('common.undo')}</Button>
          {laneHidden && (
            <Button type="link" size="small" data-testid="board-show-btn" onClick={() => { setActiveCol(to); message.destroy(key); }}>{t('planner.show')}</Button>
          )}
        </span>
      ),
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onChange, isAppt, message, t]);

  const doMove = useCallback((id: string, to: BoardColumn) => {
    const lane = rootRef.current?.querySelector(`[data-col="${to}"]`);
    const hidden = !!lane && getComputedStyle(lane).display === 'none';
    if (hidden && !prefersReducedMotion()) {
      setLeavingId(id);
      timers.current.push(setTimeout(() => { setLeavingId(null); commitMove(id, to); }, LEAVE_MS));
      return;
    }
    commitMove(id, to);
  }, [commitMove]);

  const { draggingId, overCol } = useBoardDrag({ rootRef, enabled: isDesktop, onMove: doMove });
  useLaneSwipe(rootRef, activeCol, setActiveCol);

  // After a move the focus follows the card (or the lane switcher when the lane is hidden).
  useLayoutEffect(() => {
    if (!focusReq || !rootRef.current) return;
    const root = rootRef.current;
    const btn = root.querySelector<HTMLElement>(`[data-testid="task-open-${focusReq.id}"]`);
    const lane = btn?.closest<HTMLElement>('[data-col]');
    if (!btn || !lane || lane.dataset.col !== focusReq.col) return; // data not updated yet
    if (getComputedStyle(lane).display === 'none') root.querySelector<HTMLElement>(`[data-testid="col-switch-${focusReq.col}"]`)?.focus();
    else btn.focus();
    setFocusReq(null);
  }, [focusReq, todos]);

  useEffect(() => {
    if (!freshId) return undefined;
    const id = setTimeout(() => setFreshId(null), 600);
    return () => clearTimeout(id);
  }, [freshId]);

  const onKeyMove = (item: TodoItem, dir: 1 | -1) => {
    const to = stepColumn(columnOf(item.status), dir);
    if (to) doMove(item.id, to);
  };

  // ---- archive (design spec 20.A) -------------------------------------------------------------------------------
  const commitArchive = useCallback((ids: string[]) => {
    const current = todosRef.current;
    const next = archiveItems(current, ids, new Date());
    if (next === current) return;
    const changed = ids.filter((id) => current.find((x) => x.id === id)?.archivedAt === undefined && next.find((x) => x.id === id)?.archivedAt);
    onChange(next);
    const total = next.filter((x) => !!x.isAppointment === isAppt && !!x.archivedAt && x.status === 'done').length;
    setLive(t('planner.archiveAnnounce', { count: changed.length, total }));
    const key = 'board-archive';
    message.open({
      key,
      type: 'success',
      duration: 5,
      content: (
        <span data-testid="archive-undo" className="pp-kb-toast">
          {t('planner.archivedToast', { count: changed.length })}
          <Button type="link" size="small" data-testid="archive-undo-btn" onClick={() => { onChange(restoreItems(todosRef.current, changed)); message.destroy(key); }}>{t('common.undo')}</Button>
          {onOpenArchive && <Button type="link" size="small" data-testid="archive-view-btn" onClick={() => { message.destroy(key); onOpenArchive(); }}>{t('planner.archiveViewShort')}</Button>}
        </span>
      ),
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onChange, isAppt, message, t, onOpenArchive]);

  const doArchive = useCallback((ids: string[]) => {
    if (ids.length === 1 && !prefersReducedMotion()) {
      setLeavingId(ids[0]);
      timers.current.push(setTimeout(() => { setLeavingId(null); commitArchive(ids); }, LEAVE_MS));
      return;
    }
    commitArchive(ids);
  }, [commitArchive]);

  // ---- form ------------------------------------------------------------------------------------------------------
  const openAdd = useCallback((initial?: Partial<TodoItem>) => {
    setIsNew(true);
    setErrors(NO_ERRORS);
    setVoiceInfo(null);
    setDraft({ ...blankDraft(isAppt), ...initial });
  }, [isAppt]);

  const openFromVoice = useCallback((d: VoiceDraft, heard: string) => {
    const { todo } = draftFromVoice(d, new Date(), true);
    if (!todo) return;
    setIsNew(true);
    setErrors(NO_ERRORS);
    const marks = Array.from(new Set(d.matched.map((m) => VOICE_FIELD[m]).filter(Boolean)));
    setVoiceInfo({ heard, kind: todo.isAppointment ? 'appointment' : 'task', low: d.confidence === 'low', marks });
    setDraft(todo);
  }, []);

  useImperativeHandle(ref, () => ({ openAdd, openFromVoice }), [openAdd, openFromVoice]);

  const openEdit = (todo: TodoItem) => {
    setIsNew(false);
    setErrors(NO_ERRORS);
    setVoiceInfo(null);
    setDraft({ ...todo });
  };

  const closeForm = () => { setDraft(null); setVoiceInfo(null); };

  const handleSave = () => {
    if (!draft) return;
    setErrors(NO_ERRORS);
    const name = draft.name.trim();
    const nameValidation = draft.isAppointment ? validateAppointmentTitle(name) : validateTaskName(name);
    let locationValidation: { isValid: boolean; error?: string } = { isValid: true };
    let dateTimeValidation: { isValid: boolean; error?: string } = { isValid: true };
    let dueValidation: { isValid: boolean; error?: string } = { isValid: true };
    if (draft.isAppointment) {
      locationValidation = validateAppointmentLocation(draft.appointmentLocation || '');
      dateTimeValidation = validateAppointmentDateTime(draft.appointmentDate, draft.appointmentTime);
    } else {
      dueValidation = validateTaskDue(draft.dueDate, draft.dueTime);
    }
    if (!nameValidation.isValid || !locationValidation.isValid || !dateTimeValidation.isValid || !dueValidation.isValid) {
      setErrors({
        name: nameValidation.error || '',
        appointmentLocation: locationValidation.error || '',
        appointmentDateTime: dateTimeValidation.error || '',
        due: dueValidation.error || '',
      });
      return;
    }

    const cleaned: TodoItem = draft.isAppointment ? { ...draft, dueDate: undefined, dueTime: undefined } : draft;
    const base: TodoItem = isNew ? { ...cleaned, id: newId(), name } : { ...cleaned, name };
    const before = isNew ? undefined : todos.find((x) => x.id === base.id);
    const saved: TodoItem = !before || before.status !== base.status
      ? withStatus(base, base.status, new Date())
      : base;
    onChange(isNew ? [...todos, saved] : todos.map((x) => (x.id === saved.id ? saved : x)));
    closeForm();

    if (saved.isAppointment && hasAlerts(saved)) {
      NotificationService.scheduleAppointmentNotifications(saved);
      message.success(t(isNew ? 'todoPage.apptCreated' : 'todoPage.apptUpdated'));
    } else {
      message.success(t(isNew ? 'todoPage.taskAdded' : 'todoPage.taskUpdated'));
    }
    if (saved.isAppointment !== isAppt) onKindChanged(saved.isAppointment ? 'appointment' : 'task');
  };

  const confirmDelete = (item: TodoItem, after?: () => void) => {
    modal.confirm({
      title: t('todoPage.deleteTitle'),
      okText: t('common.delete'),
      cancelText: t('common.cancel'),
      okButtonProps: { danger: true },
      onOk: () => {
        onChange(todosRef.current.filter((x) => x.id !== item.id));
        after?.();
        message.success(t('todoPage.deleted'));
      },
    });
  };

  // ---- card menu --------------------------------------------------------------------------------------------------
  const menuItems = (item: TodoItem): MenuProps['items'] => {
    const here = columnOf(item.status);
    return [
      ...BOARD_COLUMNS.filter((c) => c !== here).map((c) => ({ key: `move-${c}`, icon: COLUMN_ICON[c], label: t('planner.moveToItem', { column: colLabel(c) }) })),
      ...(item.status !== 'done' ? [{ key: 'block', label: t(item.status === 'blocked' ? 'planner.unblock' : 'planner.markBlocked') }] : []),
      ...(item.status === 'done' ? [{ key: 'archive', icon: <InboxOutlined />, label: t('planner.archive'), 'data-testid': 'menu-archive' }] : []),
      { key: 'edit', label: t('common.edit') },
      { key: 'delete', label: t('common.delete'), danger: true },
    ];
  };
  const onMenuClick = (item: TodoItem, key: string) => {
    if (key.startsWith('move-')) doMove(item.id, key.slice(5) as BoardColumn);
    else if (key === 'block') onChange(toggleBlocked(todosRef.current, item.id));
    else if (key === 'archive') doArchive([item.id]);
    else if (key === 'edit') openEdit(item);
    else if (key === 'delete') confirmDelete(item);
  };

  // ---- week strip (appointments) ----------------------------------------------------------------------------------
  const days = useMemo(() => nextDays(7, dayjs(today)), [today]);
  const weekday = (iso: string) => new Intl.DateTimeFormat(i18n.language, { weekday: 'short' }).format(dayjs(iso).toDate());

  // ---- render -----------------------------------------------------------------------------------------------------
  const filtered = activeFilterCount(filters) > 0;
  const modalTitle = draft
    ? t(isNew ? (draft.isAppointment ? 'todoPage.addAppointment' : 'todoPage.addTask') : (draft.isAppointment ? 'todoPage.editAppointment' : 'todoPage.editTask'))
    : '';

  const switchOptions = BOARD_COLUMNS.map((c) => ({
    value: c,
    testId: `col-switch-${c}`,
    label: <span className="pp-kb-sw">{colLabel(c)}<span className="pp-kb-count" key={cols[c].length}>{cols[c].length}</span></span>,
  }));

  if (ofKind.length === 0) {
    return (
      <>
        <div data-testid={`board-${kind}`}>
          <EmptyState
            icon={isAppt ? <CalendarOutlined /> : <CheckSquareOutlined />}
            title={t(isAppt ? 'todoPage.emptyApptTitle' : 'todoPage.emptyTasksTitle')}
            description={t(isAppt ? 'todoPage.emptyApptDesc' : 'todoPage.emptyTasksDesc')}
          />
          <div className="pp-kb-empty-actions">
            <Button type="primary" icon={<PlusOutlined />} data-testid="planner-empty-add" onClick={() => openAdd()}>{t(isAppt ? 'todoPage.addAppointment' : 'todoPage.addTask')}</Button>
            <Button icon={<AudioOutlined />} data-testid="planner-empty-dictate" onClick={onDictate}>{t('planner.dictate')}</Button>
          </div>
        </div>
        {renderModals()}
      </>
    );
  }

  function renderModals() {
    return (
      <>
        <MoveSheet
          item={sheetItem}
          onClose={() => setSheetItem(null)}
          onMove={doMove}
          onBlock={(id) => onChange(toggleBlocked(todosRef.current, id))}
          onArchive={(item) => doArchive([item.id])}
          onEdit={openEdit}
          onDelete={(item) => confirmDelete(item)}
        />
        <ResponsiveModal
          open={!!draft}
          onClose={closeForm}
          title={modalTitle}
          size="md"
          testId="todo-modal"
          footer={(
            <div className="pp-form-actions">
              {!isNew && draft && (
                <Button danger className="pp-form-actions__danger" onClick={() => confirmDelete(draft, closeForm)} data-testid="todo-delete">{t('todoPage.deleteTask')}</Button>
              )}
              <Button onClick={closeForm}>{t('common.cancel')}</Button>
              <Button type="primary" onClick={handleSave} data-testid="todo-save">{isNew ? t('common.add') : t('common.save')}</Button>
            </div>
          )}
        >
          {draft && (
            <>
              {voiceInfo && (
                <VoiceConfirmBar
                  heard={voiceInfo.heard}
                  kind={draft.isAppointment ? 'appointment' : 'task'}
                  low={voiceInfo.low}
                  onKind={(k) => voice.onKind(k, voiceInfo.heard)}
                  onRedo={voice.onRedo}
                />
              )}
              <TodoForm
                draft={draft}
                onChange={(patch) => setDraft((prev) => (prev ? { ...prev, ...patch } : prev))}
                errors={errors}
                onClearError={(key) => setErrors((er) => ({ ...er, [key]: '' }))}
                categories={categories}
                regionNames={regionNames}
                goals={openGoals}
                onSubmit={handleSave}
                voiceMarks={voiceInfo?.marks}
                onUnmark={(f) => setVoiceInfo((v) => (v ? { ...v, marks: v.marks.filter((m) => m !== f) } : v))}
              />
            </>
          )}
        </ResponsiveModal>
      </>
    );
  }

  const apptsAll = isAppt ? ofKind : [];

  return (
    <>
      {isAppt && (
        <div className="pp-todo__strip" role="group" aria-label={t('todoPage.weekStrip')} data-testid="todo-week-strip">
          {days.map((iso) => {
            const count = appointmentsOnDay(apptsAll, iso).length;
            const selected = filters.day === iso;
            return (
              <button
                key={iso}
                type="button"
                className={`pp-todo__day${selected ? ' pp-todo__day--selected' : ''}`}
                aria-pressed={selected}
                aria-label={`${dayjs(iso).format('D')} ${weekday(iso)}${count ? `, ${t('todoPage.appointmentsOnDay', { count })}` : ''}`}
                data-testid={`todo-day-${iso}`}
                onClick={() => onFiltersChange({ ...filters, day: selected ? null : iso })}
              >
                <span className="pp-todo__day-name">{weekday(iso)}</span>
                <span className="pp-todo__day-num">{dayjs(iso).format('D')}</span>
                <span className="pp-todo__dots" aria-hidden="true">
                  {Array.from({ length: Math.min(count, 3) }, (_, i) => <span key={i} className="pp-todo__dot" />)}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {isAppt && filters.day && (
        <div><Chip size="sm" selected onClick={() => onFiltersChange({ ...filters, day: null })}>{t('todoPage.clearDay')}</Chip></div>
      )}

      <div className="pp-kb-cq">
      <section
        ref={rootRef}
        className="pp-kb"
        aria-label={t(isAppt ? 'planner.apptBoardAria' : 'planner.boardAria')}
        data-testid={`board-${kind}`}
        data-active-col={activeCol}
        data-over-col={overCol ?? undefined}
      >
        <span id={HINT_ID} className="pp-sr">{t('planner.keyHint')}</span>
        <div role="status" aria-live="polite" className="pp-sr" data-testid="board-live">{live}</div>
        <div className="pp-kb-switch" data-testid="col-switch">
          <SegmentedTabs size="sm" options={switchOptions} value={activeCol} onChange={(v) => setActiveCol(v as BoardColumn)} ariaLabel={t('planner.columnsAria')} />
        </div>
        {BOARD_COLUMNS.map((c) => {
          const items = cols[c];
          const limited = c === 'done' && !showAllDone && items.length > DONE_PREVIEW;
          const shown = limited ? items.slice(0, DONE_PREVIEW) : items;
          const label = colLabel(c);
          return (
            <section
              key={c}
              className="pp-kb-col"
              data-testid={`col-${c}`}
              data-col={c}
              data-tone={LANE_TONE[c]}
              data-over={overCol === c ? 'true' : undefined}
              aria-labelledby={`pp-kb-h-${kind}-${c}`}
            >
              <header className="pp-kb-col__head">
                <span className="pp-kb-col__icon" aria-hidden="true">{COLUMN_ICON[c]}</span>
                <h2 id={`pp-kb-h-${kind}-${c}`} className="pp-kb-col__title">{label}</h2>
                <span className="pp-kb-count" key={items.length} data-testid={`col-count-${c}`}>{items.length}</span>
                {c === 'done' && items.length > 0 && (
                  <button
                    type="button"
                    className="pp-kb-add"
                    aria-label={t('planner.archiveAll')}
                    title={t('planner.archiveAll')}
                    data-testid="col-archive-all"
                    onClick={() => { doArchive(items.map((i) => i.id)); setActiveCol('done'); }}
                  >
                    <InboxOutlined aria-hidden="true" />
                  </button>
                )}
                {c !== 'done' && (
                  <button
                    type="button"
                    className="pp-kb-add"
                    aria-label={t('planner.addToColumn', { column: label })}
                    data-testid={`col-add-${c}`}
                    onClick={() => openAdd({ status: statusForColumn(c) })}
                  >
                    <PlusOutlined aria-hidden="true" />
                  </button>
                )}
              </header>
              <ul role="list" className="pp-kb-list" aria-label={t('planner.columnAria', { column: label, count: items.length })}>
                {shown.map((item, i) => (
                  <TaskCard
                    key={item.id}
                    item={item}
                    kind={kind}
                    column={c}
                    today={today}
                    format={fmt}
                    nextLabel={colLabel(nextForRing(c))}
                    hintId={HINT_ID}
                    index={i}
                    goalTitle={item.goalId ? goalTitles.get(item.goalId) : undefined}
                    leaving={leavingId === item.id}
                    fresh={freshId === item.id}
                    onAdvance={() => doMove(item.id, nextForRing(c))}
                    onOpen={() => openEdit(item)}
                    onKeyMove={(dir) => onKeyMove(item, dir)}
                    onMenu={isDesktop ? undefined : () => setSheetItem(item)}
                    menuWrap={isDesktop ? (btn) => (
                      <Dropdown trigger={['click']} menu={{ items: menuItems(item), onClick: ({ key }) => onMenuClick(item, key) }}>{btn}</Dropdown>
                    ) : undefined}
                  />
                ))}
                {items.length === 0 && (
                  <li className="pp-kb-empty">
                    {t(filtered ? 'planner.laneFiltered' : 'planner.laneEmpty')}
                    {c === 'done' && archivedCount > 0 && onOpenArchive && (
                      <button type="button" className="pp-kb-showall" data-testid="done-view-archive-empty" onClick={onOpenArchive}>
                        <InboxOutlined aria-hidden="true" /> {t('planner.archiveView', { count: archivedCount })}
                      </button>
                    )}
                  </li>
                )}
                <li className="pp-kb-drop" aria-hidden="true" data-dragging-id={draggingId ?? undefined}>{t('planner.dropHere')}</li>
              </ul>
              {limited && (
                <button type="button" className="pp-kb-showall" aria-expanded={false} data-testid="done-show-all" onClick={() => setShowAllDone(true)}>
                  {t('planner.showAllDone', { count: items.length })}
                </button>
              )}
              {c === 'done' && archivedCount > 0 && onOpenArchive && items.length > 0 && (
                <button type="button" className="pp-kb-showall" data-testid="done-view-archive" onClick={onOpenArchive}>
                  <InboxOutlined aria-hidden="true" /> {t('planner.archiveView', { count: archivedCount })}
                </button>
              )}
            </section>
          );
        })}
      </section>
      </div>
      {renderModals()}
    </>
  );
});

export default TaskBoard;
