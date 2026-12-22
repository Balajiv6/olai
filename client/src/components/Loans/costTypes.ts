import type { CostCategory } from '../../types';

/**
 * Built-in cost types (status values and their display names). The colours are persisted data, not styling.
 */
export const DEFAULT_COST_TYPES: CostCategory[] = [
  { id: 'default-loan-construction', name: 'Loan for Construction', statusValue: 'Amount Paid from Loan Amount for Construction', chartCategory: 'Construction', color: '#1890ff', isDefault: true, costBucket: 'construction' },
  { id: 'default-extra-construction', name: 'Extra for Construction', statusValue: 'Extra Amount paid for construction', chartCategory: 'Construction', color: '#69c0ff', isDefault: true, costBucket: 'construction' },
  { id: 'default-loan-plot', name: 'Loan for Plot', statusValue: 'Amount Paid from Loan Amount for Plot', chartCategory: 'For Plot', color: '#722ed1', isDefault: true, costBucket: 'plot' },
  { id: 'default-extra-plot', name: 'Extra for Plot', statusValue: 'Extra amount paid for plot', chartCategory: 'For Plot', color: '#b37feb', isDefault: true, costBucket: 'plot' },
  { id: 'default-yet-to-be-paid', name: 'Yet to be paid', statusValue: 'Yet to be paid', chartCategory: 'Yet to be paid', color: '#fa8c16', isDefault: true, costBucket: 'construction' },
  { id: 'default-paid', name: 'Paid', statusValue: 'Paid', chartCategory: 'Paid', color: '#52c41a', isDefault: true, costBucket: 'other' },
  { id: 'default-interior-cost', name: 'Interior cost', statusValue: 'Interior cost', chartCategory: 'Interior cost', color: '#13c2c2', isDefault: true, costBucket: 'interior' },
  { id: 'default-other', name: 'Other', statusValue: 'Other', chartCategory: 'Yet to be paid', color: '#ffc069', isDefault: true, costBucket: 'other' },
];

/** Status values written by earlier builds (which named a person) mapped to the current generic ones. */
const LEGACY_STATUS_VALUES: Record<string, string> = {
  'Amount Paid from Loan Amount for Kumaran': 'Amount Paid from Loan Amount for Construction',
  'Extra Amount paid for construction for Kumaran': 'Extra Amount paid for construction',
};

export function normalizeCostStatus(status: string): string {
  return LEGACY_STATUS_VALUES[status] ?? status;
}
