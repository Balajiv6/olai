# My Documents (encrypted vault)

A place for PDFs, photos and other files, organised in folders, encrypted on the device. Route: `/documents`.

## Code map
| Layer | Files | Notes |
|---|---|---|
| Crypto (pure) | `client/src/utils/docVault/docCrypto.ts` | key wrapping, sealed container, password rules |
| Index (pure) | `client/src/utils/docVault/docIndex.ts` | folders/files metadata, names, move/rename/delete, strict parser |
| Vault service | `client/src/utils/docVault/docVault.ts` | `DocVault` + `VaultStorage` interface, rate limit, auto-lock, write queue |
| Storage | `utils/docVault/memoryStorage.ts` (tests, demo), `services/docVault/IndexedDbVaultStorage.ts` (browser), `services/docVault/NativeVaultStorage.ts` (phone) | one interface, contract tests for all three |
| Platform | `services/docVault/vaultPlatform.ts` | storage choice, plain-copy export, export cleanup |
| UI | `client/src/components/Documents/` | `DocumentsPage` (route), `DocumentsView`, `VaultGate`, `DocRow`, sheets |

## Storage
- Phone (Capacitor): `@capacitor/filesystem` (already a dependency, no new plugin). Folder `<brandSlug()>-vault/` in the
  app's iOS Documents directory; on Android the app-private files directory (`Directory.Data`), because Android
  `Documents` is the shared public folder.
- Browser: IndexedDB database `<brandSlug()>-vault`, one object store. Chosen over the server attachments API because
  it needs no server change, works offline and keeps the server out of the trust boundary; the server only ever
  holds the normal data document. Downside: browser documents live in that browser profile only, and "clear site
  data" deletes them.
- On disk: `meta.bin` (wrapped key header, JSON), `index.bin` (encrypted index), `lockout.bin` (attempt counter, only
  after a wrong password), and one `<32 hex>.bin` per file. No real names, sizes are only visible as ciphertext sizes.
- Atomic writes (phone): write `<key>.tmp`, remove the old file, rename. A finished `.tmp` of `meta`/`index`/`lockout`
  is recovered on read; unfinished blob temps are deleted. Blobs are written before the index that references them
  and deleted after the index that drops them; unreferenced blobs are swept on unlock. Read errors other than
  "missing" are never reported as "no vault", so a glitch can never make the app create a new vault over the old one.

## Crypto
- Documents password: chosen on first use, min 8 characters, not digits only (so the 4-6 digit app PIN cannot be
  reused), strength hint. It is never stored.
- KDF: PBKDF2-SHA256, 600,000 iterations (same constant as encrypted backups), random 16-byte salt.
- A random 256-bit master key is wrapped with AES-256-GCM by the derived key. The header fields (version, vault id,
  iterations, salt) are the AAD. Changing the password re-wraps the master key only; files are not re-encrypted.
- The unwrapped master key is a non-extractable `CryptoKey` kept in memory only while unlocked.
- Files and the index: chunked container, 1 MiB AES-256-GCM chunks, fresh random 96-bit IV per chunk. AAD per chunk =
  container header (magic, version, kind, chunk count, chunk size, plaintext size) + vault id + blob key + chunk
  number. A flipped bit, swapped blob, missing/reordered chunk or changed size fails with `corrupt`.
- Errors carry a code only (no names, paths, keys or content). No plaintext, key or password goes to disk,
  localStorage or logs.

## Threat model (short)
1. Someone with the unlocked phone: the vault asks for its own password; auto-lock after 2 minutes idle, on
   background and on leaving the screen.
2. Someone with a copy of the vault folder or a device/iCloud backup: sees only random file names and ciphertext; must
   brute-force PBKDF2-600k per guess.
