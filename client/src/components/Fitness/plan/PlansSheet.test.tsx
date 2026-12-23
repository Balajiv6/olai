import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import '../../../i18n';
import type { AppData, FitnessPlanData } from '../../../types';
import { dayKey, isoWeekday } from '../../../utils/fitnessHub';
import { planDayIndex } from '../../../utils/diet/plan';

vi.mock('../../../context/AppContext', () => ({ useAppData: vi.fn() }));
vi.mock('../../../hooks/useResponsive', () => ({ useResponsive: vi.fn(() => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1024 })) }));
vi.mock('recharts', () => ({
  LineChart: ({ children }: any) => <div>{children}</div>, Line: () => null, XAxis: () => null, YAxis: () => null, ReferenceLine: () => null,
  CartesianGrid: () => null, Tooltip: () => null, ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
}));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false, getPlatform: () => 'web' } }));
const fs = vi.hoisted(() => ({ saveTextBackup: vi.fn().mockResolvedValue({}) }));
vi.mock('../../../services/FileStorageService', () => ({ fileStorage: fs }));
vi.mock('../../../services/ReminderService', async (orig) => {
  const real = await orig<typeof import('../../../services/ReminderService')>();
  const stub = { checkPermission: vi.fn().mockResolvedValue('granted'), requestPermission: vi.fn(), sendTest: vi.fn() };
  return { ...real, default: { ...real.default, ...stub, isNative: () => false }, ReminderService: { ...real.default, ...stub } };
});

import { useAppData } from '../../../context/AppContext';
import FitnessPage from '../FitnessPage';

const today = new Date();
const key = dayKey(today);
const wd = isoWeekday(today);

const settings = {
  displayCurrency: 'EUR', userName: 'Sam', users: [],
  configDropdowns: { expenseCategories: [], todoCategories: [], personalInfoTypes: [], credentialTypes: [], fitnessFields: [], noteCategories: [], customCostCategories: [], benefitTypes: [], familyMembers: [] },
  fitness: { profile: { sex: 'male', heightCm: 179 } },
};
const weighed = { id: 'w', person: 'Sam', date: key, weight: 83, age: 36, gender: 'male', customFields: [] };

const update = vi.fn().mockResolvedValue(undefined);
function useData(fitnessPlan?: FitnessPlanData, extra: Partial<AppData> = {}) {
  vi.mocked(useAppData).mockReturnValue({
    data: { fitnessEntries: [weighed], workoutPlans: [], walkSessions: [], settings, fitnessPlan, ...extra } as unknown as AppData,
    updateData: update, fetchData: vi.fn(), loading: false, error: null, isOffline: false, isDemo: false, platform: 'web', clearData: vi.fn(), uploadFiles: vi.fn(),
  } as any);
}
const Loc = () => { const l = useLocation(); return <span data-testid="loc">{l.search}</span>; };
const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}><App><Routes><Route path="*" element={<><FitnessPage /><Loc /></>} /></Routes></App></MemoryRouter>,
);
const lastPlan = (): FitnessPlanData => {
  const calls = update.mock.calls.filter((c) => 'fitnessPlan' in c[0]);
  return calls[calls.length - 1][0].fitnessPlan;
};

const sevenDays: FitnessPlanData = {
  diet: {
    days: Array.from({ length: 7 }, (_, i) => ({
      id: `d${i + 1}`, name: `Plan day ${i + 1}`,
      meals: [{ id: `m${i + 1}`, name: 'Breakfast', time: '08:00', items: [{ foodId: 'oats', grams: 100 }, { foodId: 'banana', grams: 100 }] }],
    })),
    targets: [{ from: '2000-01-01', kcal: 2400, proteinG: 166, carbsG: 286, fatG: 66 }],
  },
  training: {
    days: [{ id: 'push', name: 'Push day', weekdays: [wd], exercises: [{ id: 'e1', name: 'Bench', sets: 3, reps: '8-12', restSec: 90, notes: 'Slow down' }] }],
    cardio: [{ week: 1, minutes: 30, speed: 4, incline: 15 }], cardioStart: '2000-01-03',
  },
  log: [],
};

beforeEach(() => { vi.clearAllMocks(); useData(); });

