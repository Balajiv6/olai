import { useMemo, useRef, useState } from 'react';
import { Checkbox, InputNumber, Switch, Table, Tag } from 'antd';
import { FlagFilled } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { useTranslation } from 'react-i18next';
import type { EMIEntry } from '../../types';
import { scheduleRows, type ScheduleRow } from '../../utils/loans';
import { Chip, ResponsiveModal } from '../ui';

/** Click-to-edit amount. Commits once on blur or Enter; unparsable input is ignored unless `nanAsZero`. */
function NumberCell({ value, format, onCommit, nanAsZero, testId, ariaLabel }: { value: number; format: string; onCommit: (v: number) => void; nanAsZero?: boolean; testId: string; ariaLabel?: string }) {
  const [editing, setEditing] = useState(false);
  const done = useRef(false);
  if (!editing) {
    return <button type="button" className="ln-cell-edit" data-testid={testId} aria-label={ariaLabel} onClick={() => { done.current = false; setEditing(true); }}>{format}</button>;
  }
  const finish = (raw: string) => {
    if (done.current) return;
    done.current = true;
    const v = parseFloat(raw);
    if (!Number.isNaN(v)) onCommit(v);
    else if (nanAsZero) onCommit(0);
    setEditing(false);
  };
  return (
    <InputNumber
      autoFocus
      size="small"
      min={0}
      inputMode="decimal"
      style={{ width: 130 }}
      defaultValue={value}
      data-testid={`${testId}-input`}
      onBlur={(e) => finish(e.target.value)}
      onPressEnter={(e) => finish((e.target as HTMLInputElement).value)}
    />
  );
}

export interface EmiScheduleModalProps {
  schedule: EMIEntry[];
  /** True when the schedule is only calculated from the entered values (paid tracking is off). */
  isAutoCalculated: boolean;
  format: (n: number) => string;
  onClose: () => void;
  onEdit: (month: string, field: string, value: number) => void;
  onPaidToggle: (month: string, checked: boolean) => void;
  /** Start with the "Only prepayments" switch on (opened from the prepayments sheet). */
  initialOnlyPrepay?: boolean;
  /** Reference date for made vs planned; defaults to now. */
  now?: Date;
}

const keyOf = (month: string) => month.replace(/\s+/g, '-');
const PAGE_SIZE = 12;

