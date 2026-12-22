import { ClockCircleOutlined, LinkOutlined, StarOutlined, SyncOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { Chip } from '../../ui';
import type { Occurrence } from '../../../utils/calendar';
import { isLegacyId } from '../../../utils/calendar';
import { dayParts, timeLabel } from '../../../utils/calendarFormat';
import { daysBetween } from '../../../utils/fitnessHub';

interface Props {
  occ: Occurrence;
  today: string;
  locale: string;
  /** Show the day block (Upcoming, Dates) or a round icon (Month list under the grid). */
  showDate?: boolean;
  hasTodo?: boolean;
  onOpen: (occ: Occurrence) => void;
}

const REPEAT_KEY = { yearly: 'Yearly', monthly: 'Monthly', weekly: 'Weekly', none: '' } as const;

/** One calendar line: day block, title, a type or "in N days" line, and a trailing chip or glyph so type never relies on colour. */
export default function EventRow({ occ, today, locale, showDate = true, hasTodo, onOpen }: Props) {
  const { t } = useTranslation();
  const { event, date, time } = occ;
  const away = daysBetween(today, date);
  const parts = dayParts(date, locale);
  const repeating = event.repeat !== 'none';
  const when = away === 0 ? t('calendar.today') : away === 1 ? t('calendar.tomorrow') : t('calendar.inDays', { count: away });
  const typeLabel = event.kind === 'appointment' ? t('calendar.subAppointment') : t('calendar.subImportant');
  const sub = repeating ? `${when} \u00b7 ${t(`calendar.sub${REPEAT_KEY[event.repeat]}`)}` : (away > 1 && showDate ? `${typeLabel} \u00b7 ${when}` : typeLabel);
  const tl = timeLabel(time, locale);

  let trailing;
  if (event.needsAction && hasTodo) trailing = <Chip tone="warn" size="sm" icon={<LinkOutlined />}>{t('calendar.todoChip')}</Chip>;
  else if (event.needsAction) trailing = <Chip tone="warn" size="sm" icon={<LinkOutlined />}>{t('calendar.needsActionChip')}</Chip>;
  else if (tl) trailing = <Chip tone="info" size="sm" icon={<ClockCircleOutlined />}>{tl}</Chip>;
  else if (repeating) trailing = <SyncOutlined className="pp-cal-glyph" aria-label={t(`calendar.repeats${REPEAT_KEY[event.repeat]}Aria`)} role="img" />;
  else if (event.kind === 'important') trailing = <StarOutlined className="pp-cal-glyph" aria-label={t('calendar.importantAria')} role="img" />;

  return (
    <button type="button" className="pp-cal-row" data-testid={`event-row-${event.id}`} data-date={date} onClick={() => onOpen(occ)} aria-label={`${event.title}, ${parts.day} ${parts.month}${tl ? `, ${tl}` : ''}`}>
      {showDate ? (
        <span className="pp-cal-row__dd" aria-hidden="true"><b>{parts.day}</b><small>{parts.month}</small></span>
      ) : (
        <span className={`pp-cal-row__ic${event.kind === 'appointment' ? ' is-info' : ''}`} aria-hidden="true">{event.kind === 'appointment' ? <ClockCircleOutlined /> : <StarOutlined />}</span>
      )}
      <span className="pp-cal-row__tx"><b>{event.title}</b><span>{sub}{event.needsAction && tl ? ` \u00b7 ${tl}` : ''}{isLegacyId(event.id) && event.location ? ` \u00b7 ${event.location}` : ''}</span></span>
      <span className="pp-cal-row__end">{trailing}</span>
    </button>
  );
}
