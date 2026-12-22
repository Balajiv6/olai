import { useMemo, useRef, useState } from 'react';
import { DatePicker } from 'antd';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { monthIndexOf, shiftMonth } from '../../utils/expensesView';

export interface MonthPillProps {
  /** First day of the selected month. */
  selected: Date;
  today: Date;
  locale: string;
  /** Months after today's month that can be selected. */
  maxAhead?: number;
  /** Compact (sticky mobile header): label and arrows only. */
  compact?: boolean;
  onChange: (next: Date) => void;
}

/** Month navigator: previous, label (opens the month picker), next and "This month". */
export default function MonthPill({ selected, today, locale, maxAhead = 12, compact = false, onChange }: MonthPillProps) {
  const { t } = useTranslation();
  const pillRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const label = useMemo(() => new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(selected), [locale, selected]);
  const lastIdx = monthIndexOf(today) + maxAhead;
  const isCurrent = monthIndexOf(selected) === monthIndexOf(today);

  return (
    <div className="pp-exp-monthpill" ref={pillRef} role="group" aria-label={t('expensesPage.month')} data-testid="expenses-month">
      <button type="button" className="pp-exp-monthpill__nav" data-testid="month-prev" aria-label={t('expensesPage.prevMonth')}
        onClick={() => onChange(shiftMonth(selected, -1))}>
        <LeftOutlined />
      </button>
      <button type="button" className="pp-exp-monthpill__label" data-testid="month-label" aria-haspopup="dialog" aria-expanded={open}
        onClick={() => setOpen((o) => !o)}>
        {label}
      </button>
      <button type="button" className="pp-exp-monthpill__nav" data-testid="month-next" aria-label={t('expensesPage.nextMonth')}
        disabled={monthIndexOf(selected) >= lastIdx} onClick={() => onChange(shiftMonth(selected, 1))}>
        <RightOutlined />
      </button>
      {!isCurrent && !compact && (
        <button type="button" className="pp-exp-monthpill__today" data-testid="month-today" onClick={() => onChange(shiftMonth(today, 0))}>
          {t('expensesPage.thisMonth')}
        </button>
      )}
      <DatePicker
        picker="month"
        allowClear={false}
        open={open}
        onOpenChange={setOpen}
        value={dayjs(selected)}
        aria-label={t('expensesPage.month')}
        getPopupContainer={() => pillRef.current ?? document.body}
        disabledDate={(d) => d.isAfter(dayjs(shiftMonth(today, maxAhead)).endOf('month'))}
        onChange={(d) => { if (d) { onChange(new Date(d.year(), d.month(), 1)); setOpen(false); } }}
      />
    </div>
  );
}
