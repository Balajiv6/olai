import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import '../../i18n';
import PrivacyPolicyPage from './PrivacyPolicyPage';

vi.mock('../../hooks/useResponsive', () => ({
  useResponsive: () => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1280 }),
}));

const setup = () => render(
  <MemoryRouter initialEntries={['/privacy-policy']}>
    <Routes>
      <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
      <Route path="/" element={<div data-testid="home" />} />
    </Routes>
  </MemoryRouter>,
);

describe('PrivacyPolicyPage', () => {
  it('shows a header with back, a last-updated chip and all eight sections as collapsible rows', () => {
    setup();
    expect(screen.getByTestId('page-header-back')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Olai');
    expect(screen.getByTestId('chip')).toHaveTextContent(/Last updated: .*2026/);
    for (let i = 1; i <= 8; i++) expect(screen.getByTestId(`legal-section-${i}`)).toBeInTheDocument();
  });

  it('opens the first section by default and toggles others', () => {
    setup();
    expect(screen.getByText(/stored exclusively on your/)).toBeVisible();
    fireEvent.click(screen.getByTestId('legal-section-2'));
    expect(screen.getByText(/does not sell, rent, share/)).toBeInTheDocument();
  });

  it('has no hard-coded colours in inline styles and back navigates away', () => {
    const { container } = setup();
    expect(container.innerHTML).not.toMatch(/#[0-9a-fA-F]{3,6}\b|rgb\(/);
    fireEvent.click(screen.getByTestId('page-header-back'));
    expect(screen.queryByTestId('legal-page')).toBeNull();
  });
});

describe('PrivacyPolicyPage accuracy (L7)', () => {
  it('discloses recovery e-mail, OS speech services, and plain-file exports', () => {
    setup();
    fireEvent.click(screen.getByTestId('legal-section-2'));
    expect(screen.getByText(/Recovery e-mail \(web version only\)/)).toBeInTheDocument();
    expect(screen.getByText(/may process the audio on its provider's servers/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('legal-section-6'));
    expect(screen.getByText(/Exports and backups are plain files/)).toBeInTheDocument();
  });

  it('no longer promises a local PIN reset without proof of ownership', () => {
    setup();
    fireEvent.click(screen.getByTestId('legal-section-5'));
    expect(screen.queryByText(/reset it locally/)).toBeNull();
    expect(screen.getByText(/prove that you own the phone/)).toBeInTheDocument();
  });
});
