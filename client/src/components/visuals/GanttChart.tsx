import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { ganttAxis, type GanttRow } from '../../utils/visuals';

export interface GanttChartProps { rows: GanttRow[]; today?: string; emptyText?: string }

const TONES = ['#34d399', '#38bdf8', '#fbbf24', '#a78bfa', '#fb7185', '#2dd4bf'];

/** Goals on a calendar: each bar spans the planned months and fills with progress. */
export default function GanttChart({ rows, today = dayjs().format('YYYY-MM'), emptyText = 'No planned goals yet' }: GanttChartProps) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 40);
    return () => window.clearTimeout(id);
  }, []);
  if (rows.length === 0) return <div className="pp-empty" data-testid="gantt-empty">{emptyText}</div>;
  const { months, todayIndex } = ganttAxis(rows, today);
  const W = 720, L = 150, cw = (W - L) / months.length, rowH = 40;
  const H = rows.length * rowH + 44;
  return (
    <div className="pp-gantt" data-testid="gantt">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Goal timeline">
        {months.map((m, i) => (
          <g key={m}>
            <text x={L + i * cw + cw / 2} y="12" textAnchor="middle" fontSize="10" fill="var(--pp-muted)">{dayjs(`${m}-01`).format('MMM')}</text>
            <line x1={L + i * cw} x2={L + i * cw} y1="20" y2={rows.length * rowH + 28} stroke="var(--pp-line)" />
          </g>
        ))}
        {rows.map((r, i) => {
          const a = Math.max(0, months.indexOf(r.start)), bRaw = months.indexOf(r.end);
          const b = bRaw < 0 ? months.length - 1 : bRaw;
          const x = L + a * cw, w = (b - a + 1) * cw - 6, y = 30 + i * rowH, color = TONES[i % TONES.length];
          return (
            <g key={r.id} data-testid={`gantt-row-${i}`}>
              <text x="0" y={y + 16} fontSize="12" fill="var(--pp-ink)">{r.label.length > 20 ? `${r.label.slice(0, 19)}…` : r.label}</text>
              <rect x={x} y={y} width={w} height="24" rx="12" fill={color} opacity=".22" />
              <rect x={x} y={y} width={Math.max(0, w * r.progress) * (ready ? 1 : 0)} height="24" rx="12" fill={color} style={{ transition: `width 1s cubic-bezier(.34,1.45,.64,1) ${i * 120}ms` }}>
                <title>{`${r.label}: ${Math.round(r.progress * 100)}% saved · ${dayjs(`${r.start}-01`).format('MMM YYYY')} → ${dayjs(`${r.end}-01`).format('MMM YYYY')}`}</title>
              </rect>
            </g>
          );
        })}
        {todayIndex >= 0 && (
          <g data-testid="gantt-today">
            <line x1={L + todayIndex * cw + cw / 2} x2={L + todayIndex * cw + cw / 2} y1="18" y2={rows.length * rowH + 28} stroke="var(--pp-ink)" strokeDasharray="4 4" opacity=".6" />
            <text x={L + todayIndex * cw + cw / 2} y={rows.length * rowH + 42} textAnchor="middle" fontSize="10" fill="var(--pp-ink)">today</text>
          </g>
        )}
      </svg>
    </div>
  );
}
