import { useState } from 'react';
import { Button, Input, Select } from 'antd';
import { useTranslation } from 'react-i18next';
import type { ExpenseGroup, IconToken, ToneToken } from '../../types';
import { groupDisplayName } from '../../utils/expenseGroups';
import { newId } from '../../utils/id';
import GroupStylePicker from './GroupStylePicker';
import { groupTone } from './groupVisuals';

export interface GroupSelectProps {
  groups: ExpenseGroup[];
  value: string | undefined;
  onChange: (groupId: string) => void;
  /** Called with the new group; the parent persists it. The select then picks it. */
  onCreate: (group: ExpenseGroup) => void;
}

const NEW_VALUE = '__new__';

/** Group field of the expense modal: a select of groups plus "New group..." that swaps in a small inline form. */
export default function GroupSelect({ groups, value, onChange, onCreate }: GroupSelectProps) {
  const { t } = useTranslation();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState<ToneToken>('a');
  const [icon, setIcon] = useState<IconToken>('wallet');

  const options = [
    ...groups.map((g) => ({
      value: g.id,
      label: (
        <span className="pp-exp-gopt" data-testid={`group-option-${g.id}`}>
          <span className={`pp-exp-gopt__dot pp-tone-${groupTone(g.color)}`} aria-hidden="true" />
          {groupDisplayName(g, t)}
        </span>
      ),
    })),
    { value: NEW_VALUE, label: <span className="pp-exp-gopt" data-testid="group-new">{t('expensesPage.groupNew')}</span> },
  ];

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const group: ExpenseGroup = { id: newId(), name: trimmed, color, icon, order: groups.reduce((m, g) => Math.max(m, g.order), -1) + 1 };
    onCreate(group);
    onChange(group.id);
    setCreating(false);
    setName('');
  };

  if (creating) {
    return (
      <div className="pp-exp-gnew" data-testid="group-new-form">
        <Input data-testid="group-new-name" aria-label={t('expensesPage.groupName')} placeholder={t('expensesPage.groupName')} value={name} maxLength={40} autoFocus
          onChange={(e) => setName(e.target.value)} onPressEnter={save} />
        <GroupStylePicker color={color} icon={icon} onColor={setColor} onIcon={setIcon} testPrefix="group-new" />
        <div className="pp-exp-gnew__actions">
          <Button onClick={() => setCreating(false)}>{t('common.cancel')}</Button>
          <Button type="primary" data-testid="group-new-save" disabled={!name.trim()} onClick={save}>{t('expensesPage.groupSaveNew')}</Button>
        </div>
      </div>
    );
  }

  return (
    <Select
      id="expense-group"
      data-testid="group-select"
      aria-label={t('expensesPage.groupField')}
      value={value}
      options={options}
      onChange={(v: string) => { if (v === NEW_VALUE) setCreating(true); else onChange(v); }}
    />
  );
}
