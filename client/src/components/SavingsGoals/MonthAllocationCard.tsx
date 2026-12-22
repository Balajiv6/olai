import { WarningOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { splitShares, type MonthAllocation } from '../../utils/allocation';
import { Chip } from '../ui';
import { monthLabel } from '../Goals/goalText';

export interface MonthAllocationCardProps {
  allocation: MonthAllocation;
  locale: string;
  /** Formats an amount in the base currency. */
  format: (n: number) => string;
  onAllocate: () => void;
}

/** "I can save" for the month with a split bar by goal and what is left unallocated (frames 14-A, 14-A2). */
export default function MonthAllocationCard({ allocation: a, locale, format, onAllocate }: MonthAllocationCardProps) {
  const { t } = useTranslation();
  const shares = splitShares(a);
  const used = a.lines.filter((l) => l.base > 0);
  return (
    <section className="sv-alloc" data-testid="month-allocation">
      <div className="sv-alloc__top">
        <span className="sv-alloc__eyebrow">{t('goals.canSaveIn', { month: monthLabel(a.ym, locale) })}</span>
        {a.over > 0 && <Chip size="sm" tone="warn" icon={<WarningOutlined />}>{t('goals.overBy', { amount: format(a.over) })}</Chip>}
      </div>
      <div className="sv-alloc__value" data-testid="can-save-value">{format(a.canSave)}</div>
      <span className="sv-alloc__bar" role="img" aria-label={t('goals.splitAria', { allocated: format(a.allocated), total: format(a.canSave) })}>
        {a.lines.map((l, i) => {
          const share = shares.find((s) => s.goalId === l.goalId)?.share ?? 0;
          return share > 0 ? <span key={l.goalId} className={`sv-alloc__seg sv-alloc__seg--${i % 6}`} style={{ width: `${share * 100}%` }} title={`${l.title}: ${format(l.base)}`} /> : null;
        })}
      </span>
      <ul className="sv-alloc__legend">
        {used.map((l) => {
          const i = a.lines.indexOf(l);
          return <li key={l.goalId}><span className={`sv-alloc__dot sv-alloc__seg--${i % 6}`} aria-hidden="true" />{l.title} <b>{format(l.base)}</b></li>;
        })}
        <li data-testid="unallocated"><span className="sv-alloc__dot sv-alloc__dot--free" aria-hidden="true" />{t('goals.unallocated')} <b>{format(a.unallocated)}</b></li>
      </ul>
      <Button type="primary" block data-testid="allocate-open" onClick={onAllocate}>{t('goals.allocate')}</Button>
    </section>
  );
}
