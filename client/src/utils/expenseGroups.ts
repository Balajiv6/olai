import type { AppSettings, Expense, ExpenseGroup, RegionExpense } from '../types';
import { monthIndexOf, summarize, type MonthRow } from './expensesView';

// Expense groups (parent categories) and the two-level status model (design-spec-v5 section 15).
// Pure functions only: `today` is always a parameter, nothing here reads the clock.

export const OTHER_GROUP_ID = 'other';
/** Day of the month after which a not-yet-entered item counts as Overdue (groups and settings may override). */
export const DEFAULT_DUE_DAY = 10;

export const DEFAULT_GROUPS: ExpenseGroup[] = [
  { id: 'monthly', name: 'Monthly expenses', nameKey: 'expensesPage.groups.monthly', color: 'a', icon: 'home', order: 0 },
  { id: 'card', name: 'Credit card', nameKey: 'expensesPage.groups.card', color: 'info', icon: 'card', order: 1 },
  { id: 'emi', name: 'EMI and loans', nameKey: 'expensesPage.groups.emi', color: 'warn', icon: 'bank', order: 2 },
  { id: 'support', name: 'Support family', nameKey: 'expensesPage.groups.support', color: 'ok', icon: 'heart', order: 3 },
  { id: OTHER_GROUP_ID, name: 'Other', nameKey: 'expensesPage.groups.other', color: 'neutral', icon: 'wallet', order: 4 },
];

const otherDefault = (): ExpenseGroup => ({ ...DEFAULT_GROUPS[DEFAULT_GROUPS.length - 1] });

/** Stored groups (or the defaults), sorted by `order`; always contains `other`. */
export function resolveGroups(settings: Pick<AppSettings, 'expenseGroups'> | null | undefined): ExpenseGroup[] {
  const stored = settings?.expenseGroups;
  const base = stored && stored.length > 0 ? stored.map((g) => ({ ...g })) : DEFAULT_GROUPS.map((g) => ({ ...g }));
  if (!base.some((g) => g.id === OTHER_GROUP_ID)) {
    base.push({ ...otherDefault(), order: base.reduce((m, g) => Math.max(m, g.order), -1) + 1 });
  }
  return base.sort((a, b) => a.order - b.order);
}

/** Display name: the i18n name until the user renames the group (a rename clears `nameKey`). */
export const groupDisplayName = (g: ExpenseGroup, t: (key: string) => string): string => (g.nameKey ? t(g.nameKey) : g.name);

/** Default due day from settings, clamped to 1-28. */
export const resolveDueDay = (settings: Pick<AppSettings, 'expenseDueDay'> | null | undefined): number => clampDueDay(settings?.expenseDueDay) ?? DEFAULT_DUE_DAY;

function clampDueDay(n: number | undefined): number | undefined {
  if (typeof n !== 'number' || !Number.isFinite(n)) return undefined;
  return Math.min(28, Math.max(1, Math.floor(n)));
}

/** Per-group due day: the group's own, else the settings default, else 10. */
export function dueDayResolver(groups: ExpenseGroup[], defaultDay: number = DEFAULT_DUE_DAY): (groupId: string) => number {
  const fallback = clampDueDay(defaultDay) ?? DEFAULT_DUE_DAY;
  return (groupId) => clampDueDay(groups.find((g) => g.id === groupId)?.dueDay) ?? fallback;
}

// ---------------------------------------------------------------- suggestions

/** Lowercase, accent-stripped. */
const normalize = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Keyword seeds (en/fr/nl), matched at the start of a word. Checked in this order: `rent` must not hit "parents". */
const KEYWORDS: [string, string[]][] = [
  ['card', ['credit card', 'creditcard', 'visa', 'mastercard', 'carte', 'kredietkaart']],
  ['emi', ['emi', 'loan', 'mortgage', 'pret', 'lening', 'hypotheek', 'hypotheque']],
  ['support', ['parents', 'india', 'remit', 'ouders', 'soutien', 'support']],
  ['monthly', [
    'grocer', 'food', 'school', 'gas', 'electric', 'water', 'energie', 'energy', 'mobile', 'phone', 'internet', 'gym', 'insurance',
    'assurance', 'verzekering', 'doctor', 'medic', 'rent', 'huur', 'loyer', 'subscription', 'abonnement', 'transport', 'courses',
    'boodschappen', 'ecole', 'schule', 'telephone', 'telefoon', 'dokter', 'docteur',
  ]],
];

const startsAWord = (text: string, kw: string): boolean => {
  let from = 0;
  for (;;) {
    const at = text.indexOf(kw, from);
    if (at < 0) return false;
    if (at === 0 || !/[a-z0-9]/.test(text[at - 1])) return true;
    from = at + 1;
  }
};

/** Group id of the first keyword hit, or null. */
function keywordHit(name: string): string | null {
  const text = normalize(name);
  for (const [id, words] of KEYWORDS) {
    if (words.some((w) => startsAWord(text, w))) return id;
  }
  return null;
}

