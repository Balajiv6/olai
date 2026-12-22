/**
 * One goal model for every area (finance, fitness, personal): area, horizon, progress style, plan steps and the
 * year-end review. Pure functions, `today` is always injected. Months are `YYYY-MM`; days are `YYYY-MM-DD`.
 * Finance goals are `SavingsGoal`; their "amount" steps are NOT stored: they are the goal's monthlyPlan.
 */
import dayjs from 'dayjs';
import type {
  FitnessEntry, Goal, GoalArea, GoalCheckpoint, GoalFields, GoalHorizon, GoalOutcome, GoalStyle, PlanStep, PlanStepKind, SavingsGoal, TodoItem,
} from '../types';
import { newId } from './id';
import { clamp01, fillFraction } from './visuals';
import { addMonthsYm, evenPlan, setGoalPlannedYm } from './savingsPlan';

export type AnyGoal = SavingsGoal | Goal;

const MAX_MONTHS = 120;
const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const ymOfIso = (iso: string) => dayjs(iso).format('YYYY-MM');
const dayKey = (d: Date) => dayjs(d).format('YYYY-MM-DD');

export const isSavingsGoal = (g: AnyGoal): g is SavingsGoal => 'monthlyPlan' in g;
export const areaOf = (g: AnyGoal): GoalArea => g.area ?? (isSavingsGoal(g) ? 'finance' : 'personal');
export const styleOf = (g: AnyGoal): GoalStyle => g.style ?? (isSavingsGoal(g) ? 'measured' : 'milestone');
export const isDropped = (g: AnyGoal): boolean => !!g.droppedAt;
export const isOpenGoal = (g: AnyGoal): boolean => !g.isAchieved && !g.droppedAt;
/** Goals still in play (everything but dropped ones, which only live on in the history). */
export const activeGoals = <T extends AnyGoal>(goals: T[]): T[] => goals.filter((g) => !g.droppedAt);

const plannedYms = (g: AnyGoal): string[] => (isSavingsGoal(g) ? (g.monthlyPlan || []).filter((m) => m.amount > 0).map((m) => ymOfIso(m.month)).sort() : []);

/** Month a goal is due: its target date, else the last planned month (finance). */
export function targetYm(g: AnyGoal): string | undefined {
  if (g.targetDate) return g.targetDate.slice(0, 7);
  const p = plannedYms(g);
  return p[p.length - 1];
}

/** Month a goal starts: start date, else first planned month (finance), else when it was created. */
export function startYm(g: AnyGoal): string | undefined {
  if (g.startDate) return g.startDate.slice(0, 7);
  const p = plannedYms(g);
  if (p[0]) return p[0];
  return g.createdAt ? ymOfIso(g.createdAt) : undefined;
}

/** Stored horizon, else long term when the goal is due after this calendar year. */
export function horizonOf(g: AnyGoal, today: Date): GoalHorizon {
  if (g.horizon) return g.horizon;
  const due = targetYm(g);
  return due && Number(due.slice(0, 4)) > today.getFullYear() ? 'long-term' : 'this-year';
}

/**
 * Fills the new optional fields on an older goal. Nothing is removed or changed: every legacy field stays as it was,
 * and running it twice gives the same result.
 */
export function migrateGoal<T extends AnyGoal>(g: T, today: Date): T {
  return { ...g, area: areaOf(g), style: styleOf(g), horizon: horizonOf(g, today), steps: g.steps ?? [] } as T;
}

export function groupByHorizon<T extends AnyGoal>(goals: T[], today: Date): { thisYear: T[]; longTerm: T[] } {
  const live = activeGoals(goals);
  return { thisYear: live.filter((g) => horizonOf(g, today) === 'this-year'), longTerm: live.filter((g) => horizonOf(g, today) === 'long-term') };
}

