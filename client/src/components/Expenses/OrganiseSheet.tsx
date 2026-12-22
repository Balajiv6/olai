import { useMemo, useState } from 'react';
import { Button, Select } from 'antd';
import { useTranslation } from 'react-i18next';
import type { ExpenseGroup } from '../../types';
import { groupDisplayName } from '../../utils/expenseGroups';
import { Chip, ResponsiveModal } from '../ui';

export interface OrganiseSuggestion { name: string; suggested: string; confident: boolean }

export interface OrganiseSheetProps {
  open: boolean;
  onClose: () => void;
  groups: ExpenseGroup[];
  suggestions: OrganiseSuggestion[];
  /** Apply a name -> group id map (the parent writes it and shows the undo toast). */
  onApply: (map: Record<string, string>) => void;
  /** "Don't ask again". */
  onNever: () => void;
}

/** One-time sheet: accept every suggested group in one tap, or review them one by one. */
export default function OrganiseSheet({ open, onClose, groups, suggestions, onApply, onNever }: OrganiseSheetProps) {
  const { t } = useTranslation();
  const [reviewing, setReviewing] = useState(false);
  const [choice, setChoice] = useState<Record<string, string>>({});

  const nameOf = (id: string) => { const g = groups.find((x) => x.id === id); return g ? groupDisplayName(g, t) : id; };
  const suggestedMap = useMemo(() => Object.fromEntries(suggestions.map((s) => [s.name, s.suggested])), [suggestions]);
  const summary = useMemo(() => groups
    .map((g) => ({ group: g, names: suggestions.filter((s) => s.suggested === g.id).map((s) => s.name) }))
    .filter((x) => x.names.length > 0), [groups, suggestions]);

  const close = () => { setReviewing(false); setChoice({}); onClose(); };
  const apply = (map: Record<string, string>) => { onApply(map); setReviewing(false); setChoice({}); };

  return (
    <ResponsiveModal
      open={open}
      onClose={close}
      title={t('expensesPage.organiseTitle')}
      testId="organise-sheet"
      footer={(
        <>
          <Button data-testid="organise-skip" onClick={close}>{t('expensesPage.organiseSkip')}</Button>
          <Button data-testid="organise-never" onClick={() => { onNever(); close(); }}>{t('expensesPage.organiseNever')}</Button>
          <span className="pp-exp__footer-spacer" />
          {reviewing ? (
            <Button type="primary" data-testid="organise-save" onClick={() => apply({ ...suggestedMap, ...choice })}>{t('common.save')}</Button>
          ) : (
            <>
              <Button data-testid="organise-review" onClick={() => setReviewing(true)}>{t('expensesPage.organiseReview')}</Button>
              <Button type="primary" data-testid="organise-accept-all" onClick={() => apply(suggestedMap)}>{t('expensesPage.organiseAccept')}</Button>
            </>
          )}
        </>
      )}
    >
      <div className="pp-exp-org">
        <p className="pp-exp__hint">{t('expensesPage.organiseHelp')}</p>
        {reviewing ? (
          <ul className="pp-exp-org__list" role="list">
            {suggestions.map((s) => (
              <li key={s.name} className="pp-exp-org__item">
                <span className="pp-exp-org__name">
                  {s.name}
                  {!s.confident && <Chip size="sm" tone="warn">{t('expensesPage.organiseCheck')}</Chip>}
                </span>
                <Select
                  data-testid={`organise-select-${s.name}`}
                  aria-label={t('expensesPage.organiseFor', { name: s.name })}
                  value={choice[s.name] ?? s.suggested}
                  options={groups.map((g) => ({ value: g.id, label: groupDisplayName(g, t) }))}
                  onChange={(v: string) => setChoice((p) => ({ ...p, [s.name]: v }))}
                />
              </li>
            ))}
          </ul>
        ) : (
          <ul className="pp-exp-org__list" role="list" data-testid="organise-summary">
            {summary.map(({ group, names }) => (
              <li key={group.id} className="pp-exp-org__item pp-exp-org__item--sum">
                <b>{nameOf(group.id)}</b>
                <span>{names.join(', ')}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </ResponsiveModal>
  );
}
