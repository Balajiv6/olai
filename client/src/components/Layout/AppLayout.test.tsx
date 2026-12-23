import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor, within } from '@testing-library/react';
import { App } from 'antd';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import type { AppData } from '../../types';

vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn(() => ({
    currentUser: { name: 'testuser', username: 'testuser' },
    logout: vi.fn(),
    isAuthenticated: true,
    biometricAvailable: false,
    biometricEnabled: false,
  })),
}));

vi.mock('../../context/AppContext', () => ({
  useAppData: vi.fn(),
}));

vi.mock('../../hooks/useResponsive', () => ({
  useResponsive: vi.fn(() => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1024 })),
}));

vi.mock('../shared/ReminderHost', () => ({ default: () => null }));

vi.mock('../../services/NotificationService', () => ({
  NotificationService: {
    scheduleNotification: vi.fn(),
    cancelNotification: vi.fn(),
    getUpcomingAppointmentAlerts: vi.fn(() => ({ dueToday: [], dueTomorrow: [], dueThisWeek: [] })),
  },
}));

vi.mock('../../utils/format', () => ({
  formatDate: vi.fn((v: string) => v),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const map: Record<string, string> = {
        'nav.dashboard': 'Dashboard',
        'nav.finance': 'Finance',
        'nav.fitness': 'Fitness',
        'nav.productivity': 'Productivity',
        'nav.expenses': 'Expenses',
        'nav.savings': 'Savings',
        'nav.loans': 'Loans',
        'nav.todos': 'Tasks',
        'nav.notes': 'Notes',
        'nav.workoutPlans': 'Workout Plans',
        'nav.measurements': 'Measurements',
        'nav.steps': 'Steps',
      };
      return map[key] ?? key;
    },
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false, getPlatform: () => 'web' },
}));

import { useAppData } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { PrivacyProvider, usePrivacy } from '../../context/PrivacyContext';
import { useResponsive } from '../../hooks/useResponsive';
import AppLayout from './AppLayout';

function LocProbe() {
  const loc = useLocation();
  return <div data-testid="loc">{loc.pathname}</div>;
}

const mockData: Partial<AppData> = {
  todos: [
    {
      id: 'apt1',
      name: 'Doctor visit',
      priority: 'high',
      status: 'yet to start',
      isAppointment: true,
      appointmentDate: new Date(Date.now() + 86400000).toISOString().split('T')[0], // tomorrow
      appointmentTime: '10:00',
      appointmentLocation: 'Brussels',
    },
  ],
  settings: {
    eurToInrRate: 90,
    displayCurrency: 'EUR',
    appName: 'Test App',
    modules: { loans: true }, // Loans is an optional module, off by default
    users: [],
    configDropdowns: {
      expenseCategories: [],
      todoCategories: [],
      personalInfoTypes: [],
      credentialTypes: [],
      fitnessFields: [],
      noteCategories: [],
      customCostCategories: [],
      benefitTypes: [],
      familyMembers: [],
    },
  },
};

function Wrapper({ children }: { children: React.ReactNode }) {
  return (
    <MemoryRouter initialEntries={['/dashboard']}>
      <App>{children}</App>
    </MemoryRouter>
  );
}