3. Guessing in the app: 4 free tries, then 1, 5, 15, 60 min, then 4 h lock-out; counter in memory and on disk.
4. Tampering with files on disk: detected by AES-GCM (header, chunk and context bound); the index is strictly validated.
5. Swapping or replaying a single file blob: detected (blob key is in the AAD).
6. Path traversal through names: names are metadata only, sanitised (no `/`, `\`, control or bidi characters,
   max 120 chars, not `.`/`..`), storage keys are a fixed allow-list.
7. Malicious file content: previews only for raster images and PDFs as Blob URLs with a forced type; SVG/HTML are
   never rendered, only exported.
8. Not covered: malware or a jailbreak on the device while unlocked, a weak password, screen recording/shoulder
   surfing, and an attacker who can write the folder rolling back the whole index to an older valid version.
9. Exported copies are plaintext by design (the app warns before every export).
10. Losing the password means losing the documents; there is no recovery.

## What is protected and what is not
- Protected: file contents, file and folder names, folder structure, MIME types, sizes (except approximate blob
  sizes), creation dates.
- Not protected: the number of files and their approximate sizes, the fact that a vault exists, the attempt counter
  (can be deleted by someone with file access; it is kept in memory too for the session), exported copies.

## Limits
- 25 MB per file (refused before reading it), index up to 8 MB, 10,000 entries, folders 8 levels deep, names 120
  characters, names unique per folder (case-insensitive). Added files with a clashing name get ` (2)`.

## Backup interplay
- Documents are NOT part of the normal data backup or the share/export JSON (said in the UI). Keep your own copies.
- Decision: no "export whole vault as one encrypted archive" for now. A vault can be hundreds of MB; building one
  archive in a web view means holding it in memory as base64. Revisit with a native zip/stream plugin.

## Backup exclusion and Files app
- iOS: `@capacitor/filesystem` cannot set `NSURLIsExcludedFromBackupKey`, so the vault in Documents IS included in
  iCloud/computer device backups (as ciphertext only). If exclusion is wanted, switch `vaultDirectory()` to
  `Directory.LibraryNoCloud` (excluded from iCloud backup, not visible in Files) - a one-line change, but existing
  vaults would need moving.
- Android: `Directory.Data` follows the app's `android:allowBackup` (Capacitor template: true), so Auto Backup may
  copy the ciphertext.
- Files app: the iOS workflow does not set `UIFileSharingEnabled`/`LSSupportsOpeningDocumentsInPlace`, so the folder
  is not visible in Files. Do not enable them for this folder: renaming or moving `.bin` files there would break
  the vault. Organise documents in the app; the phone folder only ever holds ciphertext.

## Biometrics
Not offered. `capacitor-native-biometric` stores credentials in the Keychain without a biometry access-control flag
and `getCredentials` does not itself require Face ID, so storing key material there would downgrade the vault to
"anyone who can run code in the app". The documents password is always required.

## Demo mode
A throw-away in-memory vault with sample text files, unlocked with a random password nobody knows. Real storage is
never opened. No lock, password or erase actions.

## Native test checklist (real iPhone)
1. Open My Documents, create the vault (8+ characters). Add a PDF, a photo (camera) and a Word file.
2. Xcode > Devices > Download Container: `AppData/Documents/<slug>-vault/` holds `meta.bin`, `index.bin` and random
   `<hex>.bin` files; none opens as a PDF/JPEG and no real name appears (`strings` on the files finds nothing).
3. Files app > On My iPhone: the app folder is absent (expected, see above).
4. Settings > [name] > iCloud > Manage storage > Backups: note whether the app's backup size includes the vault.
5. Preview the PDF and the photo; other types show "Export a copy" only. Export: warning first, share sheet, then
   check `Library/Caches/<slug>-export/` is empty afterwards.
6. Background the app with the vault open, return: it is locked. Wait 2 minutes idle: it locks.
7. Five wrong passwords: 1 minute lock-out; kill and relaunch the app: still locked out.
8. Kill the app (swipe up) while adding a large (20 MB) file; relaunch and unlock: the vault opens, the half-added
   file is either complete or absent, no error.
9. Change the password; old one fails, new one works, files still open.
10. Erase all (type the word): the folder is gone and the setup screen shows.
11. Android APK: same steps; the folder is in the app-private files directory (`/data/data/<app id>/files/`).

## Entry point
The route `/documents` exists and is registered in `navConfig` (not as a tab). The Settings "My Vault" row that links
to it belongs to the Profile screen owner.