/** Personal goals grouped by their user-named category; uncategorised goals share the '' key. Order of first use. */
export function groupByCategory<T extends AnyGoal>(goals: T[]): { category: string; goals: T[] }[] {
  const out: { category: string; goals: T[] }[] = [];
  goals.forEach((g) => {
    const category = (g.category || '').trim();
    const row = out.find((r) => r.category === category);
    if (row) row.goals.push(g); else out.push({ category, goals: [g] });
  });
  return out;
}

/** Distinct personal category names already in use (for the picker). */
export function categoryNames(goals: AnyGoal[]): string[] {
  return Array.from(new Set(goals.map((g) => (g.category || '').trim()).filter(Boolean)));
}

// ---------------------------------------------------------------------------
// Plan steps
// ---------------------------------------------------------------------------

export interface PlanContext {
  todos: TodoItem[];
  /** Latest measured value for target steps (weight, distance...), when known. */
  measured?: number | null;
}
export interface StepView extends PlanStep {
  done: boolean;
  /** True for amount steps: derived from the savings plan, never stored as steps. */
  derived?: boolean;
}

export const amountStepId = (ym: string) => `amt-${ym}`;

const entryFor = (rows: { month: string; amount: number }[] | undefined, ym: string) =>
  (rows || []).filter((r) => ymOfIso(r.month) === ym).reduce((s, r) => s + r.amount, 0);

/** Sorting key: dated steps by day, month-only steps at the start of their month, no-date steps last. */
const whenKey = (s: PlanStep): string => s.date ?? (s.ym ? `${s.ym}-00` : '9999-99-99');

/** A decreasing goal (start above target, e.g. weight loss) is reached by going down. */
export function reachesTarget(g: AnyGoal, measured: number, value: number): boolean {
  const down = g.startValue !== undefined && g.targetValue !== undefined && g.startValue > g.targetValue;
  return down ? measured <= value : measured >= value;
}

function isStepDone(g: AnyGoal, s: PlanStep, ctx: PlanContext): boolean {
  if (s.kind === 'task') {
    const todo = s.todoId ? ctx.todos.find((t) => t.id === s.todoId) : undefined;
    return todo ? todo.status === 'done' : !!s.done;
  }
  if (s.kind === 'target') {
    if (s.done) return true;
    return ctx.measured != null && s.value !== undefined && reachesTarget(g, ctx.measured, s.value);
  }
  return !!s.done;
}

/** Stored steps plus (finance) the amount steps of the monthly plan, ordered by when. */
export function planSteps(g: AnyGoal, ctx: PlanContext): StepView[] {
  const stored: StepView[] = (g.steps || []).map((s) => ({ ...s, done: isStepDone(g, s, ctx) }));
  const amounts: StepView[] = [];
  if (isSavingsGoal(g)) {
    const byYm = new Map<string, number>();
    (g.monthlyPlan || []).forEach((m) => { const k = ymOfIso(m.month); byYm.set(k, (byYm.get(k) || 0) + m.amount); });
    byYm.forEach((amount, ym) => {
      if (!(amount > 0)) return;
      amounts.push({
        id: amountStepId(ym), title: '', kind: 'amount', ym, amount: cents(amount), derived: true,
        done: entryFor(g.actualPlan, ym) >= amount,
      });
    });
  }
  return [...stored, ...amounts].sort((a, b) => whenKey(a).localeCompare(whenKey(b)));
}

export interface PlanProgress { done: number; total: number; fraction: number; next?: StepView }

/** Done steps divided by all steps (steps with no date count the same). */
export function planProgress(g: AnyGoal, ctx: PlanContext): PlanProgress {
  const steps = planSteps(g, ctx);
  const done = steps.filter((s) => s.done).length;
  return { done, total: steps.length, fraction: steps.length ? done / steps.length : 0, next: steps.find((s) => !s.done) };
}

export const linkedTodos = (g: AnyGoal, todos: TodoItem[]): TodoItem[] => todos.filter((t) => t.goalId === g.id && !t.isAppointment);

