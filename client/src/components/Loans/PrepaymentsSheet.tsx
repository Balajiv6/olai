import { Button } from 'antd';
import { CheckCircleOutlined, ClockCircleOutlined, FilePdfOutlined, FlagOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { PrepaymentRow } from '../../utils/loans';
import { prepaymentTotals } from '../../utils/loans';
import { Chip, EmptyState, ResponsiveModal, StatChip } from '../ui';

export interface PrepaymentsSheetProps {
  rows: PrepaymentRow[];
  /** Exact overall figures (from the loan summary), not the per-row estimates. */
  interestSaved: number;
  monthsSaved: number;
  /** Upfront prepayment entered with the loan (not a schedule entry); 0 hides the line. */
  upfront: number;
  format: (n: number) => string;
  /** Date text for a "Mon YYYY" schedule month. */
  formatMonth: (month: string) => string;
  onClose: () => void;
  onDownloadPdf: () => void;
  onOpenSchedule: () => void;
}

/** Read-only list of the prepayments (extra payments to the bank), made and planned (design spec 20.B.4). */
export default function PrepaymentsSheet({ rows, interestSaved, monthsSaved, upfront, format, formatMonth, onClose, onDownloadPdf, onOpenSchedule }: PrepaymentsSheetProps) {
  const { t } = useTranslation();
  const totals = prepaymentTotals(rows);
  const empty = rows.length === 0;
  const duration = (months: number) => t('loans.tenureValue', { years: Math.floor(months / 12), months: months % 12 });
  return (
    <ResponsiveModal
      open
      onClose={onClose}
      size="lg"
      testId="loan-prepay-modal"
      title={t('loansV11.prepayTitle')}
      footer={(
        <div className="ln-past__foot">
          <Button type="text" data-testid="loan-prepay-to-schedule" onClick={onOpenSchedule}>{t('loansV11.prepayToSchedule')}</Button>
          <Button type="primary" icon={<FilePdfOutlined />} disabled={empty} data-testid="loan-prepay-pdf" onClick={onDownloadPdf}>{t('loansV11.downloadPdf')}</Button>
        </div>
      )}
    >
      {empty ? (
        <EmptyState icon={<FlagOutlined />} title={t('loansV11.prepayEmpty')} description={t('loansV11.prepayEmptyDesc')} />
      ) : (
        <div className="ln-pp">
          <p className="ln-hint">{t('loansV11.prepaySub', { count: totals.count, total: format(totals.total) })}</p>
          <div className="ln-stats">
            <StatChip label={t('loansV11.prepayTotal')} value={format(totals.total)} tone="ok" testId="loan-prepay-total" />
            {interestSaved > 0 && <StatChip label={t('loansV11.prepaySaved')} value={format(interestSaved)} testId="loan-prepay-saved" />}
            {monthsSaved > 0 && <StatChip label={t('loansV11.prepayTime')} value={duration(monthsSaved)} testId="loan-prepay-time" />}
          </div>
          {upfront > 0 && <p className="ln-hint" data-testid="loan-prepay-upfront">{t('loansV11.prepayUpfront', { amount: format(upfront) })}</p>}
          <table className="ln-pp__table">
            <caption className="ln-sr">{t('loansV11.prepayTitle')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('loansV11.prepayColDate')}</th>
                <th scope="col" className="is-num">{t('loansV11.prepayColAmount')}</th>
                <th scope="col">{t('loansV11.prepayColStatus')}</th>
                <th scope="col" className="is-num">{t('loansV11.prepayColBefore')}</th>
                <th scope="col" className="is-num">{t('loansV11.prepayColAfter')}</th>
                <th scope="col" className="is-num">{t('loansV11.prepayColInterest')}</th>
                <th scope="col" className="is-num">{t('loansV11.prepayColMonths')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, n) => (
                <tr key={`${r.month}-${n}`} data-testid={`loan-prepay-row-${n}`}>
                  <td data-label={t('loansV11.prepayColDate')}>{formatMonth(r.month)}</td>
                  <td className="is-num is-amount" data-label={t('loansV11.prepayColAmount')}>{format(r.amount)}</td>
                  <td data-label={t('loansV11.prepayColStatus')}>
                    <Chip size="sm" tone={r.status === 'made' ? 'ok' : 'neutral'} icon={r.status === 'made' ? <CheckCircleOutlined /> : <ClockCircleOutlined />}>
                      {t(r.status === 'made' ? 'loansV11.prepayMade' : 'loansV11.prepayPlanned')}
                    </Chip>
                  </td>
                  <td className="is-num" data-label={t('loansV11.prepayColBefore')}>{format(r.balanceBefore)}</td>
                  <td className="is-num" data-label={t('loansV11.prepayColAfter')}>{format(r.balanceAfter)}</td>
                  <td className="is-num" data-label={t('loansV11.prepayColInterest')}>{r.interestSaved > 0 ? `~${format(r.interestSaved)}` : '-'}</td>
                  <td className="is-num" data-label={t('loansV11.prepayColMonths')}>{r.monthsSaved > 0 ? `~${duration(r.monthsSaved)}` : '-'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr data-testid="loan-prepay-foot">
                <th scope="row">{t('loansV11.pastTotal')} ({totals.count})</th>
                <td className="is-num is-amount">{format(totals.total)}</td>
                <td colSpan={5} />
              </tr>
            </tfoot>
          </table>
          <p className="ln-hint">{t('loansV11.prepayNote')}</p>
        </div>
      )}
    </ResponsiveModal>
  );
}
