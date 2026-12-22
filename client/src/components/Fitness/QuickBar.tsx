import { CoffeeOutlined, PlusOutlined } from '@ant-design/icons';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { DropletIcon, FootprintsIcon, WeightScaleIcon } from './FitnessIcons';
import { useResponsive } from '../../hooks/useResponsive';

interface Props { onWater: () => void; onWaterSheet: () => void; onWalk: () => void; onWeight: () => void; onMeal: () => void }

const LONG_PRESS_MS = 450;

/** Four quick adds. Water adds a glass at once (undo toast); long press opens the Water sheet. */
export default function QuickBar({ onWater, onWaterSheet, onWalk, onWeight, onMeal }: Props) {
  const { t } = useTranslation();
  const { isMobile } = useResponsive();
  const timer = useRef<number | undefined>(undefined);
  const long = useRef(false);

  const down = () => {
    long.current = false;
    timer.current = window.setTimeout(() => { long.current = true; onWaterSheet(); }, LONG_PRESS_MS);
  };
  const up = () => window.clearTimeout(timer.current);
  const items = [
    { id: 'walk', icon: <FootprintsIcon />, label: t('fitnessHub.quickWalk'), on: onWalk },
    { id: 'weight', icon: <WeightScaleIcon />, label: t('fitnessHub.quickWeight'), on: onWeight },
    { id: 'meal', icon: <CoffeeOutlined />, label: t('fitnessHub.quickMeal'), on: onMeal },
  ];
  const cls = `ft-quick__btn ${isMobile ? 'ft-quick__btn--tile' : 'pp-expbtn is-expanded'}`;
  return (
    <div className="ft-quick" role="group" aria-label={t('fitnessHub.quickAdd')} data-testid="fitness-quick">
      <button
        type="button" className={cls} data-testid="quick-water" aria-label={t('fitnessHub.addGlass')} title={t('fitnessHub.addGlass')}
        onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up}
        onClick={() => { if (!long.current) onWater(); }}
        onKeyDown={(e) => { if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'Enter')) { e.preventDefault(); onWaterSheet(); } }}
      >
        <span className="ft-quick__icon" aria-hidden="true"><DropletIcon /><PlusOutlined className="ft-quick__plus" /></span>
        <span className="pp-expbtn__label ft-quick__label">{t('fitnessHub.quickWater')}</span>
      </button>
      {items.map((i) => (
        <button key={i.id} type="button" className={cls} data-testid={`quick-${i.id}`} aria-label={i.label} title={i.label} onClick={i.on}>
          <span className="ft-quick__icon" aria-hidden="true">{i.icon}</span>
          <span className="pp-expbtn__label ft-quick__label">{i.label}</span>
        </button>
      ))}
    </div>
  );
}
