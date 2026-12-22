import { CheckCircleFilled } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { SheetName } from './TodayHero';

interface Props { done: { profile: boolean; targets: boolean; reminders: boolean }; onOpen: (s: SheetName) => void }

/** New user checklist that replaces the coach sentence until profile, targets and reminders are looked at. */
export default function OnboardingCard({ done, onOpen }: Props) {
  const { t } = useTranslation();
  const steps: { id: 'profile' | 'targets' | 'reminders'; sheet: SheetName; label: string }[] = [
    { id: 'profile', sheet: 'targets', label: t('fitnessHub.onboardProfile') },
    { id: 'targets', sheet: 'targets', label: t('fitnessHub.onboardTargets') },
    { id: 'reminders', sheet: 'reminders', label: t('fitnessHub.onboardReminders') },
  ];
  return (
    <section className="ft-card ft-coach ft-onboard" style={{ '--tone': 'var(--pp-a)' } as React.CSSProperties} role="status" aria-live="polite" data-testid="fitness-coach">
      <p className="ft-coach__text">{t('fitnessHub.coachSetup')}</p>
      <ol className="ft-onboard__list">
        {steps.map((s, i) => (
          <li key={s.id}>
            <button type="button" className={`ft-onboard__step${done[s.id] ? ' is-done' : ''}`} data-testid={`onboard-${s.id}`} onClick={() => onOpen(s.sheet)}>
              <span className="ft-onboard__num" aria-hidden="true">{done[s.id] ? <CheckCircleFilled /> : i + 1}</span>
              <span>{s.label}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