/** Suggested group id for an expense name; a hit on a group the user deleted, or no hit, gives `other`. */
export function suggestGroup(name: string, groups: ExpenseGroup[]): string {
  const hit = keywordHit(name);
  return hit && groups.some((g) => g.id === hit) ? hit : OTHER_GROUP_ID;
}

// ---------------------------------------------------------------- name -> group

const validId = (id: string | undefined, groups: ExpenseGroup[]): id is string => !!id && groups.some((g) => g.id === id);

/**
 * Group id per expense name. An explicit `groupId` wins (region 1 first, then region 2); an unknown id gives `other`.
 * Names without any `groupId` are not listed: callers treat a missing key as `other` (ungrouped).
 */
export function buildNameToGroup(expenses: Expense[], region2: RegionExpense[], groups: ExpenseGroup[]): Record<string, string> {
  const map: Record<string, string> = {};
  [...expenses, ...region2].forEach((e) => {
    if (e.groupId && !(e.name in map)) map[e.name] = validId(e.groupId, groups) ? e.groupId : OTHER_GROUP_ID;
  });
  return map;
}

/** Names without an explicit group id, with a suggestion each. `confident` = a keyword matched. */
export function migrateGroups(
  expenses: Expense[],
  region2: RegionExpense[],
  groups: ExpenseGroup[],
): { name: string; suggested: string; confident: boolean }[] {
  const grouped = new Set<string>();
  const seen = new Set<string>();
  const names: string[] = [];
  [...expenses, ...region2].forEach((e) => {
    if (e.groupId) grouped.add(e.name);
    if (!seen.has(e.name)) { seen.add(e.name); names.push(e.name); }
  });
  return names.filter((n) => !grouped.has(n)).map((name) => {
    const suggested = suggestGroup(name, groups);
    return { name, suggested, confident: keywordHit(name) !== null && suggested !== OTHER_GROUP_ID };
  });
}

/** Writes `groupId` on every expense (both regions) whose name is in `map`. Pure: new arrays, untouched items keep their reference. */
export function applyGroupAssignments(
  expenses: Expense[],
  region2: RegionExpense[],
  map: Record<string, string>,
): { expenses: Expense[]; region2: RegionExpense[] } {
  const assign = <T extends { name: string; groupId?: string }>(e: T): T => (e.name in map ? { ...e, groupId: map[e.name] } : e);
  return { expenses: expenses.map(assign), region2: region2.map(assign) };
}

/** Moves every expense of `groupId` to `other` (group deleted). Pure. */
export function rehomeGroup(
  expenses: Expense[],
  region2: RegionExpense[],
  groupId: string,
): { expenses: Expense[]; region2: RegionExpense[] } {
  const move = <T extends { groupId?: string }>(e: T): T => (e.groupId === groupId ? { ...e, groupId: OTHER_GROUP_ID } : e);
  return { expenses: expenses.map(move), region2: region2.map(move) };
}

/** Number of distinct expense names currently in each group (names without an id count under `other`). */
export function countByGroup(expenses: Expense[], region2: RegionExpense[], groups: ExpenseGroup[]): Record<string, number> {
  const nameToGroup = buildNameToGroup(expenses, region2, groups);
  const names = new Set([...expenses, ...region2].map((e) => e.name));
  const counts: Record<string, number> = {};
  groups.forEach((g) => { counts[g.id] = 0; });
  names.forEach((n) => { const id = nameToGroup[n] ?? OTHER_GROUP_ID; counts[id] = (counts[id] ?? 0) + 1; });
  return counts;
}

// ---------------------------------------------------------------- status model

export type ItemStatus = 'overdue' | 'over' | 'onTrack' | 'notEntered';

export interface StatusCtx {
  today: Date;
  /** Any date inside the month being shown. */
  monthDate: Date;
  dueDay: (groupId: string) => number;
}

const RANK: Record<ItemStatus, number> = { overdue: 4, over: 3, notEntered: 2, onTrack: 1 };

/** Past month, or the current month after the due day. Future months are never overdue. */
export function isPastDue(ctx: StatusCtx, groupId: string): boolean {
  const diff = monthIndexOf(ctx.monthDate) - monthIndexOf(ctx.today);
  if (diff < 0) return true;
  if (diff > 0) return false;
  return ctx.today.getDate() > ctx.dueDay(groupId);
}

/**
 * Over: actual above plan (a planned 0 with actual > 0 too). Overdue: nothing entered, something planned and the due
 * date has passed. Not entered: nothing entered and not yet overdue (or planned 0). On track: entered and within plan.
 */
export function itemStatus(r: MonthRow, groupId: string, ctx: StatusCtx): ItemStatus {
  if (r.actual !== null) return r.actual > r.planned ? 'over' : 'onTrack';
  return r.planned > 0 && isPastDue(ctx, groupId) ? 'overdue' : 'notEntered';
}

