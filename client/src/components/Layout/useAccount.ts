import { displayAppName } from '../../utils/appBrand';
import { App } from 'antd';
import { Capacitor } from '@capacitor/core';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppContext';
import { API_BASE } from '../../config';
import { photoIssue } from '../../utils/photoLimits';

export interface Account {
  name: string;
  initials: string;
  photoUrl: string | undefined;
  appName: string;
  uploadPhoto: (file: File) => boolean;
  removePhoto: () => Promise<void>;
  logout: () => void;
}

/** Display name, initials, photo and photo upload for the signed-in user (header and Profile). */
export function useAccount(): Account {
  const { logout, currentUser } = useAuth();
  const { data, updateData } = useAppData();
  const { message } = App.useApp();
  const { t } = useTranslation();

  const name = (data?.settings?.userName || currentUser?.name || t('nav.userFallback')).trim();
  const initials = name.split(' ').filter(Boolean).map((n) => n[0]).join('').toUpperCase().slice(0, 2) || '?';
  // A photo picked on this device is stored inline; web accounts may also have an uploaded attachment.
  const photoUrl = data?.settings?.profilePictureBase64
    || (!Capacitor.isNativePlatform() && data?.settings?.profilePictureFilename ? `${API_BASE}/attachments/${data.settings.profilePictureFilename}` : undefined);

  const uploadPhoto = (file: File): boolean => {
    const issue = photoIssue(file);
    if (issue) {
      message.error(t(issue === 'size' ? 'nav.photoTooLarge' : 'nav.photoWrongType'));
      return false;
    }
    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        await updateData({ settings: { ...data?.settings, profilePictureBase64: reader.result as string } as any });
        message.success(t('nav.photoUpdated'));
      };
      reader.readAsDataURL(file);
    } catch {
      message.error(t('nav.photoFailed'));
    }
    return false; // prevent antd's own upload
  };

  const removePhoto = async () => {
    await updateData({ settings: { ...data?.settings, profilePictureBase64: '', profilePictureFilename: undefined } as any });
    message.success(t('home.photoRemoved'));
  };

  /** Logging out always returns to the dashboard, so the next login never lands on the screen it was left from. */
  const logoutToDashboard = () => {
    if (window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
    void logout();
  };

  return { name, initials, photoUrl, appName: displayAppName(data?.settings?.appName), uploadPhoto, removePhoto, logout: logoutToDashboard };
}
