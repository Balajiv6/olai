import type { ReactNode } from 'react';
import './settingsRow.css';

export interface SettingsSectionProps {
  title: ReactNode;
  children: ReactNode;
  testId?: string;
}

/** A titled group: small heading and one glass card holding slim rows (or any content). */
export default function SettingsSection({ title, children, testId = 'settings-section' }: SettingsSectionProps) {
  return (
    <section className="pp-ssec" data-testid={testId}>
      <h2 className="pp-ssec__title">{title}</h2>
      <div className="pp-ssec__card">{children}</div>
    </section>
  );
}
