import { useMemo, useState } from 'react';
import { Button, DatePicker, Input, InputNumber } from 'antd';
import { CheckCircleFilled } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import type { PlanStepKind } from '../../types';
import { ResponsiveModal } from '../ui';
import { buildTemplate, templatePreview, type TemplateKind, type TemplateStep } from '../../utils/goals';
import { monthLabel } from './goalText';

export interface TemplateSheetProps {
  /** The kind the steps get: amount for money goals, target for measured ones, step otherwise. */
  stepKind: PlanStepKind;
  /** Months default: this month to a year on. */
  defaultFromYm: string;
  unit?: string;
  locale: string;
  money?: (n: number) => string;
  onCreate: (steps: TemplateStep[], kind: PlanStepKind) => void;
  onClose: () => void;
}

const TEMPLATES: { id: TemplateKind; name: string; hint: string }[] = [
  { id: 'even', name: 'goals.tplEven', hint: 'goals.tplEvenHint' },
  { id: 'ramp', name: 'goals.tplRamp', hint: 'goals.tplRampHint' },
  { id: 'habit', name: 'goals.tplHabit', hint: 'goals.tplHabitHint' },
];

/** Build steps from a template (frame 15-E): even split, ramp up or a monthly habit, with a live preview. */
export default function TemplateSheet({ stepKind, defaultFromYm, unit, locale, money, onCreate, onClose }: TemplateSheetProps) {
  const { t } = useTranslation();
  const numeric = stepKind === 'amount' || stepKind === 'target';
  const [template, setTemplate] = useState<TemplateKind>(numeric ? 'even' : 'habit');
  const [fromYm, setFromYm] = useState(defaultFromYm);
  const [toYm, setToYm] = useState(dayjs(`${defaultFromYm}-01`).add(11, 'month').format('YYYY-MM'));
  const [total, setTotal] = useState<number | null>(null);
  const [first, setFirst] = useState<number | null>(null);
  const [last, setLast] = useState<number | null>(null);
  const [title, setTitle] = useState('');

  const steps = useMemo(
    () => buildTemplate({ template, stepKind, fromYm, toYm, total: total ?? 0, first: first ?? 0, last: last ?? first ?? 0, title }),
    [template, stepKind, fromYm, toYm, total, first, last, title],
  );
  const preview = templatePreview(steps);
  const fmt = (n: number | undefined) => (n === undefined ? '' : money && stepKind === 'amount' ? money(n) : `${n}${unit ? ` ${unit}` : ''}`);
  const options = numeric ? TEMPLATES.filter((x) => x.id !== 'habit') : TEMPLATES.filter((x) => x.id === 'habit');
  const needsTitle = !numeric;
  const canCreate = steps.length > 0 && (!needsTitle || title.trim().length > 0);
  const nameOf = (s: TemplateStep) => s.title || (s.value !== undefined ? `${s.value}${unit ? ` ${unit}` : ''}` : '');

  return (
    <ResponsiveModal
      open
      onClose={onClose}
      size="sm"
      testId="template-sheet"
      title={t('goals.buildFromTemplate')}
      footer={(
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="primary" disabled={!canCreate} data-testid="template-create" onClick={() => onCreate(steps.map((s) => ({ ...s, title: nameOf(s) })), stepKind)}>
            {t('goals.createSteps', { count: steps.length })}
          </Button>
        </>
      )}
    >
      <div className="gl-form">
        <div className="gl-kinds" role="radiogroup" aria-label={t('goals.template')}>
          {options.map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={template === o.id} className={`gl-kind${template === o.id ? ' is-on' : ''}`} data-testid={`template-${o.id}`} onClick={() => setTemplate(o.id)}>
              <span className="gl-kind__text"><b>{t(o.name)}</b><small>{t(o.hint)}</small></span>
              {template === o.id && <CheckCircleFilled className="gl-kind__tick" aria-hidden="true" />}
            </button>
          ))}
        </div>

        <div className="gl-field-row">
          <label className="gl-field"><span className="gl-field__label">{t('goals.from')}</span>
            <DatePicker picker="month" allowClear={false} value={dayjs(`${fromYm}-01`)} onChange={(d) => d && setFromYm(d.format('YYYY-MM'))} style={{ width: '100%' }} data-testid="template-from" />
          </label>
          <label className="gl-field"><span className="gl-field__label">{t('goals.to')}</span>
            <DatePicker picker="month" allowClear={false} value={dayjs(`${toYm}-01`)} onChange={(d) => d && setToYm(d.format('YYYY-MM'))} style={{ width: '100%' }} data-testid="template-to" />
          </label>
        </div>

        {numeric && template === 'even' && (
          <label className="gl-field"><span className="gl-field__label">{stepKind === 'amount' ? t('goals.totalAmount') : t('goals.finalValue')}</span>
            <InputNumber data-testid="template-total" style={{ width: '100%' }} min={0} value={total} onChange={setTotal} inputMode="decimal" />
          </label>
        )}
        {numeric && template === 'ramp' && (
          <div className="gl-field-row">
            <label className="gl-field"><span className="gl-field__label">{t('goals.firstMonth')}</span>
              <InputNumber data-testid="template-first" style={{ width: '100%' }} min={0} value={first} onChange={setFirst} inputMode="decimal" />
            </label>
            <label className="gl-field"><span className="gl-field__label">{t('goals.lastMonth')}</span>
              <InputNumber data-testid="template-last" style={{ width: '100%' }} min={0} value={last} onChange={setLast} inputMode="decimal" />
            </label>
          </div>
        )}
        {needsTitle && (
          <label className="gl-field"><span className="gl-field__label">{t('goals.stepTitle')}</span>
            <Input data-testid="template-title" value={title} maxLength={120} placeholder={t('goals.stepTitlePh')} onChange={(e) => setTitle(e.target.value)} />
          </label>
        )}

        <div className="gl-preview" data-testid="template-preview" aria-live="polite">
          <b>{t('goals.previewCount', { count: preview.count })}</b>
          {stepKind === 'amount' && preview.count > 0 && <span>{t('goals.previewTotal', { total: fmt(preview.total) })}</span>}
          {preview.first !== undefined && (
            <small>
              {monthLabel(steps[0].ym, locale)} {fmt(preview.first)} · {monthLabel(steps[Math.floor((steps.length - 1) / 2)].ym, locale)} {fmt(preview.mid)} · {monthLabel(steps[steps.length - 1].ym, locale)} {fmt(preview.last)}
            </small>
          )}
        </div>
        <p className="gl-hint">{t('goals.templateKeeps')}</p>
      </div>
    </ResponsiveModal>
  );
}
