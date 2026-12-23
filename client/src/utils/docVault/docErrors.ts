/**
 * Error type of the documents vault. The message is always the bare code: never a file name, a path, key material
 * or decrypted content, so errors are safe to show, log or send anywhere.
 */
export type DocVaultErrorCode =
  | 'absent' // no vault has been created yet
  | 'exists' // create() on an existing vault
  | 'locked' // operation needs the key
  | 'wrong-password'
  | 'rate-limited' // too many wrong passwords; see retryInMs
  | 'weak-password'
  | 'corrupt' // integrity check failed or malformed data
  | 'too-large'
  | 'invalid-name'
  | 'name-exists'
  | 'too-deep'
  | 'too-many'
  | 'not-found'
  | 'invalid-move'
  | 'unsupported'; // no Web Crypto or storage on this platform

export class DocVaultError extends Error {
  readonly code: DocVaultErrorCode;
  /** Milliseconds until the next unlock attempt is allowed ('rate-limited' only). */
  readonly retryInMs: number;
  constructor(code: DocVaultErrorCode, retryInMs = 0) {
    super(code);
    this.name = 'DocVaultError';
    this.code = code;
    this.retryInMs = retryInMs;
  }
}

/** The code of a vault error, or 'corrupt' for anything else (unknown failures are never shown verbatim). */
export function vaultErrorCode(e: unknown): DocVaultErrorCode {
  return e instanceof DocVaultError ? e.code : 'corrupt';
}
