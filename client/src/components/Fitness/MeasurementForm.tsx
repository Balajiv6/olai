import { DatePicker, Input, InputNumber } from 'antd';
import { ManOutlined, WomanOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { Dayjs } from 'dayjs';
import FormField from '../shared/FormField';
import type { FitnessEntry } from '../../types';

// Measurement fields (all in inches)
export const MEASUREMENT_FIELDS: { key: keyof FitnessEntry; title: string; min: number; max: number }[] = [
  { key: 'neck', title: 'Neck', min: 0, max: 30 },
  { key: 'shoulder', title: 'Shoulder', min: 0, max: 70 },
  { key: 'chest', title: 'Chest', min: 0, max: 80 },
  { key: 'back', title: 'Back', min: 0, max: 80 },
  { key: 'waist', title: 'Waist', min: 0, max: 80 },
  { key: 'hips', title: 'Hips', min: 0, max: 80 },
  { key: 'glute', title: 'Glute', min: 0, max: 80 },
  { key: 'biceps', title: 'Biceps', min: 0, max: 30 },
  { key: 'thighs', title: 'Thighs', min: 0, max: 50 },
  { key: 'calves', title: 'Calves', min: 0, max: 30 },
];

export interface MeasurementDraft {
  date: Dayjs | null;
  age?: number | null;
  gender: 'male' | 'female';
  height?: number | null;
  weight?: number | null;
  /** neck, waist, ... keyed by FitnessEntry key. */
  values: Record<string, number | null | undefined>;
  custom: Record<string, string>;
}

export type MeasurementErrors = Partial<Record<'date' | 'height' | 'weight', string>>;

interface Props {
  draft: MeasurementDraft;
  onChange: (patch: Partial<MeasurementDraft>) => void;
  errors: MeasurementErrors;
  personName: string;
  customFieldNames: string[];
}

export default function MeasurementForm({ draft, onChange, errors, personName, customFieldNames }: Props) {
  const { t } = useTranslation();
  return (
    <div className="pp-fit-form" data-testid="measurement-form">
      <div className="pp-field-row">
        <FormField label={t('fitnessPage.mPerson')} htmlFor="m-person">
          <Input id="m-person" value={personName} disabled />
        </FormField>
        <FormField label={t('fitnessPage.mDate')} required error={errors.date}>
          <DatePicker value={draft.date} onChange={(d) => onChange({ date: d })} status={errors.date ? 'error' : undefined} data-testid="m-date" />
        </FormField>
      </div>
      <div className="pp-field-row pp-field-row--3">
        <FormField label={t('fitnessPage.mAge')} htmlFor="m-age">
          <InputNumber id="m-age" min={1} max={120} value={draft.age} onChange={(v) => onChange({ age: v })} placeholder={t('fitnessPage.mAge')} />
        </FormField>
        <FormField label={t('fitnessPage.mGender')}>
          <div className="pp-fit__gender" role="radiogroup" aria-label={t('fitnessPage.mGender')}>
            <button type="button" role="radio" aria-checked={draft.gender === 'male'} className={`pp-chip pp-chip--click pp-tone-neutral${draft.gender === 'male' ? ' pp-chip--selected' : ''}`} data-testid="m-gender-male" onClick={() => onChange({ gender: 'male' })}>
              <ManOutlined aria-hidden="true" /> {t('fitnessPage.mMale')}
            </button>
            <button type="button" role="radio" aria-checked={draft.gender === 'female'} className={`pp-chip pp-chip--click pp-tone-neutral${draft.gender === 'female' ? ' pp-chip--selected' : ''}`} data-testid="m-gender-female" onClick={() => onChange({ gender: 'female' })}>
              <WomanOutlined aria-hidden="true" /> {t('fitnessPage.mFemale')}
            </button>
          </div>
        </FormField>
        <FormField label={t('fitnessPage.mHeightIn')} error={errors.height} htmlFor="m-height">
          <InputNumber id="m-height" min={0} max={96} step={0.5} value={draft.height} onChange={(v) => onChange({ height: v })} placeholder={t('fitnessPage.mInches')} status={errors.height ? 'error' : undefined} />
        </FormField>
        <FormField label={t('fitnessPage.mWeightKg')} error={errors.weight} htmlFor="m-weight">
          <InputNumber id="m-weight" min={0} max={500} step={0.1} value={draft.weight} onChange={(v) => onChange({ weight: v })} placeholder={t('fitnessPage.mKg')} status={errors.weight ? 'error' : undefined} />
        </FormField>
        {MEASUREMENT_FIELDS.map(({ key, title, min, max }) => (
          <FormField key={key as string} label={`${title} (in)`} htmlFor={`m-${key as string}`}>
            <InputNumber
              id={`m-${key as string}`}
              min={min}
              max={max}
              step={0.25}
              value={draft.values[key as string]}
              onChange={(v) => onChange({ values: { ...draft.values, [key as string]: v } })}
              placeholder={t('fitnessPage.mInches')}
            />
          </FormField>
        ))}
        {customFieldNames.map((fn) => (
          <FormField key={fn} label={fn} htmlFor={`m-custom-${fn}`}>
            <Input id={`m-custom-${fn}`} value={draft.custom[fn] ?? ''} onChange={(e) => onChange({ custom: { ...draft.custom, [fn]: e.target.value } })} placeholder={fn} />
          </FormField>
        ))}
      </div>
    </div>
  );
}
