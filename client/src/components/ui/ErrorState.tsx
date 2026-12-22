import { ExclamationCircleOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';

export interface ErrorStateProps { message?: string; onRetry?: () => void }

export default function ErrorState({ message, onRetry }: ErrorStateProps) {
  const { t } = useTranslation();
  return (
    <div className="pp-error-state" role="alert" data-testid="error-state">
      <ExclamationCircleOutlined className="pp-error-state__icon" aria-hidden="true" />
      <strong>{t('ui.errorTitle')}</strong>
      {message && <div className="pp-error-state__msg">{message}</div>}
      {onRetry && <Button data-testid="error-state-retry" onClick={onRetry}>{t('ui.retry')}</Button>}
    </div>
  );
}
