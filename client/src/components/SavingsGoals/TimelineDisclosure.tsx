import { useId, useState } from 'react';
import { DownOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { GanttRow } from '../../utils/visuals';
import GanttChart from '../visuals/GanttChart';

export interface TimelineDisclosureProps {
  rows: GanttRow[];
  /** Initial state: collapsed on phones, open on desktop. */
  defaultOpen: boolean;
}

/** The Gantt timeline behind a disclosure button (it answers "when", the plan calendar answers "how much"). */
export default function TimelineDisclosure({ rows, defaultOpen }: TimelineDisclosureProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  if (rows.length === 0) return null;
  return (
    <section className={`sv-tl${open ? ' is-open' : ''}`}>
      <button type="button" className="sv-tl__toggle" data-testid="timeline-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((o) => !o)}>
        <span>{t('savingsV10.timelineToggle')}</span>
        <DownOutlined className="sv-tl__chev" aria-hidden="true" />
      </button>
      <div id={bodyId} className="sv-tl__body" inert={!open}>
        <div className="sv-tl__inner">
          <div className="sv-timeline" data-testid="goal-timeline"><GanttChart rows={rows} /></div>
        </div>
      </div>
    </section>
  );
}