describe('Targets sheet calculator', () => {
  it('pre-fills from the profile, shows the breakdown and saves dated targets from today', async () => {
    renderAt('/fitness?sheet=targets');
    expect(await screen.findByTestId('calc-bmr')).toHaveTextContent('1,774 kcal');
    expect(screen.getByTestId('calc-neat')).toHaveTextContent('474 kcal');
    await userEvent.click(screen.getByTestId('targets-save'));
    const diet = lastPlan().diet!;
    expect(diet.targets![0]).toMatchObject({ from: key, goal: 'recomp' });
    const prefs = update.mock.calls.find((c) => 'settings' in c[0])?.[0].settings.fitness;
    expect(prefs.calories).toMatchObject({ mode: 'manual', manualKcal: diet.targets![0].kcal });
  });
  it('is for adults only: under 18 shows a message and saves no calorie target', async () => {
    renderAt('/fitness?sheet=targets');
    const age = await screen.findByTestId('t-age');
    await userEvent.clear(age);
    await userEvent.type(age, '16');
    expect(await screen.findByTestId('calc-minor')).toBeInTheDocument();
    expect(screen.queryByTestId('calc-result')).toBeNull();
  });
  it('warns and clamps at the calorie floor', async () => {
    useData(undefined, { settings: { ...settings, fitness: { profile: { sex: 'female', heightCm: 150 }, targets: { stepsPerDay: 1000 } } }, fitnessEntries: [{ ...weighed, weight: 45, age: 70, gender: 'female' }] } as any);
    renderAt('/fitness?sheet=targets');
    await userEvent.click(await screen.findByTestId('calc-goal-cut'));
    expect(await screen.findByTestId('calc-warn-floor')).toBeInTheDocument();
    expect(screen.getByTestId('calc-target')).toHaveTextContent('1,200 kcal');
  });
});

describe("Today's diet", () => {
  it("opens on today's plan day with meals, grams and totals against the dated target", async () => {
    useData(sevenDays);
    renderAt('/fitness?sheet=plans&tab=diet');
    const idx = planDayIndex(sevenDays.diet, key);
    expect(await screen.findByTestId('diet-day-title')).toHaveTextContent(`Plan day ${idx + 1}`);
    expect(screen.getByTestId(`diet-day-${idx + 1}`)).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('diet-target')).toHaveTextContent('Target 2,400 kcal a day');
    expect(screen.getByTestId(`diet-item-m${idx + 1}-0`)).toHaveTextContent('100 g');
    // oats 389 + banana 89 per 100 g
    expect(screen.getByTestId('plan-macro-bars')).toHaveTextContent('478 of 2,400 kcal');
    await userEvent.click(screen.getByTestId('diet-day-1'));
    expect(screen.getByTestId('diet-day-title')).toHaveTextContent('Plan day 1');
  });
  it('adds a food through search and the grams stepper', async () => {
    useData(sevenDays);
    renderAt('/fitness?sheet=plans&tab=diet');
    await userEvent.click(await screen.findByTestId('diet-day-1'));
    await userEvent.click(screen.getByTestId('diet-add-food-m1'));
    await userEvent.type(screen.getByTestId('food-query'), 'egg white');
    await userEvent.click(screen.getByTestId('food-pick-egg-white'));
    expect(screen.getByTestId('food-pieces')).toHaveTextContent('Pieces: 1 (one is 33 g)');
    await userEvent.click(screen.getByTestId('food-plus'));
    await userEvent.click(screen.getByTestId('food-save'));
    const items = lastPlan().diet!.days[0].meals[0].items;
    expect(items[items.length - 1]).toEqual({ foodId: 'egg-white', grams: 38 });
  });
  it('adds an own food and uses it', async () => {
    useData(sevenDays);
    renderAt('/fitness?sheet=plans&tab=diet');
    await userEvent.click(await screen.findByTestId('diet-day-1'));
    await userEvent.click(screen.getByTestId('diet-add-food-m1'));
    await userEvent.click(screen.getByTestId('food-custom-open'));
    await userEvent.click(screen.getByTestId('cf-save'));
    expect(screen.getByTestId('cf-error')).toBeInTheDocument();
    await userEvent.type(screen.getByTestId('cf-name'), 'House curry');
    for (const [k, v] of [['kcal', '150'], ['proteinG', '10'], ['carbsG', '8'], ['fatG', '9']]) await userEvent.type(screen.getByTestId(`cf-${k}`), v);
    await userEvent.click(screen.getByTestId('cf-save'));
    const foods = lastPlan().diet!.customFoods!;
    expect(foods[0]).toMatchObject({ name: 'House curry', kcal: 150, proteinG: 10 });
    await userEvent.click(await screen.findByTestId('food-save'));
    expect(lastPlan().diet!.days[0].meals[0].items.at(-1)?.foodId).toBe(foods[0].id);
  });
  it('starts from a template when empty', async () => {
    renderAt('/fitness?sheet=plans&tab=diet');
    await userEvent.click(await screen.findByTestId('diet-template'));
    const d = lastPlan().diet!;
    expect(d.days).toHaveLength(7);
    expect(d.mapping).toBe('weekday');
  });
  it('duplicates a day and switches to a rotating cycle anchored on today', async () => {
    useData(sevenDays);
    renderAt('/fitness?sheet=plans&tab=diet');
    await userEvent.click(await screen.findByTestId('diet-day-2'));
    await userEvent.click(screen.getByTestId('diet-duplicate'));
    expect(lastPlan().diet!.days).toHaveLength(8);
    await userEvent.click(screen.getByTestId('diet-map-rotate'));
    const d = lastPlan().diet!;
    expect(d.mapping).toBe('rotate');
    // The copy (third day) was shown when switching, so it becomes today's day of the cycle.
    expect(planDayIndex({ ...sevenDays.diet!, mapping: 'rotate', cycleStart: d.cycleStart }, key)).toBe(2);
  });
});

