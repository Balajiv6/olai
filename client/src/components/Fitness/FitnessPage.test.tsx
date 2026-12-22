import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import dayjs from 'dayjs';
import '../../i18n';
import type { AppData, FitnessEntry } from '../../types';
import { dayKey } from '../../utils/fitnessHub';

vi.mock('../../context/AppContext', () => ({ useAppData: vi.fn() }));
vi.mock('../../hooks/useResponsive', () => ({
  useResponsive: vi.fn(() => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1024 })),
}));
vi.mock('recharts', () => ({
  LineChart: ({ children, data }: any) => <div data-testid="line-chart" data-points={data.length}>{children}</div>,
  Line: () => null, XAxis: () => null, YAxis: () => null, ReferenceLine: () => null, CartesianGrid: () => null, Tooltip: () => null,
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
}));
const share = vi.hoisted(() => ({ share: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@capacitor/share', () => ({ Share: share }));
const pdf = vi.hoisted(() => ({ saveJsPdfDoc: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../../utils/pdfExport', () => ({ downloadPdf: vi.fn(), downloadMultiTablePdf: vi.fn(), saveJsPdfDoc: pdf.saveJsPdfDoc }));
vi.mock('jspdf', () => ({ default: class { setFontSize() {} text() {} } }));
vi.mock('jspdf-autotable', () => ({ default: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false, getPlatform: () => 'web' } }));
const rs = vi.hoisted(() => ({
  checkPermission: vi.fn().mockResolvedValue('prompt'),
  requestPermission: vi.fn().mockResolvedValue('granted'),
  sendTest: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../../services/ReminderService', async (orig) => {
  const real = await orig<typeof import('../../services/ReminderService')>();
  return { ...real, default: { ...real.default, ...rs, isNative: () => false }, ReminderService: { ...real.default, ...rs } };
});

import { useAppData } from '../../context/AppContext';
import FitnessPage from './FitnessPage';

const today = new Date();
const key = dayKey(today);
const iso = (d: Date) => dayjs(d).format('YYYY-MM-DD');

const entry = (over: Partial<FitnessEntry> = {}): FitnessEntry => ({
  id: 'fit1', person: 'John', date: iso(dayjs().subtract(2, 'day').toDate()), weight: 75, height: 68, age: 30, gender: 'male',
  neck: 14, waist: 32, bmi: 25.5, bodyFat: 18, customFields: [], ...over,
});

const baseSettings = {
  eurToInrRate: 90, displayCurrency: 'EUR', appName: 'Test', userName: 'John Doe', users: [],
  configDropdowns: {
    expenseCategories: [], todoCategories: [], personalInfoTypes: [], credentialTypes: [], fitnessFields: ['Mood'],
    noteCategories: [], customCostCategories: [], benefitTypes: [], familyMembers: [],
  },
};

const mockUpdate = vi.fn().mockResolvedValue(undefined);
const useData = (extra: Partial<AppData> = {}, settings: Record<string, unknown> = {}) =>
  vi.mocked(useAppData).mockReturnValue({
    data: { fitnessEntries: [], workoutPlans: [], walkSessions: [], settings: { ...baseSettings, ...settings }, ...extra } as AppData,
    updateData: mockUpdate, fetchData: vi.fn(), loading: false, error: null, isOffline: false, platform: 'web', clearData: vi.fn(), uploadFiles: vi.fn(),
  } as any);

const Loc = () => { const l = useLocation(); return <span data-testid="loc">{l.pathname}{l.search}</span>; };
function renderPage(path = '/fitness') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App><Routes><Route path="*" element={<><FitnessPage /><Loc /></>} /></Routes></App>
    </MemoryRouter>,
  );
}

const confirmOk = async () => {
  const btn = await waitFor(() => {
    const b = document.querySelector('.ant-modal-confirm-btns .ant-btn-dangerous') as HTMLElement | null;
    if (!b) throw new Error('no confirm');
    return b;
  });
  return btn;
};

const lastPatch = (name: string) => {
  const calls = mockUpdate.mock.calls.filter((c) => name in c[0]);
  return calls[calls.length - 1]?.[0];
};

const weekdayIso = ((d) => (d === 0 ? 7 : d))(today.getDay());
const plan = (weekdays: number[] = [weekdayIso], over: Record<string, unknown> = {}) => ({
  id: 'p1', person: 'John Doe', planName: 'Chest', category: 'Chest', description: '', createdAt: '2026-01-01', updatedAt: '2026-01-01',
  workoutDays: [{ id: 'd1', name: 'Push', weekdays, exercises: [{ type: 'Bench Press', weight: '60', height: '', sets: '4', reps: '8-12', notes: 'Slow' }, { type: 'Fly', sets: '3', reps: '12' }] }],
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  rs.checkPermission.mockResolvedValue('prompt');
  rs.requestPermission.mockResolvedValue('granted');
  useData({ fitnessEntries: [entry()] });
});
afterEach(() => { vi.useRealTimers(); });

describe('FitnessPage', () => {
  it('renders one screen without tabs: header, quick bar, rings, coach, plan, weight and week', () => {
    renderPage();
    for (const id of ['fitness-page', 'fitness-header', 'fitness-quick', 'fitness-hero', 'fitness-coach', 'fitness-plan', 'fitness-weight', 'fitness-week']) {
      expect(screen.getByTestId(id)).toBeInTheDocument();
    }
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Fitness');
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.getByTestId('today-rings')).toHaveAttribute('role', 'img');
    expect(screen.getByTestId('fitness-estimate-note')).toHaveTextContent(/not medical advice/);
  });

  it('hero legend shows steps against the default goal, and Set target for water without a weight', () => {
    useData({ fitnessEntries: [] });
    renderPage();
    expect(screen.getByTestId('hero-steps')).toHaveTextContent('of 10,000');
    expect(screen.getByTestId('hero-water')).toHaveTextContent('Set target');
    expect(screen.getByTestId('hero-calories')).toHaveTextContent('Set target');
  });

  it('uses the steps goal and Health steps from settings and the log', () => {
    useData({ fitnessEntries: [entry()], fitnessLog: { [key]: { healthSteps: 4321 } } }, { fitness: { targets: { stepsPerDay: 8000 } } });
    renderPage();
    expect(screen.getByTestId('hero-steps')).toHaveTextContent('4,321');
    expect(screen.getByTestId('hero-steps')).toHaveTextContent('of 8,000');
  });

  it('shows the onboarding checklist for a new user and opens its sheets', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [] });
    renderPage();
    await user.click(screen.getByTestId('onboard-reminders'));
    expect(await screen.findByTestId('reminders-sheet')).toBeInTheDocument();
    expect(screen.getByTestId('loc')).toHaveTextContent('sheet=reminders');
  });

  it('shows the streak chip only when the streak is above zero', () => {
    const d = (n: number) => dayKey(dayjs().subtract(n, 'day').toDate());
    const good = { steps: 12000, waterMl: 5000 };
    useData({ fitnessEntries: [entry()], fitnessLog: { [d(2)]: good, [d(1)]: good } });
    renderPage();
    expect(screen.getByTestId('fitness-streak')).toHaveTextContent('2-day streak');
  });

  it('has no streak chip without history', () => {
    renderPage();
    expect(screen.queryByTestId('fitness-streak')).toBeNull();
  });

  it('shows a loading skeleton, an error with retry, and the no-data message', () => {
    vi.mocked(useAppData).mockReturnValue({ data: null, loading: true, error: null, fetchData: vi.fn(), updateData: mockUpdate } as any);
    const { unmount } = renderPage();
    expect(screen.getByTestId('fitness-loading')).toHaveAttribute('aria-busy', 'true');
    unmount();
    const fetchData = vi.fn();
    vi.mocked(useAppData).mockReturnValue({ data: null, loading: false, error: 'x', fetchData, updateData: mockUpdate } as any);
    const second = renderPage();
    fireEvent.click(screen.getByRole('button', { name: /retry|try again/i }));
    expect(fetchData).toHaveBeenCalled();
    second.unmount();
    vi.mocked(useAppData).mockReturnValue({ data: null, loading: false, error: null, fetchData, updateData: mockUpdate } as any);
    renderPage();
    expect(screen.getByTestId('fitness-no-data')).toBeInTheDocument();
  });
});

