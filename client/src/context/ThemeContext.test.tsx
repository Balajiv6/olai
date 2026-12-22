import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from '@testing-library/react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider, ThemedConfigProvider, useTheme, sanitizeThemeConfig, loadThemeConfig, resolveDark, DEFAULT_THEME, THEME_STORAGE_KEY, PALETTES } from './ThemeContext';
import AppearanceCard from '../components/shared/AppearanceCard';
import '../i18n';

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

describe('theme config helpers', () => {
  it('repairs invalid stored values', () => {
    expect(sanitizeThemeConfig({ mode: 'neon', palette: 'nope', skin: 5, hero: null })).toEqual(DEFAULT_THEME);
    expect(sanitizeThemeConfig(null)).toEqual(DEFAULT_THEME);
    expect(sanitizeThemeConfig({ mode: 'light', palette: 'sky', skin: 'jar', hero: 'rings' })).toEqual({ mode: 'light', palette: 'sky', skin: 'jar', hero: 'rings', navStyle: 'glossy' });
    expect(sanitizeThemeConfig({ navStyle: 'focus' }).navStyle).toBe('focus');
    expect(sanitizeThemeConfig({ navStyle: 'neon' }).navStyle).toBe('glossy');
    expect(sanitizeThemeConfig({ mode: 'light' }).navStyle).toBe(DEFAULT_THEME.navStyle);
  });
  it('loads defaults when storage is empty or corrupt', () => {
    expect(loadThemeConfig()).toEqual(DEFAULT_THEME);
    localStorage.setItem(THEME_STORAGE_KEY, '{not json');
    expect(loadThemeConfig()).toEqual(DEFAULT_THEME);
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ mode: 'light' }));
    expect(loadThemeConfig().mode).toBe('light');
  });
  it('migrates the theme stored under the legacy key', () => {
    localStorage.setItem('pp.theme', JSON.stringify({ mode: 'light', palette: 'sky' }));
    expect(loadThemeConfig().palette).toBe('sky');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).not.toBeNull();
    expect(localStorage.getItem('pp.theme')).toBeNull();
  });
  it('resolves dark for auto from the device preference', () => {
    expect(resolveDark('dark', true)).toBe(true);
    expect(resolveDark('light', false)).toBe(false);
    expect(resolveDark('auto', true)).toBe(false);
    expect(resolveDark('auto', false)).toBe(true);
  });
  it('ships distinct palettes', () => {
    expect(new Set(PALETTES.map((p) => p.id)).size).toBe(PALETTES.length);
  });
});

