import dayjs from 'dayjs';

export const clamp01 = (n: number): number => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** Share (0-1) of a target that has been reached. */
export const fillFraction = (saved: number, target: number): number => (target > 0 ? clamp01(saved / target) : 0);

export interface GanttInput {
  id: string;
  title: string;
  targetAmount: number;
  amountSavedSoFar: number;
  monthlyPlan?: { month: string; amount: number }[];
}
export interface GanttRow { id: string; label: string; start: string; end: string; progress: number }

const ym = (iso: string) => dayjs(iso).format('YYYY-MM');

/** One row per goal that has a plan: first and last planned month plus progress. */
export function buildGanttRows(goals: GanttInput[]): GanttRow[] {
  return goals
    .filter((g) => (g.monthlyPlan || []).length > 0)
    .map((g) => {
      const months = (g.monthlyPlan || []).map((m) => ym(m.month)).sort();
      return { id: g.id, label: g.title, start: months[0], end: months[months.length - 1], progress: fillFraction(g.amountSavedSoFar, g.targetAmount) };
    });
}

/** Inclusive list of YYYY-MM between two months. */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let cur = dayjs(`${from}-01`);
  const end = dayjs(`${to}-01`);
  while (!cur.isAfter(end) && out.length < 240) {
    out.push(cur.format('YYYY-MM'));
    cur = cur.add(1, 'month');
  }
  return out;
}

/** Month axis covering all rows and today, at least `minMonths` wide and at most `maxMonths`. */
export function ganttAxis(rows: GanttRow[], today: string, minMonths = 6, maxMonths = 18): { months: string[]; todayIndex: number } {
  const starts = [today, ...rows.map((r) => r.start)].sort();
  const ends = [today, ...rows.map((r) => r.end)].sort();
  let months = monthsBetween(starts[0], ends[ends.length - 1]);
  if (months.length < minMonths) months = monthsBetween(starts[0], dayjs(`${starts[0]}-01`).add(minMonths - 1, 'month').format('YYYY-MM'));
  if (months.length > maxMonths) months = months.slice(0, maxMonths);
  return { months, todayIndex: months.indexOf(today) };
}

export interface LoanScheduleEntry { month: string; principalAmount: number; emiAmount: number; principalPaidSoFar: number }
export interface LoanProgress { paid: number; remaining: number; emi: number; endLabel: string }

/** Principal repaid up to `now` (English "Mon YYYY" month keys), what is left, the EMI and the last month. */
export function loanProgress(schedule: LoanScheduleEntry[], now: Date = new Date()): LoanProgress | null {
  if (schedule.length === 0) return null;
  const total = schedule[0].principalAmount;
  const parse = (m: string) => new Date(`1 ${m}`);
  const done = schedule.filter((e) => {
    const d = parse(e.month);
    return !Number.isNaN(d.getTime()) && (d.getFullYear() < now.getFullYear() || (d.getFullYear() === now.getFullYear() && d.getMonth() <= now.getMonth()));
  });
  const paid = Math.min(total, done.length > 0 ? done[done.length - 1].principalPaidSoFar : 0);
  return { paid, remaining: Math.max(0, total - paid), emi: schedule[0].emiAmount, endLabel: schedule[schedule.length - 1].month };
}