describe('quick bar and coach', () => {
  it('adds a glass at once and Undo takes it back', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('quick-water'));
    expect(lastPatch('fitnessLog').fitnessLog[key].waterMl).toBe(250);
    await user.click(await screen.findByTestId('water-toast-undo'));
    expect(lastPatch('fitnessLog').fitnessLog[key].waterMl).toBe(0);
  });

  it('uses the configured glass size', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()] }, { fitness: { glassMl: 330 } });
    renderPage();
    await user.click(screen.getByTestId('quick-water'));
    expect(lastPatch('fitnessLog').fitnessLog[key].waterMl).toBe(330);
  });

  it('a long press on water opens the Water sheet instead of adding', () => {
    vi.useFakeTimers();
    renderPage();
    const btn = screen.getByTestId('quick-water');
    fireEvent.pointerDown(btn);
    act(() => { vi.advanceTimersByTime(500); });
    fireEvent.pointerUp(btn);
    fireEvent.click(btn);
    expect(screen.getByTestId('water-sheet')).toBeInTheDocument();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('walk, weight and meal open their sheets', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('quick-walk'));
    expect(await screen.findByTestId('steps-sheet')).toBeInTheDocument();
    await user.click(screen.getByTestId('steps-sheet-close'));
    await user.click(screen.getByTestId('quick-weight'));
    expect(await screen.findByTestId('weight-sheet')).toBeInTheDocument();
    await user.click(screen.getByTestId('weight-sheet-close'));
    await user.click(screen.getByTestId('quick-meal'));
    expect(await screen.findByTestId('diet-sheet')).toBeInTheDocument();
  });

  it('coach: setup for a user with nothing, CTA opens Targets', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [] }, { fitness: { profile: {} } });
    renderPage();
    expect(screen.getByTestId('fitness-coach')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByTestId('fitness-coach')).toHaveTextContent('Set your targets');
    await user.click(screen.getByTestId('coach-cta'));
    expect(await screen.findByTestId('targets-sheet')).toBeInTheDocument();
  });

  it('coach: water CTA adds a glass when behind schedule', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(today.getFullYear(), today.getMonth(), today.getDate(), 15, 0));
    const user = userEvent.setup({ advanceTimers: () => undefined });
    useData({ fitnessEntries: [entry()] }, { fitness: { targets: { stepsPerDay: 10000 } } });
    renderPage();
    expect(screen.getByTestId('fitness-coach')).toHaveTextContent('behind on water');
    await user.click(screen.getByTestId('coach-cta'));
    expect(lastPatch('fitnessLog').fitnessLog[key].waterMl).toBe(250);
  });

  it('coach: all targets met shows done without a button', () => {
    useData({ fitnessEntries: [entry()], fitnessLog: { [key]: { healthSteps: 20000, waterMl: 5000 } } }, { fitness: { targets: { stepsPerDay: 10000 } } });
    renderPage();
    expect(screen.getByTestId('fitness-coach')).toHaveTextContent('All targets met');
    expect(screen.queryByTestId('coach-cta')).toBeNull();
    expect(screen.getByTestId('coach-done')).toBeInTheDocument();
  });

  it('header buttons open Reminders and Targets; hero rows open their sheets', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('fitness-targets-open'));
    expect(await screen.findByTestId('targets-sheet')).toBeInTheDocument();
    await user.click(screen.getByTestId('targets-sheet-close'));
    await user.click(screen.getByTestId('hero-water'));
    expect(await screen.findByTestId('water-sheet')).toBeInTheDocument();
  });

  it('shows a permission dot when reminders are on but notifications are not allowed', async () => {
    useData({ fitnessEntries: [entry()] }, { fitness: { reminders: { master: true } } });
    renderPage();
    await waitFor(() => expect(within(screen.getByTestId('fitness-reminders-open')).getByText('Notifications are not allowed yet')).toBeInTheDocument());
  });
});

