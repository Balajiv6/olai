import type { CSSProperties, KeyboardEvent, ReactElement, ReactNode } from 'react';
import { AimOutlined, BellOutlined, CalendarOutlined, CheckOutlined, EllipsisOutlined, EnvironmentOutlined, StopOutlined, WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { Chip } from '../ui';
import type { TodoItem } from '../../types';
import { dueState, type BoardColumn } from '../../utils/todoView';

export interface TaskCardProps {
  item: TodoItem;
  kind: 'task' | 'appointment';
  column: BoardColumn;
  today: Date;
  /** Short date text for an ISO date (locale aware). */
  format: (date: string) => string;
  /** Translated name of the lane the ring moves the card to. */
  nextLabel: string;
  /** Element id of the visually hidden keyboard hint. */
  hintId: string;
  index?: number;
  leaving?: boolean;
  fresh?: boolean;
  onAdvance: () => void;
  onOpen: () => void;
  onKeyMove: (dir: 1 | -1) => void;
  /** Wraps the menu button (desktop Dropdown). Without it the button calls `onMenu`. */
  menuWrap?: (button: ReactElement) => ReactElement;
  onMenu?: () => void;
  /** Title of the linked goal, shown as a chip. */
  goalTitle?: string;
}

const hasAlerts = (t: TodoItem) => !!(t.alertDayBefore || t.alert30MinsBefore || t.alert15MinsBefore);
const MAX_CHIPS = 3;

/** One card of the planner board, shared by tasks and appointments (design spec 18.3). */
export default function TaskCard({
  item, kind, column, today, format, nextLabel, hintId, index = 0, leaving, fresh, onAdvance, onOpen, onKeyMove, menuWrap, onMenu, goalTitle,
}: TaskCardProps) {
  const { t } = useTranslation();
  const blocked = item.status === 'blocked';
  const state = dueState(item, today);
  const rawDate = kind === 'appointment' ? item.appointmentDate : item.dueDate;
  const rawTime = kind === 'appointment' ? item.appointmentTime : item.dueTime;

  const dateText = (): string => {
    if (!rawDate) return '';
    const day = state === 'today' ? t('planner.today') : state === 'tomorrow' ? t('planner.tomorrow') : format(rawDate);
    return rawTime ? `${day}, ${rawTime}` : day;
  };

  const chips: ReactNode[] = [];
  if (blocked) chips.push(<Chip key="blocked" size="sm" tone="bad" icon={<StopOutlined />}>{t('todoPage.groupBlocked')}</Chip>);
  if (rawDate) {
    if (state === 'overdue') {
      chips.push(<Chip key="due" size="sm" tone="bad" icon={<WarningOutlined />}>{`${t('todoPage.overdue')} · ${dateText()}`}</Chip>);
    } else {
      chips.push(
        <Chip key="due" size="sm" tone={state === 'today' ? 'warn' : 'neutral'} icon={kind === 'appointment' ? <CalendarOutlined /> : undefined}>
          {kind === 'appointment' ? dateText() : t('planner.dueOn', { date: dateText() })}
        </Chip>,
      );
    }
  }
  if (kind === 'appointment' && item.appointmentLocation) chips.push(<Chip key="loc" size="sm" icon={<EnvironmentOutlined />}>{item.appointmentLocation}</Chip>);
  if (kind === 'appointment' && hasAlerts(item)) chips.push(<Chip key="bell" size="sm" tone="info" icon={<BellOutlined />}>{t('todoPage.hasAlerts')}</Chip>);
  if (item.priority === 'high') chips.push(<Chip key="prio" size="sm" tone="bad" icon={<WarningOutlined />}>{t('todoPage.priorityHigh')}</Chip>);
  else if (item.priority === 'low') chips.push(<Chip key="prio" size="sm" tone="ok">{t('todoPage.priorityLow')}</Chip>);
  if (goalTitle) chips.push(<Chip key="goal" size="sm" tone="accent" icon={<AimOutlined />}>{goalTitle}</Chip>);
  if (item.category) chips.push(<Chip key="cat" size="sm">{item.category}</Chip>);
  const shown = chips.slice(0, MAX_CHIPS);
  const extra = chips.length - shown.length;

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); onKeyMove(e.key === 'ArrowRight' ? 1 : -1); return; }
    if (!e.altKey && !e.ctrlKey && !e.metaKey && (e.key === ']' || e.key === '[')) { e.preventDefault(); onKeyMove(e.key === ']' ? 1 : -1); }
  };

  const menuButton = (
    <button
      type="button"
      className="pp-kb-menu"
      aria-label={t('planner.moreActions', { name: item.name })}
      aria-haspopup="menu"
      data-testid={`task-menu-${item.id}`}
      onClick={onMenu}
    >
      <EllipsisOutlined aria-hidden="true" />
    </button>
  );

  return (
    <li
      className="pp-kb-card pp-spot"
      data-flip-id={item.id}
      data-testid={`${kind === 'task' ? 'task' : 'appt'}-card-${item.id}`}
      data-column={column}
      data-blocked={blocked ? 'true' : undefined}
      data-priority={item.priority}
      data-leaving={leaving ? 'true' : undefined}
      data-fresh={fresh ? 'true' : undefined}
      style={{ '--i': Math.min(index, 8) } as CSSProperties}
    >
      <div className="pp-kb-card__in">
        <button
          type="button"
          className="pp-kb-ring"
          aria-label={t('planner.moveTo', { name: item.name, column: nextLabel })}
          aria-pressed={column === 'done'}
          data-testid={`task-advance-${item.id}`}
          onClick={onAdvance}
        >
          <span className="pp-kb-ring__dot" aria-hidden="true">{column === 'done' && <CheckOutlined />}</span>
        </button>
        <button type="button" className="pp-kb-open" aria-describedby={hintId} data-testid={`task-open-${item.id}`} onClick={onOpen} onKeyDown={onKey}>
          <span className="pp-kb-title">{item.name}</span>
          {shown.length > 0 && (
            <span className="pp-kb-chips">
              {shown}
              {extra > 0 && <Chip size="sm">{`+${extra}`}</Chip>}
            </span>
          )}
        </button>
        {menuWrap ? menuWrap(menuButton) : menuButton}
      </div>
    </li>
  );
}
