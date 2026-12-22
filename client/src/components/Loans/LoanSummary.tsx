import type { ReactNode } from 'react';
import { Button } from 'antd';
import { BankOutlined, HomeOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { LoanSummaryData } from '../../utils/loans';
import { formatNumber } from '../../utils/format';
import SplitRing from './SplitRing';

export interface LoanSummaryProps {
  summary: LoanSummaryData;
  closed: boolean;
  /** Month the loan closed (closed) or ends (active), already formatted. */
  endLabel: string;
  /** Still owed to the bank (a closed loan passes 0). */
  outstanding: number;
  /** Formats a loan amount (loan currency). */
  format: (n: number) => string;
  /** Formats property-cost amounts (transactions currency). */
  formatCost: (n: number) => string;
  onEdit: () => void;
  onViewPrepayments: () => void;
}

type Row = { key: string; label: string; value: ReactNode; note?: string };

const years = (months: number) => ({ years: Math.floor(months / 12), months: months % 12 });

function Group({ id, testId, icon, title, rows }: { id: string; testId: string; icon: ReactNode; title: string; rows: Row[] }) {
  return (
    <section className="ln-group" role="group" aria-labelledby={id} data-testid={testId}>
      <h3 id={id} className="ln-group__head"><span className="ln-group__tile" aria-hidden="true">{icon}</span>{title}</h3>
      <dl className="ln-facts-list">
        {rows.map((r) => (
          <div key={r.key} className="ln-facts-list__row" data-testid={`loan-fact-${r.key}`}>
            <dt>{r.label}</dt>
            <dd>{r.value}{r.note && <small>{r.note}</small>}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** One card, two groups: the Loan (what you owe the bank) and the Property (what it cost and how it was financed). */
export default function LoanSummary({ summary, closed, endLabel, outstanding, format, formatCost, onEdit, onViewPrepayments }: LoanSummaryProps) {
  const { t } = useTranslation();
  const s = summary;
  const hasCost = s.propertyCost > 0;
  const tenure = t('loans.tenureValue', years(s.tenureMonths));
  const tenureValue = s.actualMonths > 0 && s.actualMonths !== s.tenureMonths
    ? t('loansV11.factTenureEnded', { tenure, actual: t('loans.tenureValue', years(s.actualMonths)) })
    : tenure;
  const loanPct = Math.round(s.loanShare * 100);
  const loanRows: Row[] = [
    { key: 'amount', label: t('loansV11.factLoanAmount'), value: format(s.loanAmount) },
    { key: 'rate', label: t('loansV11.factRate'), value: `${formatNumber(s.rate * 100, undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` },
    { key: 'tenure', label: t('loansV11.factTenure'), value: tenureValue },
    { key: 'emi', label: t('loansV11.factEmi'), value: format(s.emi) },
    { key: 'start', label: t('loansV11.factStarted'), value: s.startMonth || '-' },
    { key: 'end', label: closed ? t('loansV11.factClosedOn') : t('loansV11.factEndsOn'), value: endLabel || '-' },
    { key: 'interest', label: t('loansV11.factInterest'), value: format(s.interestTotal) },
    ...(s.prepayTotal > 0 ? [{
      key: 'prepay',
      label: t('loansV11.factPrepay'),
      value: (
        <>
          {format(s.prepayTotal)}{' '}
          <Button type="link" size="small" data-testid="loan-prepay-link-summary" onClick={onViewPrepayments}>{t('loansV11.viewLink')}</Button>
        </>
      ),
      note: s.prepayEntries.map((p) => `${p.month}: ${format(p.amount)}`).join(', '),
    }] : []),
    { key: 'outstanding', label: t('loansV11.factOutstanding'), value: format(Math.max(0, outstanding)) },
  ];
  const propertyRows: Row[] = [
    { key: 'cost', label: t('loansV11.factPropertyCost'), value: formatCost(s.propertyCost) },
    { key: 'own', label: t('loansV11.factOwnMoney'), value: formatCost(s.ownMoney) },
    { key: 'share', label: t('loansV11.factShare'), value: t('loansV11.factShareValue', { loan: loanPct, own: 100 - loanPct }) },
    ...(s.extraCosts > 0 ? [{ key: 'extra', label: t('loansV11.factExtra'), value: formatCost(s.extraCosts) }] : []),
  ];
  return (
    <section className="ln-glass ln-summary pp-spot" data-testid="loan-summary" aria-labelledby="ln-summary-h">
      <h2 id="ln-summary-h" className="ln-card__title">{t('loansV11.propertyLoanTitle')}</h2>
      <Group id="ln-group-loan-h" testId="loan-group-loan" icon={<BankOutlined />} title={t('loansV11.groupLoan')} rows={loanRows} />
      {hasCost && (
        <section className="ln-group" role="group" aria-labelledby="ln-group-property-h" data-testid="loan-group-property">
          <h3 id="ln-group-property-h" className="ln-group__head"><span className="ln-group__tile" aria-hidden="true"><HomeOutlined /></span>{t('loansV11.groupProperty')}</h3>
          <SplitRing
            loanShare={s.loanShare}
            loanLabel={t('loansV11.loanShare')}
            ownLabel={t('loansV11.ownHatched')}
            loanAmount={formatCost(Math.min(s.loanAmount, s.propertyCost))}
            ownAmount={formatCost(s.ownMoney)}
          />
          <dl className="ln-facts-list">
            {propertyRows.map((r) => (
              <div key={r.key} className="ln-facts-list__row" data-testid={`loan-fact-${r.key}`}>
                <dt>{r.label}</dt>
                <dd>{r.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {!closed && <Button type="text" className="ln-summary__edit" data-testid="loan-details-edit" onClick={onEdit}>{t('loansV11.editLoan')}</Button>}
    </section>
  );
}
