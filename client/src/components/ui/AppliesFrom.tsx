import { DatePicker } from 'antd';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import SegmentedTabs from './SegmentedTabs';
import { appliesFromMonth, type AppliesFrom as Choice } from '../../utils/planHistory';

export interface AppliesFromValue { choice: Choice; picked?: string }
export const DEFAULT_APPLIES_FROM: AppliesFromValue = { choice: 'this' };

export interface AppliesFromProps {
  /** Plan month (`YYYY-MM`) the user is looking at: "This month" is this one, "Next month" the one after. */
  viewedIso: string;
  value: AppliesFromValue;
  onChange: (v: AppliesFromValue) => void;
  locale?: string;
  idPrefix?: string;
}

/** "Applies from" choice for an edited planned value: This month, Next month or a picked month. A change never touches earlier months. */
export default function AppliesFrom({ viewedIso, value, onChange, locale, idPrefix = 'applies' }: AppliesFromProps) {
  const { t } = useTranslation();
  const from = appliesFromMonth(value.choice, viewedIso, value.picked);
  const label = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(dayjs(`${from}-01`).toDate());
  return (
    <div className="pp-exp__field" data-testid={`${idPrefix}-field`}>
      <span className="pp-exp__label">{t('planHistory.appliesFrom')}</span>
      <SegmentedTabs
        size="sm"
        ariaLabel={t('planHistory.appliesFrom')}
        value={value.choice}
        options={[
          { value: 'this', label: t('planHistory.thisMonth'), testId: `${idPrefix}-this` },
          { value: 'next', label: t('planHistory.nextMonth'), testId: `${idPrefix}-next` },
          { value: 'pick', label: t('planHistory.pickMonth'), testId: `${idPrefix}-pick` },
        ]}
        onChange={(v) => onChange({ choice: v as Choice, picked: v === 'pick' ? (value.picked ?? viewedIso) : value.picked })}
      />
      {value.choice === 'pick' && (
        <DatePicker
          picker="month"
          allowClear={false}
          value={dayjs(`${from}-01`)}
          data-testid={`${idPrefix}-month`}
          aria-label={t('planHistory.pickMonth')}
          onChange={(d) => { if (d) onChange({ choice: 'pick', picked: d.format('YYYY-MM') }); }}
        />
      )}
      <span className="pp-exp__hint" data-testid={`${idPrefix}-hint`}>{t('planHistory.hint', { month: label })}</span>
    </div>
  );
}