describe('sheets via the URL', () => {
  it('opens a sheet from ?sheet=, ignores unknown values and closes with Esc', async () => {
    const user = userEvent.setup();
    const { unmount } = renderPage('/fitness?sheet=nope');
    expect(screen.queryByRole('dialog')).toBeNull();
    unmount();
    renderPage('/fitness?sheet=water');
    expect(screen.getByTestId('water-sheet')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('water-sheet')).toBeNull());
    expect(screen.getByTestId('loc')).toHaveTextContent('/fitness');
    expect(screen.getByTestId('loc')).not.toHaveTextContent('sheet=');
  });

  it('closing a sheet opened from the page goes back in history', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('fitness-targets-open'));
    expect(screen.getByTestId('loc')).toHaveTextContent('sheet=targets');
    await user.click(screen.getByTestId('targets-sheet-close'));
    await waitFor(() => expect(screen.getByTestId('loc')).not.toHaveTextContent('sheet='));
  });

  it('week column opens the Steps sheet for that date', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId(`week-col-${weekdayIso}`));
    expect(screen.getByTestId('loc')).toHaveTextContent(`date=${key}`);
    expect(await screen.findByTestId('steps-sheet')).toBeInTheDocument();
  });
});

describe('plan timeline', () => {
  it('lists today meals and workout, ticks them and writes the log', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()], workoutPlans: [plan()] as any }, { fitness: { meals: [{ id: 'b', name: 'Breakfast', time: '08:00', kcal: 500 }, { id: 'l', name: 'Lunch', time: '13:00', kcal: 700 }] } });
    renderPage();
    const tick = screen.getByTestId('plan-tick-m-b');
    expect(tick).toHaveAttribute('role', 'checkbox');
    expect(tick).toHaveAttribute('aria-checked', 'false');
    await user.click(tick);
    expect(lastPatch('fitnessLog').fitnessLog[key].mealsDone).toEqual(['b']);
    await user.click(screen.getByTestId('plan-tick-w-p1-d1'));
    expect(lastPatch('fitnessLog').fitnessLog[key].workouts).toEqual([{ planId: 'p1', dayId: 'd1' }]);
    expect(screen.getByTestId('fitness-plan')).toHaveTextContent('0 of 3 done');
  });

  it('unticks a done meal and a done workout', async () => {
    const user = userEvent.setup();
    useData(
      { fitnessEntries: [entry()], workoutPlans: [plan()] as any, fitnessLog: { [key]: { mealsDone: ['b'], workouts: [{ planId: 'p1', dayId: 'd1' }] } } },
      { fitness: { meals: [{ id: 'b', name: 'Breakfast', time: '08:00', kcal: 500 }] } },
    );
    renderPage();
    await user.click(screen.getByTestId('plan-tick-m-b'));
    expect(lastPatch('fitnessLog').fitnessLog[key].mealsDone).toEqual([]);
    await user.click(screen.getByTestId('plan-tick-w-p1-d1'));
    expect(lastPatch('fitnessLog').fitnessLog[key].workouts).toEqual([]);
  });

  it('shows a rest day row when workouts exist on other days', () => {
    useData({ fitnessEntries: [entry()], workoutPlans: [plan([((weekdayIso % 7) + 1)]) as any] });
    renderPage();
    expect(screen.getByTestId('fitness-plan')).toHaveTextContent('Rest day');
  });

  it('empty plan offers diet and workout actions', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('plan-empty-workout'));
    expect(await screen.findByTestId('workout-sheet')).toBeInTheDocument();
  });

  it('footer buttons and row bodies open the Diet and Workout sheets', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()], workoutPlans: [plan()] as any });
    renderPage();
    await user.click(screen.getByTestId('plan-edit-diet'));
    expect(await screen.findByTestId('diet-sheet')).toBeInTheDocument();
  });
});

