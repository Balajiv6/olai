import { Button, InputNumber, Select } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { Expense, FundingShare } from '../../types';
import { fundingError, sharesForMode } from '../../utils/expenseFunding';
import { SegmentedTabs } from '../ui';

export interface FundingEditorProps {
  /** Current mode: salary pays all, a benefit pays all, or a split. */
  mode: Expense['source'];
  shares: FundingShare[];
  benefitTypes: string[];
  onChange: (mode: Expense['source'], shares: FundingShare[]) => void;
  /** Show the Salary / Benefits / Split switch (the expense form has its own). */
  showModes?: boolean;
  idPrefix: string;
}

/** Detail of "paid from": which benefit, and for a split each benefit's percent or amount (salary pays the rest). */
export default function FundingEditor({ mode, shares, benefitTypes, onChange, showModes = false, idPrefix }: FundingEditorProps) {
  const { t } = useTranslation();
  const benefitShares = shares.filter((s) => s.benefit);
  const usesAmount = benefitShares.some((s) => typeof s.percent !== 'number');
  const error = fundingError(shares);
  const options = benefitTypes.map((b) => ({ value: b, label: b }));
  const noBenefits = benefitTypes.length === 0;

  const setShare = (i: number, change: Partial<FundingShare>) => onChange(mode, benefitShares.map((s, idx) => (idx === i ? { ...s, ...change } : s)));
  const setUnit = (unit: 'percent' | 'amount') => onChange(mode, benefitShares.map((s) => {
    const { benefit } = s;
    return unit === 'percent' ? { benefit, percent: 50 } : { benefit, amount: 0 };
  }));

  return (
    <div className="pp-fund" data-testid={`${idPrefix}-funding`}>
      {showModes && (
        <SegmentedTabs
          size="sm"
          ariaLabel={t('expensesPage.fundingTitle')}
          value={mode}
          options={[
            { value: 'salary', label: t('expensesPage.salary'), testId: `${idPrefix}-funding-salary` },
            { value: 'foodCard', label: t('expensesPage.benefits'), testId: `${idPrefix}-funding-benefit` },
            { value: 'both', label: t('expensesPage.fundingSplit'), testId: `${idPrefix}-funding-split` },
          ]}
          onChange={(m) => onChange(m as Expense['source'], sharesForMode(m as Expense['source'], shares, benefitTypes))}
        />
      )}
      {mode !== 'salary' && noBenefits && <span className="pp-exp__hint">{t('expensesPage.fundingNoBenefits')}</span>}
      {mode === 'foodCard' && !noBenefits && (
        <Select
          className="pp-fund__select"
          aria-label={t('expensesPage.fundingBenefit')}
          data-testid={`${idPrefix}-funding-benefit-select`}
          value={benefitShares[0]?.benefit ?? benefitTypes[0]}
          options={options}
          onChange={(v) => onChange(mode, [{ benefit: v, percent: 100 }])}
        />
      )}
      {mode === 'both' && !noBenefits && (
        <>
          <SegmentedTabs
            size="sm"
            ariaLabel={t('expensesPage.fundingUnit')}
            value={usesAmount ? 'amount' : 'percent'}
            options={[
              { value: 'percent', label: '%', testId: `${idPrefix}-funding-unit-percent` },
              { value: 'amount', label: t('common.amount'), testId: `${idPrefix}-funding-unit-amount` },
            ]}
            onChange={(u) => setUnit(u as 'percent' | 'amount')}
          />
          {benefitShares.map((s, i) => (
            <div className="pp-fund__row" key={i}>
              <Select
                className="pp-fund__select"
                aria-label={t('expensesPage.fundingBenefit')}
                value={s.benefit}
                options={options}
                onChange={(v) => setShare(i, { benefit: v })}
              />
              <InputNumber
                className="pp-fund__num"
                aria-label={usesAmount ? t('common.amount') : t('expensesPage.fundingPercent')}
                data-testid={`${idPrefix}-funding-value-${i}`}
                min={0}
                max={usesAmount ? undefined : 100}
                precision={usesAmount ? 2 : 0}
                suffix={usesAmount ? undefined : '%'}
                value={usesAmount ? s.amount ?? 0 : s.percent ?? 0}
                onChange={(v) => setShare(i, usesAmount ? { amount: v ?? 0 } : { percent: v ?? 0 })}
              />
              <Button type="text" danger icon={<DeleteOutlined />} aria-label={t('common.delete')}
                onClick={() => onChange(benefitShares.length > 1 ? 'both' : 'salary', benefitShares.filter((_, idx) => idx !== i))} />
            </div>
          ))}
          {benefitShares.length < benefitTypes.length && (
            <Button type="dashed" icon={<PlusOutlined />} data-testid={`${idPrefix}-funding-add`}
              onClick={() => {
                const free = benefitTypes.find((b) => !benefitShares.some((s) => s.benefit?.toLowerCase() === b.toLowerCase())) ?? benefitTypes[0];
                onChange('both', [...benefitShares, usesAmount ? { benefit: free, amount: 0 } : { benefit: free, percent: 0 }]);
              }}>
              {t('expensesPage.fundingAdd')}
            </Button>
          )}
          <span className="pp-exp__hint">{t('expensesPage.fundingSalaryRest')}</span>
          {error && <span className="pp-exp__error" role="alert">{t('expensesPage.fundingPercentOver')}</span>}
        </>
      )}
    </div>
  );
}