export interface GroupStatus { state: ItemStatus; attention: number; total: number; over: number; overdue: number; notEntered: number }

/** Worst child wins: overdue > over > notEntered > onTrack. `attention` = overdue + over. */
export function groupStatus(children: ItemStatus[]): GroupStatus {
  const count = (s: ItemStatus) => children.filter((c) => c === s).length;
  const overdue = count('overdue');
  const over = count('over');
  const notEntered = count('notEntered');
  let state: ItemStatus = 'onTrack';
  if (overdue > 0) state = 'overdue';
  else if (over > 0) state = 'over';
  else if (notEntered > 0) state = 'notEntered';
  return { state, attention: overdue + over, total: children.length, over, overdue, notEntered };
}

export interface GroupRow {
  group: ExpenseGroup;
  /** Sorted worst first. */
  rows: MonthRow[];
  /** Status of every row, by row name. */
  statuses: Record<string, ItemStatus>;
  planned: number;
  actual: number;
  hasActuals: boolean;
  diff: number | null;
  status: GroupStatus;
}

const overBy = (r: MonthRow) => (r.actual !== null ? Math.max(0, r.actual - r.planned) : 0);

/**
 * Buckets the (already region-filtered) rows by group, drops empty groups and sorts worst first.
 * Rows without a mapping, or mapped to an unknown group, go to `other`.
 */
export function groupExpenses(rows: MonthRow[], nameToGroup: Record<string, string>, groups: ExpenseGroup[], ctx: StatusCtx): GroupRow[] {
  const known = new Map(groups.map((g) => [g.id, g]));
  if (!known.has(OTHER_GROUP_ID)) known.set(OTHER_GROUP_ID, otherDefault());
  const buckets = new Map<string, MonthRow[]>();
  rows.forEach((r) => {
    const mapped = nameToGroup[r.name];
    const id = mapped && known.has(mapped) ? mapped : OTHER_GROUP_ID;
    buckets.set(id, [...(buckets.get(id) ?? []), r]);
  });

  const out: GroupRow[] = [];
  buckets.forEach((bucketRows, id) => {
    const group = known.get(id) as ExpenseGroup;
    const statuses: Record<string, ItemStatus> = {};
    bucketRows.forEach((r) => { statuses[r.name] = itemStatus(r, id, ctx); });
    const sorted = [...bucketRows].sort((a, b) =>
      RANK[statuses[b.name]] - RANK[statuses[a.name]] || overBy(b) - overBy(a) || b.planned - a.planned || a.name.localeCompare(b.name));
    const s = summarize(sorted);
    out.push({
      group, rows: sorted, statuses, planned: s.planned, actual: s.actual, hasActuals: s.hasActuals, diff: s.diff,
      status: groupStatus(sorted.map((r) => statuses[r.name])),
    });
  });

  const over = (g: GroupRow) => g.rows.reduce((sum, r) => sum + overBy(r), 0);
  return out.sort((a, b) =>
    RANK[b.status.state] - RANK[a.status.state] || b.status.attention - a.status.attention || over(b) - over(a)
    || b.planned - a.planned || a.group.order - b.group.order || a.group.name.localeCompare(b.group.name));
}

// ---------------------------------------------------------------- editing helpers (Settings editor, expense modal, Organise undo)

/** Removes `groupId` from every expense (both regions) whose name is in `names`. Pure. */
export function clearGroupAssignments(
  expenses: Expense[],
  region2: RegionExpense[],
  names: string[],
): { expenses: Expense[]; region2: RegionExpense[] } {
  const set = new Set(names);
  const clear = <T extends { name: string; groupId?: string }>(e: T): T => {
    if (!set.has(e.name) || e.groupId === undefined) return e;
    const { groupId: _gone, ...rest } = e;
    return rest as T;
  };
  return { expenses: expenses.map(clear), region2: region2.map(clear) };
}

/** Inserts a new group just before `other` (the fallback stays last) and renumbers `order` 0..n. Pure. */
export function insertGroup(groups: ExpenseGroup[], group: ExpenseGroup): ExpenseGroup[] {
  const sorted = [...groups].sort((a, b) => a.order - b.order);
  const at = sorted.findIndex((g) => g.id === OTHER_GROUP_ID);
  const next = at < 0 ? [...sorted, group] : [...sorted.slice(0, at), group, ...sorted.slice(at)];
  return next.map((g, i) => ({ ...g, order: i }));
}

/** Moves a group one place up (-1) or down (+1) and renumbers `order`. Out of range returns the same order. Pure. */
export function moveGroup(groups: ExpenseGroup[], id: string, delta: -1 | 1): ExpenseGroup[] {
  const sorted = [...groups].sort((a, b) => a.order - b.order);
  const from = sorted.findIndex((g) => g.id === id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= sorted.length) return sorted.map((g, i) => ({ ...g, order: i }));
  const [item] = sorted.splice(from, 1);
  sorted.splice(to, 0, item);
  return sorted.map((g, i) => ({ ...g, order: i }));
}