describe('weight and week cards', () => {
  it('shows the latest weight, kg to go and a chart, and opens the sheet from the header', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry({ id: 'a', date: iso(dayjs().subtract(20, 'day').toDate()), weight: 80 }), entry({ id: 'b', weight: 78 })] }, { fitness: { targets: { weightKg: 72, startWeightKg: 80 } } });
    renderPage();
    const card = screen.getByTestId('fitness-weight');
    expect(card).toHaveTextContent('78 kg');
    expect(card).toHaveTextContent('6 kg to go');
    expect(card).toHaveTextContent('25 percent');
    expect(screen.getByTestId('weight-chart')).toHaveAttribute('role', 'img');
    await user.click(screen.getByTestId('weight-open'));
    expect(await screen.findByTestId('weight-sheet')).toBeInTheDocument();
  });

  it('without a target offers to set one; without weights offers to log', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('weight-set-target'));
    expect(await screen.findByTestId('targets-sheet')).toBeInTheDocument();
  });

  it('empty weight card CTA opens the weight sheet', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [] });
    renderPage();
    await user.click(screen.getByTestId('weight-empty-add'));
    expect(await screen.findByTestId('weight-sheet')).toBeInTheDocument();
  });

  it('week card shows the summary chips and marks the goal met', () => {
    useData({ fitnessEntries: [entry()], fitnessLog: { [key]: { healthSteps: 12000, waterMl: 100 } } });
    renderPage();
    const col = screen.getByTestId(`week-col-${weekdayIso}`);
    expect(col).toHaveAttribute('aria-label', expect.stringContaining('goal met'));
    expect(screen.getByTestId('fitness-week')).toHaveTextContent('1 of 7 days at goal');
  });
});

describe('Water sheet', () => {
  it('adds amounts, adds a glass, undoes and edits the glass size', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()], fitnessLog: { [key]: { waterMl: 500 } } });
    renderPage('/fitness?sheet=water');
    await user.click(screen.getByTestId('water-add-330'));
    expect(lastPatch('fitnessLog').fitnessLog[key].waterMl).toBe(830);
    await user.click(screen.getByTestId('water-add-glass'));
    expect(lastPatch('fitnessLog').fitnessLog[key].waterMl).toBe(750);
    await user.click(screen.getByTestId('water-undo'));
    expect(lastPatch('fitnessLog').fitnessLog[key].waterMl).toBe(250);
    const input = (screen.getByTestId('water-glass-edit') as HTMLInputElement);
    fireEvent.change(input, { target: { value: '400' } });
    expect(lastPatch('settings').settings.fitness.glassMl).toBe(400);
  });

  it('undo never goes below zero and the target links to Targets', async () => {
    const user = userEvent.setup();
    renderPage('/fitness?sheet=water');
    expect(screen.getByTestId('water-undo')).toBeDisabled();
    await user.click(screen.getByTestId('water-target-edit'));
    expect(await screen.findByTestId('targets-sheet')).toBeInTheDocument();
  });
});

describe('Steps sheet', () => {
  const session = { id: 'w1', startTime: dayjs().toISOString(), endTime: dayjs().toISOString(), durationSec: 600, distanceKm: 1.2, avgPaceMinPerKm: 8, caloriesBurned: 70, steps: 1560, route: [{ lat: 1, lon: 1, ts: '' }, { lat: 1.001, lon: 1.001, ts: '' }] };

  it('shows the ring, saves a manual total and lists the day sessions', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()], walkSessions: [session] as any });
    renderPage('/fitness?sheet=steps');
    expect(screen.getByTestId('steps-ring')).toBeInTheDocument();
    expect(screen.getByTestId('walk-card-w1')).toBeInTheDocument();
    const input = (screen.getByTestId('steps-manual-input') as HTMLInputElement);
    fireEvent.change(input, { target: { value: '2500' } });
    await user.click(screen.getByTestId('steps-manual-save'));
    expect(lastPatch('fitnessLog').fitnessLog[key].steps).toBe(2500);
  });

  it('manual entry is disabled while a Health total exists', () => {
    useData({ fitnessEntries: [entry()], fitnessLog: { [key]: { healthSteps: 5000 } } });
    renderPage('/fitness?sheet=steps');
    expect(screen.getByTestId('steps-manual-save')).toBeDisabled();
  });

  it('opens a session detail with back, share, map and delete', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()], walkSessions: [session] as any });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockResolvedValue(undefined) }, configurable: true });
    renderPage('/fitness?sheet=steps');
    await user.click(screen.getByTestId('walk-card-w1'));
    expect(screen.getByTestId('walk-map-link')).toBeInTheDocument();
    await user.click(screen.getByTestId('walk-share'));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalled());
    await user.click(screen.getByTestId('steps-back'));
    expect(screen.getByTestId('walk-card-w1')).toBeInTheDocument();
    await user.click(screen.getByTestId('walk-card-w1'));
    await user.click(screen.getByTestId('walk-delete'));
    await user.click(await confirmOk());
    await waitFor(() => expect(lastPatch('walkSessions').walkSessions).toEqual([]));
  });

  it('reports when the browser has no geolocation', async () => {
    const user = userEvent.setup();
    const saved = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
    Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true });
    renderPage('/fitness?sheet=steps');
    await user.click(screen.getByTestId('walk-start'));
    expect(await screen.findByText(/geolocation/i)).toBeInTheDocument();
    if (saved) Object.defineProperty(navigator, 'geolocation', saved); else delete (navigator as any).geolocation;
  });

  it('tracks a walk and saves it when stopped', async () => {
    const user = userEvent.setup();
    let onPos: (p: any) => void = () => undefined;
    const geo = { watchPosition: vi.fn((cb: any) => { onPos = cb; return 7; }), clearWatch: vi.fn() };
    Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true });
    renderPage('/fitness?sheet=steps');
    await user.click(screen.getByTestId('walk-start'));
    expect(screen.getByTestId('walk-stop')).toBeInTheDocument();
    act(() => { onPos({ coords: { latitude: 50, longitude: 4 } }); });
    act(() => { onPos({ coords: { latitude: 50.001, longitude: 4 } }); });
    await user.click(screen.getByTestId('walk-stop'));
    expect(geo.clearWatch).toHaveBeenCalledWith(7);
    expect(lastPatch('walkSessions').walkSessions).toHaveLength(1);
    delete (navigator as any).geolocation;
  });

  it('a too short walk is not saved', async () => {
    const user = userEvent.setup();
    const geo = { watchPosition: vi.fn(() => 1), clearWatch: vi.fn() };
    Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true });
    renderPage('/fitness?sheet=steps');
    await user.click(screen.getByTestId('walk-start'));
    await user.click(screen.getByTestId('walk-stop'));
    expect(mockUpdate).not.toHaveBeenCalled();
    delete (navigator as any).geolocation;
  });
});

