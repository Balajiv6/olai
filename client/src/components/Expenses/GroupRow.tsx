import type { CSSProperties, ReactElement, ReactNode } from 'react';
import { CheckCircleOutlined, ClockCircleOutlined, DownOutlined, WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { groupDisplayName, type GroupRow as GroupData } from '../../utils/expenseGroups';
import { Chip, SlimBar } from '../ui';
import { groupIcon, groupTone } from './groupVisuals';

export interface GroupRowProps {
  data: GroupData;
  open: boolean;
  onToggle: () => void;
  monthIsFuture: boolean;
  format: (n: number) => string;
  index: number;
  children: ReactNode;
  /** "Paid as planned" tick for the whole group; rendered beside the header button. */
  tick?: ReactNode;
}

/** Collapsible group header ROW (not a card) plus its body of thin rows. */
export default function GroupRow({ data, open, onToggle, monthIsFuture, format, index, children, tick }: GroupRowProps) {
  const { t } = useTranslation();
  const { group, status } = data;
  const name = groupDisplayName(group, t);
  const bodyId = `pp-grp-${group.id}`;

  let tag: { tone: 'bad' | 'ok' | 'neutral'; icon: ReactElement; full: string; short: string };
  if (status.attention > 0) {
    tag = {
      tone: 'bad', icon: <WarningOutlined />,
      full: t('expensesPage.groupAttention', { attention: status.attention, total: status.total }),
      short: `${status.attention} / ${status.total}`,
    };
  } else if (status.notEntered > 0) {
    const text = monthIsFuture ? t('expensesPage.statusPlanned') : t('expensesPage.groupNotEntered', { count: status.notEntered });
    tag = { tone: 'neutral', icon: <ClockCircleOutlined />, full: text, short: monthIsFuture ? text : String(status.notEntered) };
  } else {
    const text = t('expensesPage.onTrack');
    tag = { tone: 'ok', icon: <CheckCircleOutlined />, full: text, short: text };
  }

  const actualText = data.hasActuals ? format(data.actual) : '–';
  const diffText = data.diff === null ? '' : data.diff > 0 ? t('expensesPage.overBy', { amount: format(data.diff) }) : t('expensesPage.underBy', { amount: format(-data.diff) });
  const barLabel = `${name}: ${data.hasActuals ? format(data.actual) : t('expensesPage.notEntered')} / ${format(data.planned)}`;
  const aria = t('expensesPage.groupAria', {
    name, actual: actualText, planned: format(data.planned), status: tag.full,
    state: open ? t('expensesPage.groupExpanded') : t('expensesPage.groupCollapsed'),
  });
  const tone = status.state === 'overdue' || status.state === 'over' ? 'bad' : status.state === 'notEntered' ? 'neutral' : 'ok';

  return (
    <li
      className={`pp-exp-group pp-tone-${tone}`}
      data-testid={`group-${group.id}`}
      data-status={status.state}
      data-flip-id={group.id}
      style={{ '--i': Math.min(index, 8) } as CSSProperties}
    >
      <button
        type="button"
        className="pp-exp-ghead"
        data-testid={`group-toggle-${group.id}`}
        aria-expanded={open}
        aria-controls={bodyId}
        aria-label={aria}
        title={diffText ? `${aria} ${diffText}` : aria}
        onClick={onToggle}
      >
        <DownOutlined className="pp-exp-ghead__chev" aria-hidden="true" />
        <span className={`pp-exp-ghead__tile pp-tone-${groupTone(group.color)}`} aria-hidden="true">{groupIcon(group.icon)}</span>
        <span className="pp-exp-ghead__name">{name}</span>
        <span className="pp-exp-ghead__bar"><SlimBar planned={data.planned} actual={data.hasActuals ? data.actual : null} label={barLabel} height={6} /></span>
        <span className="pp-exp-ghead__amt">
          <b className="pp-exp-ghead__actual">{actualText}</b>
          <span className="pp-exp-ghead__plan">{format(data.planned)}</span>
        </span>
        <span className="pp-exp-ghead__tag" data-testid={`group-status-${group.id}`} title={tag.full}>
          <Chip size="sm" tone={tag.tone} icon={tag.icon}>
            <span className="pp-exp-tag-full">{tag.full}</span>
            <span className="pp-exp-tag-short" aria-hidden="true">{tag.short}</span>
          </Chip>
        </span>
      </button>
      {tick}
      <div id={bodyId} className="pp-exp-gbody" data-open={open ? 'true' : 'false'} inert={!open}>
        <div className="pp-exp-gbody__inner">{children}</div>
      </div>
    </li>
  );
}
