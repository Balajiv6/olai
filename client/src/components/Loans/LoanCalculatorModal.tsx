import type { Dispatch, SetStateAction } from 'react';
import { Button, DatePicker, InputNumber, Select } from 'antd';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { ResponsiveModal } from '../ui';
import Field from './Field';

export interface EmiParams {
  loanPrincipal: number;
  annualInterestRate: number;
  loanTenureMonths: number;
  loanStartDate: string;
  prepaymentAmount: number;
  loanRegion: string;
  /** Optional YYYY-MM override that shows the loan as fully paid from that month. */
  closedOn?: string;
}
export interface EmiParamErrors { principal: string; interestRate: string; tenure: string; startDate: string }

export interface LoanCalculatorModalProps {
  onClose: () => void;
  loanType: string;
  onLoanTypeChange: (type: string) => void;
  regions: { name: string }[];
  params: EmiParams;
  setParams: Dispatch<SetStateAction<EmiParams>>;
  errors: EmiParamErrors;
  clearError: (key: keyof EmiParamErrors) => void;
  /** Currency code shown in the principal label. */
  currency: string;
  onGenerate: () => void;
}

const thousands = (v: unknown) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** EMI calculator pop-up: same inputs and rules as before, opened from the header or the loan details card. */
export default function LoanCalculatorModal({ onClose, loanType, onLoanTypeChange, regions, params, setParams, errors, clearError, currency, onGenerate }: LoanCalculatorModalProps) {
  const { t } = useTranslation();
  const typeOptions = [
    { value: 'Home Loan', label: t('loans.typeHome') },
    { value: 'Personal Loan', label: t('loans.typePersonal') },
    { value: 'Car Loan', label: t('loans.typeCar') },
    { value: 'Education Loan', label: t('loans.typeEducation') },
    { value: 'Business Loan', label: t('loans.typeBusiness') },
    { value: 'Other', label: t('loans.typeOther') },
  ];
  return (
    <ResponsiveModal
      open
      onClose={onClose}
      size="lg"
      testId="loan-calc-modal"
      title={t('loans.calculator')}
      footer={(
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="primary" data-testid="loan-generate" onClick={onGenerate}>{t('loans.generate')}</Button>
        </>
      )}
    >
      <div className="ln-form-grid">
        <Field id="ln-type" label={t('loans.loanType')}>
          <Select id="ln-type" value={loanType} options={typeOptions} onChange={onLoanTypeChange} />
        </Field>
        <Field id="ln-region" label={t('loans.region')}>
          <Select id="ln-region" value={params.loanRegion || undefined} placeholder={t('loans.selectRegion')} options={regions.map((r) => ({ value: r.name, label: r.name }))} onChange={(v) => setParams((p) => ({ ...p, loanRegion: v }))} />
        </Field>
        <Field id="ln-principal" label={t('loans.principalAmount', { currency })} error={errors.principal}>
          <InputNumber
            id="ln-principal"
            style={{ width: '100%' }}
            inputMode="decimal"
            min={0}
            value={params.loanPrincipal}
            formatter={thousands}
            parser={(v) => (parseFloat(v?.replace(/,/g, '') || '0') || 0) as unknown as number}
            status={errors.principal ? 'error' : undefined}
            onChange={(v) => { setParams((p) => ({ ...p, loanPrincipal: v || 0 })); clearError('principal'); }}
          />
        </Field>
        <Field id="ln-rate" label={t('loans.annualRate')} error={errors.interestRate}>
          <InputNumber
            id="ln-rate"
            style={{ width: '100%' }}
            inputMode="decimal"
            min={0}
            max={50}
            step={0.1}
            precision={2}
            suffix="%"
            value={params.annualInterestRate * 100}
            status={errors.interestRate ? 'error' : undefined}
            onChange={(v) => { setParams((p) => ({ ...p, annualInterestRate: (v || 0) / 100 })); clearError('interestRate'); }}
          />
        </Field>
        <Field id="ln-tenure" label={t('loans.tenureMonths')} error={errors.tenure}>
          <InputNumber
            id="ln-tenure"
            style={{ width: '100%' }}
            inputMode="numeric"
            min={1}
            max={600}
            precision={0}
            value={params.loanTenureMonths}
            status={errors.tenure ? 'error' : undefined}
            onChange={(v) => { setParams((p) => ({ ...p, loanTenureMonths: v || 0 })); clearError('tenure'); }}
          />
        </Field>
        <Field id="ln-start" label={t('loans.startDate')} error={errors.startDate}>
          <DatePicker
            id="ln-start"
            style={{ width: '100%' }}
            picker="month"
            value={params.loanStartDate ? dayjs(params.loanStartDate) : null}
            status={errors.startDate ? 'error' : undefined}
            onChange={(d) => { setParams((p) => ({ ...p, loanStartDate: d ? d.toISOString() : '' })); clearError('startDate'); }}
          />
        </Field>
        <Field id="ln-closed-on" label={t('loansV11.closedOnLabel')} wide>
          <DatePicker
            id="ln-closed-on"
            style={{ width: '100%' }}
            picker="month"
            allowClear
            format="YYYY-MM"
            value={params.closedOn ? dayjs(`${params.closedOn}-01`) : null}
            onChange={(d) => setParams((p) => ({ ...p, closedOn: d ? d.format('YYYY-MM') : '' }))}
          />
          <span className="ln-hint">{t('loansV11.closedOnHint')}</span>
        </Field>
      </div>
    </ResponsiveModal>
  );
}
