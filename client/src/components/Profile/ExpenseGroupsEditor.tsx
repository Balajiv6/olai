import { useState } from 'react';
import { App, Button, Input, InputNumber } from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined, BgColorsOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useAppData } from '../../context/AppContext';
import type { ExpenseGroup } from '../../types';
import {
  countByGroup, DEFAULT_DUE_DAY, groupDisplayName, insertGroup, moveGroup, OTHER_GROUP_ID, rehomeGroup, resolveDueDay, resolveGroups,
} from '../../utils/expenseGroups';
import { newId } from '../../utils/id';
import GroupStylePicker from '../Expenses/GroupStylePicker';
import OrganiseSheet from '../Expenses/OrganiseSheet';
import FundingEditor from '../Expenses/FundingEditor';
import { benefitTypesOf, deriveSource } from '../../utils/expenseFunding';
import { groupIcon, groupTone } from '../Expenses/groupVisuals';
import { useOrganise } from '../Expenses/useOrganise';
import '../Expenses/expenses.css';

/** Settings > Expense groups: add, rename, reorder, colour, icon, due day and delete (items move to Other). */
export default function ExpenseGroupsEditor() {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const { data, updateData } = useAppData();
  const organise = useOrganise();
  const [styleOpen, setStyleOpen] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [organiseOpen, setOrganiseOpen] = useState(false);

  const settings = data?.settings;
  const expenses = data?.expenses || [];
  const region2 = data?.indiaExpenses || [];
  const groups = resolveGroups(settings);
  const counts = countByGroup(expenses, region2, groups);
  const defaultDay = resolveDueDay(settings);
  const incomeBenefits = benefitTypesOf(data?.income || []);

  if (!settings) return null;

  const saveGroups = (next: ExpenseGroup[]) => { void updateData({ settings: { ...settings, expenseGroups: next } }); };
  const patch = (id: string, change: Partial<ExpenseGroup>) => saveGroups(groups.map((g) => (g.id === id ? { ...g, ...change } : g)));

  const rename = (g: ExpenseGroup, value: string) => {
    const name = value.trim();
    if (!name || name === groupDisplayName(g, t)) return;
    patch(g.id, { name, nameKey: undefined });
  };

  const add = () => {
    const name = newName.trim();
    if (!name) return;
    saveGroups(insertGroup(groups, { id: newId(), name, color: 'a', icon: 'wallet', order: groups.length }));
    setNewName('');
  };

  const remove = (g: ExpenseGroup) => modal.confirm({
    title: t('expensesPage.groupDeleteLabel'),
    content: t('expensesPage.groupDeleteConfirm', { count: counts[g.id] ?? 0 }),
    okText: t('common.delete'),
    okButtonProps: { danger: true },
    cancelText: t('common.cancel'),
    onOk: () => {
      const moved = rehomeGroup(expenses, region2, g.id);
      const remaining = groups.filter((x) => x.id !== g.id).map((x, i) => ({ ...x, order: i }));
      void updateData({ expenses: moved.expenses, indiaExpenses: moved.region2, settings: { ...settings, expenseGroups: remaining } });
    },
  });

  return (
    <div className="pp-exp-geditor" data-testid="group-editor">
      <p className="pp-exp__hint">{t('expensesPage.groupsIntro')}</p>

      <div className="pp-exp__field">
        <label className="pp-exp__label" htmlFor="group-default-dueday">{t('expensesPage.groupDefaultDueDay')}</label>
        <InputNumber id="group-default-dueday" data-testid="group-default-dueday" min={1} max={28} precision={0} value={defaultDay}
          onChange={(v) => { if (v !== null) void updateData({ settings: { ...settings, expenseDueDay: v } }); }} />
        <span className="pp-exp__hint">{t('expensesPage.groupDueDayHint')}</span>
      </div>

      {organise.ungroupedCount > 0 && (
        <div className="pp-exp-list__organise">
          <span>{t('expensesPage.groupOrganiseHint')}</span>
          <button type="button" className="pp-exp-list__organisebtn" data-testid="group-organise-open" onClick={() => setOrganiseOpen(true)}>{t('expensesPage.groupOrganiseOpen')}</button>
        </div>
      )}

      <ul className="pp-exp-geditor__list" role="list">
        {groups.map((g, i) => {
          const name = groupDisplayName(g, t);
          const isOther = g.id === OTHER_GROUP_ID;
          return (
            <li key={g.id} className="pp-exp-geditor__row" data-testid={`group-row-${g.id}`}>
              <div className="pp-exp-geditor__main">
                <div className="pp-exp-geditor__move">
                  <button type="button" className="pp-iconbtn" data-testid={`group-up-${g.id}`} aria-label={`${t('expensesPage.groupUp')}: ${name}`} disabled={i === 0}
                    onClick={() => saveGroups(moveGroup(groups, g.id, -1))}><ArrowUpOutlined /></button>
                  <button type="button" className="pp-iconbtn" data-testid={`group-down-${g.id}`} aria-label={`${t('expensesPage.groupDown')}: ${name}`} disabled={i === groups.length - 1}
                    onClick={() => saveGroups(moveGroup(groups, g.id, 1))}><ArrowDownOutlined /></button>
                </div>
                <span className={`pp-exp-ghead__tile pp-tone-${groupTone(g.color)}`} aria-hidden="true">{groupIcon(g.icon)}</span>
                <Input
                  key={`${g.id}-${name}`}
                  data-testid={`group-name-${g.id}`}
                  aria-label={t('expensesPage.groupName')}
                  defaultValue={name}
                  maxLength={40}
                  onBlur={(e) => rename(g, e.target.value)}
                  onPressEnter={(e) => rename(g, e.currentTarget.value)}
                />
                <button type="button" className="pp-iconbtn" data-testid={`group-style-${g.id}`} aria-expanded={styleOpen === g.id}
                  aria-label={`${t('expensesPage.groupColor')}: ${name}`} onClick={() => setStyleOpen(styleOpen === g.id ? null : g.id)}><BgColorsOutlined /></button>
                <button type="button" className="pp-iconbtn" data-testid={`group-delete-${g.id}`} aria-label={`${t('expensesPage.groupDeleteLabel')}: ${name}`} disabled={isOther}
                  onClick={() => remove(g)}><DeleteOutlined /></button>
              </div>
              <div className="pp-exp-geditor__meta">
                <span className="pp-exp__hint">{t('expensesPage.groupItems', { count: counts[g.id] ?? 0 })}</span>
                <label className="pp-exp-geditor__due">
                  <span className="pp-exp__hint">{t('expensesPage.groupDueDay')}</span>
                  <InputNumber data-testid={`group-dueday-${g.id}`} aria-label={`${t('expensesPage.groupDueDay')}: ${name}`} min={1} max={28} precision={0}
                    placeholder={String(defaultDay || DEFAULT_DUE_DAY)} value={g.dueDay ?? null}
                    onChange={(v) => patch(g.id, { dueDay: v === null ? undefined : v })} />
                </label>
              </div>
              <div className="pp-exp-geditor__fund">
                <span className="pp-exp__hint">{t('expensesPage.fundingDefaultFor')}</span>
                {incomeBenefits.length === 0 ? (
                  <span className="pp-exp__hint">{t('expensesPage.fundingNoBenefits')}</span>
                ) : (
                  <FundingEditor idPrefix={`group-${g.id}`} showModes mode={deriveSource(g.funding ?? [])} shares={g.funding ?? []} benefitTypes={incomeBenefits}
                    onChange={(_mode, shares) => patch(g.id, { funding: shares.length > 0 ? shares : undefined })} />
                )}
              </div>
              {styleOpen === g.id && (
                <GroupStylePicker color={g.color} icon={g.icon} testPrefix={`group-${g.id}`}
                  onColor={(c) => patch(g.id, { color: c })} onIcon={(ic) => patch(g.id, { icon: ic })} />
              )}
            </li>
          );
        })}
      </ul>

      <div className="pp-exp-geditor__add">
        <Input data-testid="group-add-name" aria-label={t('expensesPage.groupName')} placeholder={t('expensesPage.groupName')} value={newName} maxLength={40}
          onChange={(e) => setNewName(e.target.value)} onPressEnter={add} />
        <Button icon={<PlusOutlined />} data-testid="group-add" disabled={!newName.trim()} onClick={add}>{t('expensesPage.groupAdd')}</Button>
      </div>

      <OrganiseSheet
        open={organiseOpen}
        onClose={() => setOrganiseOpen(false)}
        groups={groups}
        suggestions={organise.suggestions}
        onApply={(map) => { organise.apply(map); setOrganiseOpen(false); }}
        onNever={organise.never}
      />
    </div>
  );
}
