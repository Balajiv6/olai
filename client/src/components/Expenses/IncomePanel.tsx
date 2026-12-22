import { DollarOutlined, PlusOutlined, RightOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { Income } from '../../types';
import type { SourceLine } from '../../utils/expenseFunding';

export interface IncomePanelProps {
  open: boolean;
  income: Income[];
  format: (n: number) => string;
  onEdit: (index: number) => void;
  onAdd: () => void;
  /** Per income source: income, what the expenses funded from it use, and what is left. */
  sourceLines?: SourceLine[];
}

export const incomeSourceTotal = (i: Income): number => i.salary + (i.benefits || []).reduce((s, b) => s + b.amount, 0);

/** Income sources as thin rows plus an "Add income" row; opens and closes with a height transition. */
export default function IncomePanel({ open, income, format, onEdit, onAdd, sourceLines = [] }: IncomePanelProps) {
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
        {income.length > 0 && sourceLines.length > 0 && (
          <>
            <h3 className="pp-exp-srclist__title">{t('expensesPage.sourcesTitle')}</h3>
            <ul role="list" className="pp-exp-srclist" data-testid="income-sources">
              {sourceLines.filter((l) => l.income > 0 || l.funded > 0).map((l) => (
                <li key={l.key} className={`pp-exp-srcline${l.left < 0 ? ' is-over' : ''}`} data-testid={`source-line-${l.key}`}>
                  <span className="pp-exp-srcline__name">{l.benefit ?? t('expensesPage.salary')}</span>
                  <b className="pp-exp-srcline__left" data-testid={`source-left-${l.key}`}>{format(l.left)}</b>
                  <small>{t('expensesPage.sourceUsed', { funded: format(l.funded), income: format(l.income) })}</small>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