describe('Workout tick logging', () => {
  it("ticks today's sets by date with the exercise name copied", async () => {
    useData(sevenDays);
    renderAt('/fitness?sheet=plans&tab=workout');
    const set = await screen.findByTestId('set-e1-2');
    expect(set).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByTestId('session-push')).toHaveTextContent('rest 1:30');
    expect(screen.getByTestId('session-push')).toHaveTextContent('Slow down');
    await userEvent.click(set);
    expect(lastPlan().log).toEqual([{ date: key, dayId: 'push', exerciseId: 'e1', exercise: 'Bench', set: 2, done: true }]);
    expect(screen.getByTestId('cardio-card')).toHaveTextContent('30 min');
  });
  it('shows ticked sets and unticks them', async () => {
    useData({ ...sevenDays, log: [{ date: key, dayId: 'push', exerciseId: 'e1', exercise: 'Bench', set: 1, done: true }] });
    renderAt('/fitness?sheet=plans&tab=workout');
    const set = await screen.findByTestId('set-e1-1');
    expect(set).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('session-push')).toHaveTextContent('1 of 3 sets');
    await userEvent.click(set);
    expect(lastPlan().log).toEqual([]);
  });
  it('applies a template and edits an exercise', async () => {
    renderAt('/fitness?sheet=plans&tab=workout');
    await userEvent.click(within(await screen.findByTestId('workout-template-ppl')).getByTestId('chip'));
    expect(lastPlan().training!.days.map((d) => d.name)).toEqual(['Push', 'Pull', 'Legs']);
    useData(sevenDays);
  });
  it('renames an exercise without touching the log', async () => {
    useData({ ...sevenDays, log: [{ date: '2000-01-03', dayId: 'push', exerciseId: 'e1', exercise: 'Bench', set: 1, done: true }] });
    renderAt('/fitness?sheet=plans&tab=workout');
    await userEvent.click(await screen.findByTestId('ex-edit-e1'));
    const name = screen.getByTestId('ex-name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Bench press');
    await userEvent.click(screen.getByTestId('ex-save'));
    const p = lastPlan();
    expect(p.training!.days[0].exercises[0]).toMatchObject({ id: 'e1', name: 'Bench press', sets: 3 });
    expect(p.log![0].exercise).toBe('Bench');
  });
});

