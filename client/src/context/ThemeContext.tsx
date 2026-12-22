import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ConfigProvider, theme as antdTheme } from 'antd';
import { readMigrated } from '../utils/legacyStorage';

export type ThemeMode = 'dark' | 'light' | 'auto';
export type VesselSkinId = 'pouch' | 'jar';
export type HeroStyleId = 'pouch' | 'rings' | 'tiles';
export type NavStyleId = 'glossy' | 'focus' | 'classic';

/** `onAccent` is the text colour that stays readable (>= 4.5:1) on the accent gradient. */
export interface Palette { id: string; name: string; a: string; a2: string; onAccent: string }

const ON_LIGHT = '#ffffff';
const ON_DARK = '#0b1220';

export const PALETTES: Palette[] = [
  { id: 'ember', name: 'Ember', a: '#fb923c', a2: '#f43f5e', onAccent: ON_LIGHT },
  { id: 'sky', name: 'Sky', a: '#38bdf8', a2: '#818cf8', onAccent: ON_DARK },
  { id: 'teal', name: 'Teal', a: '#2dd4bf', a2: '#38bdf8', onAccent: ON_DARK },
  { id: 'violet', name: 'Violet', a: '#a78bfa', a2: '#f472b6', onAccent: ON_LIGHT },
  { id: 'mint', name: 'Mint', a: '#34d399', a2: '#22d3ee', onAccent: ON_DARK },
  { id: 'gold', name: 'Gold', a: '#fbbf24', a2: '#f97316', onAccent: ON_DARK },
  { id: 'rose', name: 'Rose', a: '#fb7185', a2: '#a78bfa', onAccent: ON_LIGHT },
  { id: 'steel', name: 'Steel', a: '#94a3b8', a2: '#64748b', onAccent: ON_DARK },
];

export interface ThemeConfig { mode: ThemeMode; palette: string; skin: VesselSkinId; hero: HeroStyleId; navStyle: NavStyleId }

/** Appearance follows the system (light or dark) until the user picks one. */
export const DEFAULT_THEME: ThemeConfig = { mode: 'auto', palette: 'ember', skin: 'pouch', hero: 'pouch', navStyle: 'glossy' };
export const THEME_STORAGE_KEY = 'olai.theme';
const LEGACY_THEME_STORAGE_KEY = 'pp.theme';

const MODES: ThemeMode[] = ['dark', 'light', 'auto'];
const SKINS: VesselSkinId[] = ['pouch', 'jar'];
const HEROES: HeroStyleId[] = ['pouch', 'rings', 'tiles'];
export const NAV_STYLES: NavStyleId[] = ['glossy', 'focus', 'classic'];

/** Reads a stored config and repairs any invalid or missing field with the default. */
export function sanitizeThemeConfig(raw: unknown): ThemeConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    mode: MODES.includes(r.mode as ThemeMode) ? (r.mode as ThemeMode) : DEFAULT_THEME.mode,
    palette: PALETTES.some((p) => p.id === r.palette) ? (r.palette as string) : DEFAULT_THEME.palette,
    skin: SKINS.includes(r.skin as VesselSkinId) ? (r.skin as VesselSkinId) : DEFAULT_THEME.skin,
    hero: HEROES.includes(r.hero as HeroStyleId) ? (r.hero as HeroStyleId) : DEFAULT_THEME.hero,
    navStyle: NAV_STYLES.includes(r.navStyle as NavStyleId) ? (r.navStyle as NavStyleId) : DEFAULT_THEME.navStyle,
  };
}

export function loadThemeConfig(): ThemeConfig {
  try {
    const raw = readMigrated(THEME_STORAGE_KEY, LEGACY_THEME_STORAGE_KEY);
    return sanitizeThemeConfig(raw ? JSON.parse(raw) : null);
  } catch {
    return { ...DEFAULT_THEME };
  }
}

export function systemPrefersLight(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: light)').matches;
}

export function resolveDark(mode: ThemeMode, prefersLight: boolean): boolean {
  return mode === 'dark' || (mode === 'auto' && !prefersLight);
}

interface ThemeCtx {
  config: ThemeConfig;
  isDark: boolean;
  palette: Palette;
  update: (patch: Partial<ThemeConfig>) => void;
}

const Ctx = createContext<ThemeCtx | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<ThemeConfig>(loadThemeConfig);
  const [prefersLight, setPrefersLight] = useState(systemPrefersLight);
  // Follow the system live while the mode is System.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    if (!mq || typeof mq.addEventListener !== 'function') return undefined;
    const onChange = () => setPrefersLight(systemPrefersLight());
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const isDark = resolveDark(config.mode, prefersLight);
  const palette = PALETTES.find((p) => p.id === config.palette) || PALETTES[0];

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = isDark ? 'dark' : 'light';
    root.dataset.navstyle = config.navStyle;
    root.style.setProperty('--pp-a', palette.a);
    root.style.setProperty('--pp-a2', palette.a2);
    root.style.setProperty('--pp-on-accent', palette.onAccent);
  }, [isDark, palette, config.navStyle]);

  const update = (patch: Partial<ThemeConfig>) => {
    setConfig((prev) => {
      const next = sanitizeThemeConfig({ ...prev, ...patch });
      try { localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
      return next;
    });
  };

  const value = useMemo(() => ({ config, isDark, palette, update }), [config, isDark, palette]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const FALLBACK: ThemeCtx = { config: DEFAULT_THEME, isDark: true, palette: PALETTES[0], update: () => undefined };

/** Works without a provider (tests, storybook) by returning the defaults. */
export function useTheme(): ThemeCtx {
  return useContext(Ctx) ?? FALLBACK;
}

/** Ant Design provider that follows the current mode and palette. */
export function ThemedConfigProvider({ children }: { children: ReactNode }) {
  const { isDark, palette } = useTheme();
  const font = "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
  return (
    <ConfigProvider
      theme={{
        algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: {
          colorPrimary: palette.a,
          colorLink: palette.a,
          colorInfo: palette.a,
          colorSuccess: '#10b981',
          colorWarning: '#f59e0b',
          colorError: '#ef4444',
          borderRadius: 8,
          borderRadiusLG: 12,
          borderRadiusSM: 6,
          fontFamily: font,
          fontSize: 14,
          controlHeight: 38,
          ...(isDark
            ? { colorBgContainer: '#111a2e', colorBgElevated: '#16213a', colorBgLayout: '#0b1220', colorBorder: 'rgba(148,163,184,0.22)', colorBorderSecondary: 'rgba(148,163,184,0.14)', colorTextBase: '#e8eef9' }
            : { colorBgContainer: '#ffffff', colorBgElevated: '#ffffff', colorBgLayout: '#eef2f7', colorBorder: '#e2e8f0', colorBorderSecondary: 'rgba(15,23,42,0.08)', colorTextBase: '#0f172a' }),
          motionDurationFast: '0.15s',
          motionDurationMid: '0.25s',
          motionDurationSlow: '0.4s',
        },
        components: {
          Button: { primaryColor: palette.onAccent, fontWeight: 600, paddingContentHorizontal: 16 },
          Card: { headerFontSize: 15, headerFontSizeSM: 13 },
          Menu: { itemBorderRadius: 8, itemMarginInline: 6, subMenuItemBorderRadius: 6, activeBarBorderWidth: 0 },
          Modal: { borderRadiusLG: 20 },
          Drawer: { borderRadius: 24 },
        },
      }}
    >
      {children}
    </ConfigProvider>
  );
}