/** Share of the way from `start` to `target` (works for going up and going down). */
export function measuredFraction(start: number | undefined, current: number | null | undefined, target: number | undefined): number {
  if (current == null || target === undefined) return 0;
  if (start !== undefined && start !== target) return clamp01((current - start) / (target - start));
  return target > 0 ? clamp01(current / target) : 0;
}

/** Weight goals read the latest body measurement; any other metric uses the value the user last entered. */
export function measuredValueFor(g: AnyGoal, entries: Pick<FitnessEntry, 'date' | 'weight'>[] = []): number | null {
  if (g.metric === 'weight') {
    const w = entries.filter((e) => typeof e.weight === 'number' && e.weight > 0).sort((a, b) => a.date.localeCompare(b.date));
    if (w.length > 0) return w[w.length - 1].weight as number;
  }
  return g.currentValue ?? null;
}

// ---------------------------------------------------------------------------
// Habit
// ---------------------------------------------------------------------------

const weekStartOf = (today: Date): dayjs.Dayjs => { const d = dayjs(today).startOf('day'); return d.subtract((d.day() + 6) % 7, 'day'); };

export interface HabitStats { weekCount: number; perWeek: number; streak: number; loggedToday: boolean }

/** Sessions logged this ISO week (Monday start) and the current day streak. */
export function habitStats(g: AnyGoal, today: Date): HabitStats {
  const log = new Set(g.habitLog || []);
  const perWeek = Math.max(1, g.habitPerWeek || 3);
  const start = weekStartOf(today);
  let weekCount = 0;
  for (let i = 0; i < 7; i += 1) if (log.has(start.add(i, 'day').format('YYYY-MM-DD'))) weekCount += 1;
  const loggedToday = log.has(dayKey(today));
  let cur = dayjs(today).startOf('day');
  if (!loggedToday) cur = cur.subtract(1, 'day');
  let streak = 0;
  while (log.has(cur.format('YYYY-MM-DD')) && streak < 3660) { streak += 1; cur = cur.subtract(1, 'day'); }
  return { weekCount, perWeek, streak, loggedToday };
}

/** Logs (or un-logs) the day for a habit goal. Immutable. */
export function toggleHabitDay<T extends AnyGoal>(g: T, day: string): T {
  const log = g.habitLog || [];
  return { ...g, habitLog: log.includes(day) ? log.filter((d) => d !== day) : [...log, day].sort() };
}

// ---------------------------------------------------------------------------
// Progress per style
// ---------------------------------------------------------------------------

export interface GoalProgress {
  style: GoalStyle;
  /** 0 to 1, the number the bar shows. */
  fraction: number;
  current?: number;
  target?: number;
  unit?: string;
  steps: { done: number; total: number };
  next?: StepView;
  habit?: HabitStats;
  /** Milestone goals without a plan count their linked to-dos. */
  todos?: { done: number; total: number };
}

export function goalProgress(g: AnyGoal, today: Date, ctx: PlanContext): GoalProgress {
  const style = styleOf(g);
  const plan = planProgress(g, ctx);
  const steps = { done: plan.done, total: plan.total };
  const base = { style, steps, next: plan.next, unit: g.unit };
  const finish = (p: Omit<GoalProgress, 'style' | 'steps' | 'next' | 'unit'>): GoalProgress => ({ ...base, ...p, fraction: g.isAchieved ? 1 : p.fraction });

  if (style === 'habit') {
    const habit = habitStats(g, today);
    return finish({ fraction: clamp01(habit.weekCount / habit.perWeek), habit });
  }
  if (style === 'milestone') {
    if (plan.total > 0) return finish({ fraction: plan.fraction });
    const linked = linkedTodos(g, ctx.todos);
    const done = linked.filter((t) => t.status === 'done').length;
    return finish({ fraction: linked.length ? done / linked.length : 0, todos: { done, total: linked.length } });
  }
  if (isSavingsGoal(g)) return finish({ fraction: fillFraction(g.amountSavedSoFar, g.targetAmount), current: g.amountSavedSoFar, target: g.targetAmount });
  const current = ctx.measured ?? g.currentValue ?? null;
  return finish({ fraction: measuredFraction(g.startValue, current, g.targetValue), current: current ?? undefined, target: g.targetValue });
}

