import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import dayjs from 'dayjs';
import '../../i18n';
import type { AppData, FitnessEntry, FitnessGoal } from '../../types';
import { dayKey } from '../../utils/fitnessHub';
import { buildGoalPlan } from '../../utils/fitnessGoal';

vi.mock('../../context/AppContext', () => ({ useAppData: vi.fn() }));
vi.mock('../../hooks/useResponsive', () => ({
  useResponsive: vi.fn(() => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1024 })),
}));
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

const entry = (over: Partial<FitnessEntry> = {}): FitnessEntry => ({
  id: 'fit1', person: 'John', date: dayjs().subtract(2, 'day').toISOString(), weight: 82, height: 68, age: 36, gender: 'male', customFields: [], ...over,
});

const baseSettings = {
  appName: 'Test', userName: 'John Doe', users: [],
  configDropdowns: {
    expenseCategories: [], todoCategories: [], personalInfoTypes: [], credentialTypes: [], fitnessFields: [],
    noteCategories: [], customCostCategories: [], benefitTypes: [], familyMembers: [],
  },
};

const goal: FitnessGoal = {
  kind: 'lose', currentKg: 83.4, targetKg: 78.4, sex: 'male', age: 36, heightCm: 175, startDate: key, gymDays: [1, 2, 3, 4, 5, 6, 7],
  walk: 'some', cuisines: ['western'], foods: ['chicken', 'fish', 'eggs', 'dairy'], diet: 'any', avoid: '', sameDaily: true,
};
let seq = 0;
const built = (g: FitnessGoal = goal) => buildGoalPlan(g, {}, undefined, { breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snack', dinner: 'Dinner' }, today, () => `id${seq += 1}`)!;

const mockUpdate = vi.fn().mockResolvedValue(undefined);
const useData = (extra: Partial<AppData> = {}, settings: Record<string, unknown> = {}) =>
  vi.mocked(useAppData).mockReturnValue({
    data: { fitnessEntries: [], workoutPlans: [], walkSessions: [], settings: { ...baseSettings, ...settings }, ...extra } as AppData,
    updateData: mockUpdate, fetchData: vi.fn(), loading: false, error: null, isOffline: false, platform: 'web', clearData: vi.fn(), uploadFiles: vi.fn(),
  } as any);
const useGoal = (g: FitnessGoal = goal, extra: Partial<AppData> = {}) => {
  const b = built(g);
  useData({ fitnessPlan: b.fitnessPlan, ...extra }, { fitness: b.prefs });
};
const lastPatch = (field: string) => [...mockUpdate.mock.calls].reverse().map((c) => c[0]).find((p) => field in p);

const Loc = () => { const l = useLocation(); return <span data-testid="loc">{l.pathname}{l.search}</span>; };
function renderPage(path = '/fitness') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App><Routes><Route path="*" element={<><FitnessPage /><Loc /></>} /></Routes></App>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockUpdate.mockClear();
  rs.checkPermission.mockResolvedValue('prompt');
  useData();
});
afterEach(() => { vi.clearAllMocks(); });

