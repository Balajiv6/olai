import { useRef } from 'react';
import { Button } from 'antd';
import { CameraOutlined, DeleteOutlined, PictureOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { ResponsiveModal } from '../ui';

export interface PhotoSheetProps {
  open: boolean;
  hasPhoto: boolean;
  onClose: () => void;
  onPick: (file: File) => void;
  onRemove: () => void;
}

/** Action sheet behind the big avatar: take a photo, choose one, or remove the current one. */
export default function PhotoSheet({ open, hasPhoto, onClose, onPick, onRemove }: PhotoSheetProps) {
  const { t } = useTranslation();
  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const picked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onPick(file);
    onClose();
  };
  return (
    <ResponsiveModal open={open} onClose={onClose} title={t('home.photoTitle')} size="sm" testId="photo-sheet">
      <div className="pp-form">
        <Button icon={<CameraOutlined />} size="large" block onClick={() => cameraRef.current?.click()} data-testid="photo-take">{t('home.takePhoto')}</Button>
        <Button icon={<PictureOutlined />} size="large" block onClick={() => libraryRef.current?.click()} data-testid="photo-choose">{t('home.choosePhoto')}</Button>
        {hasPhoto && <Button danger icon={<DeleteOutlined />} size="large" block onClick={() => { onRemove(); onClose(); }} data-testid="photo-remove">{t('home.removePhoto')}</Button>}
        <Button size="large" block onClick={onClose}>{t('common.cancel')}</Button>
        <input ref={cameraRef} type="file" accept="image/*" capture="user" hidden data-testid="photo-input-camera" onChange={picked} />
        <input ref={libraryRef} type="file" accept="image/*" hidden data-testid="photo-input-library" onChange={picked} />
      </div>
    </ResponsiveModal>
  );
}
