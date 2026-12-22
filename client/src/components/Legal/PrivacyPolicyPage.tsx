import type { ReactNode } from 'react';
import { Collapse } from 'antd';
import { SafetyOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Chip, PageHeader } from '../ui';
import './legal.css';
import { APP_NAME } from '../../utils/appBrand';

/** ISO date of the policy text below; formatted for the active language. */
const LAST_UPDATED = '2026-12-21';

const formatUpdated = (lang: string) => {
  try {
    return new Intl.DateTimeFormat(lang, { dateStyle: 'long' }).format(new Date(`${LAST_UPDATED}T00:00:00`));
  } catch {
    return LAST_UPDATED;
  }
};

interface Section { title: string; body: ReactNode }

/** Section 4 is translated (it describes Health reads and local reminders); the other sections are still English. */
function HealthSection() {
  const { t } = useTranslation();
  return (
    <>
      <p>{t('legal.section4Local')}</p>
      <p>{t('legal.section4Health')}</p>
      <p>{t('legal.section4Reminders')}</p>
    </>
  );
}

/** Translated policy paragraphs (legal.<key>), with the app name filled in. */
function Paragraphs({ keys }: { keys: string[] }) {
  const { t } = useTranslation();
  return <>{keys.map((k) => <p key={k}>{t(`legal.${k}`, { appName: APP_NAME })}</p>)}</>;
}

const SECTIONS: Section[] = [
  {
    title: '1. Data Storage & Local-Only Architecture',
    body: <Paragraphs keys={['s1Stored', 's1Network']} />,
  },
  {
    title: '2. No Third-Party Data Sharing',
    body: <Paragraphs keys={['s2NoShare', 's2Voice', 's2Recovery']} />,
  },
  {
    title: '3. Biometric Authentication (Face ID / Touch ID / Fingerprint)',
    body: (
      <>
        <p>
          {APP_NAME} optionally uses your device&apos;s built-in biometric authentication —
          Face ID on iPhone X and later, Touch ID on supported iPhones and iPads, or
          Fingerprint scanning on Android devices — to unlock the app without requiring you
          to enter your PIN each time.
        </p>
        <p>
          Biometric data (face geometry, fingerprint templates) is <strong>never</strong>{' '}
          accessed, stored, or transmitted by {APP_NAME}. The biometric check is performed
          entirely by the operating system&apos;s secure enclave. {APP_NAME} only receives a
          pass / fail result from the OS.
        </p>
        <p>
          You can enable or disable biometric authentication at any time in{' '}
          <strong>Profile → Security</strong>.
        </p>
      </>
    ),
  },
  {
    title: '4. Health & Fitness Data',
    body: <HealthSection />,
  },
  {
    title: '5. PIN & Local Security',
    body: <Paragraphs keys={['s5Pin']} />,
  },
  {
    title: '6. Your Rights: Data Export & Erasure',
    body: (
      <>
        <p>You retain full ownership of all data in {APP_NAME}. You can:</p>
        <ul>
          <li><strong>Export</strong> all your data at any time as a portable JSON file (Profile → Data → Export Backup).</li>
          <li><strong>Export a PDF</strong> summary of your data (Profile → Data → Export PDF).</li>
          <li><strong>Delete</strong> all app data permanently at any time (Profile → Data → Danger zone).</li>
        </ul>
        <Paragraphs keys={['s6Exports']} />
        <p>
          Because all data is local, uninstalling the app from your device also permanently
          removes all associated data.
        </p>
      </>
    ),
  },
  {
    title: '7. Terms of Service',
    body: (
      <>
        <p>
          {APP_NAME} is provided as-is for personal financial record-keeping. It is not a
          licensed financial advisor, accounting service, or tax preparation tool.
          Information recorded in the app is for your personal reference only.
        </p>
        <p>
          The app developer accepts no liability for financial decisions made based on data
          recorded in {APP_NAME}.
        </p>
      </>
    ),
  },
  {
    title: '8. Changes to This Policy',
    body: (
      <p>
        If this policy changes in a future app update, the updated version will be made
        available within the app before the update takes effect. Continued use of the app
        after a policy update constitutes acceptance of the revised policy.
      </p>
    ),
  },
];

export default function PrivacyPolicyPage() {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();

  const handleBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/');
  };

  return (
    <div className="pp-legal" data-testid="legal-page">
      <div className="pp-legal__col">
        <PageHeader back={handleBack} title={t('legal.title', { appName: APP_NAME })} />
        <Chip tone="info">{t('legal.lastUpdated', { date: formatUpdated(i18n.language) })}</Chip>

        <div className="pp-legal__banner">
          <SafetyOutlined className="pp-legal__banner-icon" aria-hidden="true" />
          <div>
            <strong>{t('legal.tagline')}</strong>
            <span>{t('legal.taglineSubtitle', { appName: APP_NAME })}</span>
          </div>
        </div>

        <Collapse
          defaultActiveKey={['0']}
          items={SECTIONS.map((s, i) => ({
            key: String(i),
            label: <span data-testid={`legal-section-${i + 1}`}>{s.title}</span>,
            children: s.body,
          }))}
        />

        <p className="pp-legal__foot">{t('legal.footer', { appName: APP_NAME })}</p>
      </div>
    </div>
  );
}
