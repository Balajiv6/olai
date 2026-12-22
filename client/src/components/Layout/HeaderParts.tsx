import { App } from 'antd';
import { EyeInvisibleOutlined, EyeOutlined, LogoutOutlined, MoonOutlined, SunOutlined } from '@ant-design/icons';
import { useTheme } from '../../context/ThemeContext';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AccountAvatar } from './AccountAvatar';
import type { Account } from './useAccount';
import { usePrivacy } from '../../context/PrivacyContext';

/** The avatar opens Profile directly (no menu). */
export function ProfileButton({ account, testId = 'header-profile' }: { account: Account; testId?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <button type="button" className="pp-avatarbtn" aria-label={t('header.openProfile')} data-testid={testId} onClick={() => navigate('/profile')}>
      <AccountAvatar account={account} size={40} />
    </button>
  );
}

/** Small separate logout button; always asks before logging out. */
export function LogoutButton({ account, testId = 'header-logout' }: { account: Account; testId?: string }) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const ask = () => modal.confirm({
    title: t('header.logoutTitle'),
    content: t('header.logoutBody', { appName: account.appName }),
    okText: t('header.logout'),
    cancelText: t('common.cancel'),
    okButtonProps: { danger: true },
    onOk: () => account.logout(),
  });
  return (
    <button type="button" className="pp-iconbtn pp-iconbtn--sm" aria-label={t('header.logout')} data-testid={testId} onClick={ask}>
      <LogoutOutlined />
    </button>
  );
}

/** Sun/moon toggle: flips between light and dark (the full choice, incl. System, lives in Profile > Appearance). */
export function ThemeToggle({ testId = 'header-theme' }: { testId?: string }) {
  const { t } = useTranslation();
  const { isDark, update } = useTheme();
  return (
    <button type="button" className="pp-iconbtn" aria-label={isDark ? t('header.switchToLight') : t('header.switchToDark')}
      data-testid={testId} onClick={() => update({ mode: isDark ? 'light' : 'dark' })}>
      {isDark ? <SunOutlined /> : <MoonOutlined />}
    </button>
  );
}

/** Eye toggle for privacy mode: shows or hides every amount (re-check on the phone, direct on web). */
export function AmountsEye({ testId = 'header-eye' }: { testId?: string }) {
  const { t } = useTranslation();
  const { masked, toggleReveal } = usePrivacy();
  return (
    <button type="button" className="pp-iconbtn" aria-label={masked ? t('header.showAmounts') : t('header.hideAmounts')} aria-pressed={!masked}
      data-testid={testId} onClick={() => { void toggleReveal(); }}>
      {masked ? <EyeInvisibleOutlined /> : <EyeOutlined />}
    </button>
  );
}
