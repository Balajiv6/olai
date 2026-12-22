import { useEffect, useRef, useState } from 'react';
import { Button, InputNumber } from 'antd';
import { useTranslation } from 'react-i18next';
import { CountUp, ResponsiveModal } from '../ui';
import type { FitnessModel } from './useFitnessModel';
import type { SheetName } from './TodayHero';
import { formatVolume } from '../../utils/fitnessHub';
import { WATER_ML_PER_KG } from '../../constants/fitness';

const AMOUNTS = [150, 250, 330, 500] as const;

/** Level of the water in the glass, 0..1 (600 ms fill, slow surface wave as decoration). */
function Glass({ fraction }: { fraction: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = window.setTimeout(() => setShown(Math.min(1, Math.max(0, fraction))), 30);
    return () => window.clearTimeout(id);
  }, [fraction]);
  const top = 150 - shown * 120;
  return (
    <svg className="ft-glass" viewBox="0 0 120 170" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="ft-glass-clip"><path d="M24 20h72l-8 136a8 8 0 0 1-8 7H40a8 8 0 0 1-8-7z" /></clipPath>
        <linearGradient id="ft-glass-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: 'var(--pp-water-1, var(--pp-info))' }} /><stop offset="1" style={{ stopColor: 'var(--pp-water-2, var(--pp-info))' }} /></linearGradient>
      </defs>
      <g clipPath="url(#ft-glass-clip)">
        <g className="ft-glass__level" style={{ transform: `translateY(${top}px)` }}>
          <rect x="0" y="0" width="120" height="170" fill="url(#ft-glass-water)" />
          <path className="ft-wave" d="M-40 0q20-8 40 0t40 0 40 0 40 0 40 0v12h-200z" style={{ fill: 'var(--pp-water-1, var(--pp-info))' }} />
        </g>
      </g>
      <path d="M24 20h72l-8 136a8 8 0 0 1-8 7H40a8 8 0 0 1-8-7z" fill="none" strokeWidth="3" strokeLinejoin="round" style={{ stroke: 'var(--pp-line)' }} />
    </svg>
  );
}

interface Props { m: FitnessModel; locale: string; onClose: () => void; onOpenSheet: (s: SheetName) => void }

export default function WaterSheet({ m, locale, onClose, onOpenSheet }: Props) {
  const { t } = useTranslation();
  const adds = useRef<number[]>([]);
  const day = m.dayLog;
  const ml = day?.waterMl || 0;

  const add = (amount: number) => {
    adds.current.push(amount);
    void m.setDay(m.key, { waterMl: ml + amount });
  };
  const undo = () => {
    const last = adds.current.pop() ?? m.glassMl;
    void m.setDay(m.key, { waterMl: Math.max(0, ml - last) });
  };
  const fraction = m.waterTarget ? ml / m.waterTarget : 0;

  return (
    <ResponsiveModal open onClose={onClose} title={t('fitnessHub.waterTitle')} size="sm" detents="half" testId="water-sheet">
      <div className="ft-sheet ft-water">
        <Glass fraction={fraction} />
        <div className="ft-water__amount">
          <span className="ft-water__big"><CountUp value={ml} format={(n) => formatVolume(Math.round(n), locale)} /></span>
          {m.waterTarget ? <span className="ft-muted">{t('fitnessHub.ofTarget', { target: formatVolume(m.waterTarget, locale) })}</span> : null}
        </div>
        <div className="ft-water__buttons" role="group" aria-label={t('fitnessHub.addGlass')}>
          {AMOUNTS.map((a) => (
            <Button key={a} size="large" onClick={() => add(a)} data-testid={`water-add-${a}`}>{`+ ${a} ml`}</Button>
          ))}
          <Button type="primary" size="large" onClick={() => add(m.glassMl)} data-testid="water-add-glass">{t('fitnessHub.addGlass')}</Button>
          <Button size="large" onClick={undo} disabled={ml <= 0} data-testid="water-undo">{t('fitnessHub.undo')}</Button>
        </div>
        <div className="ft-sheet__inline">
          <label htmlFor="ft-glass-ml" className="ft-muted">{t('fitnessHub.glassSize')}</label>
          <InputNumber
            id="ft-glass-ml" min={100} max={1000} step={50} value={m.glassMl} inputMode="numeric" data-testid="water-glass-edit"
            onChange={(v) => { if (typeof v === 'number' && v >= 100 && v <= 1000) void m.setPrefs({ glassMl: v }); }}
          />
        </div>
        <p className="ft-muted">
          {m.waterTarget
            ? t(m.targets.waterMl ? 'fitnessHub.waterTargetManual' : 'fitnessHub.waterTargetAuto', { target: formatVolume(m.waterTarget, locale), ml: WATER_ML_PER_KG })
            : t('fitnessHub.waterNoTarget')}
          {' '}
          <Button type="link" size="small" onClick={() => onOpenSheet('targets')} data-testid="water-target-edit">{t('fitnessHub.edit')}</Button>
        </p>
      </div>
    </ResponsiveModal>
  );
}
