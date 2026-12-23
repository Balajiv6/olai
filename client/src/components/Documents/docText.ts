import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { vaultErrorCode } from '../../utils/docVault/docErrors';
import { MAX_DEPTH, MAX_NAME_LENGTH } from '../../utils/docVault/docIndex';
import { formatBytes } from '../../utils/docVault/docFormat';
import { DOC_MIN_PASSWORD, MAX_FILE_BYTES, type PasswordProblem } from '../../utils/docVault/docCrypto';

/** User-facing text of a vault error; never includes the raw error. */
export function errorText(t: TFunction, err: unknown, maxFileBytes: number = MAX_FILE_BYTES): string {
  return t(`documents.err.${vaultErrorCode(err)}`, { max: MAX_NAME_LENGTH, depth: MAX_DEPTH, size: formatBytes(maxFileBytes) });
}

export function usePasswordProblemText() {
  const { t } = useTranslation();
  return (p: PasswordProblem | null): string | null => {
    if (p === 'short') return t('documents.errShort', { min: DOC_MIN_PASSWORD });
    if (p === 'numeric') return t('documents.errNumeric');
    if (p === 'mismatch') return t('documents.errMismatch');
    return null;
  };
}
