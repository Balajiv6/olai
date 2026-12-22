import { describe, it, expect, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import i18n from '../../i18n';
import { ThemeProvider } from '../../context/ThemeContext';
import { AppearanceSection } from './sections';

describe('AppearanceSection language select', () => {
  afterEach(async () => { await i18n.changeLanguage('en'); });

  it('shows the language name, not the raw code, when the browser gives a region variant', async () => {
    await i18n.changeLanguage('en-GB');
    render(<ThemeProvider><AppearanceSection onChange={() => undefined} /></ThemeProvider>);
    expect(screen.getByText('English (English)')).toBeInTheDocument();
    expect(screen.queryByText('en-GB')).toBeNull();
  });
});