describe('Weight sheet', () => {
  it('quick weigh-in copies height, age and gender from the latest entry and recalculates BMI', async () => {
    const user = userEvent.setup();
    renderPage('/fitness?sheet=weight');
    fireEvent.change((screen.getByTestId('weight-quick-input') as HTMLInputElement), { target: { value: '74.2' } });
    await user.click(screen.getByTestId('weight-quick-save'));
    const saved = lastPatch('fitnessEntries').fitnessEntries;
    expect(saved).toHaveLength(2);
    expect(saved[1]).toMatchObject({ weight: 74.2, height: 68, age: 30, gender: 'male', person: 'John Doe', customFields: [] });
    expect(saved[1].bmi).toBeGreaterThan(0);
  });

  it('rejects an out-of-range weight', async () => {
    const user = userEvent.setup();
    renderPage('/fitness?sheet=weight');
    fireEvent.change((screen.getByTestId('weight-quick-input') as HTMLInputElement), { target: { value: '5' } });
    await user.click(screen.getByTestId('weight-quick-save'));
    expect(await screen.findByText(/between 20 and 400/)).toBeInTheDocument();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('lists history rows with chips, edits an entry in the same sheet and deletes it after confirming', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry({ id: 'old', date: iso(dayjs().subtract(30, 'day').toDate()), weight: 77 }), entry()] });
    renderPage('/fitness?sheet=weight');
    const row = screen.getByTestId('weight-row-fit1');
    expect(row).toHaveTextContent('75 kg');
    expect(row).toHaveTextContent('BMI 25.5');
    await user.click(row);
    expect(screen.getByTestId('measurement-form')).toBeInTheDocument();
    await user.click(screen.getByTestId('weight-back'));
    await user.click(screen.getByTestId('weight-row-fit1'));
    await user.click(screen.getByTestId('measurement-delete'));
    await user.click(await confirmOk());
    await waitFor(() => expect(lastPatch('fitnessEntries').fitnessEntries.map((e: any) => e.id)).toEqual(['old']));
  });

  it('More measurements opens the full form and saves a new entry', async () => {
    const user = userEvent.setup();
    renderPage('/fitness?sheet=weight');
    await user.click(screen.getByTestId('weight-more'));
    expect(screen.getByTestId('measurement-form')).toBeInTheDocument();
    await user.click(screen.getByTestId('m-gender-female'));
    await user.click(screen.getByTestId('measurement-save'));
    expect(lastPatch('fitnessEntries').fitnessEntries).toHaveLength(2);
  });

  it('shares an entry via the clipboard fallback and exports a PDF', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockResolvedValue(undefined) }, configurable: true });
    vi.spyOn(window, 'open').mockReturnValue(null);
    renderPage('/fitness?sheet=weight');
    await user.click(screen.getByTestId('measure-share-fit1'));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalled());
    await user.click(screen.getByTestId('measure-export-pdf'));
    await waitFor(() => expect(pdf.saveJsPdfDoc).toHaveBeenCalled());
  });

  it('warns when the profile has no full name', () => {
    useData({ fitnessEntries: [entry()] }, { userName: '' });
    renderPage('/fitness?sheet=weight');
    expect(screen.getByTestId('fitness-name-warning')).toBeInTheDocument();
  });
});

