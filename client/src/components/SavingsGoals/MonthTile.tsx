import type { CSSProperties, KeyboardEventHandler, Ref } from 'react';
import { ArrowUpOutlined, CheckCircleOutlined, ClockCircleOutlined, PlusOutlined, WarningOutlined } from '@ant-design/icons';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useMask } from '../../context/PrivacyContext';
import { compactAmount, type MonthCell, type PlanStatus, type PlanStatusKind } from '../../utils/savingsPlan';
import type { Tone } from '../ui';

/** Short month name from a YYYY-MM key (Intl, locale from settings). */
export function shortMonth(ym: string, locale?: string): string {
  const [y, m] = ym.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { month: 'short' }).format(new Date(y, m - 1, 1));
}
/** Long month + year from a YYYY-MM key. */
export function longMonth(ym: string, locale?: string): string {
  const [y, m] = ym.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1));
}
/** "Oct 2026" style label. */
export function monthYear(ym: string, locale?: string): string {
  const [y, m] = ym.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric' }).format(new Date(y, m - 1, 1));
}

export const STATUS_TONE: Record<PlanStatusKind, Tone> = {
  none: 'neutral', planned: 'neutral', onPlan: 'ok', ahead: 'ok', behind: 'bad', toGo: 'warn', completed: 'ok',
};

/** Long status words (month sheet, hero, chips). Amount is already formatted via `fmt`. */
export function statusWords(t: TFunction, s: PlanStatus, fmt: (n: number) => string): string {
  const amount = fmt(Math.abs(s.diff));
  switch (s.kind) {
    case 'onPlan': return t('savingsV10.stOnPlan');
    case 'ahead': return t('savingsV10.stAhead', { amount });
    case 'behind': return t('savingsV10.stBehind', { amount });
    case 'toGo': return t('savingsV10.stToGo', { amount });
    case 'planned': return t('savingsV10.stPlanned');
    case 'completed': return t('savingsV10.stCompleted');
    default: return t('savingsV10.stNone');
  }
}

export function statusIcon(kind: PlanStatusKind) {
  switch (kind) {
    case 'onPlan': case 'completed': return <CheckCircleOutlined />;
    case 'ahead': return <ArrowUpOutlined />;
    case 'behind': return <WarningOutlined />;
    case 'toGo': case 'planned': return <ClockCircleOutlined />;
    default: return undefined;
  }
}

export interface MonthTileProps {
  cell: MonthCell;
  scope: 'all' | 'goal';
  locale?: string;
  /** Plain amount formatter used for the full aria label. */
  format: (n: number) => string;
  onOpen: (ym: string) => void;
  index: number;
  tabIndex?: number;
  buttonRef?: Ref<HTMLButtonElement>;
  onKeyDown?: KeyboardEventHandler<HTMLButtonElement>;
  testId?: string;
}

/** One month as a small jar: the water is saved / planned, the number is the planned total, words say how it stands. */
export default function MonthTile({ cell, scope, locale, format, onOpen, index, tabIndex, buttonRef, onKeyDown, testId }: MonthTileProps) {
  const { t } = useTranslation();
  const { status } = cell;
  const { mask } = useMask();
  const kind = status.kind;
  const abs = mask(compactAmount(Math.abs(status.diff), locale));
  let caption = '';
  if (kind === 'onPlan') caption = t('savingsV10.stOnPlan');
  else if (kind === 'ahead') caption = t('savingsV10.tileAhead', { amount: abs });
  else if (kind === 'behind') caption = t('savingsV10.tileBehind', { amount: abs });
  else if (kind === 'toGo') caption = t('savingsV10.tileLeft', { amount: abs });
  else if (kind === 'planned') caption = t('savingsV10.stPlanned');
  else if (kind === 'completed') caption = t('savingsV10.stCompleted');
  const month = longMonth(cell.ym, locale);
  const words = statusWords(t, status, format);
  const label = t('savingsV10.tileAria', { month, planned: format(cell.planned), saved: format(cell.actual), status: words });
  const style = { '--fill': cell.fill, '--i': Math.min(index, 12) } as CSSProperties;

  return (
    <li className="sv-tiles__item">
      <button
        type="button"
        ref={buttonRef}
        className="sv-tile"
        style={style}
        data-testid={testId ?? `plan-tile-${cell.ym}`}
        data-status={kind}
        data-rel={cell.relation}
        data-scope={scope}
        aria-label={label}
        title={label}
        aria-current={cell.relation === 'current' ? 'date' : undefined}
        tabIndex={tabIndex}
        onKeyDown={onKeyDown}
        onClick={() => onOpen(cell.ym)}
      >
        <span className="sv-tile__month" aria-hidden="true">
          {shortMonth(cell.ym, locale)}
          {cell.showYear && <small>{cell.ym.slice(0, 4)}</small>}
        </span>
        <span className="sv-tile__water" aria-hidden="true" />
        {cell.overflow && <span className="sv-tile__plus" aria-hidden="true"><PlusOutlined /></span>}
        {cell.relation === 'current' && <span className="sv-tile__now" aria-hidden="true" />}
        <span className="sv-tile__num" aria-hidden="true">{cell.planned > 0 ? mask(compactAmount(cell.planned, locale)) : '-'}</span>
        <span className="sv-tile__cap" aria-hidden="true">
          {statusIcon(kind)}
          <span>{caption}</span>
        </span>
      </button>
    </li>
  );
}
