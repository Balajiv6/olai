import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '../../i18n';
import { ThemeProvider, THEME_STORAGE_KEY } from '../../context/ThemeContext';
import AppearanceCard from './AppearanceCard';

const renderCard = () => render(<ThemeProvider><AppearanceCard /></ThemeProvider>);

beforeEach(() => { localStorage.clear(); delete document.documentElement.dataset.navstyle; });

describe('AppearanceCard menu style', () => {
  it('offers glossy, focus and classic thumbnails with glossy pressed by default', () => {
    renderCard();
    expect(screen.getByTestId('navstyle-glossy')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('navstyle-focus')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('navstyle-classic')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('navstyle-glossy')).toHaveTextContent(/^Glossy$/);
    expect(screen.getByTestId('navstyle-focus')).toHaveTextContent(/^Glossy focus$/);
    expect(screen.getByTestId('navstyle-classic')).toHaveTextContent(/^Classic$/);
    expect(screen.getByTestId('navstyle-focus').querySelector('svg')).not.toBeNull();
  });

  it.each(['glossy', 'focus', 'classic'] as const)('picking %s selects it, sets data-navstyle and persists it', (style) => {
    renderCard();
    // start from a different style so the click is a real change
    fireEvent.click(screen.getByTestId(style === 'classic' ? 'navstyle-focus' : 'navstyle-classic'));
    fireEvent.click(screen.getByTestId(`navstyle-${style}`));
    expect(screen.getByTestId(`navstyle-${style}`)).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.dataset.navstyle).toBe(style);
    expect(JSON.parse(localStorage.getItem(THEME_STORAGE_KEY)!).navStyle).toBe(style);
    (['glossy', 'focus', 'classic'] as const).filter((n) => n !== style)
      .forEach((n) => expect(screen.getByTestId(`navstyle-${n}`)).toHaveAttribute('aria-pressed', 'false'));
  });

  it('keeps the other settings when the menu style changes', () => {
    renderCard();
    fireEvent.click(screen.getByTestId('mode-light'));
    fireEvent.click(screen.getByTestId('skin-jar'));
    fireEvent.click(screen.getByTestId('navstyle-focus'));
    const saved = JSON.parse(localStorage.getItem(THEME_STORAGE_KEY)!);
    expect(saved).toMatchObject({ mode: 'light', skin: 'jar', navStyle: 'focus' });
  });

  it('shows the hint under the menu style', () => {
    renderCard();
    expect(screen.getByTestId('appearance-card').querySelectorAll('.pp-appearance__hint').length).toBe(2);
  });
});
