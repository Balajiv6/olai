import { WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { SavingsHeroModel } from '../../utils/savingsPlan';
import { Chip, CountUp, type Tone } from '../ui';
import { monthYear, STATUS_TONE, statusIcon, statusWords } from './MonthTile';

export interface SavingsHeroProps {
  model: SavingsHeroModel;
  locale?: string;
  format: (n: number) => string;
  /** Money left after the month's expenses; drives the single capacity warning. */
  leftForSavings: number;
  allDone: boolean;
  onOpenMonth: (ym: string) => void;
  onPlanFirst: () => void;
}

/** This month saved vs planned, the difference as one status pill, a next-month preview and the overall target. */
export default function SavingsHero({ model, locale, format, leftForSavings, allDone, onOpenMonth, onPlanFirst }: SavingsHeroProps) {
  const { t } = useTranslation();
  const { current, next, totalSaved, totalTarget, hasPlan } = model;
  const kind = current.status.kind;
  const tone: Tone = kind === 'onPlan' || kind === 'ahead' ? 'ok' : kind === 'behind' ? 'bad' : 'neutral';
  const over = current.planned - leftForSavings;
  const showWarn = current.planned > 0 && over > 0;
  const showPlanFirst = !hasPlan && !allDone;

  return (
    <section className={`sv-hero pp-spot pp-tone-${tone}`} data-testid="savings-hero" data-tone={tone} aria-label={t('savingsV10.heroAria')}>
      <div className="sv-hero__eyebrow">
        <span>{t('savingsV10.thisMonthLabel')}</span>
        {showWarn && (
          <Chip size="sm" tone="warn" icon={<WarningOutlined />}><span data-testid="savings-capwarn">{t('savingsV10.capWarn', { over: format(over) })}</span></Chip>
        )}
      </div>

      {allDone ? (
        <h2 className="sv-hero__label sv-hero__label--done" data-testid="hero-all-done">{t('savingsV10.heroAllDone')}</h2>
      ) : showPlanFirst ? (
        <div className="sv-hero__head">
          <h2 className="sv-hero__label">{t('savingsV10.heroNoPlan')}</h2>
          <button type="button" className="sv-hero__cta" data-testid="hero-plan-first" onClick={onPlanFirst}>{t('savingsV10.planAMonth')}</button>
        </div>
      ) : (
        <button type="button" className="sv-hero__head sv-hero__headbtn" aria-label={t('savingsV10.openMonth')} onClick={() => onOpenMonth(current.ym)}>
          <h2 className="sv-hero__label">{t('savingsV10.heroSaved')}</h2>
          <strong className="sv-hero__value" data-testid="hero-saved"><CountUp value={current.actual} format={format} /></strong>
          <span className="sv-hero__of" data-testid="hero-planned">{t('savingsV10.ofPlanned', { planned: format(current.planned) })}</span>
        </button>
      )}

      {!allDone && !showPlanFirst && (
        <div className="sv-hero__pill">
          <span data-testid="savings-diff">
            <Chip tone={STATUS_TONE[kind]} icon={statusIcon(kind)}>{statusWords(t, current.status, format)}</Chip>
          </span>
        </div>
      )}

      <div className="sv-hero__cells">
        <button type="button" className="sv-hero__cell" data-testid="hero-next" onClick={() => onOpenMonth(next.ym)}>
          <small>{t('savingsV10.nextMonth', { month: monthYear(next.ym, locale) })}</small>
          <b><CountUp value={next.planned} format={(n) => t('savingsV10.plannedAmount2', { amount: format(n) })} /></b>
        </button>
        <div className="sv-hero__cell" data-testid="hero-total">
          <small>{t('savingsV10.totalSaved')}</small>
          <b>{t('savingsV10.ofTarget', { saved: format(totalSaved), target: format(totalTarget) })}</b>
        </div>
      </div>
    </section>
  );
}
