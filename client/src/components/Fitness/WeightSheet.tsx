import { useState } from 'react';
import { App, Button, DatePicker, InputNumber } from 'antd';
import { FilePdfOutlined, LeftOutlined, ShareAltOutlined } from '@ant-design/icons';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { useTranslation } from 'react-i18next';
import dayjs, { type Dayjs } from 'dayjs';
import { useAppData } from '../../context/AppContext';
import { Chip, EmptyState, ItemCard, ResponsiveModal } from '../ui';
import FormField from '../shared/FormField';
import MeasurementForm, { MEASUREMENT_FIELDS, type MeasurementDraft, type MeasurementErrors } from './MeasurementForm';
import { WeightScaleIcon } from './FitnessIcons';
import type { FitnessEntry } from '../../types';
import { saveJsPdfDoc } from '../../utils/pdfExport';
import { validateHeight, validateWeight } from '../../utils/validation';
import { recalcEntry, bmiTone, bodyFatTone, missingBodyFatFields, weightDelta } from '../../utils/fitnessCalc';
import { entryKey } from '../../utils/fitnessHub';
import type { FitnessModel } from './useFitnessModel';

const fmtDelta = (d: number) => `${d > 0 ? '+' : ''}${d} kg`;
const emptyDraft = (): MeasurementDraft => ({ date: dayjs(), gender: 'male', values: {}, custom: {} });

interface Props { m: FitnessModel; locale: string; onClose: () => void }
type Mode = { kind: 'quick' } | { kind: 'form'; entry: FitnessEntry | null };

