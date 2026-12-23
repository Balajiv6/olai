import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppData } from '../../context/AppContext';
import { DocVault } from '../../utils/docVault/docVault';
import { createDemoVault } from '../../utils/docVault/demoVault';
import { cleanupExports, createVaultStorage, exportPlainCopy } from '../../services/docVault/vaultPlatform';
import DocumentsView from './DocumentsView';

/**
 * Route `/documents`. Real mode opens the device vault (Filesystem on the phone, IndexedDB in the browser). Demo
 * mode builds a throw-away in-memory vault with sample files and never opens real storage.
 */
export default function DocumentsPage() {
  const { t } = useTranslation();
  const { isDemo } = useAppData();
  const realVault = useMemo(() => (isDemo ? null : new DocVault(createVaultStorage())), [isDemo]);
  const [demoVault, setDemoVault] = useState<DocVault | null>(null);

  useEffect(() => {
    if (!isDemo) { void cleanupExports(); return undefined; }
    let alive = true;
    void createDemoVault([
      { folder: t('documents.demoFolderHome'), files: [{ name: t('documents.demoFileLease'), text: t('documents.demoFileText') }] },
      { folder: t('documents.demoFolderInsurance'), files: [{ name: t('documents.demoFilePolicy'), text: t('documents.demoFileText') }] },
    ]).then((v) => { if (alive) setDemoVault(v); });
    return () => { alive = false; };
  }, [isDemo, t]);

  return <DocumentsView vault={isDemo ? demoVault : realVault} demo={isDemo} exporter={exportPlainCopy} />;
}
