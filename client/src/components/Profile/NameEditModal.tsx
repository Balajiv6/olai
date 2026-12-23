import { Button, Input } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { ResponsiveModal } from '../ui';
import { Field } from './forms';

/** Small one-field pop-up used for regions, benefit types and family members. */
export default function NameEditModal({ open, title, label, placeholder, value, onChange, onSave, onClose, saveLabel, testId, onDelete }: {
  open: boolean;
  title: string;
  label: string;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
  onSave: () => void;
  onClose: () => void;
  saveLabel: string;
  testId: string;
  /** Shows a Delete button (editing an existing entry). */
  onDelete?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      testId={testId}
      footer={(
        <div className="pp-modal-actions">
          {onDelete && <Button danger icon={<DeleteOutlined />} onClick={onDelete} data-testid={`${testId}-delete`}>{t('common.delete')}</Button>}
          <span className="pp-modal-actions__spacer" />
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="primary" onClick={onSave} data-testid={`${testId}-save`}>{saveLabel}</Button>
        </div>
      )}
    >
      <div className="pp-form">
        <Field label={label}>
          <Input value={value} placeholder={placeholder} autoFocus onChange={(e) => onChange(e.target.value)} onPressEnter={onSave} data-testid={`${testId}-input`} />
        </Field>
      </div>
    </ResponsiveModal>
  );
}
