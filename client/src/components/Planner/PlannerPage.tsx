import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router-dom';
import { App, Button, Popover } from 'antd';
import { AudioOutlined, CalendarOutlined, CloseOutlined, FilterOutlined, InboxOutlined, PlusOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useAppData } from '../../context/AppContext';
import { useActionFromQuery } from '../../hooks/useActionFromQuery';
import { useAddFromQuery } from '../../hooks/useAddFromQuery';
import { useMagnetic } from '../../hooks/useMagnetic';
import { useResponsive } from '../../hooks/useResponsive';
import { useScrolledPast } from '../../hooks/useScrolledPast';
import { speechLang } from '../../services/speech';
import { downloadPdf } from '../../utils/pdfExport';
import { formatDate } from '../../utils/format';
import { NO_FILTERS, activeFilterCount, archivedOf, archiveItems, autoArchiveIds, removeItems, restoreItems, type BoardFilters } from '../../utils/todoView';
import { parseVoiceCommand, type VoiceDraft, type VoiceKind } from '../../utils/voiceCommand';
import { lexiconFor } from '../../utils/voiceLexicon';
import { Chip, GlassHeader, ResponsiveModal, SegmentedTabs, Skeleton } from '../ui';
import type { TodoItem } from '../../types';
import TaskBoard, { type PanelHandle } from './TaskBoard';
import NotesPanel from './NotesPanel';
import CalendarPanel from './calendar/CalendarPanel';
import FilterPanel from './FilterPanel';
import DictateSheet from './DictateSheet';
import ArchiveSheet from './ArchiveSheet';
import AreaGoals from '../Goals/AreaGoals';
import './planner.css';

/** `appointments` is the legacy board: it stays reachable by URL (and for legacy items) but is not a tab; Calendar replaces it. */
export type PlannerTab = 'calendar' | 'tasks' | 'appointments' | 'goals' | 'notes';
const TABS: PlannerTab[] = ['calendar', 'tasks', 'appointments', 'goals', 'notes'];
export const parseTab = (raw: string | null): PlannerTab => (TABS.includes(raw as PlannerTab) ? (raw as PlannerTab) : 'calendar');
const KIND_OF_TAB: Record<PlannerTab, VoiceKind> = { calendar: 'appointment', tasks: 'task', appointments: 'appointment', goals: 'task', notes: 'note' };
const TAB_OF_KIND: Record<VoiceKind, PlannerTab> = { task: 'tasks', appointment: 'appointments', note: 'notes' };
const ADD_LABEL: Record<PlannerTab, string> = { calendar: 'calendar.add', tasks: 'todoPage.addTask', appointments: 'todoPage.addAppointment', goals: 'calendar.tabGoals', notes: 'planner.addNote' };

