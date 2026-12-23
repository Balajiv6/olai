import { useEffect, useRef, useState } from 'react';
import { Drawer } from 'antd';
import { useTranslation } from 'react-i18next';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useResponsive } from '../../hooks/useResponsive';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';
import { installOriginTracker, installSpotlight } from '../../utils/motion';
import ReminderHost from '../shared/ReminderHost';
import TopNav from './TopNav';
import NotificationBell from './NotificationBell';
import RouteTransition from './RouteTransition';
import { AmountsEye, ThemeToggle, LogoutButton, ProfileButton } from './HeaderParts';
import { useAppData } from '../../context/AppContext';
import { usePrivacy } from '../../context/PrivacyContext';
import { useAccount } from './useAccount';
import { groupForPath, routeItem, visibleGroups, type NavGroupKey } from './navConfig';
import { disabledRoutes } from '../../utils/modules';
import './layout.css';

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isDesktop } = useResponsive();
  const { t } = useTranslation();
  const account = useAccount();
  const [subSheetOpen, setSubSheetOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState<NavGroupKey>('dashboard');

  const tabbarRef = useRef<HTMLElement>(null);
  const onProfile = location.pathname.startsWith('/profile');
  const currentGroupKey = onProfile ? null : groupForPath(location.pathname);
  useSlidingIndicator(tabbarRef, isDesktop ? null : currentGroupKey);
  useEffect(() => {
    const offSpot = installSpotlight();
    const offOrigin = installOriginTracker();
    return () => { offSpot(); offOrigin(); };
  }, []);
  const { isDemo, data } = useAppData();
  const navGroups = visibleGroups(disabledRoutes(data));
  const { setPrefs } = usePrivacy();
  const activeItems = navGroups.find((g) => g.key === activeGroup)?.children || [];

  const onGroupClick = (key: NavGroupKey) => {
    if (key === 'dashboard') { navigate('/dashboard'); setSubSheetOpen(false); return; }
    const only = navGroups.find((g) => g.key === key)?.children;
    if (only && only.length === 1) { navigate(only[0]); setSubSheetOpen(false); return; } // a single destination needs no sub-sheet
    setActiveGroup(key);
    setSubSheetOpen(true);
  };

  return (
    <div className="pp-shell">
      {isDesktop ? (
        <TopNav account={account} />
      ) : (
        <header className="pp-mheader" data-testid="mobile-header">
          <div className="pp-mheader__side">
            <ProfileButton account={account} testId="mobile-profile" />
            <LogoutButton account={account} testId="mobile-logout" />
          </div>
          <button type="button" className="pp-mheader__title" data-testid="mobile-title" onClick={() => navigate('/profile')}>{account.appName}</button>
          <div className="pp-mheader__side pp-mheader__side--end">
            <ThemeToggle testId="mobile-theme" />
            <AmountsEye testId="mobile-eye" />
            <NotificationBell testId="mobile-bell" />
          </div>
        </header>
      )}

      {isDemo && (
        <div className="pp-demobanner" role="status" data-testid="demo-banner">
          <span>{t('header.demoBanner')}</span>
          <button type="button" onClick={() => { void setPrefs({ demo: false }); }} data-testid="demo-exit">{t('header.demoExit')}</button>
        </div>
      )}

      <main className={isDesktop ? 'pp-page' : 'pp-page pp-page--mobile'}>
        <ReminderHost />
        <RouteTransition><Outlet /></RouteTransition>
      </main>

      {!isDesktop && (
        <>
          <nav className="pp-tabbar" ref={tabbarRef} data-testid="mobile-tabbar" aria-label={t('nav.primary')}>
            <span className="pp-navind pp-navind--tab" aria-hidden="true" />
            {navGroups.map((group) => {
              const isActive = currentGroupKey === group.key;
              return (
                <button key={group.key} type="button" className={`pp-tabbar__item${isActive ? ' is-active' : ''}`} data-nav-key={group.key}
                  aria-current={isActive ? 'page' : undefined} onClick={() => onGroupClick(group.key)}>
                  <span className="pp-tabbar__pill"><span aria-hidden="true" className="pp-tabbar__icon">{group.icon}</span></span>
                  <span className="pp-tabbar__label">{t(group.labelKey)}</span>
                </button>
              );
            })}
          </nav>

          <Drawer
            placement="bottom" open={subSheetOpen} onClose={() => setSubSheetOpen(false)} title={null} closable={false}
            rootClassName="pp-subsheet" styles={{ body: { padding: 0 }, wrapper: { height: 'auto', borderRadius: '24px 24px 0 0', overflow: 'hidden' } }}
          >
            <div className="pp-subsheet__handle"><span /></div>
            <h2 className="pp-navdrawer__label pp-subsheet__label">{t(navGroups.find((g) => g.key === activeGroup)?.labelKey ?? 'nav.fitness')}</h2>
            <div className="pp-subsheet__list">
              {activeItems.map((r) => {
                const item = routeItem(r);
                const current = location.pathname === r;
                return (
                  <button key={r} type="button" className={`pp-menurow pp-menurow--lg${current ? ' is-current' : ''}`} aria-current={current ? 'page' : undefined}
                    onClick={() => { navigate(r); setSubSheetOpen(false); }}>
                    <span className="pp-menurow__icon" aria-hidden="true">{item.icon}</span>{t(item.labelKey)}
                  </button>
                );
              })}
            </div>
          </Drawer>
        </>
      )}

    </div>
  );
}
