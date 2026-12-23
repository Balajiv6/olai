import type { KeyboardEvent, ReactNode } from 'react';
import { LeftOutlined, PlusOutlined, RightOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { Chip } from '../ui';

/**
 * Pushed detail screen of My Vault (iOS style): back chevron top-left, add button top-right in the nav bar,
 * large title, optional person filter, then inset grouped lists. Shared by Personal info, Credentials and Family.
 */
export function VaultScreen({ title, subtitle, onBack, onAdd, addLabel, addDisabled, extraActions, filter, children, testId }: {
  title: ReactNode;
  subtitle?: ReactNode;
  onBack: () => void;
  onAdd: () => void;
  addLabel: string;
  addDisabled?: boolean;
  /** Secondary nav-bar buttons (each needs an aria-label), shown before the add button. */
  extraActions?: ReactNode;
  filter?: ReactNode;
  children: ReactNode;
  testId: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="pp-subpage pp-vault" data-testid={testId}>
      <div className="pp-vnav">
        <button type="button" className="pp-vnav__btn pp-vnav__btn--back" data-testid="page-header-back" aria-label={t('common.back')} onClick={onBack}>
          <LeftOutlined aria-hidden="true" />
        </button>
        <div className="pp-vnav__actions">
          {extraActions}
          <button type="button" className="pp-vnav__btn pp-vnav__btn--add" data-testid="vault-add" aria-label={addLabel} disabled={addDisabled} onClick={onAdd}>
            <PlusOutlined aria-hidden="true" />
          </button>
        </div>
      </div>
      <h1 className="pp-vtitle">{title}</h1>
      {subtitle && <p className="pp-vsub">{subtitle}</p>}
      {filter}
      {children}
    </div>
  );
}

/** Person filter: "All" plus one chip per person tag. Hidden when there is nothing to filter. */
export function OwnerFilter({ owners, value, onChange }: { owners: string[]; value: string | null; onChange: (owner: string | null) => void }) {
  const { t } = useTranslation();
  if (owners.length < 2) return null;
  return (
    <div className="pp-vfilter" role="group" aria-label={t('settingsUi.filterPerson')} data-testid="vault-filter">
      <Chip selected={value === null} onClick={() => onChange(null)}>{t('settingsUi.filterAll')}</Chip>
      {owners.map((o) => <Chip key={o} selected={value === o} onClick={() => onChange(value === o ? null : o)}>{o}</Chip>)}
    </div>
  );
}

/** A titled inset grouped card holding cells. */
export function VaultGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="pp-vgroup">
      <h2 className="pp-vgroup__title" data-testid="section-title">{title}</h2>
      <div className="pp-vgroup__card">{children}</div>
    </section>
  );
}

/** One cell: tap anywhere opens the edit sheet; trailing icon buttons act on the record without opening it. */
export function VaultCell({ testId, leading, title, subtitle, detail, tags, actions, onClick }: {
  testId: string;
  leading: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Revealed or masked secret lines. */
  detail?: ReactNode;
  tags?: ReactNode;
  actions?: ReactNode;
  onClick: () => void;
}) {
  const onKey = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); }
  };
  return (
    <div className="pp-vcell" role="button" tabIndex={0} data-testid={testId} onClick={onClick} onKeyDown={onKey}>
      <span className="pp-vcell__lead" aria-hidden="true">{leading}</span>
      <div className="pp-vcell__main">
        <div className="pp-vcell__title">{title}</div>
        {subtitle && <div className="pp-vcell__sub">{subtitle}</div>}
        {detail}
        {tags && <div className="pp-chiprow">{tags}</div>}
      </div>
      {actions && <div className="pp-vcell__actions" data-testid={`${testId}-actions`} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>{actions}</div>}
      <RightOutlined className="pp-vcell__chev" aria-hidden="true" />
    </div>
  );
}
