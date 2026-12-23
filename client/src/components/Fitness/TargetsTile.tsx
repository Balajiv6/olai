import { Button } from 'antd';
import { AimOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { FitnessModel } from './useFitnessModel';
import { formatInt } from '../../utils/format';
import { formatVolume } from '../../utils/fitnessHub';

interface Props { m: FitnessModel; locale: string; onOpen: () => void }

/** The daily targets at a glance (calories and macros, steps, water, weight) with one way to change them. */
export default function TargetsTile({ m, locale, onOpen }: Props) {
  const { t } = useTranslation();
  const n = (v: number) => formatInt(v, locale);
  const kg = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const d = m.dietTarget;
  const rows: { id: string; label: string; value: string }[] = [];
  if (m.kcalTarget) rows.push({ id: 'kcal', label: t('fitnessHub.ringCalories'), value: `${n(m.kcalTarget)} kcal` });
  if (d) rows.push({ id: 'macros', label: t('dietPlan.macros'), value: `${t('dietPlan.pShort')} ${n(d.proteinG)} g \u00b7 ${t('dietPlan.cShort')} ${n(d.carbsG)} g \u00b7 ${t('dietPlan.fShort')} ${n(d.fatG)} g` });
  rows.push({ id: 'steps', label: t('fitnessHub.ringSteps'), value: n(m.stepGoal) });
  if (m.waterTarget) rows.push({ id: 'water', label: t('fitnessHub.ringWater'), value: formatVolume(m.waterTarget, locale) });
  if (m.targets.weightKg) rows.push({ id: 'weight', label: t('fitnessHub.targetWeight'), value: `${kg.format(m.targets.weightKg)} kg` });

  return (
    <section className="ft-card ft-targets" style={{ '--tone': 'var(--pp-info)' } as React.CSSProperties} aria-labelledby="ft-targets-h" data-testid="fitness-targets-tile">
      <div className="ft-card__head"><h2 id="ft-targets-h" className="ft-card__title">{t('dietPlan.targetsTile')}</h2></div>
      {m.hasTargets ? (
        <dl className="ft-targets__list">
          {rows.map((r) => <div key={r.id} data-testid={`targets-tile-${r.id}`}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}
        </dl>
      ) : <p className="ft-targets__intro">{t('dietPlan.targetsIntro')}</p>}
      <Button type={m.hasTargets ? 'default' : 'primary'} icon={<AimOutlined />} onClick={onOpen} data-testid="targets-tile-open" className="ft-targets__btn">
        {m.hasTargets ? t('dietPlan.changeTargets') : t('dietPlan.setTargets')}
      </Button>
    </section>
  );
}