// ---------------------------------------------------------------------------
// Editing the plan
// ---------------------------------------------------------------------------

export interface StepInput {
  title: string;
  kind: PlanStepKind;
  ym?: string;
  date?: string;
  value?: number;
  amount?: number;
}

/** Due date of the to-do a Task step creates: the chosen day, else the last day of the chosen month. */
export function stepDueDate(s: Pick<PlanStep, 'ym' | 'date'>): string | undefined {
  if (s.date) return s.date;
  return s.ym ? dayjs(`${s.ym}-01`).endOf('month').format('YYYY-MM-DD') : undefined;
}

export interface PlanEdit<T extends AnyGoal> { goal: T; todos: TodoItem[] }

/**
 * Adds a step. Task steps also create a linked to-do; Amount steps (finance only) write the month's planned amount,
 * the same number the Allocate sheet and the month grid use.
 */
export function addStep<T extends AnyGoal>(g: T, todos: TodoItem[], input: StepInput, makeId: () => string = newId): PlanEdit<T> {
  if (input.kind === 'amount') {
    if (!isSavingsGoal(g) || !input.ym || !(Number(input.amount) > 0)) return { goal: g, todos };
    return { goal: setGoalPlannedYm(g, input.ym, cents(Number(input.amount))), todos };
  }
  const id = makeId();
  const step: PlanStep = { id, title: input.title.trim(), kind: input.kind };
  if (input.date) step.date = input.date; else if (input.ym) step.ym = input.ym;
  if (input.kind === 'target' && input.value !== undefined) step.value = input.value;
  let nextTodos = todos;
  if (input.kind === 'task') {
    const todoId = makeId();
    const due = stepDueDate(step);
    nextTodos = [...todos, {
      id: todoId, name: step.title, priority: 'medium', status: 'yet to start', category: 'General', isAppointment: false, goalId: g.id,
      ...(due ? { dueDate: due } : {}),
    }];
    step.todoId = todoId;
  }
  return { goal: { ...g, steps: [...(g.steps || []), step] }, todos: nextTodos };
}

/** Ticks or un-ticks a step. A Task step moves its linked to-do the same way; Amount steps tick themselves from Savings. */
export function toggleStep<T extends AnyGoal>(g: T, todos: TodoItem[], stepId: string, now: Date): PlanEdit<T> {
  const step = (g.steps || []).find((s) => s.id === stepId);
  if (!step) return { goal: g, todos };
  const todo = step.todoId ? todos.find((t) => t.id === step.todoId) : undefined;
  const wasDone = todo ? todo.status === 'done' : !!step.done;
  let nextTodos = todos;
  if (todo) {
    nextTodos = todos.map((t) => {
      if (t.id !== todo.id) return t;
      if (wasDone) { const { completedAt, ...rest } = t; void completedAt; return { ...rest, status: 'yet to start' }; }
      return { ...t, status: 'done', completedAt: now.toISOString() };
    });
  }
  return { goal: { ...g, steps: (g.steps || []).map((s) => (s.id === stepId ? { ...s, done: !wasDone } : s)) }, todos: nextTodos };
}

