import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { DashboardOutlined, DownOutlined } from '@ant-design/icons';
import { AmountsEye, ThemeToggle, LogoutButton, ProfileButton } from './HeaderParts';
import NotificationBell from './NotificationBell';
import type { Account } from './useAccount';
import { groupForPath, navGroups, routeItem, visibleGroups } from './navConfig';
import { useAppData } from '../../context/AppContext';
import { disabledRoutes } from '../../utils/modules';
import { useNavMenuState } from './useNavMenu';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';

// Groups with a single child are plain links (no panel), so they are not part of the disclosure-menu state.
const GROUP_KEYS = navGroups.filter((g) => g.key !== 'dashboard' && g.children.length > 1).map((g) => g.key as string);

/** Desktop (> 768px) sticky top bar: avatar (opens Profile), logout, brand, Dashboard link, grouped menus, amounts eye, bell. No antd Menu. */
export default function TopNav({ account }: { account: Account }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { data } = useAppData();
  const groups = visibleGroups(disabledRoutes(data));
  const listRef = useRef<HTMLUListElement>(null);
  const menu = useNavMenuState(GROUP_KEYS);
  const onProfile = pathname.startsWith('/profile');
  const active = onProfile ? null : groupForPath(pathname);

  const { close } = menu;
  useEffect(() => { close(false); }, [pathname, close]);
  useSlidingIndicator(listRef, active);

  return (
    <header className="pp-topnav pp-spot" data-testid="topnav">
      <div className="pp-topnav__inner">
        <div className="pp-topnav__start">
          <ProfileButton account={account} testId="topnav-profile" />
          <LogoutButton account={account} testId="topnav-logout" />
          <button type="button" className="pp-topnav__brand" aria-label={t('nav.home')} onClick={() => navigate('/dashboard')}>
            <img src="/logo.png" alt="" width={32} height={32} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
            <span className="pp-topnav__name">{account.appName}</span>
          </button>
        </div>
        <nav aria-label={t('nav.primary')} className="pp-topnav__nav">
          <ul className="pp-topnav__list" ref={listRef} role="list">
            <span className="pp-navind" aria-hidden="true" />
            {groups.map((g) => {
              if (g.key === 'dashboard') {
                const here = pathname === '/dashboard';
                return (
                  <li key={g.key}>
                    <Link to="/dashboard" className={`pp-navitem${active === 'dashboard' ? ' is-active' : ''}`} data-nav-key="dashboard"
                      data-testid="topnav-link-dashboard" aria-current={here ? 'page' : undefined}>
                      <span className="pp-navitem__icon" aria-hidden="true"><DashboardOutlined /></span>
                      <span className="pp-navitem__label">{t('nav.dashboard')}</span>
                    </Link>
                  </li>
                );
              }
              const isActive = active === g.key;
              if (g.children.length === 1) {
                const to = g.children[0];
                return (
                  <li key={g.key}>
                    <Link to={to} className={`pp-navitem${isActive ? ' is-active' : ''}`} data-nav-key={g.key}
                      data-testid={`topnav-group-${g.key}`} aria-current={pathname === to ? 'page' : undefined}>
                      <span className="pp-navitem__icon" aria-hidden="true">{g.icon}</span>
                      <span className="pp-navitem__label">{t(g.labelKey)}</span>
                    </Link>
                  </li>
                );
              }
              const isOpen = menu.openKey === g.key;
              const panelId = `pp-navpanel-${g.key}`;
              const label = t(g.labelKey);
              return (
                <li key={g.key} className="pp-navgroup" {...menu.bind(g.key)}>
                  <button type="button" className={`pp-navitem${isActive ? ' is-active' : ''}`} data-nav-key={g.key} data-testid={`topnav-group-${g.key}`}
                    aria-haspopup="menu" aria-expanded={isOpen} aria-controls={panelId} aria-current={isActive ? 'true' : undefined}
                    onClick={() => menu.toggle(g.key)}>
                    <span className="pp-navitem__icon" aria-hidden="true">{g.icon}</span>
                    <span className="pp-navitem__label">{label}</span>
                    <DownOutlined className="pp-navitem__chev" aria-hidden="true" />
                  </button>
                  <div id={panelId} className="pp-navpanel" role="menu" aria-label={label} data-open={isOpen ? 'true' : 'false'}
                    data-testid={`topnav-panel-${g.key}`} inert={!isOpen}>
                    {g.children.map((r) => {
                      const item = routeItem(r);
                      const current = pathname === r;
                      return (
                        <button key={r} type="button" role="menuitem" className={`pp-menurow pp-menurow--lg${current ? ' is-current' : ''}`}
                          aria-current={current ? 'page' : undefined} data-testid={`topnav-item-${r}`} onClick={() => navigate(r)}>
                          <span className="pp-menurow__icon" aria-hidden="true">{item.icon}</span>{t(item.labelKey)}
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="pp-topnav__end">
          <ThemeToggle testId="topnav-theme" />
          <AmountsEye testId="topnav-eye" />
          <NotificationBell testId="topnav-bell" />
        </div>
      </div>
    </header>
  );
}