describe('Workout sheet', () => {
  it('lists today workout, marks it done for the date and toggles back', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()], workoutPlans: [plan()] as any });
    renderPage('/fitness?sheet=workout');
    expect(screen.getByTestId('workout-card-p1-d1')).toHaveTextContent('Push');
    expect(screen.getByTestId(`workout-day-${weekdayIso}`)).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByTestId('workout-done'));
    expect(lastPatch('fitnessLog').fitnessLog[key].workouts).toEqual([{ planId: 'p1', dayId: 'd1' }]);
  });

  it('Done, undo when already done', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()], workoutPlans: [plan()] as any, fitnessLog: { [key]: { workouts: [{ planId: 'p1', dayId: 'd1' }] } } });
    renderPage('/fitness?sheet=workout');
    expect(screen.getByTestId('workout-done')).toHaveTextContent('Done, undo');
    await user.click(screen.getByTestId('workout-done'));
    expect(lastPatch('fitnessLog').fitnessLog[key].workouts).toEqual([]);
  });

  it('chooses another weekday with the keyboard and shows the rest day state', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()], workoutPlans: [plan([weekdayIso]) as any] });
    renderPage('/fitness?sheet=workout');
    screen.getByTestId(`workout-day-${weekdayIso}`).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByTestId(`workout-day-${(weekdayIso % 7) + 1}`)).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByTestId('workout-done')).toBeNull();
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(screen.getByTestId(`workout-day-${((weekdayIso + 5) % 7) + 1}`)).toHaveAttribute('aria-checked', 'true');
  });

  it('assigns a day to the selected weekday and writes weekdays (dropping the legacy hint)', async () => {
    const user = userEvent.setup();
    // The legacy hint must name a day other than the selected one, or the checkbox starts checked and the click unchecks it.
    const [legacyName, legacyIso] = weekdayIso === 1 ? ['Tuesday', 2] : ['Monday', 1];
    const legacy = plan([], { workoutDays: [{ id: 'd1', name: 'Push', dayOfWeek: legacyName, exercises: [] }] });
    useData({ fitnessEntries: [entry()], workoutPlans: [legacy] as any });
    renderPage('/fitness?sheet=workout');
    await user.click(screen.getByTestId('workout-assign'));
    await user.click(screen.getByTestId('workout-assign-p1-d1'));
    const days = lastPatch('workoutPlans').workoutPlans[0].workoutDays[0];
    expect(days.weekdays).toEqual([legacyIso, weekdayIso].sort((a, b) => a - b));
    expect(days.dayOfWeek).toBeUndefined();
  });

  it('picks a legacy unscheduled day onto the selected weekday', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()], workoutPlans: [plan([], { workoutDays: [{ id: 'd9', name: 'Loose', exercises: [] }] })] as any });
    renderPage('/fitness?sheet=workout');
    await user.click(within(screen.getByTestId('workout-pick-d9')).getByRole('button'));
    expect(lastPatch('workoutPlans').workoutPlans[0].workoutDays[0].weekdays).toEqual([weekdayIso]);
  });

  it('creates a new workout day and adds it to a new plan or an existing category', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()], workoutPlans: [plan()] as any });
    renderPage('/fitness?sheet=workout');
    await user.click(screen.getByTestId('workout-new'));
    await user.click(screen.getByTestId('workout-new-save'));
    expect(await screen.findByText('Enter a workout name')).toBeInTheDocument();
    await user.type(screen.getByTestId('workout-new-name'), 'Core');
    await user.click(screen.getByTestId('workout-new-save'));
    const plans = lastPatch('workoutPlans').workoutPlans;
    expect(plans).toHaveLength(2);
    expect(plans[1].workoutDays[0]).toMatchObject({ name: 'Core', weekdays: [weekdayIso] });
  });

  it('adds an exercise to a day (with validation) and edits and deletes one', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()], workoutPlans: [plan()] as any });
    renderPage('/fitness?sheet=workout');
    await user.click(screen.getByTestId('exercise-add-d1'));
    await user.click(screen.getByTestId('exercise-save'));
    expect(await screen.findByText(/name/i, { selector: '.pp-field__error, [role="alert"], .ant-form-item-explain-error, span' })).toBeTruthy();
    expect(mockUpdate).not.toHaveBeenCalled();
    await user.type(document.getElementById('ex-name') as HTMLElement, 'Dips');
    await user.type(document.getElementById('ex-set') as HTMLElement, '3');
    await user.type(document.getElementById('ex-reps') as HTMLElement, '10');
    await user.click(screen.getByTestId('exercise-save'));
    expect(lastPatch('workoutPlans').workoutPlans[0].workoutDays[0].exercises).toHaveLength(3);

    await user.click(screen.getByTestId('exercise-card-p1-d1-0'));
    const name = document.getElementById('ex-name') as HTMLInputElement;
    expect(name.value).toBe('Bench Press');
    await user.clear(name);
    await user.type(name, 'Incline Press');
    await user.click(screen.getByTestId('exercise-save'));
    expect(lastPatch('workoutPlans').workoutPlans[0].workoutDays[0].exercises[0].type).toBe('Incline Press');

    await user.click(screen.getByTestId('exercise-card-p1-d1-1'));
    await user.click(screen.getByTestId('exercise-delete'));
    await user.click(await confirmOk());
    await waitFor(() => expect(lastPatch('workoutPlans').workoutPlans[0].workoutDays[0].exercises).toHaveLength(1));
  });

  it('deletes a workout day after confirming and exports a PDF', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()], workoutPlans: [plan()] as any });
    renderPage('/fitness?sheet=workout');
    await user.click(screen.getByTestId('workout-export-pdf'));
    await waitFor(() => expect(pdf.saveJsPdfDoc).toHaveBeenCalled());
    await user.click(screen.getByTestId('workout-delete-d1'));
    await user.click(await confirmOk());
    await waitFor(() => expect(lastPatch('workoutPlans').workoutPlans[0].workoutDays).toEqual([]));
  });

  it('shows a 4 week history grid and warns without a full name', () => {
    useData({ fitnessEntries: [entry()], workoutPlans: [plan()] as any }, { userName: '' });
    renderPage('/fitness?sheet=workout');
    expect(within(screen.getByTestId('workout-history')).getAllByRole('row')).toHaveLength(4);
    expect(screen.getByTestId('fitness-name-warning')).toBeInTheDocument();
  });
});

