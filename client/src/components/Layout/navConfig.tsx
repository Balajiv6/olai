import type { ReactNode } from 'react';
import {
  DashboardOutlined, AimOutlined, WalletOutlined, BankOutlined, HeartOutlined, ScheduleOutlined, FileProtectOutlined,
} from '@ant-design/icons';
import { DumbbellIcon } from '../Fitness/FitnessIcons';

export interface NavRoute { key: string; icon: ReactNode; labelKey: string }
export type NavGroupKey = 'dashboard' | 'finance' | 'fitness' | 'productivity';
export interface NavGroup { key: NavGroupKey; icon: ReactNode; labelKey: string; children: string[] }

/** Single source of truth for navigation: used by TopNav (desktop), the tab bar and NavDrawer (mobile). */
export const allMenuItems: NavRoute[] = [
  { key: '/dashboard', icon: <DashboardOutlined />, labelKey: 'nav.dashboard' },
  { key: '/expenses', icon: <WalletOutlined />, labelKey: 'nav.expenses' },
  { key: '/savings', icon: <AimOutlined />, labelKey: 'nav.savings' },
  { key: '/loans', icon: <BankOutlined />, labelKey: 'nav.loans' },
  { key: '/fitness', icon: <DumbbellIcon />, labelKey: 'nav.fitness' },
  { key: '/planner', icon: <ScheduleOutlined />, labelKey: 'nav.productivity' },
  // Opened from Settings (My Vault); not a tab, so it is deliberately not part of navGroups.
  { key: '/documents', icon: <FileProtectOutlined />, labelKey: 'documents.navLabel' },
];

export const navGroups: NavGroup[] = [
  { key: 'dashboard', icon: <DashboardOutlined />, labelKey: 'nav.dashboard', children: ['/dashboard'] },
  { key: 'finance', icon: <WalletOutlined />, labelKey: 'nav.finance', children: ['/expenses', '/savings', '/loans'] },
  { key: 'fitness', icon: <HeartOutlined />, labelKey: 'nav.fitness', children: ['/fitness'] },
  { key: 'productivity', icon: <ScheduleOutlined />, labelKey: 'nav.productivity', children: ['/planner'] },
];

/** Nav groups without the routes of disabled optional modules (see utils/modules.ts). */
export function visibleGroups(disabled: string[]): NavGroup[] {
  return navGroups.map((g) => ({ ...g, children: g.children.filter((c) => !disabled.includes(c)) })).filter((g) => g.children.length > 0);
}

/** Reading order used for the route slide direction. Unknown paths have index -1 (no direction). */
export const routeOrder: string[] = [
  '/dashboard', '/expenses', '/savings', '/loans', '/fitness', '/planner', '/profile', '/documents',
];

export function routeIndex(pathname: string): number {
  return routeOrder.indexOf(pathname);
}

export const routeItem =(key: string): NavRoute => allMenuItems.find((i) => i.key === key)!;

export function groupForPath(pathname: string): NavGroupKey {
  const hit = navGroups.find((g) => g.children.some((r) => pathname === r || (r !== '/dashboard' && pathname.startsWith(`${r}/`))));
  if (hit) return hit.key;
  return pathname.startsWith('/fitness') ? 'fitness' : 'dashboard';
}
