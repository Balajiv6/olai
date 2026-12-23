import { BgColorsOutlined, CameraOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { AccountAvatar } from '../Layout/AccountAvatar';
import type { Account } from '../Layout/useAccount';

export interface AccountCardProps {
  account: Account;
  email?: string;
  onChangePhoto: () => void;
  onEdit: () => void;
  /** Opens the Appearance popup; the button sits next to Edit. */
  onAppearance?: () => void;
  appearanceHint?: string;
}

/** Top card of Profile: the big avatar (tap to change the photo), name, e-mail and an Edit button. */
export default function AccountCard({ account, email, onChangePhoto, onEdit, onAppearance, appearanceHint }: AccountCardProps) {
  const { t } = useTranslation();
  return (
    <div className="pp-acct" data-testid="account-card">
      <button type="button" className="pp-acct__photo" aria-label={t('home.changePhoto')} data-testid="account-photo" onClick={onChangePhoto}>
        <AccountAvatar account={account} size={72} />
        <span className="pp-acct__badge" aria-hidden="true"><CameraOutlined /></span>
      </button>
      <div className="pp-acct__who">
        <strong data-testid="account-name">{account.name}</strong>
        <span className="pp-muted">{email?.trim() || t('home.noEmail')}</span>
      </div>
      <div className="pp-acct__btns">
        {onAppearance && (
          <Button icon={<BgColorsOutlined />} onClick={onAppearance} title={appearanceHint} data-testid="settings-tile-appearance">{t('settingsUi.tileAppearance')}</Button>
        )}
        <Button onClick={onEdit} data-testid="account-edit">{t('home.edit')}</Button>
      </div>
    </div>
  );
}
