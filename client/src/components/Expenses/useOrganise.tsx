import { useRef } from 'react';
import { App } from 'antd';
import { useTranslation } from 'react-i18next';
import { useAppData } from '../../context/AppContext';
import { applyGroupAssignments, clearGroupAssignments, migrateGroups, resolveGroups } from '../../utils/expenseGroups';

/** State and actions of the one-time "Organise expenses into groups" flow (shared by the expenses page and Settings). */
export function useOrganise() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { data, updateData } = useAppData();
  const dataRef = useRef(data);
  dataRef.current = data;
  const settings = data?.settings;
  const expenses = data?.expenses || [];
  const region2 = data?.indiaExpenses || [];
  const groups = resolveGroups(settings);
  const suggestions = migrateGroups(expenses, region2, groups);
  const migrated = !!settings?.expenseGroupsMigrated;

  const setMigrated = (value: boolean) => {
    if (settings) void updateData({ settings: { ...settings, expenseGroupsMigrated: value } });
  };

  const apply = (map: Record<string, string>) => {
    if (!settings) return;
    const next = applyGroupAssignments(expenses, region2, map);
    const names = Object.keys(map);
    const wasMigrated = migrated;
    void updateData({ expenses: next.expenses, indiaExpenses: next.region2, settings: { ...settings, expenseGroupsMigrated: true } });
    const key = 'organise-undo';
    const undo = () => {
      // Work on the CURRENT data (edits made during the undo window survive), not the arrays captured when Organise ran.
      const cur = dataRef.current;
      const back = clearGroupAssignments(cur?.expenses || [], cur?.indiaExpenses || [], names);
      void updateData({ expenses: back.expenses, indiaExpenses: back.region2, settings: { ...(cur?.settings || settings), expenseGroupsMigrated: wasMigrated } });
      message.destroy(key);
    };
    message.open({
      key,
      type: 'success',
      duration: 6,
      content: <button type="button" className="pp-exp-undo" data-testid="organise-undo" onClick={undo}>{t('expensesPage.organiseUndo')}</button>,
    });
  };

  return {
    groups,
    suggestions,
    /** Expenses (names) without a group. */
    ungroupedCount: suggestions.length,
    /** The banner shows while something is ungrouped and the user has not dismissed it for good. */
    showBanner: suggestions.length > 0 && !migrated,
    apply,
    never: () => setMigrated(true),
  };
}
