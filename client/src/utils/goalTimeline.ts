/**
 * Timeline (Gantt) layout for any list of goals: one bar per goal from start to target month, checkpoints and plan
 * steps as markers, a today marker, the current year in view and the axis extended for long-term goals.
 * Pure: months are `YYYY-MM`, `today` is injected, the component only draws what this returns.
 */
import dayjs from 'dayjs';
import type { PlanContext } from './goals';
import { activeGoals, areaOf, goalProgress, horizonOf, planSteps, startYm, targetYm, type AnyGoal } from './goals';
import { monthsBetween } from './visuals';

export type MarkerKind = 'checkpoint' | 'step' | 'target';
export interface TimelineMarker { ym: string; kind: MarkerKind; label: string; done: boolean }
export interface TimelineBar {
  id: string;
  title: string;
  area: ReturnType<typeof areaOf>;
  startYm: string;
  endYm: string;
  /** False when the goal has no dates at all: the bar is one month at the current month. */
  dated: boolean;
  progress: number;
  achieved: boolean;
  longTerm: boolean;
  markers: TimelineMarker[];
}

const MAX_AXIS = 120;

/** One bar per active goal. Markers: yearly checkpoints, dated plan steps and the target month. */
export function goalTimelineBars(goals: AnyGoal[], today: Date, ctx: PlanContext): TimelineBar[] {
  const cur = dayjs(today).format('YYYY-MM');
  return activeGoals(goals).map((g): TimelineBar => {
    const s0 = startYm(g);
    const e0 = targetYm(g);
    const dated = !!(s0 || e0);
    let start = s0 ?? e0 ?? cur;
    let end = e0 ?? s0 ?? cur;
    if (end < start) [start, end] = [end, start];
    const markers: TimelineMarker[] = [];
    (g.checkpoints || []).forEach((c) => markers.push({ ym: c.ym, kind: 'checkpoint', label: String(c.value), done: false }));
    planSteps(g, ctx).forEach((s) => {
      const ym = s.date ? s.date.slice(0, 7) : s.ym;
      if (ym) markers.push({ ym, kind: s.kind === 'target' ? 'target' : 'step', label: s.title, done: s.done });
    });
    markers.sort((a, b) => a.ym.localeCompare(b.ym));
    return {
      id: g.id, title: g.title, area: areaOf(g), startYm: start, endYm: end, dated,
      progress: goalProgress(g, today, ctx).fraction, achieved: g.isAchieved, longTerm: horizonOf(g, today) === 'long-term', markers,
    };
  });
}

export interface TimelineRow extends TimelineBar {
  /** Zero-based month column of the bar's first and last month, clamped to the axis. */
  from: number;
  to: number;
  markerCols: { col: number; kind: MarkerKind; label: string; done: boolean }[];
}
export interface TimelineLayout {
  months: string[];
  todayIndex: number;
  /** Column to scroll to so the current year is in view. */
  focusIndex: number;
  /** Indexes (into months) where a year starts, with the year, for the axis labels. */
  years: { index: number; year: number }[];
  rows: TimelineRow[];
}

/**
 * Axis from January of the earliest of (today, bars) to December of the latest of (today, bars), so the current year is
 * always whole and long-term goals extend it to the right.
 */
export function layoutTimeline(bars: TimelineBar[], today: Date): TimelineLayout {
  const cur = dayjs(today).format('YYYY-MM');
  const starts = [cur, ...bars.map((b) => b.startYm)].sort();
  const ends = [cur, ...bars.map((b) => b.endYm)].sort();
  const first = `${starts[0].slice(0, 4)}-01`;
  let last = `${ends[ends.length - 1].slice(0, 4)}-12`;
  let months = monthsBetween(first, last);
  if (months.length > MAX_AXIS) { months = months.slice(0, MAX_AXIS); last = months[months.length - 1]; }
  const idx = (ym: string) => Math.min(months.length - 1, Math.max(0, months.indexOf(ym) >= 0 ? months.indexOf(ym) : ym < first ? 0 : months.length - 1));
  const todayIndex = months.indexOf(cur);
  const years = months.map((m, i) => ({ index: i, year: Number(m.slice(0, 4)), m })).filter((x) => x.m.endsWith('-01')).map(({ index, year }) => ({ index, year }));
  const rows = bars.map((b): TimelineRow => ({
    ...b,
    from: idx(b.startYm),
    to: idx(b.endYm),
    markerCols: b.markers.filter((m) => m.ym >= months[0] && m.ym <= last).map((m) => ({ col: idx(m.ym), kind: m.kind, label: m.label, done: m.done })),
  }));
  return { months, todayIndex, focusIndex: months.indexOf(`${cur.slice(0, 4)}-01`), years, rows };
}
