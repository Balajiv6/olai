import { useEffect, useState } from 'react';
import { Alert, App, Button, Input, Radio, Select, Switch } from 'antd';
import {
  DeleteOutlined, EditOutlined, LockOutlined, MailOutlined, PlusOutlined, ShareAltOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { AppSettings, Region } from '../../types';
import { COMMON_CURRENCIES } from '../../constants/currencies';
import i18n, { SUPPORTED_LANGUAGES } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import { Chip } from '../ui';
import AppearanceCard from '../shared/AppearanceCard';
import { Field } from './forms';
import { AUTO_LOCK_OPTIONS, getAutoLockMinutes, setAutoLockMinutes } from '../../utils/autoLock';

const currencyOptions = COMMON_CURRENCIES.map((c) => ({ value: c.code, label: `${c.symbol}  ${c.code} - ${c.name}` }));

type Change = (field: string, value: unknown) => void;

/** Editable list of labels with edit / delete icon buttons and an add button. */
export function EditableList({ rows, onAdd, onEdit, onDelete, addLabel, canDelete = true, addDisabled, emptyText, testId }: {
  rows: string[];
  onAdd: () => void;
  onEdit: (index: number) => void;
  onDelete: (index: number) => void;
  addLabel: string;
  canDelete?: boolean;
  addDisabled?: boolean;
  emptyText?: string;
  testId: string;
}) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const ask = (index: number) => modal.confirm({
    title: t('settingsUi.deleteItem'),
    content: t('common.deleteConfirm'),
    okText: t('common.delete'),
    okButtonProps: { danger: true },
    cancelText: t('common.cancel'),
    onOk: () => onDelete(index),
  });
  return (
    <div data-testid={testId}>
      {rows.length === 0 && emptyText && <p className="pp-muted">{emptyText}</p>}
      <ul className="pp-pf-list">
        {rows.map((label, index) => (
          <li key={`${label}-${index}`} className="pp-pf-list__row">
            <span className="pp-pf-list__label">{label}</span>
            <button type="button" className="pp-iconbtn" aria-label={`${t('common.edit')} ${label}`} onClick={() => onEdit(index)}><EditOutlined /></button>
            <button type="button" className="pp-iconbtn" aria-label={`${t('common.delete')} ${label}`} disabled={!canDelete} onClick={() => ask(index)}><DeleteOutlined /></button>
          </li>
        ))}
      </ul>
      <Button icon={<PlusOutlined />} onClick={onAdd} disabled={addDisabled} block>{addLabel}</Button>
    </div>
  );
}

export function ProfileDetailsSection({ settings, onChange, onShare }: { settings: AppSettings; onChange: Change; onShare: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="pp-form" data-testid="section-profile">
      <Field label={t('profile.fullName')}><Input value={settings.userName || ''} placeholder={t('profile.fullNamePlaceholder')} onChange={(e) => onChange('userName', e.target.value)} /></Field>
      <Field label={t('profile.nickname')}><Input value={settings.nickname || ''} placeholder={t('profile.nicknamePlaceholder')} onChange={(e) => onChange('nickname', e.target.value)} /></Field>
      <Field label={t('profile.email')}><Input type="email" value={settings.email || ''} placeholder={t('profile.emailPlaceholder')} onChange={(e) => onChange('email', e.target.value)} /></Field>
      <Field label={t('profile.phone')}><Input type="tel" value={settings.phone || ''} placeholder={t('profile.phonePlaceholder')} onChange={(e) => onChange('phone', e.target.value)} /></Field>
      <Field label={t('profile.address')}><Input.TextArea rows={2} value={settings.address || ''} placeholder={t('profile.addressPlaceholder')} onChange={(e) => onChange('address', e.target.value)} /></Field>
      <Button icon={<ShareAltOutlined />} onClick={onShare} block>{t('profile.shareProfile')}</Button>
    </div>
  );
}

export function AppearanceSection({ onChange }: { onChange: Change }) {
  const { t } = useTranslation();
  return (
    <>
      <AppearanceCard />
      <h4 className="pp-appearance__h">{t('profile.language')}</h4>
      <p className="pp-appearance__hint">{t('profile.languageHint')}</p>
      <Select
        value={(i18n.resolvedLanguage || i18n.language || 'en').split('-')[0]}
        onChange={(code) => { void i18n.changeLanguage(code); onChange('locale', code); }}
        style={{ width: '100%' }}
        aria-label={t('profile.language')}
        options={SUPPORTED_LANGUAGES.map((l) => ({ value: l.code, label: `${l.nativeLabel} (${l.label})` }))}
      />
    </>
  );
}

