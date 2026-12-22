import { useState } from 'react';
import { Button } from 'antd';
import { FilePdfOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { ConstructionTransaction } from '../../types';
import { formatDate } from '../../utils/currency';
import { groupPastTransactions, isYetToPayStatus, YET_TO_PAY_DATE } from '../../utils/loans';
import { Chip, EmptyState, ResponsiveModal, SegmentedTabs } from '../ui';

export interface PastTransactionsSheetProps {
  transactions: ConstructionTransaction[];
  statusLabel: (status: string) => string;
  format: (n: number) => string;
  onClose: () => void;
  onDownloadPdf: () => void;
  /** Swaps to the prepayments sheet (payments to the bank are not listed here). */
  onViewPrepayments?: () => void;
}

const hasDate = (d: string) => Boolean(d) && d !== YET_TO_PAY_DATE && !/^yet to /i.test(d.trim());

/** Read-only record of the construction transactions, grouped by year or type, with a PDF export. */
export default function PastTransactionsSheet({ transactions, statusLabel, format, onClose, onDownloadPdf, onViewPrepayments }: PastTransactionsSheetProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'year' | 'type'>('year');
  const groups = groupPastTransactions(transactions, mode);
  const total = transactions.reduce((s, tx) => s + (Number(tx.amount) || 0), 0);
  const empty = transactions.length === 0;
  return (
    <ResponsiveModal
      open
      onClose={onClose}
      size="lg"
      testId="loan-past-modal"
      title={t('loansV11.pastTitle')}
      footer={(
        <div className="ln-past__foot ln-past__foot--stack">
          <p className="ln-past__note" data-testid="loan-past-note">
            {t('loansV11.pastNote')}{' '}
            {onViewPrepayments && <Button type="link" size="small" data-testid="loan-past-to-prepay" onClick={onViewPrepayments}>{t('loansV11.viewPrepay')}</Button>}
          </p>
          <span className="ln-past__grand">{t('loansV11.pastTotal')} <b>{format(total)}</b></span>
          <Button type="primary" icon={<FilePdfOutlined />} disabled={empty} data-testid="loan-past-pdf" onClick={onDownloadPdf}>{t('loansV11.downloadPdf')}</Button>
        </div>
      )}
    >
      {empty ? (
        <EmptyState icon={<FilePdfOutlined />} title={t('loansV11.pastEmpty')} />
      ) : (
        <div className="ln-past">
          <p className="ln-hint">{t('loansV11.pastSub', { count: transactions.length, total: format(total) })}</p>
          <SegmentedTabs
            value={mode}
            onChange={(v) => setMode(v as 'year' | 'type')}
            options={[
              { value: 'year', label: t('loansV11.byYear'), testId: 'loan-past-tab-year' },
              { value: 'type', label: t('loansV11.byType'), testId: 'loan-past-tab-type' },
            ]}
          />
          {groups.map((g) => (
            <section key={g.key || 'none'} className="ln-past__group" data-testid={`loan-past-group-${g.key || 'none'}`}>
              <header className="ln-past__head">
                <span>{g.key === '' ? t('loansV11.noDate') : g.label}</span>
                <span className="ln-past__meta">{g.count} · <b>{format(g.total)}</b></span>
              </header>
              <ul className="ln-past__list">
                {g.items.map(({ tx, index }) => (
                  <li key={index} className="ln-past__row" data-testid={`loan-past-row-${index}`}>
                    <span className="ln-past__date">{hasDate(tx.date) ? formatDate(tx.date) : t('loansV11.noDate')}</span>
                    <span className="ln-past__type">{tx.type}</span>
                    <Chip size="sm" tone={isYetToPayStatus(tx.status) ? 'warn' : 'neutral'}>{statusLabel(tx.status)}</Chip>
                    <span className="ln-past__amt">{format(tx.amount)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </ResponsiveModal>
  );
}
