import type { ReactNode } from 'react';
import { AutoComplete, Input } from 'antd';
import { useTranslation } from 'react-i18next';
import type { CredentialItem, PersonalInfoItem } from '../../types';
import { isBankInfoType, isCardCredentialType, resolveBankTemplate } from '../../utils/profileForms';

/** Visible label wrapping a control (the wrapping label gives the control its accessible name). */
export function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <label className="pp-field">
      <span className="pp-field__label">{label}</span>
      {children}
    </label>
  );
}

const opts = (values: string[]) => values.map((value) => ({ value }));

interface PersonalFormProps {
  value: PersonalInfoItem;
  onChange: (patch: Partial<PersonalInfoItem>) => void;
  types: string[];
  owners: string[];
  countries: { value: string }[];
}

/** Add / edit form body for a personal info record (bank records get the bank fields). */
export function PersonalInfoForm({ value, onChange, types, owners, countries }: PersonalFormProps) {
  const { t } = useTranslation();
  const bank = isBankInfoType(value.type);
  const tpl = resolveBankTemplate(value.bankCountry);
  return (
    <div className="pp-form" data-testid="pi-form">
      <Field label={`${t('settingsUi.fieldName')} *`}>
        <Input value={value.name} onChange={(e) => onChange({ name: e.target.value })} placeholder={t('settingsUi.phPersonalName')} data-testid="pi-form-name" />
      </Field>
      <Field label={t('settingsUi.fieldType')}>
        <AutoComplete value={value.type} onChange={(v) => onChange({ type: v })} options={opts(types)} style={{ width: '100%' }} />
      </Field>
      {bank ? (
        <>
          <Field label={t('settingsUi.fieldCountry')}>
            <AutoComplete
              value={value.bankCountry}
              onChange={(v) => onChange({ bankCountry: v, bankRoutingCodeLabel: resolveBankTemplate(v).routingLabel })}
              options={countries}
              style={{ width: '100%' }}
            />
          </Field>
          <Field label={t('settingsUi.fieldBankName')}>
            <Input value={value.bankName} onChange={(e) => onChange({ bankName: e.target.value })} />
          </Field>
          <Field label={t('settingsUi.fieldNameAsPerBank')}>
            <Input value={value.nameAsPerBank} onChange={(e) => onChange({ nameAsPerBank: e.target.value })} />
          </Field>
          <Field label={t('settingsUi.fieldAccountNumber')}>
            <Input.Password value={value.accountNumber} autoComplete="off" inputMode="numeric" onChange={(e) => onChange({ accountNumber: e.target.value })} />
          </Field>
          <Field label={t('settingsUi.fieldBranch')}>
            <Input value={value.branchName} onChange={(e) => onChange({ branchName: e.target.value })} />
          </Field>
          <Field label={tpl.routingLabel}>
            <Input value={value.bankRoutingCode || value.ifscCode || ''} placeholder={tpl.routingPlaceholder} onChange={(e) => onChange({ bankRoutingCode: e.target.value })} />
          </Field>
          {tpl.showIban && (
            <Field label={t('settingsUi.fieldIban')}>
              <Input.Password value={value.iban} autoComplete="off" onChange={(e) => onChange({ iban: e.target.value })} />
            </Field>
          )}
          {tpl.showSwiftBic && (
            <Field label={t('settingsUi.fieldSwift')}>
              <Input value={value.swiftBic} placeholder={t('settingsUi.phSwift')} onChange={(e) => onChange({ swiftBic: e.target.value })} />
            </Field>
          )}
        </>
      ) : (
        <Field label={t('settingsUi.fieldValue')}>
          <Input.TextArea value={value.value} rows={2} onChange={(e) => onChange({ value: e.target.value })} />
        </Field>
      )}
      <Field label={t('settingsUi.fieldBelongsTo')}>
        <AutoComplete value={value.belongsTo} onChange={(v) => onChange({ belongsTo: v })} options={opts(owners)} style={{ width: '100%' }} />
      </Field>
    </div>
  );
}

interface CredentialFormProps {
  value: CredentialItem;
  onChange: (patch: Partial<CredentialItem>) => void;
  types: string[];
  owners: string[];
}

/** Add / edit form body for a credential (cards get number/expiry/CVV/PIN, others get username/password). */
export function CredentialForm({ value, onChange, types, owners }: CredentialFormProps) {
  const { t } = useTranslation();
  const card = isCardCredentialType(value.type);
  const changeType = (type: string) => onChange(
    isCardCredentialType(type)
      ? { type, username: '', password: '' }
      : { type, pin: '', cardNumber: '', cvv: '', expiryDate: '' },
  );
  return (
    <div className="pp-form" data-testid="cred-form">
      <Field label={`${t('settingsUi.fieldName')} *`}>
        <Input value={value.name} onChange={(e) => onChange({ name: e.target.value })} placeholder={t('settingsUi.phCredName')} data-testid="cred-form-name" />
      </Field>
      <Field label={t('settingsUi.fieldType')}>
        <AutoComplete value={value.type} onChange={changeType} options={opts(types)} style={{ width: '100%' }} />
      </Field>
      {card ? (
        <>
          <Field label={t('settingsUi.fieldCardNumber')}>
            <Input value={value.cardNumber} inputMode="numeric" maxLength={19} placeholder="1234 5678 9012 3456" onChange={(e) => onChange({ cardNumber: e.target.value })} />
          </Field>
          <div className="pp-form__row">
            <Field label={t('settingsUi.fieldExpiry')}>
              <Input value={value.expiryDate} maxLength={5} placeholder={t('settingsUi.phExpiry')} onChange={(e) => onChange({ expiryDate: e.target.value })} />
            </Field>
            <Field label={t('settingsUi.fieldCvv')}>
              <Input.Password value={value.cvv} inputMode="numeric" maxLength={4} onChange={(e) => onChange({ cvv: e.target.value })} />
            </Field>
          </div>
          <Field label={t('settingsUi.fieldPin')}>
            <Input.Password value={value.pin} inputMode="numeric" maxLength={4} onChange={(e) => onChange({ pin: e.target.value })} />
          </Field>
        </>
      ) : (
        <>
          <Field label={t('settingsUi.fieldUsername')}>
            <Input value={value.username} autoComplete="off" onChange={(e) => onChange({ username: e.target.value })} />
          </Field>
          <Field label={t('settingsUi.fieldPassword')}>
            <Input.Password value={value.password} autoComplete="new-password" onChange={(e) => onChange({ password: e.target.value })} />
          </Field>
        </>
      )}
      <Field label={t('settingsUi.fieldBelongsTo')}>
        <AutoComplete value={value.belongsTo} onChange={(v) => onChange({ belongsTo: v })} options={opts(owners)} style={{ width: '100%' }} />
      </Field>
    </div>
  );
}