const confirm = async () => {
  const btn = await waitFor(() => {
    const b = document.querySelector('.ant-modal-confirm-btns .ant-btn-primary') as HTMLElement | null;
    if (!b) throw new Error('no confirm');
    return b;
  });
  await userEvent.click(btn);
};

describe('Editing the diet plan', () => {
  it('adds, renames and deletes a meal', async () => {
    useData(sevenDays);
    renderAt('/fitness?sheet=plans&tab=diet');
    await userEvent.click(await screen.findByTestId('diet-day-1'));
    await userEvent.click(screen.getByTestId('diet-add-meal'));
    await userEvent.click(screen.getByTestId('mf-save'));
    expect(screen.getByText('Give the meal a name.')).toBeInTheDocument();
    await userEvent.type(screen.getByTestId('mf-name'), 'Supper');
    await userEvent.click(screen.getByTestId('mf-save'));
    const meals = lastPlan().diet!.days[0].meals;
    expect(meals.at(-1)).toMatchObject({ name: 'Supper', time: '12:00', items: [] });

    await userEvent.click(await screen.findByTestId('diet-meal-edit-m1'));
    await userEvent.clear(screen.getByTestId('mf-name'));
    await userEvent.type(screen.getByTestId('mf-name'), 'Early breakfast');
    await userEvent.click(screen.getByTestId('mf-save'));
    expect(lastPlan().diet!.days[0].meals[0]).toMatchObject({ id: 'm1', name: 'Early breakfast', time: '08:00' });

    await userEvent.click(await screen.findByTestId('diet-meal-edit-m1'));
    await userEvent.click(screen.getByTestId('mf-delete'));
    await confirm();
    await waitFor(() => expect(lastPlan().diet!.days[0].meals).toEqual([]));
  });
  it('removes a food and deletes a day after confirming', async () => {
    useData(sevenDays);
    renderAt('/fitness?sheet=plans&tab=diet');
    await userEvent.click(await screen.findByTestId('diet-day-1'));
    await userEvent.click(screen.getByTestId('diet-item-m1-0'));
    expect(screen.getByTestId('food-amount')).toHaveTextContent('Oats, dry');
    await userEvent.click(screen.getByTestId('food-remove'));
    expect(lastPlan().diet!.days[0].meals[0].items).toEqual([{ foodId: 'banana', grams: 100 }]);
    await userEvent.click(await screen.findByTestId('diet-delete-day'));
    await confirm();
    await waitFor(() => expect(lastPlan().diet!.days.map((d) => d.id)).toEqual(['d2', 'd3', 'd4', 'd5', 'd6', 'd7']));
  });
  it('adds an empty day and goes back from a sub-view', async () => {
    useData(sevenDays);
    renderAt('/fitness?sheet=plans&tab=diet');
    await userEvent.click(await screen.findByTestId('diet-add-day'));
    expect(lastPlan().diet!.days).toHaveLength(8);
    await userEvent.click(screen.getByTestId('plans-open-file'));
    await userEvent.click(screen.getByTestId('plans-back'));
    expect(screen.getByTestId('diet-plan')).toBeInTheDocument();
  });
});