export function CurrencySection({ base, secondary, regions, onChange, onAddRegion, onEditRegion, onDeleteRegion }: {
  base: string; secondary: string; regions: Region[]; onChange: Change;
  onAddRegion: () => void; onEditRegion: (region: Region) => void; onDeleteRegion: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="pp-form" data-testid="section-currency">
      <div className="pp-chiprow">
        <Chip tone="accent">{base || '—'}</Chip>
        <Chip>{secondary || '—'}</Chip>
      </div>
      <Field label={t('profile.baseCurrencyCode')}>
        <Select showSearch value={base} optionFilterProp="label" options={currencyOptions} style={{ width: '100%' }}
          onChange={(code) => { onChange('baseCurrencyCode', code); onChange('displayCurrency', code); }} />
      </Field>
      <Field label={t('profile.secondaryCurrencyCode')}>
        <Select showSearch value={secondary} optionFilterProp="label" options={currencyOptions} style={{ width: '100%' }}
          onChange={(code) => onChange('secondaryCurrencyCode', code)} />
      </Field>
      <h4 className="pp-appearance__h">{t('profile.regions')}</h4>
      <p className="pp-appearance__hint">{t('profile.regionsHint')}</p>
      <EditableList
        testId="region-list"
        rows={regions.map((r) => r.name)}
        onAdd={onAddRegion}
        onEdit={(i) => onEditRegion(regions[i])}
        onDelete={(i) => onDeleteRegion(regions[i].id)}
        canDelete={regions.length > 2}
        addLabel={t('profile.addRegion')}
      />
    </div>
  );
}