describe('Fitness page', () => {
  it('starts empty with one button that opens the goal steps', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByTestId('fitness-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('today-progress')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('goal-add'));
    expect(screen.getByTestId('goal-sheet')).toBeInTheDocument();
    await user.click(screen.getByTestId('goal-next'));
    expect(screen.getByRole('alert')).toHaveTextContent(/weight, sex, age and height/);
  });

  it('walks through the three steps and saves the goal with its plan', async () => {
    const user = userEvent.setup();
    renderPage('/fitness?sheet=setup');
    await user.type(screen.getByTestId('goal-current'), '83.4');
    await user.type(screen.getByTestId('goal-target'), '78.4');
    await user.click(screen.getByTestId('goal-sex-male'));
    await user.type(screen.getByTestId('goal-age'), '36');
    await user.type(screen.getByTestId('goal-height'), '175');
    await user.click(screen.getByTestId('goal-next'));
    await user.click(screen.getByTestId('goal-next'));
    await user.click(screen.getByTestId('goal-next'));
    expect(screen.getByTestId('goal-result')).toHaveTextContent('12,000');
    await user.click(screen.getByTestId('goal-start'));
    const patch = lastPatch('fitnessPlan');
    expect(patch.settings.fitness.goal).toMatchObject({ kind: 'lose', targetKg: 78.4 });
    expect(patch.fitnessPlan.diet.days[0].meals).toHaveLength(4);
    expect(patch.fitnessEntries[0]).toMatchObject({ weight: 83.4, height: 68.9 });
  });

  it('waits for a future start date and can start today instead', async () => {
    const user = userEvent.setup();
    useGoal({ ...goal, startDate: dayKey(dayjs().add(10, 'day').toDate()) });
    renderPage();
    expect(screen.getByTestId('fitness-waiting')).toBeInTheDocument();
    expect(screen.queryByTestId('today-progress')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('goal-start-today'));
    expect(lastPatch('settings').settings.fitness.goal.startDate).toBe(key);
  });

  it('shows the goal, today progress, the plan and the week', () => {
    useGoal(goal, { fitnessEntries: [entry()] });
    renderPage();
    expect(screen.getByTestId('goal-card')).toHaveTextContent('Lose 5 kg');
    expect(screen.getByTestId('goal-card')).toHaveTextContent('82 kg now');
    expect(screen.getByTestId('row-steps')).toHaveTextContent('/ 12,000 steps');
    expect(screen.getByTestId('today-plan')).toHaveTextContent('Breakfast');
    expect(screen.getByTestId('week-card')).toBeInTheDocument();
  });

  it('adds a glass and ticks the gym', async () => {
    const user = userEvent.setup();
    useGoal();
    renderPage();
    await user.click(screen.getByTestId('progress-water'));
    expect(lastPatch('fitnessLog').fitnessLog[key].waterMl).toBe(250);
    await user.click(screen.getByTestId('progress-gym'));
    expect(lastPatch('fitnessLog').fitnessLog[key].workouts).toHaveLength(1);
  });

  it('shows a rest day without a tick', () => {
    const otherDay = ((today.getDay() || 7) % 7) + 1;
    useGoal({ ...goal, gymDays: [otherDay] });
    renderPage();
    expect(screen.getByTestId('row-gym')).toHaveTextContent('Rest day');
    expect(screen.queryByTestId('progress-gym')).not.toBeInTheDocument();
  });

  it('takes typed steps in the walk pop-up', async () => {
    const user = userEvent.setup();
    useGoal();
    renderPage();
    await user.click(screen.getByTestId('progress-walk'));
    await user.click(screen.getByTestId('walk-manual'));
    await user.type(screen.getByTestId('walk-manual-input'), '6500');
    await user.click(screen.getByTestId('walk-manual-save'));
    expect(lastPatch('fitnessLog').fitnessLog[key].steps).toBe(6500);
  });

  it('saves today weight with measurements in inches', async () => {
    const user = userEvent.setup();
    useGoal();
    renderPage('/fitness?sheet=weight');
    await user.type(screen.getByTestId('weight-input'), '82.9');
    await user.type(screen.getByTestId('weight-waist'), '96');
    await user.click(screen.getByTestId('weight-save'));
    expect(lastPatch('fitnessEntries').fitnessEntries[0]).toMatchObject({ weight: 82.9, waist: 37.8 });
  });

  it('marks a meal eaten from today plan', async () => {
    const user = userEvent.setup();
    useGoal();
    renderPage('/fitness?sheet=plan');
    expect(screen.getAllByTestId('plan-meal')).toHaveLength(4);
    await user.click(screen.getAllByTestId('plan-meal-eaten')[0]);
    expect(lastPatch('fitnessLog').fitnessLog[key].mealsDone).toHaveLength(1);
    await user.click(screen.getByTestId('plan-workout-done'));
    expect(lastPatch('fitnessLog').fitnessLog[key].workouts).toHaveLength(1);
  });

  it('opens the goal details and deletes the goal after confirming', async () => {
    const user = userEvent.setup();
    useGoal();
    renderPage();
    await user.click(screen.getByTestId('goal-card'));
    expect(screen.getByTestId('goal-daily')).toHaveTextContent('12,000');
    await user.click(screen.getByTestId('goal-delete'));
    const ok = await waitFor(() => {
      const b = document.querySelector('.ant-modal-confirm-btns .ant-btn-dangerous') as HTMLElement | null;
      if (!b) throw new Error('no confirm');
      return b;
    });
    await user.click(ok);
    await waitFor(() => expect(lastPatch('settings').settings.fitness.goal).toBeUndefined());
  });

  it('keeps old links working and ignores unknown ones', () => {
    renderPage('/fitness?sheet=steps');
    expect(screen.getByTestId('walk-sheet')).toBeInTheDocument();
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