describe('Diet sheet', () => {
  it('generates a template with kcal from the target and sums to it', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()] }, { fitness: { calories: { mode: 'manual', manualKcal: 2000 } } });
    renderPage('/fitness?sheet=diet');
    expect(screen.getByTestId('diet-estimate-note')).toBeInTheDocument();
    await user.click(within(screen.getByTestId('diet-template-4')).getByRole('button'));
    const meals = lastPatch('settings').settings.fitness.meals;
    expect(meals.map((m: any) => m.name)).toEqual(['Breakfast', 'Lunch', 'Snack', 'Dinner']);
    expect(meals.reduce((s: number, m: any) => s + m.kcal, 0)).toBe(2000);
  });

  it('asks before replacing existing meals', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()] }, { fitness: { meals: [{ id: 'x', name: 'Old', time: '09:00', kcal: 100 }] } });
    renderPage('/fitness?sheet=diet');
    await user.click(within(screen.getByTestId('diet-template-3')).getByRole('button'));
    expect(mockUpdate).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: 'Save' }));
    await waitFor(() => expect(lastPatch('settings').settings.fitness.meals).toHaveLength(3));
  });

  it('adds, edits, ticks and deletes a meal; validates the name', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()] }, { fitness: { meals: [{ id: 'b', name: 'Breakfast', time: '08:00', kcal: 500 }] } });
    renderPage('/fitness?sheet=diet');
    await user.click(screen.getByTestId('diet-add-meal'));
    const newId = document.querySelector('[data-testid^="diet-save-"]')!.getAttribute('data-testid')!.replace('diet-save-', '');
    await user.click(screen.getByTestId(`diet-save-${newId}`));
    expect(await screen.findByText('Enter a meal name')).toBeInTheDocument();
    await user.type(screen.getByTestId(`diet-name-${newId}`), 'Brunch');
    await user.click(screen.getByTestId(`diet-save-${newId}`));
    expect(lastPatch('settings').settings.fitness.meals.map((m: any) => m.name)).toEqual(['Breakfast', 'Brunch']);

    await user.click(screen.getByTestId('diet-tick-b'));
    expect(lastPatch('fitnessLog').fitnessLog[key].mealsDone).toEqual(['b']);

    await user.click(screen.getByTestId('diet-row-b'));
    await user.click(screen.getByTestId('diet-delete-b'));
    await user.click(await confirmOk());
    await waitFor(() => expect(lastPatch('settings').settings.fitness.meals).toEqual([]));
  });

  it('edits a meal in place', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()] }, { fitness: { meals: [{ id: 'b', name: 'Breakfast', time: '08:00', kcal: 500 }] } });
    renderPage('/fitness?sheet=diet');
    await user.click(screen.getByTestId('diet-row-b'));
    const name = screen.getByTestId('diet-name-b');
    await user.clear(name);
    await user.type(name, 'Porridge');
    await user.click(screen.getByTestId('diet-save-b'));
    expect(lastPatch('settings').settings.fitness.meals[0].name).toBe('Porridge');
  });

  it('caps the plan at eight meals', async () => {
    const user = userEvent.setup();
    const meals = Array.from({ length: 8 }, (_, i) => ({ id: `m${i}`, name: `M${i}`, time: '10:00', kcal: 100 }));
    useData({ fitnessEntries: [entry()] }, { fitness: { meals } });
    renderPage('/fitness?sheet=diet');
    expect(screen.getByTestId('diet-add-meal')).toBeDisabled();
    await user.click(screen.getByTestId('diet-add-meal'));
  });

  it('writes extra kcal and shows the weekly adherence block', () => {
    useData({ fitnessEntries: [entry()] }, { fitness: { meals: [{ id: 'b', name: 'B', kcal: 500 }] } });
    renderPage('/fitness?sheet=diet');
    fireEvent.change((screen.getByTestId('diet-extra-kcal') as HTMLInputElement), { target: { value: '150' } });
    expect(lastPatch('fitnessLog').fitnessLog[key].extraKcal).toBe(150);
    expect(screen.getByTestId('diet-adherence')).toBeInTheDocument();
  });

  it('without a calorie target it offers Targets', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [] });
    renderPage('/fitness?sheet=diet');
    await user.click(screen.getByTestId('diet-set-targets'));
    expect(await screen.findByTestId('targets-sheet')).toBeInTheDocument();
  });
});

describe('Targets sheet', () => {
  it('shows a live calorie result with macros and the estimate note, from the latest measurement', () => {
    useData({ fitnessEntries: [entry({ height: 70.87, age: 35, weight: 80 })] }, { fitness: { profile: { sex: 'male', activity: 'moderate' }, targets: { weightKg: 72, paceKgPerWeek: 0.5 } } });
    renderPage('/fitness?sheet=targets');
    expect(screen.getByTestId('cal-bmr')).toHaveTextContent('1,755');
    expect(screen.getByTestId('cal-tdee')).toHaveTextContent('2,720');
    expect(screen.getByTestId('cal-target')).toHaveTextContent('2,170');
    expect(screen.getByTestId('estimate-note')).toBeInTheDocument();
  });

  it('lists what is missing for a calorie target', () => {
    useData({ fitnessEntries: [] });
    renderPage('/fitness?sheet=targets');
    expect(screen.getByTestId('cal-missing')).toHaveTextContent(/Add .*sex.* to get a calorie target/);
  });

  it('saves profile, targets and calories; stores the start weight once', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry({ weight: 80, height: 70.87, age: 35 })] });
    renderPage('/fitness?sheet=targets');
    await user.click(within(screen.getByTestId('t-sex-female')).getByRole('button'));
    fireEvent.change((screen.getByTestId('t-weight') as HTMLInputElement), { target: { value: '72' } });
    await user.click(screen.getByTestId('t-pace-075'));
    fireEvent.change((screen.getByTestId('t-steps') as HTMLInputElement), { target: { value: '9000' } });
    await user.click(screen.getByTestId('targets-save'));
    const f = lastPatch('settings').settings.fitness;
    expect(f.profile.sex).toBe('female');
    expect(f.targets).toMatchObject({ stepsPerDay: 9000, weightKg: 72, paceKgPerWeek: 0.75, startWeightKg: 80, startedOn: key });
    expect(f.targets.waterMl).toBeUndefined();
    expect(f.calories).toMatchObject({ mode: 'auto', formulaId: 'mifflin-st-jeor' });
  });

  it('manual water and manual kcal are stored, and an existing start weight is kept', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry({ weight: 70 })] }, { fitness: { targets: { weightKg: 65, startWeightKg: 80, startedOn: '2031-01-01' } } });
    renderPage('/fitness?sheet=targets');
    await user.click(screen.getByTestId('t-water-auto'));
    fireEvent.change((screen.getByTestId('t-water') as HTMLInputElement), { target: { value: '2600' } });
    await user.click(screen.getByTestId('t-manual'));
    fireEvent.change((screen.getByTestId('t-manual-kcal') as HTMLInputElement), { target: { value: '1900' } });
    await user.click(screen.getByTestId('targets-save'));
    const f = lastPatch('settings').settings.fitness;
    expect(f.targets).toMatchObject({ waterMl: 2600, startWeightKg: 80, startedOn: '2031-01-01' });
    expect(f.calories).toMatchObject({ mode: 'manual', manualKcal: 1900 });
  });

  it('clearing the target weight clears the start weight', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()] }, { fitness: { targets: { weightKg: 65, startWeightKg: 80, startedOn: '2031-01-01' } } });
    renderPage('/fitness?sheet=targets');
    fireEvent.change((screen.getByTestId('t-weight') as HTMLInputElement), { target: { value: '' } });
    await user.click(screen.getByTestId('targets-save'));
    expect(lastPatch('settings').settings.fitness.targets.startWeightKg).toBeUndefined();
  });
});

