import { useState } from 'react';
import { CheckCircleOutlined, ClockCircleOutlined, DownOutlined, WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { Chip, CountUp, type Tone } from '../ui';
import HeroSummary from '../visuals/HeroSummary';
import IncomePanel from './IncomePanel';
import type { Income } from '../../types';
import type { SourceLine } from '../../utils/expenseFunding';

export interface ExpensesHeroProps {
  /** Long month name of the selected month. */
  monthLabel: string;
  income: number;
  incomeList: Income[];
  planned: number;
  actual: number;
  hasActuals: boolean;
  /** actual - planned; null when nothing is entered. */
  diff: number | null;
  /** Actual total when entered, else the planned total (`summarize().effectiveSpent`). */
  spent: number;
  format: (n: number) => string;
  onAddIncome: () => void;
  onEditIncome: (index: number) => void;
  sourceLines?: SourceLine[];
}

/** The month in five numbers: left to save, income (expands to its sources), planned, actual and the plan difference. */
export default function ExpensesHero({
  monthLabel, income, incomeList, planned, actual, hasActuals, diff, spent, format, onAddIncome, onEditIncome, sourceLines,
}: ExpensesHeroProps) {
  const { t } = useTranslation();
  const [incomeOpen, setIncomeOpen] = useState(false);
  const hasIncome = income > 0;
  const left = income - spent;
  const short = hasIncome && left < 0;
  const tone: Tone = (diff !== null && diff > 0) || short ? 'bad' : diff === null ? 'neutral' : 'ok';

  let diffChip;
  if (diff === null) diffChip = <Chip tone="neutral" icon={<ClockCircleOutlined />}>{t('expensesPage.plannedOnly')}</Chip>;
  else if (diff > 0) diffChip = <Chip tone="bad" icon={<WarningOutlined />}>{t('expensesPage.diffOver', { amount: format(diff) })}</Chip>;
  else if (diff < 0) diffChip = <Chip tone="ok" icon={<CheckCircleOutlined />}>{t('expensesPage.diffUnder', { amount: format(-diff) })}</Chip>;
  else diffChip = <Chip tone="ok" icon={<CheckCircleOutlined />}>{t('expensesPage.onTrack')}</Chip>;

  return (
    <section className={`pp-exp-hero pp-exp-surface pp-spot pp-tone-${tone}`} data-testid="expenses-hero" data-tone={tone} aria-labelledby="pp-exp-hero-label">
      <div className="pp-exp-hero__eyebrow">
        <span>{monthLabel}</span>
        <Chip size="sm" tone={hasActuals ? 'ok' : 'neutral'}>{hasActuals ? t('expensesPage.heroBasisActual') : t('expensesPage.heroBasisPlan')}</Chip>
      </div>

      <div className="pp-exp-hero__main">
        <div className="pp-exp-hero__head">
          {hasIncome ? (
            <>
              <h2 id="pp-exp-hero-label" className="pp-exp-hero__label">{short ? t('expensesPage.heroShort') : t('expensesPage.heroLeft')}</h2>
              <strong className="pp-exp-hero__value" data-testid="hero-saved"><CountUp value={Math.abs(left)} format={format} /></strong>
            </>
          ) : (
            <>
              <h2 id="pp-exp-hero-label" className="pp-exp-hero__label">{t('expensesPage.heroLeft')}</h2>
              <p className="pp-exp-hero__need">{t('expensesPage.heroNeedIncome')}</p>
              <button type="button" className="pp-exp-hero__cta" data-testid="income-empty-add" onClick={onAddIncome}>{t('expensesPage.addIncome')}</button>
            </>
          )}
          <span data-testid="expenses-stat-diff" className="pp-exp-hero__diff">{diffChip}</span>
        </div>
        {hasIncome && (
          <div className="pp-exp-hero__stage">
            <HeroSummary compact income={income} spent={spent} spentBasis={hasActuals ? 'Actual' : 'Planned'} format={format} />
          </div>
        )}
      </div>

      <div className="pp-exp-hero__cells">
        <button type="button" className="pp-exp-hero__cell pp-exp-hero__cell--income" data-testid="income-toggle" aria-expanded={incomeOpen}
          aria-controls="pp-exp-income" title={t('expensesPage.incomeToggle')} onClick={() => setIncomeOpen((o) => !o)}>
          <small>{t('expensesPage.incomeTitle')} <DownOutlined className="pp-exp-hero__chev" aria-hidden="true" /></small>
          <b data-testid="hero-income">{hasIncome ? <CountUp value={income} format={format} /> : '–'}</b>
          <em>{t('expensesPage.incomeSources', { count: incomeList.length })}</em>
        </button>
        <div className="pp-exp-hero__cell" data-testid="expenses-stat-planned">
          <small>{t('expensesPage.planned')}</small>
          <b><CountUp value={planned} format={format} /></b>
        </div>
        <div className="pp-exp-hero__cell" data-testid="expenses-stat-actual">
          <small>{t('expensesPage.actual')}</small>
          <b>{hasActuals ? <CountUp value={actual} format={format} /> : '–'}</b>
          {!hasActuals && <em>{t('expensesPage.notEntered')}</em>}
        </div>
      </div>

      <IncomePanel open={incomeOpen} income={incomeList} format={format} onEdit={onEditIncome} onAdd={onAddIncome} sourceLines={sourceLines} />
    </section>
  );
}