describe('palette on-accent colour', () => {
  it('gives every palette a hex on-accent colour', () => {
    PALETTES.forEach((p) => expect(p.onAccent).toMatch(/^#[0-9a-f]{6}$/i));
  });
  it('uses dark text on light accents and white on the rest', () => {
    const by = Object.fromEntries(PALETTES.map((p) => [p.id, p.onAccent]));
    ['gold', 'mint', 'teal', 'sky', 'steel'].forEach((id) => expect(by[id]).toBe('#0b1220'));
    ['ember', 'violet', 'rose'].forEach((id) => expect(by[id]).toBe('#ffffff'));
  });
});

describe('ThemeProvider + AppearanceCard', () => {
  function Probe() {
    const { config, isDark } = useTheme();
    return <div data-testid="probe">{config.mode}|{config.palette}|{config.skin}|{config.hero}|{String(isDark)}</div>;
  }
  const setup = () => render(<ThemeProvider><ThemedConfigProvider><Probe /><AppearanceCard /></ThemedConfigProvider></ThemeProvider>);

  it('applies defaults to the document', () => {
    setup();
    expect(screen.getByTestId('probe')).toHaveTextContent('auto|ember|pouch|pouch|true');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.getPropertyValue('--pp-a')).toBe('#fb923c');
    expect(document.documentElement.style.getPropertyValue('--pp-on-accent')).toBe('#ffffff');
  });
  it('switches to light, changes palette, skin and hero, and persists', () => {
    setup();
    fireEvent.click(screen.getByTestId('mode-light'));
    fireEvent.click(screen.getByTestId('palette-sky'));
    fireEvent.click(screen.getByTestId('skin-jar'));
    fireEvent.click(screen.getByTestId('hero-rings'));
    expect(screen.getByTestId('probe')).toHaveTextContent('light|sky|jar|rings|false');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.getPropertyValue('--pp-a')).toBe('#38bdf8');
    expect(document.documentElement.style.getPropertyValue('--pp-on-accent')).toBe('#0b1220');
    expect(JSON.parse(localStorage.getItem(THEME_STORAGE_KEY) as string)).toEqual({ mode: 'light', palette: 'sky', skin: 'jar', hero: 'rings', navStyle: 'glossy' });
    expect(screen.getByTestId('skin-jar')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('skin-pouch')).toHaveAttribute('aria-pressed', 'false');
  });
  it('sets data-navstyle, switches menu style from the Appearance card and persists it', () => {
    setup();
    expect(document.documentElement.dataset.navstyle).toBe('glossy');
    fireEvent.click(screen.getByTestId('navstyle-focus'));
    expect(document.documentElement.dataset.navstyle).toBe('focus');
    expect(screen.getByTestId('navstyle-focus')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('navstyle-classic'));
    expect(document.documentElement.dataset.navstyle).toBe('classic');
    expect(JSON.parse(localStorage.getItem(THEME_STORAGE_KEY) as string).navStyle).toBe('classic');
  });
  it('keeps old stored theme JSON (no navStyle) working', () => {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ mode: 'light', palette: 'teal', skin: 'jar', hero: 'tiles' }));
    setup();
    expect(document.documentElement.dataset.navstyle).toBe('glossy');
  });
  it('restores saved choices on the next load', () => {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ mode: 'light', palette: 'teal', skin: 'jar', hero: 'tiles' }));
    setup();
    expect(screen.getByTestId('probe')).toHaveTextContent('light|teal|jar|tiles|false');
  });
  it('useTheme works without a provider', () => {
    render(<Probe />);
    expect(screen.getByTestId('probe')).toHaveTextContent('auto|ember|pouch|pouch|true');
  });
});

describe('appearance follows the system by default', () => {
  const original = window.matchMedia;
  let listeners: Array<() => void> = [];
  let light = true;
  beforeEach(() => {
    listeners = [];
    window.matchMedia = vi.fn().mockImplementation(() => ({
      get matches() { return light; },
      addEventListener: (_: string, cb: () => void) => { listeners.push(cb); },
      removeEventListener: (_: string, cb: () => void) => { listeners = listeners.filter((l) => l !== cb); },
    })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => { window.matchMedia = original; });
  function Probe() { const { config, isDark } = useTheme(); return <div data-testid="probe">{config.mode}|{String(isDark)}</div>; }

  it('defaults to System and is light when the system is light', () => {
    light = true;
    render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId('probe')).toHaveTextContent('auto|false');
    expect(document.documentElement.dataset.theme).toBe('light');
  });
  it('switches live when the system preference changes', () => {
    light = true;
    render(<ThemeProvider><Probe /></ThemeProvider>);
    light = false;
    act(() => { listeners.forEach((l) => l()); });
    expect(screen.getByTestId('probe')).toHaveTextContent('auto|true');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
  it('an explicit choice ignores the system', () => {
    light = true;
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ mode: 'dark' }));
    render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId('probe')).toHaveTextContent('dark|true');
  });
  it('offers System, Light, Dark in that order', () => {
    render(<ThemeProvider><AppearanceCard /></ThemeProvider>);
    const ids = ['mode-auto', 'mode-light', 'mode-dark'].map((id) => screen.getByTestId(id));
    expect(ids.map((e) => e.textContent)).toEqual(['System', 'Light', 'Dark']);
  });
});
