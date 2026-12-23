import { createContext, useContext, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Badge, Dropdown, type MenuProps } from 'antd';
import { FilterOutlined, LeftOutlined, PlusOutlined, RightOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

/** Set when a vault screen renders inside a bottom sheet: `slot` is the sheet's fixed header, where the action icons are portaled. */
export const VaultSheetContext = createContext<{ slot: HTMLElement | null } | null>(null);

/**
 * Detail screen of My Vault. In a sheet the add / PDF / filter icons live in the fixed sheet header and only the
 * content scrolls; standalone (pushed) it has its own nav bar. Shared by Personal info, Credentials and Family.
 */
export function VaultScreen({ title, subtitle, onBack, onAdd, addLabel, addDisabled, extraActions, filter, children, testId }: {
  title: ReactNode;
  subtitle?: ReactNode;
  onBack: () => void;
  onAdd: () => void;
  addLabel: string;
  addDisabled?: boolean;
  /** Secondary header buttons (each needs an aria-label), shown before the add button. */
  extraActions?: ReactNode;
  /** Person filter icon button (see OwnerFilter), shown first. */
  filter?: ReactNode;
  children: ReactNode;
  testId: string;
}) {
  const { t } = useTranslation();
  const sheet = useContext(VaultSheetContext);
  const actions = (
    <>
      {filter}
      {extraActions}
      <button type="button" className="pp-vnav__btn pp-vnav__btn--add" data-testid="vault-add" aria-label={addLabel} disabled={addDisabled} onClick={onAdd}>
        <PlusOutlined aria-hidden="true" />
      </button>
    </>
  );
  return (
    <div className="pp-subpage pp-vault" data-testid={testId}>
      {sheet ? (sheet.slot && createPortal(actions, sheet.slot)) : (
        <div className="pp-vnav">
          <button type="button" className="pp-vnav__btn pp-vnav__btn--back" data-testid="page-header-back" aria-label={t('common.back')} onClick={onBack}>
            <LeftOutlined aria-hidden="true" />
          </button>
          <div className="pp-vnav__actions">{actions}</div>
        </div>
      )}
      {!sheet && <h1 className="pp-vtitle">{title}</h1>}
      {subtitle && <p className="pp-vsub">{subtitle}</p>}
      {children}
    </div>
  );
}

/** Person filter: one icon button with an active dot; opens a menu with All, each person tag (also removed tags still in use). Hidden when there is nothing to filter. */
export function OwnerFilter({ owners, value, onChange }: { owners: string[]; value: string | null; onChange: (owner: string | null) => void }) {
  const { t } = useTranslation();
  if (owners.length < 2) return null;
  const ALL = '__all__';
  const items: MenuProps['items'] = [
    { key: ALL, label: t('settingsUi.filterAll') },
    ...owners.map((o) => ({ key: `o:${o}`, label: o })),
  ];
  return (
    <Dropdown
      trigger={['click']}
      placement="bottomRight"
      menu={{
        items,
        selectable: true,
        selectedKeys: [value === null ? ALL : `o:${value}`],
        onClick: ({ key }) => onChange(key === ALL ? null : String(key).slice(2)),
      }}
    >
      <button type="button" className="pp-vnav__btn" data-testid="vault-filter" aria-label={t('settingsUi.filterPerson')} aria-haspopup="menu">
        <Badge dot={value !== null} offset={[-2, 2]}><FilterOutlined aria-hidden="true" style={{ fontSize: 20, color: 'inherit' }} /></Badge>
      </button>
    </Dropdown>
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
