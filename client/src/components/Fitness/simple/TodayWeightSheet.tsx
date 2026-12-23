import { useState } from 'react';
import { Button, InputNumber } from 'antd';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useAppData } from '../../../context/AppContext';
import { ResponsiveModal } from '../../ui';
import { recalcEntry } from '../../../utils/fitnessCalc';
import type { FitnessModel } from '../useFitnessModel';
import { formatKg } from './format';

const inches = (cm: number | null) => (cm ? Math.round((cm / 2.54) * 10) / 10 : undefined);

/** Today's weight, with optional measurements. */
export default function TodayWeightSheet({ m, locale, onClose }: { m: FitnessModel; locale: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { data, updateData } = useAppData();
  const latest = [...m.entries].filter((e) => e.weight).sort((a, b) => b.date.localeCompare(a.date))[0];
  const [weight, setWeight] = useState<number | null>(null);
  const [waist, setWaist] = useState<number | null>(null);
  const [chest, setChest] = useState<number | null>(null);
  const [hips, setHips] = useState<number | null>(null);
  const valid = weight !== null && weight >= 20 && weight <= 400;

  const save = () => {
    if (!valid) return;
    const entry = recalcEntry({
      id: Math.random().toString(36).slice(2, 10), person: (data?.settings?.userName || '').trim() || 'Self', date: dayjs().toISOString(),
      age: latest?.age, height: latest?.height, gender: latest?.gender, weight: weight as number,
      waist: inches(waist), chest: inches(chest), hips: inches(hips), customFields: [],
    });
    void updateData({ fitnessEntries: [...m.entries, entry] });
    onClose();
  };

  const field = (id: string, label: string, value: number | null, unit: string, onChange: (v: number | null) => void) => (
    <div>
      <div className="fs-label">{label}</div>
      <InputNumber className="fs-input" inputMode="decimal" value={value} addonAfter={unit} aria-label={label} data-testid={id} onChange={(v) => onChange(typeof v === 'number' ? v : null)} />
    </div>
  );

  return (
    <ResponsiveModal
      open onClose={onClose} title={t('fitGoal.weightToday')} size="sm" testId="weight-sheet"
      footer={<Button type="primary" block disabled={!valid} onClick={save} data-testid="weight-save">{t('fitGoal.save')}</Button>}
    >
      <div className="fs-sheet">
        {field('weight-input', t('fitGoal.weight'), weight, 'kg', setWeight)}
        <div className="fs-label">{t('fitGoal.measurements')}</div>
        {field('weight-waist', t('fitGoal.waist'), waist, 'cm', setWaist)}
        {field('weight-chest', t('fitGoal.chest'), chest, 'cm', setChest)}
        {field('weight-hips', t('fitGoal.hips'), hips, 'cm', setHips)}
        {latest?.weight ? <p className="ft-muted">{t('fitGoal.measureLast', { kg: formatKg(latest.weight, locale) })}</p> : null}
      </div>
    </ResponsiveModal>
  );
}
