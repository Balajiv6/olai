import { FilePdfOutlined } from '@ant-design/icons';
import { Button, Switch } from 'antd';
import { useTranslation } from 'react-i18next';
import { Chip } from '../ui';
import { activeFilterCount, type BoardFilters } from '../../utils/todoView';

export interface FilterPanelProps {
  filters: BoardFilters;
  onChange: (next: BoardFilters) => void;
  categories: string[];
  /** Tasks tab only. */
  showBlocked: boolean;
  onExport: () => void;
}

/** Filter controls shared by the desktop popover and the phone sheet (design spec 18.2). */
export default function FilterPanel({ filters, onChange, categories, showBlocked, onExport }: FilterPanelProps) {
  const { t } = useTranslation();
  const priorities: Array<{ v: BoardFilters['priority']; label: string }> = [
    { v: 'all', label: t('planner.filterAll') },
    { v: 'high', label: t('todoPage.priorityHigh') },
    { v: 'medium', label: t('todoPage.priorityMedium') },
    { v: 'low', label: t('todoPage.priorityLow') },
  ];
  return (
    <div className="pp-kb-filters" data-testid="planner-filter-pop">
      <div className="pp-kb-filters__group" role="group" aria-label={t('planner.filterPriority')}>
        <div className="pp-kb-filters__label">{t('planner.filterPriority')}</div>
        <div className="pp-kb-filters__chips">
          {priorities.map((p) => (
            <span key={p.v} data-testid={`filter-priority-${p.v}`}>
              <Chip selected={filters.priority === p.v} onClick={() => onChange({ ...filters, priority: p.v })}>{p.label}</Chip>
            </span>
          ))}
        </div>
      </div>
      {categories.length > 0 && (
        <div className="pp-kb-filters__group" role="group" aria-label={t('planner.filterCategory')}>
          <div className="pp-kb-filters__label">{t('planner.filterCategory')}</div>
          <div className="pp-kb-filters__chips">
            <span data-testid="filter-category-all">
              <Chip selected={!filters.category} onClick={() => onChange({ ...filters, category: '' })}>{t('planner.filterAll')}</Chip>
            </span>
            {categories.map((c) => (
              <span key={c} data-testid={`filter-category-${c}`}>
                <Chip selected={filters.category === c} onClick={() => onChange({ ...filters, category: filters.category === c ? '' : c })}>{c}</Chip>
              </span>
            ))}
          </div>
        </div>
      )}
      {showBlocked && (
        <label className="pp-kb-filters__switch">
          <span>{t('planner.blockedOnly')}</span>
          <Switch checked={filters.blockedOnly} onChange={(v) => onChange({ ...filters, blockedOnly: v })} data-testid="filter-blocked-only" />
        </label>
      )}
      <div className="pp-kb-filters__foot">
        <Button icon={<FilePdfOutlined />} data-testid="todo-export-pdf" title={t('planner.keyHint')} onClick={onExport}>{t('todoPage.exportPdf')}</Button>
        <Button disabled={activeFilterCount(filters) === 0} data-testid="filter-clear" onClick={() => onChange({ ...filters, priority: 'all', category: '', blockedOnly: false, day: null })}>
          {t('planner.clearFilters')}
        </Button>
      </div>
    </div>
  );
}
