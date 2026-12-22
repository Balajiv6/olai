import { useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import {
  DeleteOutlined, DownloadOutlined, UploadOutlined, FilePdfOutlined, EyeInvisibleOutlined, ExperimentOutlined, UnorderedListOutlined, FileProtectOutlined, GlobalOutlined, IdcardOutlined, KeyOutlined, LockOutlined, SafetyOutlined, TeamOutlined, FieldTimeOutlined, BgColorsOutlined,
} from '@ant-design/icons';
import { Switch } from 'antd';
import { useTranslation } from 'react-i18next';
import type { AppSettings, Region } from '../../../types';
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
import { AboutSection, AppearanceSection, CurrencySection, FamilySection, ProfileDetailsSection, SecuritySection } from '../sections';

type PinState = { current: string; new1: string; new2: string };
type ModalKey = 'appearance' | 'profile' | 'currency' | 'family' | 'groups' | 'security' | 'about';
export type SubPageKey = 'personal' | 'credentials';

type Props = {
  account: Account;
  settings: AppSettings;
  baseCurrencyCode: string;
  secondaryCurrencyCode: string;
  regions: Region[];
  pinState: PinState;
  biometricAvailable: boolean;
  biometricEnabled: boolean;
  biometricType: string;
  benefitTypes: string[];
  familyMembers: string[];
  personalCount: number;
  credentialCount: number;
  handleChangeSetting: (field: string, value: unknown) => void;
  handleEditRegion: (region: Region) => void;
  handleDeleteRegion: (id: string) => void;
  setRegionModal: (s: { visible: boolean; editId?: string; name: string }) => void;
  setPinState: (updater: (s: PinState) => PinState) => void;
  handlePinChange: () => void;
  handleBiometricToggle: (enabled: boolean) => void;
  handleExportJson: () => void;
  handleExportPdf: () => void;
  handleImportJson: (e: ChangeEvent<HTMLInputElement>) => void;
  handleGdprExport: () => void;
  handleClearData: () => void;
  handleShareFamily: () => void;
  setBenefitModal: (s: { visible: boolean; editIndex?: number; name: string }) => void;
  handleDeleteBenefitType: (index: number) => void;
  setFamilyModal: (s: { visible: boolean; editIndex?: number; name: string }) => void;
  handleDeleteFamilyMember: (index: number) => void;
  handleShareProfileDetails: () => void;
  onOpenSub: (key: SubPageKey) => void;
};

/** Profile home: account card, then grouped sections (Appearance, Privacy and security, Data, Personal info, Credentials, Settings, About). */
export default function GeneralSubPage(props: Props) {
  const { t } = useTranslation();
  const { prefs, setPrefs } = usePrivacy();
  const [open, setOpen] = useState<ModalKey | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const { settings, regions, benefitTypes, familyMembers, account } = props;

  const { config: theme, palette } = useTheme();
  const modeName = (m: ThemeMode) => (m === 'dark' ? t('profile.themeDark') : m === 'light' ? t('profile.themeLight') : t('profile.themeAuto'));
  const navName = (n: NavStyleId) => (n === 'glossy' ? t('profile.navGlossy') : n === 'focus' ? t('profile.navFocus') : t('profile.navClassic'));
  const titles: Record<ModalKey, string> = {
    appearance: t('settingsUi.tileAppearance'),
    profile: t('settingsUi.tileProfile'),
    currency: t('settingsUi.tileCurrency'),
    family: t('settingsUi.tileFamily'),
    groups: t('settingsUi.tileGroups'),
    security: t('settingsUi.tileSecurity'),
    about: t('settingsUi.tileAbout'),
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
      onClick={() => (key === 'personal' || key === 'credentials' ? props.onOpenSub(key) : setOpen(key as ModalKey))}
    />
  );

  const body = (key: ModalKey): ReactNode => {
    switch (key) {
      case 'appearance':
        return <AppearanceSection onChange={props.handleChangeSetting} />;
      case 'profile':
        return <ProfileDetailsSection settings={settings} onChange={props.handleChangeSetting} onShare={props.handleShareProfileDetails} />;
      case 'currency':
        return (
          <CurrencySection
            base={props.baseCurrencyCode}
            secondary={props.secondaryCurrencyCode}
            regions={regions}
            onChange={props.handleChangeSetting}
            onAddRegion={() => props.setRegionModal({ visible: true, name: '' })}
            onEditRegion={props.handleEditRegion}
            onDeleteRegion={props.handleDeleteRegion}
          />
        );
      case 'family':
        return (
          <FamilySection
            benefitTypes={benefitTypes}
            familyMembers={familyMembers}
            onAddBenefit={() => props.setBenefitModal({ visible: true, name: '' })}
            onEditBenefit={(i) => props.setBenefitModal({ visible: true, editIndex: i, name: benefitTypes[i] })}
            onDeleteBenefit={props.handleDeleteBenefitType}
            onAddFamily={() => props.setFamilyModal({ visible: true, name: '' })}
            onEditFamily={(i) => props.setFamilyModal({ visible: true, editIndex: i, name: familyMembers[i] })}
            onDeleteFamily={props.handleDeleteFamilyMember}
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

      <SettingsSection title={t('home.sectionAppearance')} testId="section-appearance">
        {row('appearance', <BgColorsOutlined />, t('settingsUi.hintAppearance', { mode: modeName(theme.mode), palette: palette.name, nav: navName(theme.navStyle) }))}
      </SettingsSection>

      <SettingsSection title={t('home.sectionPrivacy')} testId="section-privacy">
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
      </SettingsSection>

      <SettingsSection title={t('home.sectionData')} testId="section-data-group">
        <SettingsRow testId="data-export" icon={<DownloadOutlined />} title={t('dataLife.exportTitle')} hint={t('dataLife.exportHint')} onClick={props.handleExportJson} />
        <SettingsRow testId="data-import" icon={<UploadOutlined />} title={t('dataLife.importTitle')} hint={t('dataLife.importHint')} onClick={() => importInput.current?.click()} />
        <SettingsRow testId="data-share" icon={<TeamOutlined />} title={t('dataLife.shareTitle')} hint={t('dataLife.shareHint')} onClick={props.handleShareFamily} />
        <SettingsRow testId="data-pdf" icon={<FilePdfOutlined />} title={t('profile.exportPDF')} onClick={props.handleExportPdf} />
        <SettingsRow testId="data-gdpr" icon={<DownloadOutlined />} title={t('profile.exportMyData')} onClick={props.handleGdprExport} />
        <SettingsRow testId="data-erase" tone="danger" icon={<DeleteOutlined />} title={t('dataLife.eraseTitle')} hint={t('dataLife.eraseHint')} onClick={props.handleClearData} />
        <input ref={importInput} type="file" accept={`.json,.${encryptedExtension()},application/json`} hidden data-testid="import-input" onChange={props.handleImportJson} />
      </SettingsSection>

      <SettingsSection title={t('home.sectionPersonal')} testId="section-personal">
        {row('personal', <IdcardOutlined />, t('settingsUi.hintRecords', { count: props.personalCount }), { title: t('profile.personalInfo') })}
      </SettingsSection>

      <SettingsSection title={t('home.sectionCredentials')} testId="section-credentials">
        {row('credentials', <KeyOutlined />, t('settingsUi.hintLogins', { count: props.credentialCount }), {
          title: t('profile.credentials'), badge: <Chip tone="accent" size="sm"><LockOutlined aria-hidden="true" /> {gateHint}</Chip>,
        })}
      </SettingsSection>

      <SettingsSection title={t('home.sectionSettings')} testId="section-settings">
        {row('currency', <GlobalOutlined />, t('settingsUi.hintCurrency', { base: props.baseCurrencyCode || '—', secondary: props.secondaryCurrencyCode || '—', count: regions.length }))}
        {row('family', <TeamOutlined />, t('settingsUi.hintFamily', { members: familyMembers.length, benefits: benefitTypes.length }))}
        {row('groups', <UnorderedListOutlined />, t('settingsUi.hintGroups', { count: resolveGroups(settings).length, day: resolveDueDay(settings) }))}
      </SettingsSection>

      <SettingsSection title={t('home.sectionAbout')} testId="section-about-group">
        {row('about', <FileProtectOutlined />, t('settingsUi.hintAbout'))}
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
