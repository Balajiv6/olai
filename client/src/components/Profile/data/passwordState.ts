import { passwordIssue } from '../../../utils/backupCrypto';

export interface PasswordState { password: string; confirm: string; plain: boolean }
export const EMPTY_PASSWORD: PasswordState = { password: '', confirm: '', plain: false };

/** The password to encrypt with, `null` for an unencrypted file, or the problem with what was typed. */
export function resolvePassword(s: PasswordState): { password: string | null; issue: 'short' | 'mismatch' | null } {
  if (s.plain) return { password: null, issue: null };
  return { password: s.password, issue: passwordIssue(s.password, s.confirm) };
}
