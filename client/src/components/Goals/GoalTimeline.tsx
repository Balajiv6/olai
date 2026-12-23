import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { goalTimelineBars, layoutTimeline } from '../../utils/goalTimeline';
import type { AnyGoal, PlanContext } from '../../utils/goals';
import { monthLabel } from './goalText';

export interface GoalTimelineProps {
  goals: AnyGoal[];
  today: Date;
  ctxFor: (g: AnyGoal) => PlanContext;
  locale: string;
  onOpen: (id: string) => void;
}

const AREA_TONE = { finance: 'accent', fitness: 'ok', personal: 'info' } as const;

/** Gantt of goals: one bar per goal from start to target, markers for checkpoints and steps, a today line, scrollable. */
export default function GoalTimeline({ goals, today, ctxFor, locale, onOpen }: GoalTimelineProps) {
  const { t } = useTranslation();
  const scroller = useRef<HTMLDivElement>(null);
  const layout = useMemo(
    () => layoutTimeline(goals.flatMap((g) => goalTimelineBars([g], today, ctxFor(g))), today),
    [goals, today, ctxFor],
  );

  useEffect(() => {
    const el = scroller.current;
    if (el && layout.focusIndex > 0) el.scrollLeft = (el.scrollWidth * layout.focusIndex) / layout.months.length;
  }, [layout.focusIndex, layout.months.length]);

  if (layout.rows.length === 0) return <div className="gl-empty" data-testid="goal-timeline-empty">{t('goals.timelineEmpty')}</div>;
  const n = layout.months.length;
  const grid = { '--gl-months': n } as CSSProperties;
  return (
    <section className="gl-tl" data-testid="goal-timeline-view" aria-label={t('goals.timeline')}>
      <div className="gl-tl__scroll" ref={scroller}>
        <div className="gl-tl__grid" style={grid}>
          <div className="gl-tl__head">
            <span className="gl-tl__corner" />
            <div className="gl-tl__track gl-tl__months">
            {layout.months.map((m, i) => (
              <span key={m} className={`gl-tl__month${i === layout.todayIndex ? ' is-today' : ''}${m.endsWith('-01') ? ' is-year' : ''}`}>
                {m.endsWith('-01') && <b className="gl-tl__year">{m.slice(0, 4)}</b>}
                {new Intl.DateTimeFormat(locale, { month: 'narrow' }).format(new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1))}
              </span>
            ))}
            </div>
          </div>
          {layout.rows.map((r) => (
            <div key={r.id} className="gl-tl__row" data-testid={`goal-timeline-row-${r.id}`}>
              <button type="button" className="gl-tl__label" onClick={() => onOpen(r.id)} title={r.title}><span>{r.title}</span></button>
              <div className="gl-tl__track">
                {layout.todayIndex >= 0 && <span className="gl-tl__today" style={{ gridColumn: layout.todayIndex + 1 }} aria-hidden="true" />}
                <button
                  type="button"
                  className={`gl-tl__bar pp-tone-${AREA_TONE[r.area]}${r.dated ? '' : ' is-undated'}${r.achieved ? ' is-done' : ''}`}
                  style={{ gridColumn: `${r.from + 1} / ${r.to + 2}`, '--gl-fill': `${Math.round(r.progress * 100)}%` } as CSSProperties}
                  aria-label={`${r.title}, ${monthLabel(r.startYm, locale)} - ${monthLabel(r.endYm, locale)}, ${Math.round(r.progress * 100)}%`}
                  onClick={() => onOpen(r.id)}
                />
                {r.markerCols.map((m, i) => (
                  <span
                    key={`${m.col}-${i}`}
                    className={`gl-tl__mark gl-tl__mark--${m.kind}${m.done ? ' is-done' : ''}`}
                    style={{ gridColumn: m.col + 1 }}
                    title={m.label}
                    data-testid={`goal-timeline-marker-${r.id}`}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <p className="gl-tl__legend">{t('goals.timelineLegend')}</p>
    </section>
  );
}
