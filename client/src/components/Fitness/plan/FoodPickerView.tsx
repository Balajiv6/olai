import { useMemo, useState } from 'react';
import { Button, Input, InputNumber } from 'antd';
import { MinusOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { Chip } from '../../ui';
import FormField from '../../shared/FormField';
import type { CustomFood } from '../../../types';
import { foodIndex, gramStep, itemTotals, roundTotals, searchFoods, servingsFromGrams, type Food } from '../../../utils/diet/foods';
import { PLAN_CAPS } from '../../../utils/diet/sanitize';
import { formatInt } from '../../../utils/format';

interface Props {
  customFoods: CustomFood[] | undefined;
  locale: string;
  initial?: { foodId: string; grams: number };
  onSave: (foodId: string, grams: number) => void;
  onRemove?: () => void;
  onAddCustom: (food: CustomFood) => void;
  makeId: () => string;
}

type Mode = { kind: 'search' } | { kind: 'amount'; food: Food } | { kind: 'custom' };

/** Search the food table, then set the grams with a stepper (pieces shown when the food has a serving size). */
export default function FoodPickerView({ customFoods, locale, initial, onSave, onRemove, onAddCustom, makeId }: Props) {
  const { t } = useTranslation();
  const index = useMemo(() => foodIndex(customFoods), [customFoods]);
  const start = initial ? index.get(initial.foodId) : undefined;
  const [mode, setMode] = useState<Mode>(start ? { kind: 'amount', food: start } : { kind: 'search' });
  const [query, setQuery] = useState('');
  const [grams, setGrams] = useState<number>(initial?.grams ?? 100);
  const n = (v: number) => formatInt(v, locale);
  const results = useMemo(() => searchFoods(query, customFoods, 60), [query, customFoods]);

  if (mode.kind === 'custom') {
    return <CustomFoodForm onCancel={() => setMode({ kind: 'search' })} onSave={(f) => { onAddCustom(f); setGrams(f.servingG ?? 100); setMode({ kind: 'amount', food: { ...f, custom: true } }); }} makeId={makeId} />;
  }

  if (mode.kind === 'amount') {
    const f = mode.food;
    const tot = roundTotals(itemTotals(f, grams));
    const pieces = servingsFromGrams(f, grams);
    const step = gramStep(grams);
    const valid = grams > 0 && grams <= PLAN_CAPS.grams;
    return (
      <div className="ft-sheet" data-testid="food-amount">
        <div className="ft-sheet__row">
          <strong>{f.name}</strong>
          {f.custom ? <Chip size="sm">{t('dietPlan.custom')}</Chip> : <Chip size="sm">{t('dietPlan.approximate')}</Chip>}
        </div>
        <div className="fp-stepper" role="group" aria-label={t('dietPlan.grams')}>
          <Button shape="circle" size="large" icon={<MinusOutlined />} aria-label={t('dietPlan.less')} data-testid="food-minus"
            onClick={() => setGrams((g) => Math.max(1, g - gramStep(g - 1)))} />
          <InputNumber
            value={grams} min={1} max={PLAN_CAPS.grams} step={step} inputMode="decimal" suffix="g" aria-label={t('dietPlan.grams')}
            data-testid="food-grams" onChange={(v) => setGrams(typeof v === 'number' && Number.isFinite(v) ? v : 0)}
          />
          <Button shape="circle" size="large" icon={<PlusOutlined />} aria-label={t('dietPlan.more')} data-testid="food-plus"
            onClick={() => setGrams((g) => Math.min(PLAN_CAPS.grams, g + step))} />
        </div>
        {pieces !== null && <p className="ft-muted" data-testid="food-pieces">{t('dietPlan.pieces', { count: pieces, grams: n(f.servingG ?? 0) })}</p>}
        <p className="fp-amount__tot" data-testid="food-totals">
          {`${n(tot.kcal)} kcal \u00b7 ${t('dietPlan.pShort')} ${n(tot.proteinG)} g \u00b7 ${t('dietPlan.cShort')} ${n(tot.carbsG)} g \u00b7 ${t('dietPlan.fShort')} ${n(tot.fatG)} g`}
        </p>
        <div className="pp-form-actions">
          {onRemove && <Button danger className="pp-form-actions__danger" onClick={onRemove} data-testid="food-remove">{t('common.delete')}</Button>}
          <Button onClick={() => setMode({ kind: 'search' })} data-testid="food-change">{t('dietPlan.changeFood')}</Button>
          <Button type="primary" disabled={!valid} onClick={() => onSave(f.id, Math.round(grams * 10) / 10)} data-testid="food-save">{t('common.save')}</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="ft-sheet" data-testid="food-search">
      <Input
        autoFocus allowClear prefix={<SearchOutlined aria-hidden="true" />} placeholder={t('dietPlan.searchFoods')} aria-label={t('dietPlan.searchFoods')}
        value={query} onChange={(e) => setQuery(e.target.value)} data-testid="food-query"
      />
      <ul className="fp-list" aria-label={t('dietPlan.foods')}>
        {results.map((f) => (
          <li key={f.id}>
            <button type="button" className="fp-row" data-testid={`food-pick-${f.id}`}
              onClick={() => { setGrams(f.servingG && f.servingG >= 20 ? f.servingG : 100); setMode({ kind: 'amount', food: f }); }}>
              <span className="fp-row__main">
                <span className="fp-row__name">{f.name}</span>
                <span className="fp-row__sub">{t('dietPlan.per100', { kcal: n(f.kcal), p: n(f.proteinG), c: n(f.carbsG), f: n(f.fatG) })}</span>
              </span>
              {f.custom && <Chip size="sm">{t('dietPlan.custom')}</Chip>}
            </button>
          </li>
        ))}
      </ul>
      {results.length === 0 && <p className="ft-muted" data-testid="food-none">{t('dietPlan.noFoods')}</p>}
      <p className="ft-muted">{t('dietPlan.approximateNote')}</p>
      <Button icon={<PlusOutlined />} onClick={() => setMode({ kind: 'custom' })} data-testid="food-custom-open">{t('dietPlan.addCustomFood')}</Button>
    </div>
  );
}

interface CustomProps { onSave: (f: CustomFood) => void; onCancel: () => void; makeId: () => string }

/** Name plus values per 100 g; the same limits as the import sanitizer. */
function CustomFoodForm({ onSave, onCancel, makeId }: CustomProps) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [v, setV] = useState<{ kcal: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null; servingG: number | null }>({ kcal: null, proteinG: null, carbsG: null, fatG: null, servingG: null });
  const [err, setErr] = useState('');

  const save = () => {
    const nm = name.trim().slice(0, PLAN_CAPS.name);
    if (!nm) { setErr(t('dietPlan.errName')); return; }
    const { kcal, proteinG, carbsG, fatG } = v;
    if ([kcal, proteinG, carbsG, fatG].some((x) => x === null)) { setErr(t('dietPlan.errValues')); return; }
    if ((kcal as number) > 900 || (proteinG as number) + (carbsG as number) + (fatG as number) > 100) { setErr(t('dietPlan.errPer100')); return; }
    onSave({ id: `c-${makeId()}`.slice(0, 40), name: nm, kcal: kcal as number, proteinG: proteinG as number, carbsG: carbsG as number, fatG: fatG as number, ...(v.servingG ? { servingG: v.servingG } : {}) });
  };
  const field = (k: keyof typeof v, label: string, max: number) => (
    <FormField label={label} htmlFor={`cf-${k}`}>
      <InputNumber id={`cf-${k}`} value={v[k]} min={0} max={max} step={0.1} inputMode="decimal" data-testid={`cf-${k}`}
        onChange={(x) => { setErr(''); setV({ ...v, [k]: typeof x === 'number' && Number.isFinite(x) ? x : null }); }} />
    </FormField>
  );
  return (
    <div className="ft-sheet fp-form" data-testid="food-custom">
      <FormField label={t('dietPlan.foodName')} htmlFor="cf-name" required>
        <Input id="cf-name" value={name} maxLength={PLAN_CAPS.name} onChange={(e) => { setErr(''); setName(e.target.value); }} data-testid="cf-name" />
      </FormField>
      <p className="ft-muted">{t('dietPlan.per100Hint')}</p>
      <div className="fp-grid">
        {field('kcal', t('dietPlan.kcal'), 900)}
        {field('proteinG', t('dietPlan.protein'), 100)}
        {field('carbsG', t('dietPlan.carbs'), 100)}
        {field('fatG', t('dietPlan.fat'), 100)}
        {field('servingG', t('dietPlan.servingG'), PLAN_CAPS.grams)}
      </div>
      {err && <span className="ft-err" role="alert" data-testid="cf-error">{err}</span>}
      <div className="pp-form-actions">
        <Button onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="primary" onClick={save} data-testid="cf-save">{t('common.save')}</Button>
      </div>
    </div>
  );
}
