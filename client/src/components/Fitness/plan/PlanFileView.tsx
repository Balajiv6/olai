import { useRef, useState } from 'react';
import { App, Button } from 'antd';
import { DownloadOutlined, UploadOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useAppData } from '../../../context/AppContext';
import type { PlanData } from './usePlanData';
import { applyImportedPlan, buildPlanFile, parsePlanFile, MAX_PLAN_FILE_BYTES, type ParsedPlanFile } from '../../../utils/diet/sanitize';
import { fileStorage } from '../../../services/FileStorageService';
import { backupFileName } from '../../../utils/backupCrypto';
import { brandSlug } from '../../../brand/brand';
import { dayKey } from '../../../utils/fitnessHub';

interface Props { pd: PlanData; now: Date; onDone: () => void }

const readText = (file: File): Promise<string> => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(typeof r.result === 'string' ? r.result : '');
  r.onerror = () => reject(r.error);
  r.readAsText(file);
});

/** Export the plan as JSON, or import one: validated with the backup sanitizer, previewed, then applied on request. */
export default function PlanFileView({ pd, now, onDone }: Props) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { isDemo } = useAppData();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ParsedPlanFile | null>(null);
  const hasPlan = (pd.plan.diet?.days.length ?? 0) > 0 || (pd.plan.training?.days.length ?? 0) > 0;

  const picked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_PLAN_FILE_BYTES) { setPreview({ ok: false, error: 'tooLarge' }); return; }
    try {
      setPreview(parsePlanFile(await readText(file)));
    } catch {
      setPreview({ ok: false, error: 'notJson' });
    }
  };

  const apply = () => {
    if (!preview?.ok) return;
    void pd.setPlan((p) => applyImportedPlan(p, preview.plan));
    message.success(t('dietPlan.imported'));
    onDone();
  };

  const exportPlan = async () => {
    try {
      const text = JSON.stringify(buildPlanFile(pd.plan), null, 2);
      await fileStorage.saveTextBackup(text, backupFileName(brandSlug(), 'plan', dayKey(now), false), 'application/json');
      message.success(t('dietPlan.exported'));
    } catch {
      message.error(t('dietPlan.exportFailed'));
    }
  };

  return (
    <div className="ft-sheet" data-testid="plan-file">
      <section className="ft-sheet__group">
        <h3 className="ft-sheet__h">{t('dietPlan.importPlan')}</h3>
        <p className="ft-muted">{t('dietPlan.importHint')}</p>
        <input ref={input} type="file" accept=".json,application/json" hidden data-testid="plan-file-input" onChange={(e) => { void picked(e); }} />
        <Button icon={<UploadOutlined />} onClick={() => input.current?.click()} data-testid="plan-file-pick">{t('dietPlan.chooseFile')}</Button>
        {preview && !preview.ok && <div className="pp-fit__warn" role="alert" data-testid="plan-file-error">{t(`dietPlan.importErr_${preview.error}`)}</div>}
        {preview?.ok && (
          <div className="ft-calcard" data-testid="plan-file-preview">
            <strong>{t('dietPlan.previewTitle')}</strong>
            <ul className="fp-notes">
              <li>{t('dietPlan.previewDiet', { days: preview.counts.days, meals: preview.counts.meals, items: preview.counts.items })}</li>
              <li>{t('dietPlan.previewFoods', { count: preview.counts.foods })}</li>
              <li>{t('dietPlan.previewTraining', { days: preview.counts.trainingDays, exercises: preview.counts.exercises, weeks: preview.counts.cardioWeeks })}</li>
            </ul>
            {preview.dropped > 0 && <p className="ft-err" data-testid="plan-file-dropped">{t('dietPlan.previewDropped', { count: preview.dropped })}</p>}
            <p className="ft-muted">{t('dietPlan.previewReplace')}</p>
            {isDemo && <p className="ft-muted">{t('dietPlan.demoNote')}</p>}
            <div className="pp-form-actions">
              <Button onClick={() => setPreview(null)}>{t('common.cancel')}</Button>
              <Button type="primary" onClick={apply} data-testid="plan-file-apply">{t('dietPlan.replace')}</Button>
            </div>
          </div>
        )}
      </section>
      <section className="ft-sheet__group">
        <h3 className="ft-sheet__h">{t('dietPlan.exportPlan')}</h3>
        <p className="ft-muted">{t('dietPlan.exportHint')}</p>
        <Button icon={<DownloadOutlined />} disabled={!hasPlan} onClick={() => { void exportPlan(); }} data-testid="plan-file-export">{t('dietPlan.exportPlan')}</Button>
      </section>
    </div>
  );
}
