import { useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import {
  DeleteOutlined, DownloadOutlined, UploadOutlined, FilePdfOutlined, EyeInvisibleOutlined, ExperimentOutlined, UnorderedListOutlined, FileProtectOutlined, IdcardOutlined, KeyOutlined, LockOutlined, SafetyOutlined, TeamOutlined, FieldTimeOutlined, BgColorsOutlined, SolutionOutlined, TranslationOutlined, InfoCircleOutlined,
} from '@ant-design/icons';
import { Switch } from 'antd';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import i18n, { SUPPORTED_LANGUAGES } from '../../../i18n';
import type { AppSettings } from '../../../types';
import { usePrivacy } from '../../../context/PrivacyContext';
import { REVEAL_SECONDS_OPTIONS } from '../../../utils/privacy';
import { encryptedExtension } from '../../../utils/backupCrypto';
import { Chip, ResponsiveModal, SegmentedTabs, SettingsRow, SettingsSection } from '../../ui';
import type { Account } from '../../Layout/useAccount';
import AccountCard from '../AccountCard';
import PhotoSheet from '../PhotoSheet';
import { useTheme, type ThemeMode, type NavStyleId } from '../../../context/ThemeContext';
import { resolveDueDay, resolveGroups } from '../../../utils/expenseGroups';
import ExpenseGroupsEditor from '../ExpenseGroupsEditor';
import { MAX_FAMILY_MEMBERS } from './FamilySubPage';
import { AboutSection, AppearanceSection, BenefitTypesSection, LanguageSection, ProfileDetailsSection, SecuritySection } from '../sections';

type PinState = { current: string; new1: string; new2: string };
type ModalKey = 'appearance' | 'profile' | 'language' | 'benefits' | 'groups' | 'security' | 'about';
export type SubPageKey = 'personal' | 'credentials' | 'family';

type Props = {
  account: Account;
  settings: AppSettings;
  pinState: PinState;
  biometricAvailable: boolean;
  biometricEnabled: boolean;
  biometricType: string;
  benefitTypes: string[];
  familyMembers: string[];
  personalCount: number;
  credentialCount: number;
  handleChangeSetting: (field: string, value: unknown) => void;
  setPinState: (updater: (s: PinState) => PinState) => void;
  handlePinChange: () => void;
  handleBiometricToggle: (enabled: boolean) => void;
  handleExportJson: () => void;
  handleExportPdf: () => void;
  handleImportJson: (e: ChangeEvent<HTMLInputElement>) => void;
  handleClearData: () => void;
  handleShareFamily: () => void;
  setBenefitModal: (s: { visible: boolean; editIndex?: number; name: string }) => void;
  handleDeleteBenefitType: (index: number) => void;
  handleShareProfileDetails: () => void;
  onOpenSub: (key: SubPageKey) => void;
};

/** Profile home: account card, then two groups: My Vault (Personal info, Credentials, Family) and one flat Settings list. */
export default function GeneralSubPage(props: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { prefs, setPrefs } = usePrivacy();
  const [open, setOpen] = useState<ModalKey | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const { settings, benefitTypes, familyMembers, account } = props;
  const languageCode = (i18n.resolvedLanguage || i18n.language || 'en').split('-')[0];
  const languageName = SUPPORTED_LANGUAGES.find((l) => l.code === languageCode)?.nativeLabel ?? languageCode;

  const { config: theme, palette } = useTheme();
  const modeName = (m: ThemeMode) => (m === 'dark' ? t('profile.themeDark') : m === 'light' ? t('profile.themeLight') : t('profile.themeAuto'));
  const navName = (n: NavStyleId) => (n === 'glossy' ? t('profile.navGlossy') : n === 'focus' ? t('profile.navFocus') : t('profile.navClassic'));
  const titles: Record<ModalKey, string> = {
    appearance: t('settingsUi.tileAppearance'),
    profile: t('settingsUi.tileProfile'),
    language: t('profile.language'),
    benefits: t('profile.benefitTypes'),
    groups: t('settingsUi.tileGroups'),
    security: t('settingsUi.tileSecurity'),
    about: t('settingsUi.tileAboutApp'),
  };
  const gateHint = props.biometricEnabled ? t('home.gate', { method: props.biometricType }) : t('home.gateMethodPin');
  const revealLabel = (s: number) => (s < 60 ? t('privacy.revealSeconds', { count: s }) : t('privacy.revealMinutes', { count: s / 60 }));

  const row = (key: ModalKey | SubPageKey, icon: ReactNode, hint: string, extra: { title?: string; badge?: ReactNode } = {}) => (
    <SettingsRow
      testId={`settings-tile-${key}`}
      icon={icon}
      title={extra.title ?? titles[key as ModalKey]}
      hint={hint}
      badge={extra.badge}
      onClick={() => (key === 'personal' || key === 'credentials' || key === 'family' ? props.onOpenSub(key) : setOpen(key as ModalKey))}
    />
  );

  const body = (key: ModalKey): ReactNode => {
    switch (key) {
      case 'appearance':
        return <AppearanceSection />;
      case 'language':
        return <LanguageSection onChange={props.handleChangeSetting} />;
      case 'profile':
        return <ProfileDetailsSection settings={settings} onChange={props.handleChangeSetting} onShare={props.handleShareProfileDetails} />;
      case 'benefits':
        return (
          <BenefitTypesSection
            benefitTypes={benefitTypes}
            onAddBenefit={() => props.setBenefitModal({ visible: true, name: '' })}
            onEditBenefit={(i) => props.setBenefitModal({ visible: true, editIndex: i, name: benefitTypes[i] })}
            onDeleteBenefit={props.handleDeleteBenefitType}
          />
        );
      case 'groups':
        return <ExpenseGroupsEditor />;
      case 'security':
        return (
          <SecuritySection
            pinState={props.pinState}
            setPinState={props.setPinState}
            onChangePin={props.handlePinChange}
            biometric={{ available: props.biometricAvailable, enabled: props.biometricEnabled, type: props.biometricType }}
            onToggleBiometric={props.handleBiometricToggle}
          />
        );
      default:
        return <AboutSection />;
    }
  };

  return (
    <div className="pp-subpage pp-profile-home" data-testid="settings-menu">
      <AccountCard account={account} email={settings.email} onChangePhoto={() => setPhotoOpen(true)} onEdit={() => setOpen('profile')} />

      <SettingsSection title={t('home.sectionVault')} testId="section-vault">
        {row('personal', <IdcardOutlined />, t('settingsUi.hintRecords', { count: props.personalCount }), { title: t('profile.personalInfo') })}
        {row('credentials', <KeyOutlined />, t('settingsUi.hintLogins', { count: props.credentialCount }), {
          title: t('profile.credentials'), badge: <Chip tone="accent" size="sm"><LockOutlined aria-hidden="true" /> {gateHint}</Chip>,
        })}
        {row('family', <TeamOutlined />, t('settingsUi.hintMembers', { count: familyMembers.length, max: MAX_FAMILY_MEMBERS }), { title: t('profile.familyMembers') })}
      </SettingsSection>

      <SettingsSection title={t('home.sectionSettings')} testId="section-settings">
        {row('language', <TranslationOutlined />, languageName)}
        {row('groups', <UnorderedListOutlined />, t('settingsUi.hintGroups', { count: resolveGroups(settings).length, day: resolveDueDay(settings) }))}
        {row('benefits', <SolutionOutlined />, t('settingsUi.hintBenefits', { count: benefitTypes.length }))}
        <SettingsRow testId="privacy-hide-row" icon={<EyeInvisibleOutlined />} title={t('privacy.hideAmounts')} hint={t('privacy.hideAmountsHint')}
          control={<Switch checked={prefs.hideAmounts} onChange={(v) => { void setPrefs({ hideAmounts: v }); }} aria-label={t('privacy.hideAmounts')} data-testid="privacy-hide-switch"
            checkedChildren={t('settingsUi.statusOn')} unCheckedChildren={t('settingsUi.statusOff')} />} />
        <SettingsRow testId="privacy-reveal-row" icon={<FieldTimeOutlined />} title={t('privacy.revealFor')} hint={t('privacy.revealHint')} />
        <div className="pp-ssec__seg">
          <SegmentedTabs ariaLabel={t('privacy.revealFor')} value={String(prefs.revealSeconds)} onChange={(v) => { void setPrefs({ revealSeconds: Number(v) }); }}
            options={REVEAL_SECONDS_OPTIONS.map((s) => ({ value: String(s), label: revealLabel(s), testId: `reveal-${s}` }))} />
        </div>
        <SettingsRow testId="privacy-demo-row" icon={<ExperimentOutlined />} title={t('privacy.demo')} hint={t('privacy.demoHint')}
          control={<Switch checked={prefs.demo} onChange={(v) => { void setPrefs({ demo: v }); }} aria-label={t('privacy.demo')} data-testid="privacy-demo-switch"
            checkedChildren={t('settingsUi.statusOn')} unCheckedChildren={t('settingsUi.statusOff')} />} />
        {row('security', <SafetyOutlined />, t('home.securityHint'), { title: t('home.security') })}
        <SettingsRow testId="data-export" icon={<DownloadOutlined />} title={t('dataLife.exportTitle')} hint={t('dataLife.exportHint')} onClick={props.handleExportJson} />
        <SettingsRow testId="data-import" icon={<UploadOutlined />} title={t('dataLife.importTitle')} hint={t('dataLife.importHint')} onClick={() => importInput.current?.click()} />
        <SettingsRow testId="data-share" icon={<TeamOutlined />} title={t('dataLife.shareTitle')} hint={t('dataLife.shareHint')} onClick={props.handleShareFamily} />
        <SettingsRow testId="data-pdf" icon={<FilePdfOutlined />} title={t('profile.exportPDF')} onClick={props.handleExportPdf} />
        <SettingsRow testId="data-erase" tone="danger" icon={<DeleteOutlined />} title={t('dataLife.eraseTitle')} hint={t('dataLife.eraseHint')} onClick={props.handleClearData} />
        <input ref={importInput} type="file" accept={`.json,.${encryptedExtension()},application/json`} hidden data-testid="import-input" onChange={props.handleImportJson} />
        {row('appearance', <BgColorsOutlined />, t('settingsUi.hintAppearance', { mode: modeName(theme.mode), palette: palette.name, nav: navName(theme.navStyle) }))}
        {row('about', <InfoCircleOutlined />, t('settingsUi.hintAboutApp'))}
        <SettingsRow testId="settings-tile-legal" icon={<FileProtectOutlined />} title={t('settingsUi.tileLegal')} hint={t('settingsUi.hintAbout')} onClick={() => navigate('/privacy-policy')} />
      </SettingsSection>

      <PhotoSheet open={photoOpen} hasPhoto={!!account.photoUrl} onClose={() => setPhotoOpen(false)} onPick={account.uploadPhoto} onRemove={() => { void account.removePhoto(); }} />

      <ResponsiveModal
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open ? titles[open] : ''}
        size="md"
        detents="full"
        testId={`settings-modal-${open ?? 'none'}`}
      >
        {open && body(open)}
      </ResponsiveModal>
    </div>
  );
}
