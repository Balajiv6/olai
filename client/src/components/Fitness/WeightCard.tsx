import { useMemo, type ReactElement } from 'react';
import { Button } from 'antd';
import { CheckCircleOutlined, ExclamationCircleOutlined, LineChartOutlined, RightOutlined, SyncOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { LineChart, Line, XAxis, YAxis, ReferenceLine, ResponsiveContainer } from 'recharts';
import { Chip, CountUp } from '../ui';
import type { FitnessModel } from './useFitnessModel';
import type { SheetName } from './TodayHero';
import { daysBetween, dayKey, entryKey } from '../../utils/fitnessHub';
import { inToCm, weightDelta } from '../../utils/fitnessCalc';
import { useResponsive } from '../../hooks/useResponsive';
import { WEIGHT_FORECAST_DAYS } from '../../constants/fitness';

const CHART_DAYS = 90;

interface Props { m: FitnessModel; now: Date; locale: string; onOpen: (s: SheetName) => void }

export default function WeightCard({ m, now, locale, onOpen }: Props) {
  const { t } = useTranslation();
  const { isDesktop } = useResponsive();
  const w = m.weight;
  const nf = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }), [locale]);
  const shortDate = (d: Date) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(d);

  const weighed = useMemo(() => m.entries
    .filter((e) => e.weight && e.weight > 0)
    .sort((a, b) => entryKey(a.date).localeCompare(entryKey(b.date))), [m.entries]);
  const todayKey = dayKey(now);
  const recent = weighed.filter((e) => daysBetween(entryKey(e.date), todayKey) <= CHART_DAYS);
  const latest = weighed[weighed.length - 1];
  const delta = latest && weighed.length > 1 ? weightDelta(m.entries, latest) : undefined;

  const data = useMemo(() => {
    const rows: { k: string; label: string; w?: number; p?: number }[] = recent.map((e) => ({ k: entryKey(e.date), label: shortDate(new Date(`${entryKey(e.date)}T00:00:00`)), w: e.weight as number }));
    if (rows.length > 0 && w.etaDate && w.targetKg !== null && w.status === 'toward') {
      rows[rows.length - 1].p = rows[rows.length - 1].w;
      rows.push({ k: dayKey(w.etaDate), label: shortDate(w.etaDate), p: w.targetKg });
    }
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- shortDate depends only on locale
  }, [recent, w.etaDate, w.targetKg, w.status, locale]);

  let status: ReactElement | null = null;
  if (w.targetKg !== null && latest) {
    if (w.status === 'reached') status = <Chip tone="ok" icon={<CheckCircleOutlined />}>{t('fitnessHub.etaReached')}</Chip>;
    else if (w.status === 'toward' && w.etaDate) status = <Chip tone="ok" icon={<CheckCircleOutlined />}>{t('fitnessHub.etaOnTrack', { date: shortDate(w.etaDate) })}</Chip>;
    else if (w.status === 'toward') status = <Chip tone="ok" icon={<CheckCircleOutlined />}>{t('fitnessHub.etaFar')}</Chip>;
    else if (w.status === 'away') status = <Chip tone="warn" icon={<ExclamationCircleOutlined />}>{t('fitnessHub.etaAway')}</Chip>;
    else if (w.status === 'flat') status = <Chip icon={<SyncOutlined />}>{t('fitnessHub.etaFlat')}</Chip>;
    else status = <Chip>{t('fitnessHub.etaNeedMore', { days: WEIGHT_FORECAST_DAYS })}</Chip>;
  }

  const tg = m.targets;
  const waistNow = latest?.waist ? Math.round(inToCm(latest.waist)) : undefined;
  const bfNow = latest?.bodyFat;
  const summary = latest
    ? `${t('fitnessHub.weightTitle')}: ${nf.format(latest.weight as number)} kg${w.targetKg !== null ? `, ${t('fitnessHub.weightLeft', { kg: nf.format(Math.abs(w.remainingKg ?? 0)) })}` : ''}`
    : t('fitnessHub.weightTitle');

  return (
    <section className="ft-card ft-weight" style={{ '--tone': 'var(--pp-info)' } as React.CSSProperties} aria-labelledby="ft-weight-h" data-testid="fitness-weight">
      <button type="button" className="ft-card__headbtn" onClick={() => onOpen('weight')} data-testid="weight-open">
        <h2 id="ft-weight-h" className="ft-card__title">{t('fitnessHub.weightTitle')}</h2>
        <RightOutlined aria-hidden="true" />
      </button>

      {!latest ? (
        <div className="ft-weight__empty">
          <LineChartOutlined className="ft-weight__ghost" aria-hidden="true" />
          <Button type="primary" onClick={() => onOpen('weight')} data-testid="weight-empty-add">{t('fitnessHub.logWeight')}</Button>
        </div>
      ) : (
        <>
          <div className="ft-weight__head">
            <span className="ft-weight__big"><CountUp value={latest.weight as number} decimals={1} format={(n) => `${nf.format(n)} kg`} /></span>
            {delta !== undefined && delta !== 0 && <Chip size="sm" tone="info">{`${delta > 0 ? '+' : ''}${nf.format(delta)} kg`}</Chip>}
          </div>
          {w.targetKg !== null ? (
            <p className="ft-weight__line">
              {t('fitnessHub.weightLeft', { kg: nf.format(Math.abs(w.remainingKg ?? 0)) })}
              {' \u00b7 '}
              {t('fitnessHub.weightPct', { pct: Math.round(w.progressFraction * 100) })}
            </p>
          ) : (
            <Button type="link" className="ft-weight__settarget" onClick={() => onOpen('targets')} data-testid="weight-set-target">{t('fitnessHub.setTarget')}</Button>
          )}
          {status && <div className="ft-weight__status">{status}</div>}
          <div className="ft-weight__chart" role="img" aria-label={summary} data-testid="weight-chart">
            {data.length > 1 ? (
              <ResponsiveContainer width="100%" height={isDesktop ? 220 : 168}>
                <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                  <XAxis dataKey="label" tick={{ fill: 'var(--pp-muted)', fontSize: 11 }} stroke="var(--pp-line)" interval="preserveStartEnd" />
                  <YAxis tick={{ fill: 'var(--pp-muted)', fontSize: 11 }} stroke="var(--pp-line)" domain={['auto', 'auto']} width={36} />
                  {w.targetKg !== null && <ReferenceLine y={w.targetKg} stroke="var(--pp-ok)" strokeDasharray="6 4" label={{ value: `${nf.format(w.targetKg)} kg`, fill: 'var(--pp-muted)', fontSize: 11, position: 'insideTopRight' }} />}
                  <Line type="monotone" dataKey="w" stroke="var(--pp-info)" strokeWidth={3} dot={{ r: 3, fill: 'var(--pp-info)' }} isAnimationActive={false} connectNulls />
                  <Line type="linear" dataKey="p" stroke="var(--pp-info)" strokeWidth={2} strokeDasharray="2 5" dot={false} isAnimationActive={false} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            ) : <p className="ft-muted">{t('fitnessHub.chartNeedMore')}</p>}
          </div>
          <ul className="pp-sr">{recent.slice(-5).map((e) => <li key={e.id}>{`${shortDate(new Date(`${entryKey(e.date)}T00:00:00`))}: ${nf.format(e.weight as number)} kg`}</li>)}</ul>
          {w.targetKg !== null && (tg.waistCm || tg.bodyFatPct) && (waistNow || bfNow) && (
            <div className="ft-weight__chips">
              {tg.waistCm && waistNow ? <Chip size="sm">{`${t('fitnessHub.waist')} ${nf.format(waistNow)} \u2192 ${nf.format(tg.waistCm)} cm`}</Chip> : null}
              {tg.bodyFatPct && bfNow ? <Chip size="sm">{`${t('fitnessHub.bodyFat')} ${nf.format(bfNow)}% \u2192 ${nf.format(tg.bodyFatPct)}%`}</Chip> : null}
            </div>
          )}
        </>
      )}
    </section>
  );
}