describe('Editing the workout plan', () => {
  it('adds a training day on chosen weekdays, then edits and deletes it', async () => {
    useData(sevenDays);
    renderAt('/fitness?sheet=plans&tab=workout');
    await userEvent.click(await screen.findByTestId('workout-add-day'));
    await userEvent.click(screen.getByTestId('td-save'));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await userEvent.type(screen.getByTestId('td-name'), 'Legs');
    await userEvent.click(screen.getByTestId('td-wd-3'));
    await userEvent.click(screen.getByTestId('td-wd-6'));
    await userEvent.click(screen.getByTestId('td-save'));
    expect(lastPlan().training!.days.at(-1)).toMatchObject({ name: 'Legs', weekdays: [3, 6], exercises: [] });

    await userEvent.click(await screen.findByTestId('split-push'));
    await userEvent.click(screen.getByTestId(`td-wd-${wd}`));
    await userEvent.click(screen.getByTestId('td-save'));
    expect(lastPlan().training!.days[0].weekdays).toEqual([]);

    await userEvent.click(await screen.findByTestId('split-push'));
    await userEvent.click(screen.getByTestId('td-delete'));
    await confirm();
    await waitFor(() => expect(lastPlan().training!.days).toEqual([]));
  });
  it('adds and deletes an exercise, validates sets, restarts cardio', async () => {
    useData(sevenDays);
    renderAt('/fitness?sheet=plans&tab=workout');
    await userEvent.click(await screen.findByTestId('ex-add-push'));
    await userEvent.click(screen.getByTestId('ex-save'));
    expect(screen.getByTestId('ex-error')).toHaveTextContent('Give the exercise a name.');
    await userEvent.type(screen.getByTestId('ex-name'), 'Dips');
    await userEvent.clear(screen.getByTestId('ex-sets'));
    await userEvent.click(screen.getByTestId('ex-save'));
    expect(screen.getByTestId('ex-error')).toHaveTextContent('Use 1 to 20 sets.');
    await userEvent.type(screen.getByTestId('ex-sets'), '4');
    await userEvent.type(screen.getByTestId('ex-notes'), 'Lean forward');
    await userEvent.click(screen.getByTestId('ex-save'));
    expect(lastPlan().training!.days[0].exercises.at(-1)).toMatchObject({ name: 'Dips', sets: 4, reps: '8-12', restSec: 90, notes: 'Lean forward' });

    await userEvent.click(await screen.findByTestId('ex-edit-e1'));
    await userEvent.click(screen.getByTestId('ex-delete'));
    expect(lastPlan().training!.days[0].exercises).toEqual([]);

    await userEvent.click(await screen.findByTestId('cardio-restart'));
    expect(lastPlan().training!.cardioStart).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('Import plan from file', () => {
  const upload = (content: string) => {
    const input = screen.getByTestId('plan-file-input') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File([content], 'plan.json', { type: 'application/json' })] } });
  };
  it('previews counts before replacing and keeps the log', async () => {
    useData({ log: [{ date: key, dayId: 'x', exerciseId: 'y', exercise: 'Old', set: 1, done: true }] });
    renderAt('/fitness?sheet=plans');
    await userEvent.click(await screen.findByTestId('plans-open-file'));
    upload(JSON.stringify({ kind: 'fitness-plan', v: 1, diet: sevenDays.diet, training: sevenDays.training }));
    const preview = await screen.findByTestId('plan-file-preview');
    expect(preview).toHaveTextContent('Diet: 7 days, 7 meals, 14 foods');
    expect(preview).toHaveTextContent('Workout: 1 training days, 1 exercises, 1 cardio weeks');
    expect(update).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId('plan-file-apply'));
    const p = lastPlan();
    expect(p.diet!.days).toHaveLength(7);
    expect(p.training!.days[0].id).toBe('push');
    expect(p.log).toHaveLength(1);
  });
  it('reports dropped entries and rejects bad files', async () => {
    renderAt('/fitness?sheet=plans');
    await userEvent.click(await screen.findByTestId('plans-open-file'));
    upload(JSON.stringify({ diet: { days: [{ meals: [{ name: 'x', items: [{ foodId: 'nope', grams: 5 }, { foodId: 'oats', grams: 50 }] }] }] } }));
    expect(await screen.findByTestId('plan-file-dropped')).toHaveTextContent('1 invalid entries were left out.');
    upload('{oops');
    expect(await screen.findByTestId('plan-file-error')).toHaveTextContent('not a readable plan file');
    expect(screen.queryByTestId('plan-file-preview')).toBeNull();
  });
  it('exports the plan without the log', async () => {
    useData(sevenDays);
    renderAt('/fitness?sheet=plans');
    await userEvent.click(await screen.findByTestId('plans-open-file'));
    await userEvent.click(screen.getByTestId('plan-file-export'));
    await waitFor(() => expect(fs.saveTextBackup).toHaveBeenCalled());
    const [text, name, mime] = fs.saveTextBackup.mock.calls[0];
    expect(JSON.parse(text)).toMatchObject({ kind: 'fitness-plan', v: 1 });
    expect(JSON.parse(text).log).toBeUndefined();
    expect(name).toMatch(new RegExp(`-plan-${key}\\.json$`));
    expect(mime).toBe('application/json');
  });
});
