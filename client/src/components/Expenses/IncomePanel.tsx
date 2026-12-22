import { DollarOutlined, PlusOutlined, RightOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { Income } from '../../types';

export interface IncomePanelProps {
  open: boolean;
  income: Income[];
  format: (n: number) => string;
  onEdit: (index: number) => void;
  onAdd: () => void;
}

export const incomeSourceTotal = (i: Income): number => i.salary + (i.benefits || []).reduce((s, b) => s + b.amount, 0);

/** Income sources as thin rows plus an "Add income" row; opens and closes with a height transition. */
export default function IncomePanel({ open, income, format, onEdit, onAdd }: IncomePanelProps) {
  const { t } = useTranslation();
  return (
    <div className="pp-exp-incpanel" id="pp-exp-income" data-open={open ? 'true' : 'false'} data-testid="income-panel" inert={!open}>
      <div className="pp-exp-incpanel__inner">
        {income.length === 0 && <p className="pp-exp-incpanel__empty">{t('expensesPage.incomeEmpty')}</p>}
        <ul role="list" className="pp-exp-incpanel__list">
          {income.map((item, index) => {
            const benefits = (item.benefits || []).reduce((s, b) => s + b.amount, 0);
            return (
              <li key={`income-${index}`}>
                <button type="button" className="pp-exp-incrow" data-testid={`income-row-${index}`} onClick={() => onEdit(index)}>
                  <span className="pp-exp-incrow__tile" aria-hidden="true"><DollarOutlined /></span>
                  <span className="pp-exp-incrow__text">
                    <span className="pp-exp-incrow__name">{item.name || t('expensesPage.incomeTitle')}</span>
                    <small>{t('expensesPage.incomeRowSub', { salary: format(item.salary), benefits: format(benefits) })}</small>
                  </span>
                  <b className="pp-exp-incrow__total">{format(incomeSourceTotal(item))}</b>
                  <RightOutlined className="pp-exp-incrow__chev" aria-hidden="true" />
                </button>
              </li>
            );
          })}
          <li>
            <button type="button" className="pp-exp-incrow pp-exp-incrow--add" data-testid="income-add" onClick={onAdd}>
              <span className="pp-exp-incrow__tile" aria-hidden="true"><PlusOutlined /></span>
              <span className="pp-exp-incrow__text"><span className="pp-exp-incrow__name">{t('expensesPage.addIncome')}</span></span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
}
