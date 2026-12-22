import type { ReactNode } from 'react';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import SegmentedTabs, { type SegmentedTabsProps } from './SegmentedTabs';

export interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** At most one secondary icon button plus an overflow menu. */
  actions?: ReactNode;
  tabs?: SegmentedTabsProps;
  back?: () => void;
}

export default function PageHeader({ title, subtitle, actions, tabs, back }: PageHeaderProps) {
  const { t } = useTranslation();
  return (
    <header className="pp-pageheader" data-testid="page-header">
      {back && (
        <button type="button" className="pp-pageheader__back" data-testid="page-header-back" aria-label={t('common.back')} onClick={back}>
          <ArrowLeftOutlined />
        </button>
      )}
      <div className="pp-pageheader__text">
        <h1 className="pp-pageheader__title">{title}</h1>
        {subtitle && <p className="pp-pageheader__sub">{subtitle}</p>}
      </div>
      {actions && <div className="pp-pageheader__actions" data-testid="page-header-actions">{actions}</div>}
      {tabs && <div className="pp-pageheader__tabs"><SegmentedTabs {...tabs} /></div>}
    </header>
  );
}