export function FamilySection({ benefitTypes, familyMembers, onAddBenefit, onEditBenefit, onDeleteBenefit, onAddFamily, onEditFamily, onDeleteFamily }: {
  benefitTypes: string[]; familyMembers: string[];
  onAddBenefit: () => void; onEditBenefit: (i: number) => void; onDeleteBenefit: (i: number) => void;
  onAddFamily: () => void; onEditFamily: (i: number) => void; onDeleteFamily: (i: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <div data-testid="section-family">
      <h4 className="pp-appearance__h">{t('profile.familyMembers')}</h4>
      <p className="pp-appearance__hint">{t('profile.familyMembersHint')}</p>
      <EditableList testId="family-list" rows={familyMembers} onAdd={onAddFamily} onEdit={onEditFamily} onDelete={onDeleteFamily}
        canDelete={familyMembers.length > 1} addDisabled={familyMembers.length >= 5}
        addLabel={familyMembers.length >= 5 ? t('profile.addFamilyMemberMax') : t('profile.addFamilyMember')} />
      <h4 className="pp-appearance__h">{t('profile.benefitTypes')}</h4>
      <p className="pp-appearance__hint">{t('profile.benefitTypesHint')}</p>
      <EditableList testId="benefit-list" rows={benefitTypes} onAdd={onAddBenefit} onEdit={onEditBenefit} onDelete={onDeleteBenefit} addLabel={t('profile.addBenefitType')} />
    </div>
  );
}

export function SecuritySection({ pinState, setPinState, onChangePin, biometric, onToggleBiometric }: {
  pinState: { current: string; new1: string; new2: string };
  setPinState: (updater: (s: { current: string; new1: string; new2: string }) => { current: string; new1: string; new2: string }) => void;
  onChangePin: () => void;
  biometric: { available: boolean; enabled: boolean; type: string };
  onToggleBiometric: (enabled: boolean) => void;
}) {
  const { t } = useTranslation();
  const { getRecoveryEmailStatus, updateRecoveryEmail } = useAuth();
  const [info, setInfo] = useState<{ hasEmail: boolean; maskedEmail?: string } | null>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [autoLock, setAutoLock] = useState(() => getAutoLockMinutes());

  useEffect(() => {
    if (getRecoveryEmailStatus) getRecoveryEmailStatus().then(setInfo).catch(() => {});
  }, [getRecoveryEmailStatus]);

  const saveEmail = async () => {
    setError('');
    if (!pin.trim()) { setError('Please enter your current PIN to confirm.'); return; }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Please enter a valid email address, or leave empty to remove.'); return; }
    if (!updateRecoveryEmail) return;
    setBusy(true);
    const result = await updateRecoveryEmail(pin.trim(), email.trim().toLowerCase());
    setBusy(false);
    if (!result.success) { setError(result.error || 'Failed to update recovery email.'); return; }
    setEmailOpen(false);
    if (getRecoveryEmailStatus) getRecoveryEmailStatus().then(setInfo).catch(() => {});
  };

  const field = (key: 'current' | 'new1' | 'new2', label: string) => (
    <Field label={label}>
      <Input.Password value={pinState[key]} inputMode="numeric" maxLength={6} onChange={(e) => setPinState((s) => ({ ...s, [key]: e.target.value }))} />
    </Field>
  );

  return (
    <div data-testid="section-security">
      <h4 className="pp-appearance__h">{t('profile.changePIN')}</h4>
      <div className="pp-form">
        {field('current', t('profile.currentPIN'))}
        {field('new1', t('profile.newPIN'))}
        {field('new2', t('profile.confirmNewPIN'))}
        <Button type="primary" icon={<LockOutlined />} onClick={onChangePin} block data-testid="pin-change">{t('profile.changePINButton')}</Button>
      </div>

      {biometric.available && (
        <>
          <h4 className="pp-appearance__h">{t('profile.biometricAuth')}</h4>
          <div className="pp-pf-switch">
            <div>
              <div className="pp-pf-switch__title">{t('profile.biometricEnable', { biometricType: biometric.type })}</div>
              <div className="pp-muted">{biometric.enabled ? t('profile.biometricEnabled', { biometricType: biometric.type }) : t('profile.biometricUseHint', { biometricType: biometric.type })}</div>
            </div>
            <Switch checked={biometric.enabled} onChange={(v) => onToggleBiometric(v)} aria-label={t('profile.biometricEnable', { biometricType: biometric.type })} checkedChildren={t('settingsUi.statusOn')} unCheckedChildren={t('settingsUi.statusOff')} />
          </div>
        </>
      )}

      <h4 className="pp-appearance__h">{t('settingsUi.autoLockTitle')}</h4>
      <p className="pp-appearance__hint">{t('settingsUi.autoLockHint')}</p>
      <Radio.Group
        optionType="button"
        value={autoLock}
        aria-label={t('settingsUi.autoLockTitle')}
        data-testid="autolock-options"
        onChange={(e) => { setAutoLock(e.target.value); setAutoLockMinutes(e.target.value); }}
        options={AUTO_LOCK_OPTIONS.map((m) => ({ value: m, label: m === 0 ? t('settingsUi.autoLockNow') : t('settingsUi.autoLockMinutes', { minutes: m }) }))}
      />

      <h4 className="pp-appearance__h">{t('settingsUi.recoveryTitle')}</h4>
      <p className="pp-appearance__hint">{t('settingsUi.recoveryHint')}</p>
      <div className="pp-pf-switch">
        <div className="pp-muted" data-testid="recovery-status">
          {info?.hasEmail ? t('settingsUi.recoveryCurrent', { email: info.maskedEmail }) : t('settingsUi.recoveryNone')}
        </div>
        <Button icon={<EditOutlined />} onClick={() => { setEmail(''); setPin(''); setError(''); setEmailOpen(true); }} data-testid="recovery-open">
          {info?.hasEmail ? t('settingsUi.recoveryUpdate') : t('settingsUi.recoverySet')}
        </Button>
      </div>

      {emailOpen && (
        <div className="pp-pf-inline" data-testid="recovery-form">
          {error && <Alert type="error" message={error} showIcon />}
          <Field label={t('settingsUi.recoveryNew')}>
            <Input prefix={<MailOutlined />} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('profile.emailPlaceholder')} />
          </Field>
          <Field label={t('settingsUi.recoveryConfirmPin')}>
            <Input.Password prefix={<LockOutlined />} value={pin} maxLength={6} inputMode="numeric" onChange={(e) => setPin(e.target.value)} />
          </Field>
          <div className="pp-pf-inline__actions">
            <Button onClick={() => setEmailOpen(false)}>{t('common.cancel')}</Button>
            <Button type="primary" loading={busy} onClick={() => { void saveEmail(); }} data-testid="recovery-save">{t('common.save')}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function AboutSection() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <div data-testid="section-about">
      <p className="pp-appearance__hint">{t('profile.legalHint')}</p>
      <Button type="primary" onClick={() => navigate('/privacy-policy')} block data-testid="open-privacy">{t('profile.privacyTerms')}</Button>
    </div>
  );
}