/** One page for calendar, tasks, goals (placeholder) and notes (design spec 18, PRD P0-4). The tab lives in the URL: `/planner?tab=...`. */
export default function PlannerPage() {
  const { t, i18n } = useTranslation();
  const { message } = App.useApp();
  const { data, updateData, loading } = useAppData();
  const [params, setParams] = useSearchParams();
  const { isDesktop, isMobile } = useResponsive();
  const scrolled = useScrolledPast(24);
  const tab = parseTab(params.get('tab'));
  const panelRef = useRef<PanelHandle>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const pendingAdd = useRef(false);
  useMagnetic(addRef);

  const [filters, setFilters] = useState<Record<'tasks' | 'appointments', BoardFilters>>({ tasks: NO_FILTERS, appointments: NO_FILTERS });
  const [filterOpen, setFilterOpen] = useState(false);
  const [dictateOpen, setDictateOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveKind, setArchiveKind] = useState<'task' | 'appointment'>('task');
  const swept = useRef(false);
  const [live, setLive] = useState(false);
  const [pending, setPending] = useState<{ draft: VoiceDraft; heard: string } | null>(null);

  const setTab = useCallback((next: PlannerTab) => {
    const p = new URLSearchParams(params);
    p.set('tab', next);
    setParams(p, { replace: true });
  }, [params, setParams]);

  const hasData = !!data;
  useAddFromQuery(() => { if (panelRef.current) panelRef.current.openAdd(); else pendingAdd.current = true; });
  useActionFromQuery('voice', () => setDictateOpen(true));
  useEffect(() => {
    if (hasData && pendingAdd.current && panelRef.current) { pendingAdd.current = false; panelRef.current.openAdd(); }
  }, [hasData]);

  const todos: TodoItem[] = useMemo(() => (data?.todos || []).map((x) => ({ ...x, isAppointment: x.isAppointment || false })), [data?.todos]);
  const regionNames = useMemo(() => (data?.settings?.regions || []).map((r) => r.name), [data?.settings?.regions]);
  const categories = useMemo(() => Array.from(new Set(todos.map((x) => x.category).filter(Boolean))) as string[], [todos]);
  const locale = data?.settings?.locale || i18n.language;

  // ---- archive (design spec 20.A) -----------------------------------------------------------------------------------
  const autoDays = data?.settings?.plannerAutoArchiveDays || 0;
  const todosRef = useRef(todos);
  todosRef.current = todos;
  const archiveCounts = useMemo(() => ({ task: archivedOf(todos, 'task').length, appointment: archivedOf(todos, 'appointment').length }), [todos]);
  const archivedItems = useMemo(() => archivedOf(todos, archiveKind), [todos, archiveKind]);
  const fmtArchive = useCallback((d: string) => formatDate(d, { day: 'numeric', month: 'short', year: undefined }, locale), [locale]);

  const openArchive = useCallback((kind: 'task' | 'appointment') => { setArchiveKind(kind); setArchiveOpen(true); }, []);

  // One sweep per visit, after the data is loaded; legacy done items without `completedAt` are never touched.
  useEffect(() => {
    if (!hasData || swept.current) return;
    swept.current = true;
    const days = data?.settings?.plannerAutoArchiveDays || 0;
    const ids = autoArchiveIds(data?.todos || [], new Date(), days);
    if (ids.length === 0) return;
    updateData({ todos: archiveItems(data?.todos || [], ids, new Date()) });
    const key = 'planner-auto-archive';
    message.open({
      key,
      type: 'info',
      duration: 5,
      content: (
        <span data-testid="archive-auto-toast" className="pp-kb-toast">
          {t('planner.archivedAuto', { count: ids.length })}
          <Button type="link" size="small" data-testid="archive-auto-undo" onClick={() => { updateData({ todos: restoreItems(todosRef.current, ids) }); message.destroy(key); }}>{t('common.undo')}</Button>
        </span>
      ),
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasData]);

  const restoreFromArchive = (ids: string[]) => {
    const stamps = new Map(todosRef.current.filter((x) => ids.includes(x.id)).map((x) => [x.id, x.archivedAt] as const));
    updateData({ todos: restoreItems(todosRef.current, ids) });
    const key = 'planner-restore';
    message.open({
      key,
      type: 'success',
      duration: 5,
      content: (
        <span data-testid="archive-restore-toast" className="pp-kb-toast">
          {t('planner.restored')}
          <Button
            type="link"
            size="small"
            data-testid="archive-restore-undo"
            onClick={() => {
              updateData({ todos: todosRef.current.map((x) => (stamps.has(x.id) ? { ...x, archivedAt: stamps.get(x.id) } : x)) });
              message.destroy(key);
            }}
          >{t('common.undo')}</Button>
        </span>
      ),
    });
  };
  const deleteFromArchive = (ids: string[]) => {
    updateData({ todos: removeItems(todosRef.current, ids) });
    message.success(t('todoPage.deleted'));
  };
  const setAutoDays = (n: number) => {
    if (data) updateData({ settings: { ...data.settings, plannerAutoArchiveDays: n as 0 | 7 | 14 | 30 | 90 } });
  };

  // ---- voice ------------------------------------------------------------------------------------------------------
  const deliver = useCallback((draft: VoiceDraft, heard: string) => {
    setPending({ draft, heard });
    const target = TAB_OF_KIND[draft.kind];
    if (target !== tab) setTab(target);
  }, [tab, setTab]);

  useEffect(() => {
    if (!pending || TAB_OF_KIND[pending.draft.kind] !== tab) return;
    panelRef.current?.openFromVoice(pending.draft, pending.heard);
    setPending(null);
  }, [pending, tab]);

  const parse = (text: string, extra: { forceKind?: VoiceKind } = {}) =>
    parseVoiceCommand(text, new Date(), { locale: i18n.language, hint: KIND_OF_TAB[tab], regionNames, ...extra });

  const onHeard = (text: string): boolean => {
    const draft = parse(text);
    if (!draft.title) return false;
    setDictateOpen(false);
    deliver(draft, text);
    return true;
  };

  const voiceBar = useMemo(() => ({
    onKind: (kind: VoiceKind, heard: string) => deliver(parseVoiceCommand(heard, new Date(), { locale: i18n.language, forceKind: kind, regionNames }), heard),
    onRedo: () => setDictateOpen(true),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [deliver, i18n.language, regionNames]);

  // ---- PDF (logic unchanged: exports the active tab's pending items) ------------------------------------------------
  const exportPdf = async () => {
    const forAppts = tab === 'appointments';
    const rows = todos.filter((x) => x.isAppointment === forAppts && x.status !== 'done');
    if (rows.length === 0) {
      message.warning(t(forAppts ? 'todoPage.noPendingAppts' : 'todoPage.noPendingTasks'));
      return;
    }
    const generated = `Generated on ${formatDate(new Date().toISOString(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
    try {
      await downloadPdf(forAppts ? {
        title: 'Appointments (Pending)',
        subtitle: `${rows.length} appointment(s)`,
        filename: `Appointments_${dayjs().format('YYYY-MM-DD')}`,
        columns: [
          { title: 'Task', dataIndex: 'name' },
          { title: 'Category', dataIndex: 'category', render: (v) => v || 'General' },
          { title: 'Date', dataIndex: 'appointmentDate', render: (v) => (v ? formatDate(v) : '-') },
          { title: 'Time', dataIndex: 'appointmentTime', render: (v) => v || '-' },
          { title: 'Location', dataIndex: 'appointmentLocation', render: (v) => v || '-' },
          { title: 'Priority', dataIndex: 'priority' },
          { title: 'Status', dataIndex: 'status' },
        ],
        data: rows,
        additionalInfo: [generated],
      } : {
        title: 'Tasks (Pending)',
        subtitle: `${rows.length} task(s)`,
        filename: `Tasks_${dayjs().format('YYYY-MM-DD')}`,
        columns: [
          { title: 'Task', dataIndex: 'name' },
          { title: 'Category', dataIndex: 'category', render: (v) => v || 'General' },
          { title: 'Country', dataIndex: 'location', render: (v) => v || '-' },
          { title: 'Priority', dataIndex: 'priority' },
          { title: 'Status', dataIndex: 'status' },
        ],
        data: rows,
        additionalInfo: [generated],
      });
      message.success(t('todoPage.pdfOk'));
    } catch (err) {
      console.error(err);
      message.error(t('todoPage.pdfFailed'));
    }
  };

  // ---- render -----------------------------------------------------------------------------------------------------
  if (!data) {
    if (loading) {
      return (
        <div className="pp-planner" data-testid="planner-loading" aria-busy="true">
          <Skeleton count={3} height={60} />
        </div>
      );
    }
    return <div className="pp-planner" data-testid="planner-no-data">{t('todoPage.noData')}</div>;
  }

  const boardTab = tab === 'tasks' || tab === 'appointments' ? tab : null;
  const tabFilters = boardTab ? filters[boardTab] : NO_FILTERS;
  const setTabFilters = (next: BoardFilters) => { if (boardTab) setFilters((f) => ({ ...f, [boardTab]: next })); };
  const activeCount = activeFilterCount(tabFilters);
  const activeArchived = boardTab ? archiveCounts[boardTab === 'tasks' ? 'task' : 'appointment'] : 0;
  const stuck = !isDesktop && scrolled;
  const expanded = isDesktop && !scrolled ? ' is-expanded' : '';
  const datePill = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  const addLabel = t(ADD_LABEL[tab]);
  const lex = lexiconFor(i18n.language);

  const filterPanel = (
    <FilterPanel filters={tabFilters} onChange={setTabFilters} categories={categories} showBlocked={tab === 'tasks'} onExport={exportPdf} />
  );

  const chips: Array<{ key: string; label: string; clear: () => void }> = [];
  if (tabFilters.priority !== 'all') chips.push({ key: 'priority', label: t(`todoPage.priority${tabFilters.priority.charAt(0).toUpperCase()}${tabFilters.priority.slice(1)}`), clear: () => setTabFilters({ ...tabFilters, priority: 'all' }) });
  if (tabFilters.category) chips.push({ key: 'category', label: tabFilters.category, clear: () => setTabFilters({ ...tabFilters, category: '' }) });
  if (tabFilters.blockedOnly) chips.push({ key: 'blocked', label: t('planner.blockedOnly'), clear: () => setTabFilters({ ...tabFilters, blockedOnly: false }) });
  if (tabFilters.day) chips.push({ key: 'day', label: formatDate(tabFilters.day, { day: 'numeric', month: 'short', year: undefined }, locale), clear: () => setTabFilters({ ...tabFilters, day: null }) });

  return (
    <div className="pp-planner" data-testid="planner-page">
      <GlassHeader
        testId="planner-header"
        className="pl-in"
        style={{ '--i': 0 } as CSSProperties}
        stuck={stuck}
        title={t('nav.productivity')}
        pill={(
          <span className="pp-gh__pill pl-pill" data-testid="planner-date">
            {!stuck && <CalendarOutlined aria-hidden="true" />}
            <span>{datePill}</span>
          </span>
        )}
        actions={(
          <>
            {boardTab && (isDesktop ? (
              <Popover
                trigger="click"
                placement="bottomRight"
                open={filterOpen}
                onOpenChange={setFilterOpen}
                content={filterPanel}
                destroyOnHidden
              >
                <button type="button" className="pl-hdrbtn pp-expbtn" aria-label={t('planner.filters')} title={t('planner.filters')} aria-haspopup="dialog" aria-expanded={filterOpen} data-testid="planner-filter-btn">
                  <FilterOutlined />
                  <span className="pp-expbtn__label">{activeCount > 0 ? `${t('planner.filters')} (${activeCount})` : t('planner.filters')}</span>
                </button>
              </Popover>
            ) : (
              <button type="button" className="pl-hdrbtn pp-expbtn" aria-label={t('planner.filters')} title={t('planner.filters')} aria-haspopup="dialog" aria-expanded={filterOpen} data-testid="planner-filter-btn" onClick={() => setFilterOpen(true)}>
                <FilterOutlined />
                <span className="pp-expbtn__label">{t('planner.filters')}</span>
              </button>
            ))}
            {boardTab && !isMobile && (
              <button
                type="button"
                className="pl-hdrbtn pp-expbtn"
                aria-label={t('planner.archiveAria', { count: activeArchived })}
                title={t('planner.archive')}
                aria-haspopup="dialog"
                aria-expanded={archiveOpen}
                data-testid="planner-archive-btn"
                onClick={() => openArchive(boardTab === 'tasks' ? 'task' : 'appointment')}
              >
                <InboxOutlined />
                {activeArchived > 0 && <span className="pp-expbtn__badge" data-testid="planner-archive-count">{activeArchived}</span>}
                <span className="pp-expbtn__label">{t('planner.archive')}</span>
              </button>
            )}
            <button type="button" className={`pl-hdrbtn pp-expbtn${expanded}`} aria-label={t('planner.dictate')} title={t('planner.dictate')} aria-haspopup="dialog" data-testid="planner-dictate" onClick={() => setDictateOpen(true)}>
              <AudioOutlined className={live ? 'is-live' : undefined} />
              <span className="pp-expbtn__label">{t('planner.dictate')}</span>
            </button>
            {tab !== 'goals' && <button ref={addRef} type="button" className={`pl-addbtn pp-expbtn${expanded}`} aria-label={addLabel} title={addLabel} data-testid="planner-add" onClick={() => panelRef.current?.openAdd()}>
              <PlusOutlined className="pl-addbtn__icon" />
              <span className="pp-expbtn__label">{addLabel}</span>
            </button>}
          </>
        )}
      />

      <div className="pl-in" style={{ '--i': 1 } as CSSProperties} data-testid="planner-tabs">
        <SegmentedTabs
          ariaLabel={t('planner.tabsAria')}
          value={tab === 'appointments' ? 'calendar' : tab}
          onChange={(v) => setTab(v as PlannerTab)}
          options={[
            { value: 'calendar', label: t('calendar.tabCalendar'), testId: 'planner-tab-calendar' },
            { value: 'tasks', label: t('todoPage.tasks'), testId: 'planner-tab-tasks' },
            { value: 'goals', label: t('calendar.tabGoals'), testId: 'planner-tab-goals' },
            { value: 'notes', label: t('nav.notes'), testId: 'planner-tab-notes' },
          ]}
        />
      </div>

      {chips.length > 0 && (
        <div className="pl-chips" data-testid="planner-filter-chips">
          {chips.map((c) => (
            <Chip key={c.key} size="sm" selected icon={<CloseOutlined />} onClick={c.clear}>{c.label}</Chip>
          ))}
          <Button type="link" size="small" data-testid="planner-clear-filters" onClick={() => setTabFilters({ ...NO_FILTERS })}>{t('planner.clearFilters')}</Button>
        </div>
      )}

      <div className="pl-panel pl-in" style={{ '--i': 2 } as CSSProperties} role="tabpanel" key={boardTab ? 'board' : tab}>
        {boardTab ? (
          <TaskBoard
            ref={panelRef}
            kind={boardTab === 'tasks' ? 'task' : 'appointment'}
            todos={todos}
            regionNames={regionNames}
            categories={categories}
            filters={tabFilters}
            onFiltersChange={setTabFilters}
            onChange={(next) => updateData({ todos: next })}
            onKindChanged={(k) => setTab(k === 'task' ? 'tasks' : 'appointments')}
            voice={voiceBar}
            onDictate={() => setDictateOpen(true)}
            archivedCount={activeArchived}
            onOpenArchive={() => openArchive(boardTab === 'tasks' ? 'task' : 'appointment')}
          />
        ) : tab === 'calendar' ? (
          <CalendarPanel
            ref={panelRef}
            events={data.events ?? []}
            todos={todos}
            locale={locale}
            now={new Date()}
            onSave={(patch) => updateData(patch)}
            onOpenLegacy={() => setTab('appointments')}
          />
        ) : tab === 'goals' ? (
          <AreaGoals area="personal" locale={locale} />
        ) : (
          <NotesPanel ref={panelRef} voice={voiceBar} onDictate={() => setDictateOpen(true)} />
        )}
      </div>

      {!isDesktop && (
        <ResponsiveModal open={filterOpen} onClose={() => setFilterOpen(false)} title={t('planner.filters')} size="sm" testId="planner-filter-sheet">
          {isMobile && boardTab && (
            <button
              type="button"
              className="pp-menurow pp-menurow--lg pp-ar-filterrow"
              data-testid="planner-archive-row"
              onClick={() => { setFilterOpen(false); openArchive(boardTab === 'tasks' ? 'task' : 'appointment'); }}
            >
              <span className="pp-menurow__icon" aria-hidden="true"><InboxOutlined /></span>
              {t('planner.archiveView', { count: activeArchived })}
            </button>
          )}
          {filterPanel}
        </ResponsiveModal>
      )}

      <ArchiveSheet
        open={archiveOpen}
        kind={archiveKind}
        onKindChange={setArchiveKind}
        items={archivedItems}
        counts={archiveCounts}
        locale={locale}
        format={fmtArchive}
        autoDays={autoDays}
        onAutoDaysChange={setAutoDays}
        onRestore={restoreFromArchive}
        onDelete={deleteFromArchive}
        onClose={() => setArchiveOpen(false)}
      />

      <DictateSheet
        open={dictateOpen}
        onClose={() => setDictateOpen(false)}
        lang={speechLang(i18n.language, data.settings?.locale)}
        onSubmit={onHeard}
        onLive={setLive}
        partialLanguage={lex.partial}
      />
    </div>
  );
}
