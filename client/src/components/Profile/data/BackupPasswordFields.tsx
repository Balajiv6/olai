import { Checkbox, Input } from 'antd';
import { useTranslation } from 'react-i18next';
import { Field } from '../forms';
import { resolvePassword, type PasswordState } from './passwordState';

/** Password + repeat + an explicit opt-out; used by the backup export and by Share with family. */
export default function BackupPasswordFields({ value, onChange }: { value: PasswordState; onChange: (next: PasswordState) => void }) {
  const { t } = useTranslation();
  const set = (patch: Partial<PasswordState>) => onChange({ ...value, ...patch });
  const issue = resolvePassword(value).issue;
  const showIssue = !value.plain && (value.password.length > 0 || value.confirm.length > 0) && issue;
  return (
    <div className="pp-form" data-testid="backup-password-fields">
      {!value.plain && (
        <>
          <Field label={t('dataLife.passwordLabel')}>
            <Input.Password value={value.password} onChange={(e) => set({ password: e.target.value })} autoComplete="new-password" data-testid="backup-password" />
          </Field>
          <Field label={t('dataLife.passwordConfirm')}>
            <Input.Password value={value.confirm} onChange={(e) => set({ confirm: e.target.value })} autoComplete="new-password" data-testid="backup-password-confirm" />
          </Field>
          <p className="pp-muted">{t('dataLife.passwordHelp')}</p>
          {showIssue && <p className="pp-fielderr" role="alert" data-testid="backup-password-issue">{t(issue === 'short' ? 'dataLife.passwordShort' : 'dataLife.passwordMismatch')}</p>}
        </>
      )}
      <Checkbox checked={value.plain} onChange={(e) => set({ plain: e.target.checked })} data-testid="backup-plain">{t('dataLife.noEncrypt')}</Checkbox>
      {value.plain && <p className="pp-fielderr" data-testid="backup-plain-warning">{t('dataLife.plainWarning')}</p>}
    </div>
  );
}