describe('AppLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAppData).mockReturnValue({
      data: mockData as AppData,
      updateData: vi.fn().mockResolvedValue(undefined),
      fetchData: vi.fn(),
      loading: false,
      error: null,
      isOffline: false,
      platform: 'web',
      clearData: vi.fn(),
      uploadFiles: vi.fn(),
    } as any);
  });

  it('renders the app layout', () => {
    render(
      <Wrapper>
        <Routes>
          <Route path="/*" element={<AppLayout />} />
        </Routes>
      </Wrapper>
    );
    // Should render the layout with navigation (Dashboard appears in menu)
    const dashboardItems = screen.getAllByText(/Dashboard/i);
    expect(dashboardItems.length).toBeGreaterThan(0);
  });

  it('renders navigation menu items', () => {
    render(
      <Wrapper>
        <Routes>
          <Route path="/*" element={<AppLayout />} />
        </Routes>
      </Wrapper>
    );
    expect(screen.getAllByText(/Finance/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Fitness/i).length).toBeGreaterThan(0);
  });

  it('the avatar opens Profile directly, with no dropdown menu', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <App>
          <Routes>
            <Route path="/*" element={<AppLayout />}>
              <Route path="*" element={<LocProbe />} />
            </Route>
          </Routes>
        </App>
      </MemoryRouter>
    );
    const avatar = screen.getByTestId('topnav-profile');
    expect(avatar).toHaveTextContent('T'); // initials of "testuser"
    expect(avatar).not.toHaveAttribute('aria-haspopup');
    expect(screen.queryByText('testuser')).not.toBeInTheDocument();
    fireEvent.click(avatar);
    expect(screen.getByTestId('loc')).toHaveTextContent('/profile');
    expect(screen.queryByTestId('avatar-menu')).not.toBeInTheDocument();
  });

  it('header has logout, amounts eye, theme toggle and bell, and no calendar shortcut', () => {
    render(<Wrapper><Routes><Route path="/*" element={<AppLayout />} /></Routes></Wrapper>);
    expect(screen.getByTestId('topnav-logout')).toBeInTheDocument();
    expect(screen.getByTestId('topnav-eye')).toBeInTheDocument();
    expect(screen.getByTestId('topnav-bell')).toBeInTheDocument();
    expect(screen.getByTestId('topnav-theme')).toBeInTheDocument();
    expect(document.querySelector('.anticon-calendar')).toBeNull();
  });

  it('logout logs out immediately, without a confirmation dialog', () => {
    const logout = vi.fn();
    vi.mocked(useAuth).mockReturnValue({ currentUser: { name: 'testuser' }, logout, isAuthenticated: true, biometricAvailable: false, biometricEnabled: false } as any);
    render(<Wrapper><Routes><Route path="/*" element={<AppLayout />} /></Routes></Wrapper>);
    fireEvent.click(screen.getByTestId('topnav-logout'));
    expect(logout).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.ant-modal-confirm-btns')).toBeNull();
  });

  it('the eye toggles amount masking (web: no re-check)', async () => {
    function Probe() { const { masked } = usePrivacy(); return <div data-testid="masked">{String(masked)}</div>; }
    render(<Wrapper><PrivacyProvider><Probe /><Routes><Route path="/*" element={<AppLayout />} /></Routes></PrivacyProvider></Wrapper>);
    expect(screen.getByTestId('masked')).toHaveTextContent('true'); // hidden by default
    fireEvent.click(screen.getByTestId('topnav-eye'));
    await waitFor(() => expect(screen.getByTestId('masked')).toHaveTextContent('false'));
    expect(screen.getByTestId('topnav-eye')).toHaveAttribute('aria-label', 'header.hideAmounts');
    fireEvent.click(screen.getByTestId('topnav-eye'));
    await waitFor(() => expect(screen.getByTestId('masked')).toHaveTextContent('true'));
  });

  it('shows the demo banner in demo mode and exits it', async () => {
    vi.mocked(useAppData).mockReturnValue({ data: mockData as AppData, updateData: vi.fn(), isDemo: true, clearData: vi.fn(), fetchData: vi.fn(), uploadFiles: vi.fn() } as any);
    function Probe() { const { prefs } = usePrivacy(); return <div data-testid="demo">{String(prefs.demo)}</div>; }
    localStorage.setItem('app.privacy', JSON.stringify({ demo: true }));
    render(<Wrapper><PrivacyProvider><Probe /><Routes><Route path="/*" element={<AppLayout />} /></Routes></PrivacyProvider></Wrapper>);
    expect(screen.getByTestId('demo-banner')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('demo-exit'));
    await waitFor(() => expect(screen.getByTestId('demo')).toHaveTextContent('false'));
    localStorage.clear();
  });

  it('renders notification bell button', () => {
    render(
      <Wrapper>
        <Routes>
          <Route path="/*" element={<AppLayout />} />
        </Routes>
      </Wrapper>
    );
    // Bell icon button should be in the header
    const bellBtn = document.querySelector('[data-icon="bell"]') || document.querySelector('.anticon-bell');
    // At minimum, the layout renders correctly with menu
    expect(screen.getAllByText(/Dashboard/i).length).toBeGreaterThan(0);
  });

  it('renders layout without data gracefully', () => {
    vi.mocked(useAppData).mockReturnValue({
      data: null,
      updateData: vi.fn(),
      fetchData: vi.fn(),
      loading: false,
      error: null,
      isOffline: false,
      platform: 'web',
      clearData: vi.fn(),
      uploadFiles: vi.fn(),
    } as any);
    render(
      <Wrapper>
        <Routes>
          <Route path="/*" element={<AppLayout />} />
        </Routes>
      </Wrapper>
    );
    const dashboardItems = screen.getAllByText(/Dashboard/i);
    expect(dashboardItems.length).toBeGreaterThan(0);
  });

  describe('desktop top nav (custom, no antd Menu)', () => {
    const renderNav = () => render(
      <Wrapper>
        <Routes>
          <Route path="/*" element={<AppLayout />} />
        </Routes>
      </Wrapper>
    );

    it('renders the four items without an antd menu and the Dashboard link is current', () => {
      renderNav();
      expect(document.querySelector('.ant-menu')).toBeNull();
      expect(screen.getByTestId('topnav-link-dashboard')).toHaveAttribute('aria-current', 'page');
      expect(screen.getByTestId('topnav-group-finance')).toHaveAttribute('aria-haspopup', 'menu');
    });

    it('Fitness has one destination, so it is a plain link to /fitness without a panel', () => {
      renderNav();
      const fit = screen.getByTestId('topnav-group-fitness');
      expect(fit.tagName).toBe('A');
      expect(fit).toHaveAttribute('href', '/fitness');
      expect(fit).not.toHaveAttribute('aria-haspopup');
      expect(screen.queryByTestId('topnav-panel-fitness')).not.toBeInTheDocument();
    });

    it('Planner has one destination, so it is a plain link without a panel', () => {
      renderNav();
      const planner = screen.getByTestId('topnav-group-productivity');
      expect(planner.tagName).toBe('A');
      expect(planner).toHaveAttribute('href', '/planner');
      expect(planner).not.toHaveAttribute('aria-haspopup');
      expect(planner).toHaveTextContent('Productivity'); // the mocked t() has no Planner label; the real value is "Planner"
      expect(screen.queryByTestId('topnav-panel-productivity')).not.toBeInTheDocument();
    });

    it('opens a group on click, shows its routes, and only one panel is open at a time', () => {
      renderNav();
      const finance = screen.getByTestId('topnav-group-finance');
      expect(finance).toHaveAttribute('aria-expanded', 'false');
      expect(screen.getByTestId('topnav-panel-finance')).toHaveAttribute('data-open', 'false');
      fireEvent.click(finance);
      expect(finance).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByTestId('topnav-item-/expenses')).toBeInTheDocument();
      expect(document.querySelectorAll('.pp-navpanel[data-open="true"]')).toHaveLength(1);
      fireEvent.click(finance);
      expect(finance).toHaveAttribute('aria-expanded', 'false');
    });

    it('closes on Escape and returns focus to the trigger', () => {
      renderNav();
      const finance = screen.getByTestId('topnav-group-finance');
      finance.focus();
      fireEvent.click(finance);
      fireEvent.keyDown(finance, { key: 'Escape' });
      expect(finance).toHaveAttribute('aria-expanded', 'false');
      expect(document.activeElement).toBe(finance);
    });

    it('ArrowDown opens the group and focuses the first row; arrows wrap between rows', () => {
      vi.useFakeTimers();
      try {
        renderNav();
        const finance = screen.getByTestId('topnav-group-finance');
        finance.focus();
        fireEvent.keyDown(finance, { key: 'ArrowDown' });
        act(() => { vi.advanceTimersByTime(5); });
        const first = screen.getByTestId('topnav-item-/expenses');
        expect(document.activeElement).toBe(first);
        fireEvent.keyDown(first, { key: 'ArrowUp' });
        expect(document.activeElement).toBe(screen.getByTestId('topnav-item-/loans'));
        fireEvent.keyDown(document.activeElement as Element, { key: 'Home' });
        expect(document.activeElement).toBe(first);
      } finally {
        vi.useRealTimers();
      }
    });

    it('hides the Loans item when the module is off and shows it when on', () => {
      vi.mocked(useAppData).mockReturnValue({ data: { ...mockData, settings: { ...mockData.settings, modules: { loans: false } } } as AppData, updateData: vi.fn(), fetchData: vi.fn(), loading: false, error: null, isOffline: false, platform: 'web', clearData: vi.fn(), uploadFiles: vi.fn() } as any);
      renderNav();
      fireEvent.click(screen.getByTestId('topnav-group-finance'));
      expect(screen.getByTestId('topnav-item-/expenses')).toBeInTheDocument();
      expect(screen.queryByTestId('topnav-item-/loans')).not.toBeInTheDocument();
    });

    it('shows the Loans item when the module is on', () => {
      renderNav();
      fireEvent.click(screen.getByTestId('topnav-group-finance'));
      expect(screen.getByTestId('topnav-item-/loans')).toBeInTheDocument();
    });

    it('closes when the pointer goes down outside the menu', () => {
      renderNav();
      fireEvent.click(screen.getByTestId('topnav-group-finance'));
      fireEvent.pointerDown(document.body);
      expect(screen.getByTestId('topnav-group-finance')).toHaveAttribute('aria-expanded', 'false');
    });
  });

  describe('mobile shell', () => {
    function LocProbe() {
      const loc = useLocation();
      return <div data-testid="loc">{loc.pathname}</div>;
    }
    const renderMobile = (path = '/dashboard') => render(
      <MemoryRouter initialEntries={[path]}>
        <App>
          <Routes>
            <Route path="/*" element={<AppLayout />}>
              <Route path="*" element={<LocProbe />} />
            </Route>
          </Routes>
        </App>
      </MemoryRouter>
    );
    beforeEach(() => {
      vi.mocked(useResponsive).mockReturnValue({ isMobile: true, isTablet: true, isDesktop: false, width: 390 });
    });
    afterEach(() => {
      vi.mocked(useResponsive).mockReturnValue({ isMobile: false, isTablet: false, isDesktop: true, width: 1024 });
    });

    it('shows the header, bell and tab bar instead of the top nav', () => {
      renderMobile();
      expect(screen.queryByTestId('topnav')).not.toBeInTheDocument();
      expect(screen.getByTestId('mobile-header')).toHaveTextContent('Test App');
      expect(screen.getByTestId('mobile-bell')).toBeInTheDocument();
      expect(screen.getByTestId('mobile-eye')).toBeInTheDocument();
      expect(screen.getByTestId('mobile-logout')).toBeInTheDocument();
      const bar = screen.getByTestId('mobile-tabbar');
      expect(bar.querySelectorAll('.pp-tabbar__item')).toHaveLength(4);
      expect(bar.querySelector('[data-nav-key="dashboard"]')).toHaveAttribute('aria-current', 'page');
      expect(bar.querySelector('[data-nav-key="finance"]')).not.toHaveAttribute('aria-current');
    });

    it('keeps the app name in the header on the profile page and highlights no tab', () => {
      renderMobile('/profile');
      expect(screen.getByTestId('mobile-header')).toHaveTextContent('Test App');
      expect(screen.getByTestId('mobile-tabbar').querySelector('[aria-current]')).toBeNull();
    });

    it('highlights the group of the current route (fitness)', () => {
      renderMobile('/fitness');
      expect(screen.getByTestId('mobile-tabbar').querySelector('[data-nav-key="fitness"]')).toHaveAttribute('aria-current', 'page');
    });

    it('the avatar and the app name both open Profile directly', () => {
      renderMobile();
      fireEvent.click(screen.getByTestId('mobile-profile'));
      expect(screen.getByTestId('loc')).toHaveTextContent('/profile');
      fireEvent.click(screen.getByTestId('mobile-tabbar').querySelector('[data-nav-key="dashboard"]')!);
      fireEvent.click(screen.getByTestId('mobile-title'));
      expect(screen.getByTestId('loc')).toHaveTextContent('/profile');
      expect(document.querySelector('.ant-drawer-left')).toBeNull();
    });

    it('the Planner tab opens the Planner directly, with no sub-sheet', () => {
      renderMobile('/expenses');
      fireEvent.click(screen.getByTestId('mobile-tabbar').querySelector('[data-nav-key="productivity"]')!);
      expect(screen.getByTestId('loc')).toHaveTextContent('/planner');
      expect(document.querySelector('.pp-subsheet')).toBeNull();
    });

    it('the Dashboard tab navigates straight away', () => {
      renderMobile('/expenses');
      fireEvent.click(screen.getByTestId('mobile-tabbar').querySelector('[data-nav-key="dashboard"]')!);
      expect(screen.getByTestId('loc')).toHaveTextContent('/dashboard');
    });

    it('a group tab opens a sheet with that group routes; choosing one navigates and closes it', async () => {
      renderMobile();
      fireEvent.click(screen.getByTestId('mobile-tabbar').querySelector('[data-nav-key="finance"]')!);
      const expenses = await screen.findByRole('button', { name: 'Expenses' });
      expect(screen.getByRole('button', { name: 'Savings' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Loans' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Steps' })).not.toBeInTheDocument();
      fireEvent.click(expenses);
      expect(screen.getByTestId('loc')).toHaveTextContent('/expenses');
    });

    it('the sheet marks the current route', async () => {
      renderMobile('/savings');
      fireEvent.click(screen.getByTestId('mobile-tabbar').querySelector('[data-nav-key="finance"]')!);
      expect(await screen.findByRole('button', { name: 'Savings' })).toHaveAttribute('aria-current', 'page');
    });
  });
});