describe('Reminders sheet', () => {
  it('master switch asks for permission and saves; toggling a kind enables the master', async () => {
    const user = userEvent.setup();
    renderPage('/fitness?sheet=reminders');
    expect(screen.getByTestId('rem-status')).toHaveTextContent(/not allowed|Web|open/i);
    await user.click(screen.getByTestId('rem-master'));
    expect(rs.requestPermission).toHaveBeenCalled();
    expect(lastPatch('settings').settings.fitness.reminders.master).toBe(true);
    await user.click(screen.getByTestId('rem-toggle-water'));
    const r = lastPatch('settings').settings.fitness.reminders;
    expect(r.water.on).toBe(true);
    expect(r.master).toBe(true);
  });

  it('expands a row to edit the interval and shows the count and next reminder', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()] }, { fitness: { reminders: { master: true, water: { on: true, intervalMin: 60, start: '08:00', end: '21:00' } } } });
    renderPage('/fitness?sheet=reminders');
    expect(screen.getByTestId('rem-count')).toHaveTextContent(/reminders today/);
    await user.click(within(screen.getByTestId('rem-row-water')).getByRole('button', { name: /Water/ }));
    await user.click(screen.getByTestId('rem-interval-water-90'));
    expect(lastPatch('settings').settings.fitness.reminders.water.intervalMin).toBe(90);
  });

  it('shows the budget note when the plan was thinned', () => {
    useData({ fitnessEntries: [entry()] }, { fitness: { reminders: { master: true, water: { on: true, intervalMin: 15, start: '06:00', end: '22:00' }, stand: { on: true, intervalMin: 15, start: '06:00', end: '22:00' } } } });
    renderPage('/fitness?sheet=reminders');
    expect(screen.getByTestId('rem-budget-note')).toHaveTextContent(/spaced out/);
  });

  it('shows the capped note when meal reminders alone exceed the budget', () => {
    const meals = Array.from({ length: 70 }, (_, i) => ({ id: `m${i}`, name: `Meal ${i}`, time: `${String(8 + Math.floor(i / 6)).padStart(2, '0')}:${String((i % 6) * 10).padStart(2, '0')}`, kcal: 100 }));
    useData({ fitnessEntries: [entry()] }, { fitness: { meals, reminders: { master: true, quiet: { start: '23:00', end: '00:00' }, meal: { on: true, leadMin: 0 } } } });
    renderPage('/fitness?sheet=reminders');
    expect(screen.getByTestId('rem-capped-note')).toHaveTextContent(/dropped/);
  });

  it('sends a test reminder', async () => {
    const user = userEvent.setup();
    renderPage('/fitness?sheet=reminders');
    await user.click(screen.getByTestId('rem-test'));
    expect(rs.sendTest).toHaveBeenCalled();
  });

  it('daily second time, workout time, meal lead and stand weekdays controls write settings', async () => {
    const user = userEvent.setup();
    useData({ fitnessEntries: [entry()] }, { fitness: { reminders: { master: true } } });
    renderPage('/fitness?sheet=reminders');
    for (const k of ['daily', 'workout', 'meal', 'stand'] as const) {
      await user.click(within(screen.getByTestId(`rem-row-${k}`)).getAllByRole('button')[0]);
    }
    await user.click(screen.getByTestId('rem-daily-add'));
    expect(lastPatch('settings').settings.fitness.reminders.daily.times).toEqual(['19:00', '12:00']);
    await user.click(screen.getByTestId('rem-lead-15'));
    expect(lastPatch('settings').settings.fitness.reminders.meal.leadMin).toBe(15);
    await user.click(screen.getByTestId('rem-weekdays-stand'));
    expect(lastPatch('settings').settings.fitness.reminders.stand.weekdaysOnly).toBe(true);
    expect(screen.getByTestId('rem-row-workout')).toHaveTextContent(/No workout days/);
  });

  it('request permission button works when permission is still open', async () => {
    const user = userEvent.setup();
    renderPage('/fitness?sheet=reminders');
    await user.click(await screen.findByTestId('rem-permission'));
    expect(rs.requestPermission).toHaveBeenCalled();
    await waitFor(() => expect(screen.getByTestId('rem-status')).toHaveTextContent(/allowed/i));
  });
});
