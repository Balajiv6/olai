import { useState, useEffect } from 'react';
import { App, Empty, Input, Button, Checkbox } from 'antd';
import { useTranslation } from 'react-i18next';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { useAppData } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { downloadPdf, saveJsPdfDoc } from '../../utils/pdfExport';
import { formatAmountInCurrency } from '../../utils/currency';
import { formatNumber } from '../../utils/format';
import type { PersonalInfoItem, ConfigDropdowns, Region } from '../../types';
import axios from 'axios';
import dayjs from 'dayjs';
import { API_BASE } from '../../config';
import { fileStorage } from '../../services/FileStorageService';
import { getRoutingCodeMeta, isBankInfoType, normalizeCredentialByType } from '../../utils/profileForms';
import { ResponsiveModal } from '../ui';
import GeneralSubPage, { type SubPageKey } from './subpages/GeneralSubPage';
import PersonalInfoSubPage from './subpages/PersonalInfoSubPage';
import CredentialsSubPage from './subpages/CredentialsSubPage';
import NameEditModal from './NameEditModal';
import { Field } from './forms';
import { useAccount } from '../Layout/useAccount';
import { BiometricService } from '../../services/BiometricService';
import './profile.css';
import { displayAppName } from '../../utils/appBrand';
import { brandSlug } from '../../brand/brand';
import { withoutCredentials } from '../../utils/exportData';
import { Preferences } from '@capacitor/preferences';
import { BackupError, backupFileName, classifyBackupText, decryptEnvelope, sealJson, type EncryptedEnvelope } from '../../utils/backupCrypto';
import { isShareBundle, mergeShareBundle, parseShareBundle, totalCount, type ShareBundle } from '../../utils/shareBundle';
import { MAX_IMPORT_BYTES, sanitizeBackup, type SanitizedBackup } from '../../utils/importSanitize';
import { clearBrowserStorage, eraseEverything, reloadApp } from '../../utils/eraseAll';
import { ReminderService } from '../../services/ReminderService';
import BackupPasswordFields from './data/BackupPasswordFields';
import { EMPTY_PASSWORD, resolvePassword, type PasswordState } from './data/passwordState';
import ShareFamilyModal from './data/ShareFamilyModal';
import EraseModal from './data/EraseModal';
import { BackupImportModal, ImportPasswordModal, SharePreviewModal } from './data/ImportModals';

const API = axios.create({ baseURL: API_BASE, withCredentials: true });

const DEFAULT_DROPDOWNS: ConfigDropdowns = {
  expenseCategories: [],
  todoCategories: [],
  personalInfoTypes: ['Bank info', 'ID card', 'Other'],
  credentialTypes: ['Bank', 'EB', 'WIFI', 'Utilities', 'Debit Card', 'Credit Card', 'Other'],
  fitnessFields: [],
  noteCategories: [],
  customCostCategories: [],
  benefitTypes: ['Food Card', 'Transport Allowance', 'Medical Benefits', 'Housing Allowance', 'Child Care'],
  familyMembers: ['Self', 'Spouse', 'Child 1', 'Child 2', 'Parent 1'],
};

/** Credentials stay unlocked this long after the last interaction. */
export const PIN_IDLE_MS = 2 * 60 * 1000;