/** Edits a stored step (title, when, value) or, for an amount step, the month's planned amount. */
export function updateStep<T extends AnyGoal>(g: T, todos: TodoItem[], stepId: string, patch: Partial<StepInput>): PlanEdit<T> {
  if (stepId.startsWith('amt-')) {
    if (!isSavingsGoal(g) || patch.amount === undefined) return { goal: g, todos };
    const ym = stepId.slice(4);
    const amount = cents(Math.max(0, patch.amount));
    return { goal: amount > 0 ? setGoalPlannedYm(g, ym, amount) : clearPlanned(g, ym), todos };
  }
  const step = (g.steps || []).find((s) => s.id === stepId);
  if (!step) return { goal: g, todos };
  const next: PlanStep = { ...step };
  if (patch.title !== undefined) next.title = patch.title.trim();
  if (patch.value !== undefined && step.kind === 'target') next.value = patch.value;
  if (patch.date !== undefined || patch.ym !== undefined) {
    delete next.date; delete next.ym;
    if (patch.date) next.date = patch.date; else if (patch.ym) next.ym = patch.ym;
  }
  const nextTodos = step.todoId ? todos.map((t) => {
    if (t.id !== step.todoId) return t;
    const due = stepDueDate(next);
    const { dueDate, ...rest } = t; void dueDate;
    return { ...rest, name: next.title, ...(due ? { dueDate: due } : {}) };
  }) : todos;
  return { goal: { ...g, steps: (g.steps || []).map((s) => (s.id === stepId ? next : s)) }, todos: nextTodos };
}

/** Removes a step. The linked to-do is kept (the user's task is never deleted by editing a plan). */
export function removeStep<T extends AnyGoal>(g: T, stepId: string): T {
  if (stepId.startsWith('amt-')) return isSavingsGoal(g) ? clearPlanned(g, stepId.slice(4)) : g;
  return { ...g, steps: (g.steps || []).filter((s) => s.id !== stepId) };
}

/** Drops a month's planned amount (the saved amount is never touched). */
export function clearPlanned<T extends SavingsGoal>(g: T, ym: string): T {
  return { ...g, monthlyPlan: (g.monthlyPlan || []).filter((m) => ymOfIso(m.month) !== ym) };
}

/** Plan steps grouped by month for the Roadmap view; steps with no date come last under `ym: null`. */
export function groupStepsByMonth(steps: StepView[]): { ym: string | null; steps: StepView[] }[] {
  const out: { ym: string | null; steps: StepView[] }[] = [];
  steps.forEach((s) => {
    const ym = s.date ? s.date.slice(0, 7) : s.ym ?? null;
    const row = out.find((r) => r.ym === ym);
    if (row) row.steps.push(s); else out.push({ ym, steps: [s] });
  });
  return out.sort((a, b) => (a.ym === null ? 1 : b.ym === null ? -1 : a.ym.localeCompare(b.ym)));
}

export interface AmountRun { fromYm: string; toYm: string; amount: number; count: number }