/** The only table in the loans page: the full EMI schedule. A prepayment is its own highlighted row under its month. */
export default function EmiScheduleModal({ schedule, isAutoCalculated, format, onClose, onEdit, onPaidToggle, initialOnlyPrepay = false, now }: EmiScheduleModalProps) {
  const { t } = useTranslation();
  const [onlyPrepay, setOnlyPrepay] = useState(initialOnlyPrepay);
  const fixedNow = useMemo(() => now ?? new Date(), [now]);
  const allRows = useMemo(() => scheduleRows(schedule, fixedNow), [schedule, fixedNow]);
  const prepayCount = allRows.filter((r) => r.kind === 'prepay').length;
  const rows = onlyPrepay && prepayCount > 0 ? allRows.filter((r) => r.kind === 'prepay') : allRows;

  const money = (field: keyof EMIEntry, nanAsZero?: boolean) => (val: number | null, record: EMIEntry) => (
    <NumberCell
      testId={`emi-${keyOf(record.month)}-${field}`}
      value={val || 0}
      format={format(val || 0)}
      nanAsZero={nanAsZero}
      onCommit={(v) => onEdit(record.month, field, v)}
    />
  );
  const editable = (row: ScheduleRow, field: 'principalAmount' | 'emiAmount' | 'interestPaid' | 'principlePaid') => {
    if (row.kind === 'prepay') return '-';
    return money(field)(row.entry[field], row.entry);
  };
  const columns: ColumnsType<ScheduleRow> = [
    {
      title: t('loans.colMonth'), key: 'month', width: 96, fixed: 'left',
      render: (_: unknown, row) => (row.kind === 'prepay'
        ? (
          <Tag className={`ln-prepay-tag${row.status === 'planned' ? ' is-planned' : ''}`} icon={<FlagFilled />} data-testid={`emi-${keyOf(row.entry.month)}-prepay-tag`}>
            {t(row.status === 'planned' ? 'loansV11.schedPlannedTag' : 'loansV11.schedPrepayTag')}
          </Tag>
        )
        : row.entry.month),
    },
    {
      title: t('loans.colPaid'), key: 'paid', width: 64,
      render: (_: unknown, row) => (row.kind === 'prepay' ? null : (
        <Checkbox
          checked={row.entry.paid}
          disabled={isAutoCalculated}
          aria-label={`${t('loans.colPaid')} ${row.entry.month}`}
          data-testid={`emi-paid-${keyOf(row.entry.month)}`}
          onChange={(e) => onPaidToggle(row.entry.month, e.target.checked)}
        />
      )),
    },
    {
      title: t('loans.colOpening'), key: 'principalAmount', width: 92,
      render: (_: unknown, row) => (row.kind === 'prepay' ? format(row.opening) : editable(row, 'principalAmount')),
    },
    { title: t('loans.colEmi'), key: 'emiAmount', width: 92, render: (_: unknown, row) => editable(row, 'emiAmount') },
    { title: t('loans.colInterest'), key: 'interestPaid', width: 92, render: (_: unknown, row) => editable(row, 'interestPaid') },
    { title: t('loans.colPrincipalPaid'), key: 'principlePaid', width: 92, render: (_: unknown, row) => editable(row, 'principlePaid') },
    {
      title: t('loans.colPartClosure'), key: 'partClosure', width: 110,
      render: (_: unknown, row) => {
        const amount = row.entry.partClosure || 0;
        if (row.kind === 'emi' && amount > 0) return null; // the amount lives on the prepayment row below
        return (
          <NumberCell
            testId={`emi-${keyOf(row.entry.month)}-partClosure`}
            value={amount}
            format={amount > 0 ? format(amount) : '-'}
            ariaLabel={amount > 0 ? t('loansV11.schedPrepayAria', { month: row.entry.month, amount: format(amount) }) : undefined}
            nanAsZero
            onCommit={(v) => onEdit(row.entry.month, 'partClosure', v)}
          />
        );
      },
    },
    {
      title: t('loans.colClosing'), key: 'closingBalance', width: 100,
      render: (_: unknown, row) => {
        const hasPrepay = (row.entry.partClosure || 0) > 0;
        if (hasPrepay) return format(row.closing);
        return money('closingBalance')(row.entry.closingBalance, row.entry);
      },
    },
  ];

  return (
    <ResponsiveModal open onClose={onClose} size="lg" testId="loan-schedule-modal" title={t('loans.scheduleTitle')}>
      {isAutoCalculated && <p className="ln-hint" style={{ marginBottom: 12 }}>{t('loans.autoCalc')}</p>}
      {prepayCount > 0 && (
        <div className="ln-sched-bar" data-testid="sched-toolbar">
          <Chip size="sm" icon={<FlagFilled />}>{t('loansV11.schedCount', { count: prepayCount })}</Chip>
          <label className="ln-sched-bar__switch">
            <span>{t('loansV11.schedOnly')}</span>
            <Switch checked={onlyPrepay} onChange={setOnlyPrepay} data-testid="sched-prepay-only" />
          </label>
        </div>
      )}
      <Table<ScheduleRow>
        size="small"
        rowKey="key"
        columns={columns}
        dataSource={rows}
        pagination={{ pageSize: PAGE_SIZE, showSizeChanger: false }}
        scroll={{ x: 760, y: '50vh' }}
        rowClassName={(row) => (row.kind === 'prepay' ? `ln-prepay-row${row.status === 'planned' ? ' is-planned' : ''}` : row.entry.paid ? 'ln-paid-row' : '')}
      />
    </ResponsiveModal>
  );
}