export default function ProfilePage() {
  const { message } = App.useApp();
  const { t } = useTranslation();
  const { data, updateData, eraseAll, isDemo } = useAppData();
  const { changePin, verifyPin: verifyPinLocal, biometricAvailable, biometricEnabled, toggleBiometric, getBiometricType, eraseAllData } = useAuth();
  const account = useAccount();
  const [view, setView] = useState<'menu' | SubPageKey>('menu');
  const [pinVerified, setPinVerified] = useState(false);
  const [pinModal, setPinModal] = useState(false);
  /** What a successful PIN check is for: unlocking the credentials page, or one single PDF export. */
  const [pinPurpose, setPinPurpose] = useState<'unlock' | 'pdf' | 'json' | 'gdpr' | 'erase' | 'share' | 'fullpdf'>('unlock');
  /** Backups carry credentials in plain text, so they are left out unless the user opts in. */
  const [excludeCredentials, setExcludeCredentials] = useState(true);
  /** Password (or the explicit plain opt-out) for the next backup export. */
  const [exportPw, setExportPw] = useState<PasswordState>(EMPTY_PASSWORD);
  const [shareOpen, setShareOpen] = useState(false);
  const [eraseOpen, setEraseOpen] = useState(false);
  /** An encrypted file waiting for its password, and a received share waiting for the user to confirm the merge. */
  const [importEnvelope, setImportEnvelope] = useState<EncryptedEnvelope | null>(null);
  const [sharePreview, setSharePreview] = useState<ShareBundle | null>(null);
  /** A cleaned full backup waiting for the user to confirm that it replaces the stored data. */
  const [pendingBackup, setPendingBackup] = useState<{ clean: SanitizedBackup; encrypted: boolean } | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinState, setPinState] = useState({ current: '', new1: '', new2: '' });
  const [regionModal, setRegionModal] = useState<{ visible: boolean; editId?: string; name: string }>({ visible: false, name: '' });
  const [benefitModal, setBenefitModal] = useState<{ visible: boolean; editIndex?: number; name: string }>({ visible: false, name: '' });
  const [familyModal, setFamilyModal] = useState<{ visible: boolean; editIndex?: number; name: string }>({ visible: false, name: '' });
  const [biometricType, setBiometricType] = useState('Biometric');

  // Fetch biometric type on mount
  useEffect(() => {
    if (biometricAvailable) {
      getBiometricType().then(type => setBiometricType(type));
    }
  }, [biometricAvailable, getBiometricType]);

  // The PIN unlock never outlives the credentials / personal info pages, and expires after PIN_IDLE_MS without interaction.
  useEffect(() => {
    if (view !== 'credentials' && view !== 'personal') setPinVerified(false);
  }, [view]);
  useEffect(() => {
    if (!pinVerified) return undefined;
    let timer = setTimeout(() => setPinVerified(false), PIN_IDLE_MS);
    const bump = () => { clearTimeout(timer); timer = setTimeout(() => setPinVerified(false), PIN_IDLE_MS); };
    const events = ['pointerdown', 'keydown'] as const;
    events.forEach((e) => window.addEventListener(e, bump));
    return () => { clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, bump)); };
  }, [pinVerified]);

  if (!data) return <Empty description="No data loaded." />;

  /** Export, import, share and erase only work on the real data, never on the demo sample. */
  const blockedByDemo = (): boolean => {
    if (!isDemo) return false;
    message.warning(t('dataLife.demoBlocked'));
    return true;
  };

  const personalInfo: PersonalInfoItem[] = data.personalInfo || [];
  const credentials = data.credentials || [];
  const configDropdowns = data.settings?.configDropdowns;
  const personalInfoTypes = configDropdowns?.personalInfoTypes?.length
    ? configDropdowns.personalInfoTypes
    : ['Bank info', 'ID card', 'Other'];
  const credentialTypes = configDropdowns?.credentialTypes?.length
    ? configDropdowns.credentialTypes
    : ['Bank', 'EB', 'WIFI', 'Utilities', 'Debit Card', 'Credit Card', 'Other'];
  const benefitTypes = configDropdowns?.benefitTypes || DEFAULT_DROPDOWNS.benefitTypes;
  const familyMembers = configDropdowns?.familyMembers || DEFAULT_DROPDOWNS.familyMembers;

  // --- Personal Info ---
  const removeInfo = (item: PersonalInfoItem) => {
    if (item.attachmentFilename) {
      API.delete(`/attachments/${item.attachmentFilename}`).catch(() => {});
    }
    updateData({ personalInfo: personalInfo.filter(p => p.id !== item.id) });
  };

  const handleUpload = async (file: File, itemId: string) => {
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await API.post(`/attachments/${itemId}`, formData);
      const updated = personalInfo.map(p =>
        p.id === itemId ? { ...p, attachmentFilename: res.data.filename } : p
      );
      updateData({ personalInfo: updated });
      message.success(t('profileMsg.uploaded'));
    } catch {
      message.error(t('profileMsg.uploadFailed'));
    }
    return false;
  };

  const handleDownload = async (filename: string) => {
    try {
      const res = await API.get(`/attachments/${filename}`, { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = filename.replace(/^\d+-/, '');
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      message.error(t('profileMsg.downloadFailed'));
    }
  };

  const handleDeleteAttachment = async (filename: string, itemId: string) => {
    try {
      await API.delete(`/attachments/${filename}`);
      const updated = personalInfo.map(p => p.id === itemId ? { ...p, attachmentFilename: undefined } : p);
      updateData({ personalInfo: updated });
      message.success(t('profileMsg.attDeleted'));
    } catch {
      message.error(t('profileMsg.attDeleteFailed'));
    }
  };

  const uniqueBelongsTo = Array.from(new Set(personalInfo.map(p => p.belongsTo).filter(Boolean)));
  const uniqueCredBelongsTo = Array.from(new Set(credentials.map(c => c.belongsTo).filter((b): b is string => !!b)));
  const regionNamesForBank = (data?.settings?.regions || []).map((r: Region) => r.name);
  const bankCountryOptions = Array.from(new Set([
    ...regionNamesForBank,
    'India',
    'Belgium',
    'United Kingdom',
    'United States',
    'Canada',
    'Other',
  ])).map((country) => ({ value: country }));

  // Share handler for Personal Info (only name and value, no sensitive data)
  const handleShareInfo = async (item: PersonalInfoItem) => {
    let shareText = '';
    
    // Special format for Bank Info
    if (isBankInfoType(item.type)) {
      const parts: string[] = [];
      const { routingLabel, routingValue } = getRoutingCodeMeta(item);
      if (item.name) parts.push(`Name: ${item.name}`);
      if (item.bankCountry) parts.push(`Country: ${item.bankCountry}`);
      if (item.bankName) parts.push(`Bank Name: ${item.bankName}`);
      if (item.nameAsPerBank) parts.push(`Name as per Bank: ${item.nameAsPerBank}`);
      if (item.accountNumber) parts.push(`Account Number: ${item.accountNumber}`);
      if (item.branchName) parts.push(`Branch Name: ${item.branchName}`);
      if (routingValue) parts.push(`${routingLabel}: ${routingValue}`);
      if (item.iban) parts.push(`IBAN: ${item.iban}`);
      if (item.swiftBic) parts.push(`SWIFT/BIC: ${item.swiftBic}`);
      shareText = parts.join('\n');
    } else {
      // Default format for other types
      shareText = `${item.name}: ${item.value}`;
    }
    
    try {
      if (Capacitor.isNativePlatform()) {
        await Share.share({
          title: item.name,
          text: shareText,
          dialogTitle: 'Share Personal Info',
        });
      } else {
        // Web fallback - copy to clipboard
        await navigator.clipboard.writeText(shareText);
        message.success(t('profileMsg.copied'));
      }
    } catch (err) {
      console.error('Error sharing:', err);
      message.error(t('profileMsg.shareFailed'));
    }
  };

  const handleShareProfileDetails = async () => {
    const lines: string[] = ['Profile Details'];

    if (settings.userName) lines.push(`Full Name: ${settings.userName}`);
    if (settings.nickname) lines.push(`Nickname: ${settings.nickname}`);
    if (settings.email) lines.push(`Email: ${settings.email}`);
    if (settings.phone) lines.push(`Phone: ${settings.phone}`);
    if (settings.address) lines.push(`Address: ${settings.address}`);

    const shareText = lines.join('\n');
    try {
      if (Capacitor.isNativePlatform()) {
        await Share.share({
          title: 'Profile Details',
          text: shareText,
          dialogTitle: 'Share Profile Details',
        });
      } else {
        await navigator.clipboard.writeText(shareText);
        message.success(t('profileMsg.profileCopied'));
      }
    } catch (err) {
      console.error('Error sharing profile details:', err);
      message.error(t('profileMsg.shareProfileFailed'));
    }
  };

  /** Credentials and personal info re-check every time: Face ID on the phone when enabled, otherwise the PIN. */
  const requestUnlock = async () => {
    if (Capacitor.isNativePlatform() && biometricEnabled) {
      try {
        if (await BiometricService.authenticateDeviceOwner(t('privacy.unlockReason'))) { setPinVerified(true); return; }
      } catch { /* fall back to the PIN */ }
    }
    setPinPurpose('unlock');
    setPinModal(true);
  };

  const verifyPin = async () => {
    // A backup needs a valid password (or the plain opt-out) before anything else happens.
    if ((pinPurpose === 'json' || pinPurpose === 'gdpr') && resolvePassword(exportPw).issue) {
      message.error(t(resolvePassword(exportPw).issue === 'short' ? 'dataLife.passwordShort' : 'dataLife.passwordMismatch'));
      return;
    }
    try {
      if (Capacitor.isNativePlatform()) {
        // On the phone the PIN lives in the on-device database, there is no server to ask.
        if (!(await verifyPinLocal(pinInput))) throw new Error('invalid pin');
      } else {
        await API.post('/auth/verify-pin', { pin: pinInput });
      }
      const purpose = pinPurpose;
      const pin = pinInput;
      setPinModal(false);
      setPinInput('');
      setPinPurpose('unlock');
      message.success(t('profileMsg.pinVerified'));
      if (purpose === 'pdf') await exportCredentialsPdf();
      else if (purpose === 'json') await runBackupExport('backup', 'profileMsg.backupSaved');
      else if (purpose === 'gdpr') await runBackupExport('my-data', 'profileMsg.exportReady');
      else if (purpose === 'erase') await runErase(pin);
      else if (purpose === 'fullpdf') await runFullPdfExport();
      else if (purpose === 'share') setShareOpen(true);
      else setPinVerified(true);
    } catch {
      message.error(t('profileMsg.pinInvalid'));
    }
  };

  // PDF Export handlers (only for personal info, not credentials)
  const handleDownloadPdf = async () => {
    try {
      await downloadPdf({
        title: 'Personal Information',
        subtitle: `${personalInfo.length} items`,
        filename: `Personal_Info_${dayjs().format('YYYY-MM-DD')}`,
        columns: [
          { title: 'Name', dataIndex: 'name' },
          { title: 'Value', dataIndex: 'value' },
          { title: 'Type', dataIndex: 'type' },
          { title: 'Belongs To', dataIndex: 'belongsTo' },
          { title: 'Bank Country', dataIndex: 'bankCountry', render: (v) => v || '-' },
          { title: 'Bank Name', dataIndex: 'bankName', render: (v) => v || '-' },
          { title: 'Name as per Bank', dataIndex: 'nameAsPerBank', render: (v) => v || '-' },
          { title: 'Account Number', dataIndex: 'accountNumber', render: (v) => v || '-' },
          { title: 'Branch Name', dataIndex: 'branchName', render: (v) => v || '-' },
          {
            title: 'Routing / Bank Code',
            dataIndex: 'bankRoutingCode',
            render: (_, row) => row.bankRoutingCode || row.ifscCode || '-',
          },
          { title: 'Routing Label', dataIndex: 'bankRoutingCodeLabel', render: (v) => v || '-' },
          { title: 'IBAN', dataIndex: 'iban', render: (v) => v || '-' },
          { title: 'SWIFT / BIC', dataIndex: 'swiftBic', render: (v) => v || '-' },
          { title: 'Attachment', dataIndex: 'attachmentFilename', render: (v) => v ? 'Yes' : '-' },
        ],
        data: personalInfo,
        additionalInfo: [`Generated on ${dayjs().format('DD MMM YYYY HH:mm')}`],
      });
      message.success(t('profileMsg.piPdfDone'));
    } catch (err) {
      console.error(err);
      message.error(t('profileMsg.pdfFailed'));
    }
  };

  // Credentials export handlers (requires PIN verification)
  // The export always asks for a fresh PIN, even when the page is already unlocked.
  const handleDownloadCredentialsPdf = () => {
    message.warning(t('profileMsg.verifyPinFirst'));
    setPinPurpose('pdf');
    setPinModal(true);
  };
  const exportCredentialsPdf = async () => {
    try {
      const exportCredentials = credentials.map((cred) => normalizeCredentialByType(cred));
      await downloadPdf({
        title: 'Credentials (CONFIDENTIAL)',
        subtitle: `${exportCredentials.length} items`,
        filename: `Credentials_${dayjs().format('YYYY-MM-DD')}`,
        columns: [
          { title: 'Name', dataIndex: 'name' },
          { title: 'Type', dataIndex: 'type' },
          { title: 'Username/UserID', dataIndex: 'username', render: (v) => v || '-' },
          { title: 'Password', dataIndex: 'password', render: (v) => v || '-' },
          { title: 'Card Number', dataIndex: 'cardNumber', render: (v) => v || '-' },
          { title: 'CVV', dataIndex: 'cvv', render: (v) => v || '-' },
          { title: 'Expiry Date', dataIndex: 'expiryDate', render: (v) => v || '-' },
          { title: 'PIN', dataIndex: 'pin', render: (v) => v || '-' },
          { title: 'Belongs To', dataIndex: 'belongsTo' },
        ],
        data: exportCredentials,
        additionalInfo: [
          'CONFIDENTIAL - Keep secure',
          `Generated on ${dayjs().format('DD MMM YYYY HH:mm')}`,
        ],
        headerColor: [207, 19, 34], // Red color for warning
      });
      message.success(t('profileMsg.credPdfDone'));
    } catch (err) {
      console.error(err);
      message.error(t('profileMsg.pdfFailed'));
    }
  };

  // ── Settings Handlers ────────────────────────────────────────────
  const settings = data?.settings || { 
    eurToInrRate: 1, 
    displayCurrency: '' as const, 
    baseCurrencyCode: '',
    secondaryCurrencyCode: '',
    appName: '', 
    users: [], 
    configDropdowns: DEFAULT_DROPDOWNS,
    regions: [{ id: 'region1', name: 'Region 1' }, { id: 'region2', name: 'Region 2' }]
  };
  
  const baseCurrencyCode = settings.baseCurrencyCode || '';
  const secondaryCurrencyCode = settings.secondaryCurrencyCode || '';
  const regions: Region[] = settings.regions || [
    { id: 'region1', name: 'Region 1' },
    { id: 'region2', name: 'Region 2' }
  ];
  const region1Name = regions[0]?.name || 'Region 1';
  const region2Name = regions[1]?.name || 'Region 2';

  const handleChangeSetting = (field: string, value: any) => {
    updateData({ settings: { ...settings, [field]: value } });
  };

  // ── Region Management ───────────────────────────────────────────
  const handleAddOrEditRegion = () => {
    if (!regionModal.name.trim()) {
      message.error(t('profileMsg.regionEmpty'));
      return;
    }
    
    let updatedRegions: Region[];
    if (regionModal.editId) {
      // Edit existing region
      updatedRegions = regions.map(r => 
        r.id === regionModal.editId ? { ...r, name: regionModal.name.trim() } : r
      );
      message.success(t('profileMsg.regionUpdated'));
    } else {
      // Add new region (max 3 supported)
      if (regions.length >= 3) {
        message.warning(t('profileMsg.regionMax'));
        return;
      }
      const newId = `region${Date.now()}`;
      updatedRegions = [...regions, { id: newId, name: regionModal.name.trim() }];
      message.success(t('profileMsg.regionAdded'));
    }
    
    handleChangeSetting('regions', updatedRegions);
    setRegionModal({ visible: false, name: '' });
  };

  const handleDeleteRegion = (id: string) => {
    if (regions.length <= 1) {
      message.warning(t('profileMsg.regionMin'));
      return;
    }
    
    const updatedRegions = regions.filter(r => r.id !== id);
    handleChangeSetting('regions', updatedRegions);
    message.success(t('profileMsg.regionDeleted'));
  };

  const handleEditRegion = (region: Region) => {
    setRegionModal({ visible: true, editId: region.id, name: region.name });
  };

  const handleChangeConfigDropdowns = (partial: Partial<ConfigDropdowns>) => {
    const currentDropdowns = data?.settings?.configDropdowns || DEFAULT_DROPDOWNS;
    updateData({ settings: { ...settings, configDropdowns: { ...currentDropdowns, ...partial } } });
  };

  // ── Benefit Types Management ───────────────────────────────────
  const handleAddOrEditBenefitType = () => {
    const value = benefitModal.name.trim();
    if (!value) {
      message.error(t('profileMsg.benefitEmpty'));
      return;
    }

    const normalized = value.toLowerCase();
    const duplicateIndex = benefitTypes.findIndex((b, idx) => b.toLowerCase() === normalized && idx !== benefitModal.editIndex);
    if (duplicateIndex !== -1) {
      message.warning(t('profileMsg.benefitExists'));
      return;
    }

    let updated: string[];
    if (benefitModal.editIndex !== undefined) {
      updated = benefitTypes.map((b, idx) => idx === benefitModal.editIndex ? value : b);
      message.success(t('profileMsg.benefitUpdated'));
    } else {
      updated = [...benefitTypes, value];
      message.success(t('profileMsg.benefitAdded'));
    }

    handleChangeConfigDropdowns({ benefitTypes: updated });
    setBenefitModal({ visible: false, name: '' });
  };

  const handleDeleteBenefitType = (index: number) => {
    const updated = benefitTypes.filter((_, idx) => idx !== index);
    handleChangeConfigDropdowns({ benefitTypes: updated });
    message.success(t('profileMsg.benefitDeleted'));
  };

  // ── Family Members Management ──────────────────────────────────
  const handleAddOrEditFamilyMember = () => {
    const value = familyModal.name.trim();
    if (!value) {
      message.error(t('profileMsg.familyEmpty'));
      return;
    }

    if (familyMembers.length >= 5 && familyModal.editIndex === undefined) {
      message.warning(t('profileMsg.familyMax'));
      return;
    }

    const normalized = value.toLowerCase();
    const duplicateIndex = familyMembers.findIndex((m, idx) => m.toLowerCase() === normalized && idx !== familyModal.editIndex);
    if (duplicateIndex !== -1) {
      message.warning(t('profileMsg.familyExists'));
      return;
    }

    let updated: string[];
    if (familyModal.editIndex !== undefined) {
      updated = familyMembers.map((m, idx) => idx === familyModal.editIndex ? value : m);
      message.success(t('profileMsg.familyUpdated'));
    } else {
      updated = [...familyMembers, value];
      message.success(t('profileMsg.familyAdded'));
    }

    handleChangeConfigDropdowns({ familyMembers: updated });
    setFamilyModal({ visible: false, name: '' });
  };

  const handleDeleteFamilyMember = (index: number) => {
    if (familyMembers.length <= 1) {
      message.warning(t('profileMsg.familyMin'));
      return;
    }
    const updated = familyMembers.filter((_, idx) => idx !== index);
    handleChangeConfigDropdowns({ familyMembers: updated });
    message.success(t('profileMsg.familyDeleted'));
  };

  // Exports can carry every secret in plain text, so they always ask for the PIN first.
  // The file is encrypted with the chosen password unless the user explicitly opts out.
  const runBackupExport = async (kind: 'backup' | 'my-data', successKey: string) => {
    if (blockedByDemo()) return;
    const sealed = await sealJson(excludeCredentials ? withoutCredentials(data) : data, resolvePassword(exportPw).password);
    const filename = backupFileName(brandSlug(), kind, new Date().toISOString().slice(0, 10), sealed.encrypted);
    await fileStorage.saveTextBackup(sealed.text, filename, sealed.mime);
    setExportPw(EMPTY_PASSWORD);
    message.success(t(sealed.encrypted ? 'dataLife.encryptedSaved' : successKey));
  };
  const startExport = (purpose: 'json' | 'gdpr') => { if (blockedByDemo()) return; setExportPw(EMPTY_PASSWORD); setPinPurpose(purpose); setPinModal(true); };
  const handleExportJson = () => startExport('json');
  const handleGdprExport = () => startExport('gdpr');

  /**
   * A full backup is whitelisted and shown in a confirmation step (what is inside, that it replaces everything, a backup
   * offer, a warning when the file is not encrypted); a family share is only previewed and merged after confirmation.
   */
  const applyImported = async (parsed: Record<string, any>, encrypted: boolean) => {
    if (isShareBundle(parsed)) {
      const bundle = parseShareBundle(parsed);
      if (bundle) setSharePreview(bundle); else message.error(t('dataLife.shareInvalid'));
      return;
    }
    const clean = sanitizeBackup(parsed);
    if (!clean) { message.error(t('profileMsg.importInvalid')); return; }
    setPendingBackup({ clean, encrypted });
  };

  const confirmBackupImport = async () => {
    if (!pendingBackup || blockedByDemo()) return;
    const { clean } = pendingBackup;
    setPendingBackup(null);
    try {
      const { settings: importedSettings, ...rest } = clean.data as Record<string, any>;
      const safeSettings = importedSettings
        ? {
            ...importedSettings,
            appName: settings.appName,
          }
        : undefined;
      const withSettings = safeSettings ? { ...rest, settings: safeSettings } : rest;
      // A backup exported without credentials must not erase the ones already stored.
      const { credentials: importedCreds, ...withoutCreds } = withSettings;
      const toImport = Array.isArray(importedCreds) && importedCreds.length === 0 ? withoutCreds : withSettings;
      await updateData(toImport);
      message.success(t('profileMsg.importOk'));
    } catch {
      message.error(t('dataLife.importFailed'));
    }
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const input = e.target;
    if (blockedByDemo()) { input.value = ''; return; }
    if (file.size > MAX_IMPORT_BYTES) { message.error(t('dataLife.importTooLarge')); input.value = ''; return; }
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const kind = classifyBackupText(ev.target?.result as string);
        if (kind.kind === 'encrypted') setImportEnvelope(kind.envelope);
        else if (kind.kind === 'plain') await applyImported(kind.value as Record<string, any>, false);
        else message.error(t('profileMsg.importInvalid'));
      } catch {
        message.error(t('profileMsg.importInvalid'));
      }
    };
    reader.readAsText(file);
    input.value = '';
  };

  /** Throws a BackupError (shown in the dialog) when the password is wrong or the file is damaged. */
  const unlockImport = async (password: string) => {
    if (!importEnvelope) return;
    const inner = classifyBackupText(await decryptEnvelope(importEnvelope, password));
    if (inner.kind !== 'plain') throw new BackupError('corrupt');
    setImportEnvelope(null);
    await applyImported(inner.value as Record<string, any>, true);
  };

  const confirmShareMerge = async () => {
    if (!sharePreview || blockedByDemo()) return;
    try {
      const { patch, added } = mergeShareBundle(data, sharePreview);
      setSharePreview(null);
      if (Object.keys(patch).length > 0) await updateData(patch);
      message.success(t('dataLife.shareImported', { count: totalCount(added) }));
    } catch {
      setSharePreview(null);
      message.error(t('dataLife.importFailed'));
    }
  };

  /** Wipes everything this app stored here, then reloads into onboarding. */
  const runErase = async (pin?: string) => {
    if (blockedByDemo()) return;
    const native = Capacitor.isNativePlatform();
    const result = await eraseEverything({
      // The phone's wipe reports `false` when it could not run; that must count as a failure, not a success.
      wipeData: native ? async () => { if (!(await eraseAllData())) throw new Error('erase not available'); } : () => eraseAll(pin),
      deleteCredentials: async () => { await BiometricService.deleteCredentials(); },
      cancelNotifications: () => ReminderService.cancelAll(),
      clearPreferences: native ? () => Preferences.clear() : async () => undefined,
      clearBrowserStorage: () => clearBrowserStorage(),
    });
    if (!result.ok) { message.error(result.remaining.length > 0 ? t('dataLife.eraseFailedRemain', { items: result.remaining.join(', ') }) : t('dataLife.eraseFailed')); return; }
    if (result.failed.length > 0) message.warning(t('dataLife.erasePartial', { items: result.failed.join(', ') }));
    else message.success(t('dataLife.erased'));
    reloadApp();
  };

  /** After the typed word: Face ID on the phone when enabled, otherwise the PIN, then the wipe. */
  const confirmErase = async () => {
    setEraseOpen(false);
    if (blockedByDemo()) return;
    if (Capacitor.isNativePlatform() && biometricEnabled) {
      try {
        if (await BiometricService.authenticateDeviceOwner(t('privacy.unlockReason'))) { await runErase(); return; }
      } catch { /* fall back to the PIN */ }
    }
    setPinPurpose('erase');
    setPinModal(true);
  };

  /** The full PDF holds every secret in plain text, so it asks for the PIN like the other exports. */
  const handleExportPdf = () => {
    if (blockedByDemo()) return;
    setPinPurpose('fullpdf');
    setPinModal(true);
  };

  const runFullPdfExport = async () => {
    if (blockedByDemo()) return;
    try {
      const { default: jsPDF } = await import('jspdf');
      const { default: autoTable } = await import('jspdf-autotable');

      const doc = new jsPDF({ orientation: 'portrait' });
      const appName = displayAppName(settings.appName);
      let y = 20;

      const addSection = (title: string) => {
        if (y > 260) { doc.addPage(); y = 20; }
        doc.setFontSize(13);
        doc.setTextColor(102, 126, 234);
        doc.text(title, 14, y);
        y += 6;
        doc.setTextColor(0, 0, 0);
      };

      // Cover
      doc.setFontSize(20);
      doc.setTextColor(102, 126, 234);
      doc.text(appName, 105, 40, { align: 'center' });
      doc.setFontSize(11);
      doc.setTextColor(100, 100, 100);
      doc.text(`Full Data Export — ${dayjs().format('DD MMM YYYY')}`, 105, 50, { align: 'center' });
      doc.addPage();
      y = 20;

      // Income
      if (data.income?.length) {
        addSection('Income');
        autoTable(doc, {
          startY: y, 
          head: [['Name', 'Salary (€)', 'Benefits (€)']],
          body: data.income.map(i => {
            const totalBenefits = (i.benefits || []).reduce((sum, b) => sum + b.amount, 0);
            return [i.name, i.salary, totalBenefits];
          }),
          styles: { fontSize: 9 }, 
          headStyles: { fillColor: [102, 126, 234] },
          margin: { left: 14 },
        });
        y = (doc as any).lastAutoTable.finalY + 8;
      }

      // Savings Goals
      if (data.savingsGoals?.length) {
        if (y > 220) { doc.addPage(); y = 20; }
        addSection('Savings Goals');
        autoTable(doc, {
          startY: y, head: [['Title', 'Target (€)', 'Saved (€)', 'Remaining (€)', 'Priority', 'Achieved']],
          body: data.savingsGoals.map(g => [g.title, g.targetAmount, g.amountSavedSoFar, g.remainingAmount, g.priority, g.isAchieved ? 'Yes' : 'No']),
          styles: { fontSize: 9 }, headStyles: { fillColor: [102, 126, 234] },
          margin: { left: 14 },
        });
        y = (doc as any).lastAutoTable.finalY + 8;
      }

      // Appointments (excluding done items)
      const appointments = data.todos?.filter((t: any) => t.isAppointment && t.status !== 'done') || [];
      if (appointments.length) {
        if (y > 220) { doc.addPage(); y = 20; }
        addSection('Appointments (Pending)');
        autoTable(doc, {
          startY: y, head: [['Task', 'Category', 'Date', 'Time', 'Location', 'Priority', 'Status']],
          body: appointments.map((t: any) => [
            t.name, 
            t.category || '-', 
            t.appointmentDate ? dayjs(t.appointmentDate).format('DD MMM YYYY') : '-',
            t.appointmentTime || '-',
            t.appointmentLocation || '-',
            t.priority, 
            t.status,
          ]),
          styles: { fontSize: 9 }, headStyles: { fillColor: [102, 126, 234] },
          margin: { left: 14 },
        });
        y = (doc as any).lastAutoTable.finalY + 8;
      }

      // Todos (excluding done items)
      const regularTodos = data.todos?.filter((t: any) => !t.isAppointment && t.status !== 'done') || [];
      if (regularTodos.length) {
        if (y > 220) { doc.addPage(); y = 20; }
        addSection('TODO Items (Pending)');
        autoTable(doc, {
          startY: y, head: [['Task', 'Category', 'Priority', 'Status', 'Country']],
          body: regularTodos.map((t: any) => [t.name, t.category || '-', t.priority, t.status, t.location || '-']),
          styles: { fontSize: 9 }, headStyles: { fillColor: [102, 126, 234] },
          margin: { left: 14 },
        });
        y = (doc as any).lastAutoTable.finalY + 8;
      }

      // Personal Info
      if (data.personalInfo?.length) {
        if (y > 220) { doc.addPage(); y = 20; }
        addSection('Personal Info');
        autoTable(doc, {
          startY: y,
          head: [['Name', 'Value', 'Type', 'Belongs To', 'Bank Country', 'Bank Name', 'Name as per Bank', 'Account Number', 'Branch Name', 'Routing Label', 'Routing / Bank Code', 'IBAN', 'SWIFT/BIC']],
          body: data.personalInfo.map((p: any) => [
            p.name, 
            p.value, 
            p.type, 
            p.belongsTo,
            p.bankCountry || '-',
            p.bankName || '-',
            p.nameAsPerBank || '-',
            p.accountNumber || '-',
            p.branchName || '-',
            p.bankRoutingCodeLabel || (p.ifscCode ? 'IFSC Code' : '-'),
            p.bankRoutingCode || p.ifscCode || '-',
            p.iban || '-',
            p.swiftBic || '-',
          ]),
          styles: { fontSize: 9 }, headStyles: { fillColor: [102, 126, 234] },
          margin: { left: 14 },
        });
        y = (doc as any).lastAutoTable.finalY + 8;
      }

      // Notes
      if (data.notes?.length) {
        if (y > 220) { doc.addPage(); y = 20; }
        addSection('Notes');
        autoTable(doc, {
          startY: y, head: [['Title', 'Category', 'Content']],
          body: data.notes.map((n: any) => [n.title, n.category, n.content.slice(0, 200)]),
          styles: { fontSize: 9 }, headStyles: { fillColor: [102, 126, 234] },
          columnStyles: { 2: { cellWidth: 100 } },
          margin: { left: 14 },
        });
        y = (doc as any).lastAutoTable.finalY + 8;
      }

      // Fitness entries
      if (data.fitnessEntries?.length) {
        if (y > 220) { doc.addPage(); y = 20; }
        addSection('Fitness Measurements');
        autoTable(doc, {
          startY: y, head: [['Date', 'Person', 'Height (in)', 'Weight (kg)', 'BMI', 'Body Fat %']],
          body: data.fitnessEntries.map((f: any) => [
            dayjs(f.date).format('DD MMM YYYY'), f.person,
            f.height || '-', f.weight || '-', f.bmi || '-', f.bodyFat ? `${f.bodyFat}%` : '-',
          ]),
          styles: { fontSize: 9 }, headStyles: { fillColor: [102, 126, 234] },
          margin: { left: 14 },
        });
        y = (doc as any).lastAutoTable.finalY + 8;
      }

      // Region 1 Expenses
      if (data.expenses?.length) {
        if (y > 220) { doc.addPage(); y = 20; }
        addSection(`${region1Name} Expenses`);
        const periods = data.expensePeriods || [];
        const periodHeaders = periods.map((p: any) => `${p.name} (€)`);
        autoTable(doc, {
          startY: y,
          head: [['Name', 'Source', ...periodHeaders]],
          body: data.expenses.map((e: any) => [
            e.name,
            e.source,
            ...periods.map((p: any) => e.amounts?.[p.id] ?? 0),
          ]),
          styles: { fontSize: 9 }, headStyles: { fillColor: [102, 126, 234] },
          margin: { left: 14 },
        });
        y = (doc as any).lastAutoTable.finalY + 8;
      }

      // Region 2 Expenses
      if (data.indiaExpenses?.length) {
        if (y > 220) { doc.addPage(); y = 20; }
        addSection(`${region2Name} Expenses`);
        autoTable(doc, {
          startY: y, head: [['Name', 'Amount (₹)', 'Source']],
          body: data.indiaExpenses.map((e: any) => [e.name, e.amount, e.source]),
          styles: { fontSize: 9 }, headStyles: { fillColor: [102, 126, 234] },
          margin: { left: 14 },
        });
        y = (doc as any).lastAutoTable.finalY + 8;
      }

      // Expense Summary
      if (data.expenses?.length && data.indiaExpenses?.length) {
        if (y > 220) { doc.addPage(); y = 20; }
        addSection('Summary - Amount to Transfer');
        
        const rate = data.settings?.eurToInrRate || 1;
        const region2Expenses = data.indiaExpenses || [];
        
        // Parent expenses (any expense with "Dad" or "Mom" in the name)
        const parentExpensesInr = region2Expenses.filter((e: any) => 
          e.name.includes('Dad') || e.name.includes('Mom')
        ).reduce((sum: number, e: any) => sum + e.amount, 0);
        const parentExpensesBase = rate > 0 ? parentExpensesInr / rate : 0;

        const loanExpensesInr = region2Expenses.filter((e: any) => {
          const n = e.name.toLowerCase();
          return (n.includes('loan emi') || n.includes('home loan emi')) && !n.includes('13th');
        }).reduce((sum: number, e: any) => sum + e.amount, 0);
        const loanExpensesBase = rate > 0 ? loanExpensesInr / rate : 0;

        const otherRegion2ExpensesInr = region2Expenses.filter((e: any) => {
          const n = e.name.toLowerCase();
          return !e.name.includes('Dad') && !e.name.includes('Mom') && !n.includes('loan emi') && !n.includes('13th');
        }).reduce((sum: number, e: any) => sum + e.amount, 0);
        const otherRegion2ExpensesBase = rate > 0 ? otherRegion2ExpensesInr / rate : 0;

        const thirteenthEmiInr = region2Expenses.filter((e: any) => 
          e.name.toLowerCase().includes('13th')
        ).reduce((sum: number, e: any) => sum + e.amount, 0);
        const thirteenthEmiBase = rate > 0 ? thirteenthEmiInr / rate : 0;

        const otherExpensesTotal = otherRegion2ExpensesBase + thirteenthEmiBase;
        const totalToSend = otherExpensesTotal + parentExpensesBase + loanExpensesBase;

        const formatBase = (amount: number) => formatAmountInCurrency(amount, baseCurrencyCode || 'USD');

        autoTable(doc, {
          startY: y,
          body: [
            ['Other Expenses + 13th EMI', formatBase(otherExpensesTotal)],
            ['Parent Expenses', formatBase(parentExpensesBase)],
            ['For loan EMI', formatBase(loanExpensesBase)],
            ['', ''],
            ['Total to Transfer', formatBase(totalToSend)]
          ],
          styles: { fontSize: 10 },
          didParseCell: (cellData: any) => {
            if (cellData.row.index === 3) {
              cellData.cell.styles.fillColor = [255, 255, 255];
              cellData.cell.styles.lineWidth = 0;
            }
            if (cellData.row.index === 4) {
              cellData.cell.styles.fontStyle = 'bold';
              cellData.cell.styles.fillColor = [245, 245, 245];
            }
          },
          columnStyles: {
            0: { cellWidth: 120 },
            1: { cellWidth: 50, halign: 'right' }
          },
          margin: { left: 14 }
        });
        y = (doc as any).lastAutoTable.finalY + 8;
      }

      // Loan Overview
      if (data.homeLoan) {
        if (y > 220) { doc.addPage(); y = 20; }
        addSection(`${(data.homeLoan.loanName || data.homeLoan.loanType || 'Loan')} Overview`);
        const hl = data.homeLoan;
        const hlp = hl.propertyLoan;
        autoTable(doc, {
          startY: y,
          head: [['Item', 'Value']],
          body: [
            ['Loan Sanctioned', hl.loanSanctioned ?? '-'],
            ['Monthly EMI', (hl.emiAmount ?? hlp?.emiInRupees) ?? '-'],
            ...(hlp?.emiInEuro != null ? [['Monthly EMI (base currency)', hlp.emiInEuro]] : []),
            ['Interest Rate', hl.interestRate != null ? `${formatNumber(hl.interestRate * 100, undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : '-'],
            ['Tenure (months)', hl.loanTenureMonths ?? '-'],
            ...(hlp ? [
              ['Plot Cost', hlp.totalCostForPlot ?? '-'],
              ['Construction Cost', hlp.totalConstructionCost ?? '-'],
              ['Interior Cost', hlp.totalInteriorCost ?? '-'],
              ['Total Project Cost', hlp.totalProjectCost ?? '-'],
            ] : []),
          ],
          styles: { fontSize: 9 }, headStyles: { fillColor: [102, 126, 234] },
          columnStyles: { 0: { fontStyle: 'bold' } },
          margin: { left: 14 },
        });
        y = (doc as any).lastAutoTable.finalY + 8;

        if (hlp?.plotSubCosts?.length) {
          if (y > 220) { doc.addPage(); y = 20; }
          addSection('Plot Sub-Costs');
          autoTable(doc, {
            startY: y, head: [['Name', 'Amount (₹)']],
            body: hlp.plotSubCosts!.map((s: any) => [s.name, s.amount]),
            styles: { fontSize: 9 }, headStyles: { fillColor: [102, 126, 234] },
            margin: { left: 14 },
          });
          y = (doc as any).lastAutoTable.finalY + 8;
        }

        if (hlp?.constructionSubCosts?.length) {
          if (y > 220) { doc.addPage(); y = 20; }
          addSection('Construction Sub-Costs');
          autoTable(doc, {
            startY: y, head: [['Name', 'Amount']],
            body: hlp.constructionSubCosts.map((s: any) => [s.name, s.amount]),
            styles: { fontSize: 9 }, headStyles: { fillColor: [102, 126, 234] },
            margin: { left: 14 },
          });
          y = (doc as any).lastAutoTable.finalY + 8;
        }

        if (hlp?.interiorCosts?.length) {
          if (y > 220) { doc.addPage(); y = 20; }
          addSection('Interior Costs');
          autoTable(doc, {
            startY: y, head: [['Name', 'Amount']],
            body: hlp.interiorCosts.map((s: any) => [s.name, s.amount]),
            styles: { fontSize: 9 }, headStyles: { fillColor: [102, 126, 234] },
            margin: { left: 14 },
          });
          y = (doc as any).lastAutoTable.finalY + 8;
        }
      }

      await saveJsPdfDoc(doc, `${appName.replace(/\s+/g, '_')}_Export_${dayjs().format('YYYY-MM-DD')}.pdf`);
      message.success(t('profileMsg.pdfExported'));
    } catch {
      message.error(t('profileMsg.pdfFailed'));
    }
  };

  const handlePinChange = async () => {
    if (pinState.new1 !== pinState.new2) {
      message.error(t('profileMsg.pinMismatch'));
      return;
    }
    if (pinState.new1.length < 4 || pinState.new1.length > 6 || !/^\d+$/.test(pinState.new1)) {
      message.error(t('profileMsg.pinLength'));
      return;
    }
    const result = await changePin(pinState.current, pinState.new1);
    if (result.success) {
      message.success(t('profileMsg.pinChanged'));
      setPinState({ current: '', new1: '', new2: '' });
    } else {
      message.error(result.error || t('profileMsg.pinChangeFailed'));
    }
  };

  const handleBiometricToggle = async (enabled: boolean) => {
    try {
      // Get biometric type for better messaging
      const bioType = await getBiometricType();
      setBiometricType(bioType);

      await toggleBiometric(enabled);
      
      if (enabled) {
        message.success(t('profileMsg.bioEnabled', { type: bioType }));
      } else {
        message.info(t('profileMsg.bioDisabled', { type: bioType }));
      }
    } catch (error: any) {
      message.error(error?.message || t('profileMsg.bioFailed'));
    }
  };

  const handleClearData = () => { if (!blockedByDemo()) setEraseOpen(true); };
  /** Like a backup export: the PIN first, then the picker. */
  const handleShareFamily = () => {
    if (blockedByDemo()) return;
    setPinPurpose('share');
    setPinModal(true);
  };

  return (
    <div className="pp-profile">
      {view === 'menu' && (
        <GeneralSubPage
          account={account}
          settings={settings}
          baseCurrencyCode={baseCurrencyCode}
          secondaryCurrencyCode={secondaryCurrencyCode}
          regions={regions}
          pinState={pinState}
          biometricAvailable={biometricAvailable}
          biometricEnabled={biometricEnabled}
          biometricType={biometricType}
          benefitTypes={benefitTypes}
          familyMembers={familyMembers}
          personalCount={personalInfo.length}
          credentialCount={credentials.length}
          handleChangeSetting={handleChangeSetting}
          handleEditRegion={handleEditRegion}
          handleDeleteRegion={handleDeleteRegion}
          setRegionModal={setRegionModal}
          setPinState={setPinState}
          handlePinChange={handlePinChange}
          handleBiometricToggle={handleBiometricToggle}
          handleExportJson={handleExportJson}
          handleExportPdf={handleExportPdf}
          handleImportJson={handleImportJson}
          handleGdprExport={handleGdprExport}
          handleClearData={handleClearData}
          handleShareFamily={handleShareFamily}
          setBenefitModal={setBenefitModal}
          handleDeleteBenefitType={handleDeleteBenefitType}
          setFamilyModal={setFamilyModal}
          handleDeleteFamilyMember={handleDeleteFamilyMember}
          handleShareProfileDetails={handleShareProfileDetails}
          onOpenSub={setView}
        />
      )}

      {view === 'personal' && (
        <PersonalInfoSubPage
          items={personalInfo}
          types={personalInfoTypes}
          owners={uniqueBelongsTo}
          countries={bankCountryOptions}
          pinVerified={pinVerified}
          requestPin={() => { void requestUnlock(); }}
          onItemsChange={(items) => updateData({ personalInfo: items })}
          onDeleteItem={removeInfo}
          onUpload={handleUpload}
          onDownload={handleDownload}
          onDeleteAttachment={handleDeleteAttachment}
          onShare={handleShareInfo}
          onPdf={handleDownloadPdf}
          onBack={() => setView('menu')}
        />
      )}

      {view === 'credentials' && (
        <CredentialsSubPage
          items={credentials}
          types={credentialTypes}
          owners={uniqueCredBelongsTo}
          pinVerified={pinVerified}
          requestPin={() => { void requestUnlock(); }}
          onItemsChange={(items) => updateData({ credentials: items })}
          onPdf={handleDownloadCredentialsPdf}
          onBack={() => setView('menu')}
        />
      )}

      <ResponsiveModal
        open={pinModal}
        onClose={() => { setPinModal(false); setPinInput(''); setPinPurpose('unlock'); }}
        title={t('settingsUi.verifyPinTitle')}
        size="sm"
        testId="pin-verify-modal"
        footer={(
          <div className="pp-modal-actions">
            <span className="pp-modal-actions__spacer" />
            <Button onClick={() => { setPinModal(false); setPinInput(''); setPinPurpose('unlock'); }}>{t('common.cancel')}</Button>
            <Button type="primary" onClick={verifyPin} data-testid="pin-verify-submit">{t('settingsUi.verifyAction')}</Button>
          </div>
        )}
      >
        <div className="pp-form">
          <Field label={t('settingsUi.fieldPin')}>
            <Input.Password value={pinInput} inputMode="numeric" onChange={(e) => setPinInput(e.target.value)} placeholder={t('settingsUi.pinPlaceholder')} maxLength={6} onPressEnter={verifyPin} autoFocus data-testid="pin-verify-input" />
          </Field>
          {(pinPurpose === 'json' || pinPurpose === 'gdpr') && (
            <>
              <Checkbox checked={excludeCredentials} onChange={(e) => setExcludeCredentials(e.target.checked)} data-testid="export-exclude-credentials">
                {t('settingsUi.excludeCredentials')}
              </Checkbox>
              <BackupPasswordFields value={exportPw} onChange={setExportPw} />
            </>
          )}
        </div>
      </ResponsiveModal>

      <ShareFamilyModal open={shareOpen} data={data} defaultName={settings.userName || ''} onClose={() => setShareOpen(false)} />
      <EraseModal
        open={eraseOpen}
        onClose={() => setEraseOpen(false)}
        onExportFirst={() => { setEraseOpen(false); handleExportJson(); }}
        onConfirm={() => { void confirmErase(); }}
      />
      <BackupImportModal
        pending={pendingBackup ? { counts: pendingBackup.clean.counts, encrypted: pendingBackup.encrypted, dropped: pendingBackup.clean.dropped.length } : null}
        onConfirm={() => { void confirmBackupImport(); }}
        onBackupFirst={() => { setPendingBackup(null); handleExportJson(); }}
        onClose={() => setPendingBackup(null)}
      />
      <ImportPasswordModal open={!!importEnvelope} onSubmit={unlockImport} onClose={() => setImportEnvelope(null)} />
      <SharePreviewModal bundle={sharePreview} onConfirm={() => { void confirmShareMerge(); }} onClose={() => setSharePreview(null)} />

      <NameEditModal
        testId="region-modal"
        open={regionModal.visible}
        title={regionModal.editId ? t('settingsUi.editRegion') : t('profile.addRegion')}
        label={t('settingsUi.regionName')}
        placeholder={t('settingsUi.phRegion')}
        value={regionModal.name}
        onChange={(name) => setRegionModal(s => ({ ...s, name }))}
        onSave={handleAddOrEditRegion}
        onClose={() => setRegionModal({ visible: false, name: '', editId: undefined })}
        saveLabel={regionModal.editId ? t('common.save') : t('common.add')}
      />
      <NameEditModal
        testId="benefit-modal"
        open={benefitModal.visible}
        title={benefitModal.editIndex !== undefined ? t('settingsUi.editBenefit') : t('profile.addBenefitType')}
        label={t('settingsUi.benefitName')}
        placeholder={t('settingsUi.phBenefit')}
        value={benefitModal.name}
        onChange={(name) => setBenefitModal(s => ({ ...s, name }))}
        onSave={handleAddOrEditBenefitType}
        onClose={() => setBenefitModal({ visible: false, name: '' })}
        saveLabel={benefitModal.editIndex !== undefined ? t('common.save') : t('common.add')}
      />
      <NameEditModal
        testId="family-modal"
        open={familyModal.visible}
        title={familyModal.editIndex !== undefined ? t('settingsUi.editFamily') : t('profile.addFamilyMember')}
        label={t('settingsUi.familyName')}
        placeholder={t('settingsUi.phFamily')}
        value={familyModal.name}
        onChange={(name) => setFamilyModal(s => ({ ...s, name }))}
        onSave={handleAddOrEditFamilyMember}
        onClose={() => setFamilyModal({ visible: false, name: '' })}
        saveLabel={familyModal.editIndex !== undefined ? t('common.save') : t('common.add')}
      />
    </div>
  );
}