/** Consecutive months with the same planned amount as one "monthly amount" rule row. */
export function amountRuns(g: AnyGoal): AmountRun[] {
  if (!isSavingsGoal(g)) return [];
  const byYm = new Map<string, number>();
  (g.monthlyPlan || []).forEach((m) => { const k = ymOfIso(m.month); byYm.set(k, cents((byYm.get(k) || 0) + m.amount)); });
  const months = Array.from(byYm.keys()).filter((k) => (byYm.get(k) || 0) > 0).sort();
  const runs: AmountRun[] = [];
  months.forEach((ym) => {
    const amount = byYm.get(ym) as number;
    const last = runs[runs.length - 1];
    if (last && last.amount === amount && addMonthsYm(last.toYm, 1) === ym) { last.toYm = ym; last.count += 1; }
    else runs.push({ fromYm: ym, toYm: ym, amount, count: 1 });
  });
  return runs;
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

export type TemplateKind = 'even' | 'ramp' | 'habit';
export interface TemplateInput {
  template: TemplateKind;
  stepKind: PlanStepKind;
  fromYm: string;
  toYm: string;
  /** Even split: the total (money) or the final value (target). */
  total?: number;
  /** Ramp up: first and last month's amount or value. */
  first?: number;
  last?: number;
  /** Title of each created step (habit template, step and task kinds). */
  title?: string;
}
export interface TemplateStep { ym: string; title: string; amount?: number; value?: number }

/** Inclusive months from `fromYm` to `toYm` (empty when reversed), at most 120. */
export function templateMonths(fromYm: string, toYm: string): string[] {
  const out: string[] = [];
  for (let ym = fromYm; ym <= toYm && out.length < MAX_MONTHS; ym = addMonthsYm(ym, 1)) out.push(ym);
  return out;
}

export function buildTemplate(input: TemplateInput): TemplateStep[] {
  const months = templateMonths(input.fromYm, input.toYm);
  const n = months.length;
  if (n === 0) return [];
  const title = input.title ?? '';
  const money = input.stepKind === 'amount';
  const numeric = money || input.stepKind === 'target';
  const mk = (ym: string, v: number): TemplateStep => (money ? { ym, title, amount: v } : { ym, title, value: v });
  if (input.template === 'habit' || !numeric) return months.map((ym) => ({ ym, title }));
  if (input.template === 'even') {
    const total = Math.max(0, input.total ?? 0);
    if (!(total > 0)) return [];
    if (money) return evenPlan(total, input.fromYm, n).map((p) => ({ ym: p.ym, title, amount: p.amount }));
    return months.map((ym, i) => mk(ym, cents((total * (i + 1)) / n)));
  }
  const first = input.first ?? 0;
  const last = input.last ?? first;
  return months.map((ym, i) => mk(ym, cents(n === 1 ? first : first + ((last - first) * i) / (n - 1))));
}

export interface TemplatePreview { count: number; total: number; first?: number; mid?: number; last?: number }

export function templatePreview(steps: TemplateStep[]): TemplatePreview {
  const vals = steps.map((s) => s.amount ?? s.value ?? 0);
  const has = steps.some((s) => s.amount !== undefined || s.value !== undefined);
  return {
    count: steps.length,
    total: cents(steps.reduce((s, x) => s + (x.amount ?? 0), 0)),
    ...(has ? { first: vals[0], mid: vals[Math.floor((vals.length - 1) / 2)], last: vals[vals.length - 1] } : {}),
  };
}

/**
 * Adds the template's steps. Existing steps are kept: a month that already has a planned amount (or a step with the same
 * kind, title and month) is skipped. Task kind also creates the to-dos.
 */
export function applyTemplate<T extends AnyGoal>(g: T, todos: TodoItem[], steps: TemplateStep[], stepKind: PlanStepKind, makeId: () => string = newId): PlanEdit<T> {
  let goal = g; let list = todos;
  steps.forEach((s) => {
    if (stepKind === 'amount') {
      if (!isSavingsGoal(goal) || !(Number(s.amount) > 0)) return;
      const existing = entryFor((goal as SavingsGoal).monthlyPlan, s.ym);
      if (existing > 0) return;
      goal = setGoalPlannedYm(goal as SavingsGoal, s.ym, s.amount as number) as unknown as T;
      return;
    }
    if ((goal.steps || []).some((x) => x.kind === stepKind && x.title === s.title && x.ym === s.ym)) return;
    const r = addStep(goal, list, { title: s.title || (s.value !== undefined ? String(s.value) : ''), kind: stepKind, ym: s.ym, value: s.value }, makeId);
    goal = r.goal; list = r.todos;
  });
  return { goal, todos: list };
}

// ---------------------------------------------------------------------------
// Long-term goals: yearly checkpoints
// ---------------------------------------------------------------------------

/** One checkpoint per full year after the start, linear towards the target. The final target is not a checkpoint. */
export function suggestCheckpoints(startYmValue: string, endYm: string, targetValue: number): GoalCheckpoint[] {
  const total = dayjs(`${endYm}-01`).diff(dayjs(`${startYmValue}-01`), 'month');
  const out: GoalCheckpoint[] = [];
  for (let k = 1; k * 12 < total && out.length < 50; k += 1) {
    out.push({ ym: addMonthsYm(startYmValue, k * 12), value: cents((targetValue * k * 12) / total) });
  }
  return out;
}

/** "Year 1 of 3" for a long-term goal; at least 1 of 1. */
export function yearOfTotal(g: AnyGoal, today: Date): { year: number; of: number } {
  const start = startYm(g) ?? dayjs(today).format('YYYY-MM');
  const end = targetYm(g) ?? start;
  const months = Math.max(1, dayjs(`${end}-01`).diff(dayjs(`${start}-01`), 'month'));
  const of = Math.max(1, Math.ceil(months / 12));
  const since = Math.max(0, dayjs(dayjs(today).format('YYYY-MM-01')).diff(dayjs(`${start}-01`), 'month'));
  return { year: Math.min(of, Math.floor(since / 12) + 1), of };
}

// ---------------------------------------------------------------------------
// Year-end review
// ---------------------------------------------------------------------------

/** The review is offered from November to January. */
export function isReviewSeason(today: Date): boolean {
  const m = today.getMonth();
  return m >= 10 || m === 0;
}

/** Year being reviewed: the calendar year, except in January where it is the year just ended. */
export function reviewYear(today: Date): number {
  return today.getMonth() === 0 ? today.getFullYear() - 1 : today.getFullYear();
}

/** Open goals that are due this year (this-year horizon, or a target date up to the end of the year) not yet reviewed. */
export function reviewCandidates<T extends AnyGoal>(goals: T[], today: Date): T[] {
  const year = reviewYear(today);
  return goals.filter((g) => {
    if (!isOpenGoal(g)) return false;
    if ((g.reviews || []).some((r) => r.year === year)) return false;
    const due = targetYm(g);
    return horizonOf(g, today) === 'this-year' || (!!due && Number(due.slice(0, 4)) <= year);
  });
}

/** Records the decision. Achieved marks it done, carry over moves a passed target date a year on, drop hides it. */
export function applyReview<T extends AnyGoal>(g: T, outcome: GoalOutcome, today: Date): T {
  const year = reviewYear(today);
  const next: T = { ...g, reviews: [...(g.reviews || []), { year, outcome, reviewedAt: today.toISOString() }] };
  if (outcome === 'achieved') return { ...next, isAchieved: true };
  if (outcome === 'dropped') return { ...next, droppedAt: today.toISOString() };
  if (g.targetDate && Number(g.targetDate.slice(0, 4)) <= year) return { ...next, targetDate: dayjs(g.targetDate).add(1, 'year').format('YYYY-MM-DD') };
  return next;
}

export function applyReviews<T extends AnyGoal>(goals: T[], decisions: Record<string, GoalOutcome>, today: Date): T[] {
  return goals.map((g) => (decisions[g.id] ? applyReview(g, decisions[g.id], today) : g));
}

export interface ReviewHistoryRow { goalId: string; title: string; area: GoalArea; year: number; outcome: GoalOutcome }

/** Every past decision, newest year first. */
export function reviewHistory(goals: AnyGoal[]): ReviewHistoryRow[] {
  return goals
    .flatMap((g) => (g.reviews || []).map((r) => ({ goalId: g.id, title: g.title, area: areaOf(g), year: r.year, outcome: r.outcome })))
    .sort((a, b) => b.year - a.year || a.title.localeCompare(b.title));
}

/** Fields a new goal of the given area starts with. */
export function newGoal(input: { title: string; area: 'fitness' | 'personal'; today: Date } & Partial<GoalFields>, makeId: () => string = newId): Goal {
  const { title, area, today, ...rest } = input;
  return { ...rest, id: makeId(), title: title.trim(), area, isAchieved: false, createdAt: today.toISOString(), steps: rest.steps ?? [] };
}