export default function WeightSheet({ locale, onClose }: Props) {
  const { message, modal } = App.useApp();
  const { t } = useTranslation();
  const { data, updateData } = useAppData();
  const [mode, setMode] = useState<Mode>({ kind: 'quick' });
  const [qDate, setQDate] = useState<Dayjs>(() => dayjs());
  const [qWeight, setQWeight] = useState<number | null>(null);
  const [qError, setQError] = useState('');
  const [draft, setDraft] = useState<MeasurementDraft>(emptyDraft);
  const [errors, setErrors] = useState<MeasurementErrors>({});

  const settings = data?.settings;
  const lockedPersonName = (settings?.userName || '').trim() || 'Self';
  const hasFullName = Boolean((settings?.userName || '').trim());
  const customFieldNames = settings?.configDropdowns?.fitnessFields || [];
  const entries: FitnessEntry[] = (data?.fitnessEntries || []).map((e) => ({ ...e, customFields: e.customFields || [] }));
  const sorted = [...entries].sort((a, b) => entryKey(b.date).localeCompare(entryKey(a.date)));
  const latest = sorted.find((e) => e.weight);

  const saveQuick = () => {
    if (qWeight === null || qWeight < 20 || qWeight > 400) {
      setQError(t('fitnessHub.weightRange'));
      return;
    }
    const next = recalcEntry({
      id: Math.random().toString(36).substring(2, 10),
      person: lockedPersonName,
      date: qDate.toISOString(),
      age: latest?.age, height: latest?.height, gender: latest?.gender,
      weight: qWeight, customFields: [],
    });
    void updateData({ fitnessEntries: [...entries, next] });
    message.success(t('fitnessPage.mAdded'));
    setQWeight(null);
    setQError('');
    onClose();
  };

  const openEdit = (entry: FitnessEntry) => {
    const values: MeasurementDraft['values'] = {};
    MEASUREMENT_FIELDS.forEach(({ key }) => { values[key as string] = (entry as any)[key]; });
    const custom: Record<string, string> = {};
    customFieldNames.forEach((fn) => { custom[fn] = entry.customFields.find((f) => f.name === fn)?.value || ''; });
    setErrors({});
    setDraft({ date: dayjs(entry.date), age: entry.age, gender: entry.gender || 'male', height: entry.height, weight: entry.weight, values, custom });
    setMode({ kind: 'form', entry });
  };
  const openMore = () => {
    setErrors({});
    setDraft({ ...emptyDraft(), date: qDate, weight: qWeight ?? undefined, age: latest?.age, height: latest?.height, gender: latest?.gender || 'male' });
    setMode({ kind: 'form', entry: null });
  };

  const handleSave = () => {
    const editing = mode.kind === 'form' ? mode.entry : null;
    const next: MeasurementErrors = {};
    if (!draft.date) next.date = t('fitnessPage.mDateRequired');
    if (draft.height !== null && draft.height !== undefined) {
      const r = validateHeight(draft.height);
      if (!r.isValid) next.height = r.error;
    }
    if (draft.weight !== null && draft.weight !== undefined) {
      const r = validateWeight(draft.weight);
      if (!r.isValid) next.weight = r.error;
    }
    if (Object.keys(next).length > 0) {
      setErrors(next);
      message.error(t('fitnessPage.mFillRequired'));
      return;
    }
    const v = draft.values;
    const persisted: FitnessEntry = {
      id: editing?.id || Math.random().toString(36).substring(2, 10),
      person: lockedPersonName,
      date: draft.date ? draft.date.toISOString() : dayjs().toISOString(),
      age: draft.age || undefined,
      gender: draft.gender || 'male',
      height: draft.height || undefined,
      weight: draft.weight || undefined,
      neck: v.neck || undefined, shoulder: v.shoulder || undefined, chest: v.chest || undefined, back: v.back || undefined,
      waist: v.waist || undefined, hips: v.hips || undefined, glute: v.glute || undefined, biceps: v.biceps || undefined,
      thighs: v.thighs || undefined, calves: v.calves || undefined,
      customFields: customFieldNames.map((fn) => ({ name: fn, value: draft.custom[fn] || '' })).filter((f) => f.value),
    };
    const recalculated = recalcEntry(persisted);
    void updateData({ fitnessEntries: editing ? entries.map((e) => (e.id === editing.id ? recalculated : e)) : [...entries, recalculated] });
    message.success(t(editing ? 'fitnessPage.mUpdated' : 'fitnessPage.mAdded'));
    setMode({ kind: 'quick' });
  };

  const confirmDelete = () => {
    const editing = mode.kind === 'form' ? mode.entry : null;
    if (!editing) return;
    modal.confirm({
      title: t('fitnessPage.mDeleteTitle'),
      okText: t('common.delete'),
      cancelText: t('common.cancel'),
      okButtonProps: { danger: true },
      onOk: () => {
        void updateData({ fitnessEntries: entries.filter((e) => e.id !== editing.id) });
        setMode({ kind: 'quick' });
      },
    });
  };

  const handleExportPdf = async () => {
    try {
      const { default: jsPDF } = await import('jspdf');
      const { default: autoTable } = await import('jspdf-autotable');
      const measurementHeaders = MEASUREMENT_FIELDS.map((f) => `${f.title} (in)`);
      const doc = new jsPDF({ orientation: 'landscape' });
      doc.setFontSize(16);
      doc.text('Fitness Report - All', 14, 20);
      doc.setFontSize(10);
      doc.text(`Generated: ${dayjs().format('DD MMM YYYY')}`, 14, 28);
      doc.text('Measurements in inches. BMI & Body Fat % auto-calculated (U.S. Navy Method).', 14, 33);
      const head = ['Date', 'Person', 'Age', 'Gender', 'Height (in)', 'Weight (kg)', ...measurementHeaders, 'BMI', 'Body Fat %', ...customFieldNames];
      const body = [...entries].sort((a, b) => a.date.localeCompare(b.date)).map((e) => [
        dayjs(e.date).format('DD MMM YYYY'), e.person, e.age?.toString() || '-', e.gender || '-', e.height?.toString() || '-', e.weight?.toString() || '-',
        ...MEASUREMENT_FIELDS.map((f) => (e as any)[f.key]?.toString() || '-'),
        e.bmi?.toString() || '-', e.bodyFat ? `${e.bodyFat}%` : '-',
        ...customFieldNames.map((fn) => e.customFields.find((f) => f.name === fn)?.value || '-'),
      ]);
      autoTable(doc, { startY: 38, head: [head], body, styles: { fontSize: 6.5 }, headStyles: { fillColor: [102, 126, 234] } });
      await saveJsPdfDoc(doc, `Fitness_Report_${dayjs().format('YYYY-MM-DD')}.pdf`);
      message.success(t('fitnessPage.pdfOk'));
    } catch {
      message.error(t('fitnessPage.pdfFailed'));
    }
  };

  const handleShare = async (entry: FitnessEntry) => {
    const shareText = [
      `Fitness Measurements - ${lockedPersonName}`, `Date: ${dayjs(entry.date).format('DD MMM YYYY')}`, `Weight: ${entry.weight ?? '-'} kg`,
      `Height: ${entry.height ?? '-'} in`, `BMI: ${entry.bmi ?? '-'}`, `Body Fat: ${entry.bodyFat !== undefined ? `${entry.bodyFat}%` : '-'}`,
      `Waist: ${entry.waist ?? '-'} in`, `Chest: ${entry.chest ?? '-'} in`,
    ].join('\n');
    try {
      if (Capacitor.isNativePlatform()) {
        await Share.share({ title: t('fitnessPage.mShareTitle'), text: shareText, dialogTitle: t('fitnessPage.mShareTitle') });
        return;
      }
      const popup = window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener,noreferrer');
      if (!popup) {
        await navigator.clipboard.writeText(shareText);
        message.success(t('fitnessPage.mCopied'));
      }
    } catch {
      message.error(t('fitnessPage.mShareFailed'));
    }
  };

  const renderEntry = (e: FitnessEntry) => {
    const delta = weightDelta(entries, e);
    const missing = e.bodyFat === undefined || e.bodyFat === null ? missingBodyFatFields(e) : [];
    return (
      <ItemCard
        key={e.id}
        testId={`weight-row-${e.id}`}
        leading={<WeightScaleIcon />}
        title={new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(dayjs(e.date).toDate())}
        value={e.weight ? `${e.weight} kg` : undefined}
        onClick={() => openEdit(e)}
        actions={(
          <Button type="text" icon={<ShareAltOutlined />} aria-label={t('fitnessPage.mShare')} onClick={() => handleShare(e)} data-testid={`measure-share-${e.id}`} style={{ minWidth: 44, minHeight: 44 }} />
        )}
        visual={(
          <div className="pp-fit__chips">
            {e.bmi ? <Chip size="sm" tone={bmiTone(e.bmi)}>{`${t('fitnessPage.mBmi')} ${e.bmi}`}</Chip> : null}
            {e.bodyFat !== undefined && e.bodyFat !== null
              ? <Chip size="sm" tone={bodyFatTone(e.bodyFat)}>{`${t('fitnessPage.mBodyFat')} ${e.bodyFat}%`}</Chip>
              : missing.length > 0 && <Chip size="sm">{t('fitnessPage.mNeeds', { fields: missing.join(', ') })}</Chip>}
            {delta !== undefined && <Chip size="sm" tone="info">{delta === 0 ? t('fitnessPage.mSame') : t('fitnessPage.mDelta', { value: fmtDelta(delta) })}</Chip>}
          </div>
        )}
      />
    );
  };

  if (mode.kind === 'form') {
    const editing = mode.entry;
    return (
      <ResponsiveModal
        open onClose={onClose} size="lg" detents="full" testId="weight-sheet"
        title={editing ? t('fitnessPage.mEditEntry') : t('fitnessPage.mAddEntry')}
        footer={(
          <div className="pp-form-actions">
            {editing && <Button danger className="pp-form-actions__danger" onClick={confirmDelete} data-testid="measurement-delete">{t('fitnessPage.mDelete')}</Button>}
            <Button onClick={() => setMode({ kind: 'quick' })}>{t('fitnessPage.cancel')}</Button>
            <Button type="primary" onClick={handleSave} data-testid="measurement-save">{editing ? t('common.save') : t('common.add')}</Button>
          </div>
        )}
      >
        <button type="button" className="ft-back" onClick={() => setMode({ kind: 'quick' })} data-testid="weight-back"><LeftOutlined aria-hidden="true" /> {t('fitnessHub.back')}</button>
        {!hasFullName && <div className="pp-fit__warn" data-testid="fitness-name-warning">{t('fitnessPage.setNameWarn')}</div>}
        <MeasurementForm
          draft={draft} onChange={(p) => { setDraft((d) => ({ ...d, ...p })); setErrors({}); }} errors={errors}
          personName={lockedPersonName} customFieldNames={customFieldNames}
        />
      </ResponsiveModal>
    );
  }

  return (
    <ResponsiveModal open onClose={onClose} title={t('fitnessHub.weightSheetTitle')} size="md" detents="half" testId="weight-sheet">
      <div className="ft-sheet">
        {!hasFullName && <div className="pp-fit__warn" data-testid="fitness-name-warning">{t('fitnessPage.setNameWarn')}</div>}
        <div className="pp-field-row">
          <FormField label={t('fitnessPage.mDate')}>
            <DatePicker value={qDate} onChange={(d) => d && setQDate(d)} allowClear={false} disabledDate={(d) => d.isAfter(dayjs(), 'day')} data-testid="weight-quick-date" />
          </FormField>
          <FormField label={t('fitnessPage.mWeight')} required error={qError || undefined} htmlFor="weight-quick-input">
            <InputNumber
              id="weight-quick-input" min={20} max={400} step={0.1} precision={1} value={qWeight} inputMode="decimal" status={qError ? 'error' : undefined}
              onChange={(v) => { setQWeight(typeof v === 'number' ? v : null); setQError(''); }} data-testid="weight-quick-input"
            />
          </FormField>
        </div>
        <div className="pp-form-actions">
          <Button type="link" onClick={openMore} data-testid="weight-more">{t('fitnessHub.moreMeasurements')}</Button>
          <Button type="primary" onClick={saveQuick} data-testid="weight-quick-save">{t('common.save')}</Button>
        </div>

        <section className="ft-sheet__group">
          <div className="ft-sheet__row">
            <h3 className="ft-sheet__h">{t('fitnessPage.mHistory')}</h3>
            {entries.length > 0 && <Button type="text" icon={<FilePdfOutlined />} onClick={handleExportPdf} aria-label={t('fitnessPage.pdf')} title={t('fitnessPage.pdf')} data-testid="measure-export-pdf" />}
          </div>
          {entries.length === 0
            ? <EmptyState icon={<WeightScaleIcon />} title={t('fitnessPage.mEmptyTitle')} description={t('fitnessPage.mEmptyDesc')} />
            : <div className="ft-sheet__list">{sorted.map(renderEntry)}</div>}
        </section>
      </div>
    </ResponsiveModal>
  );
}
