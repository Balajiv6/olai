import { DocVaultError } from './docErrors';

/**
 * The documents index: folder tree and file metadata. It is the only place real names exist; it is stored
 * encrypted, and file contents live in blobs named by random keys. All functions are pure and return a new index.
 */

export interface DocFolder { id: string; name: string; parentId: string | null; createdAt: string }
export interface DocFile {
  id: string;
  name: string;
  parentId: string | null;
  mime: string;
  /** Plaintext size in bytes. */
  size: number;
  createdAt: string;
  /** Random key of the encrypted content blob. */
  blobKey: string;
}
export interface DocIndex { v: 1; rev: number; folders: DocFolder[]; files: DocFile[] }
export type DocKind = 'folder' | 'file';

export const MAX_NAME_LENGTH = 120;
/** Folders directly in the root are depth 1. */
export const MAX_DEPTH = 8;
export const MAX_ENTRIES = 10_000;

export const emptyIndex = (): DocIndex => ({ v: 1, rev: 0, folders: [], files: [] });

const ID_RE = /^[a-f0-9]{32}$/;
// C0/C1 controls, zero-width and bidi override characters (they can disguise an extension, e.g. "cod\u202Efdp.exe").
// eslint-disable-next-line no-control-regex
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;

/** Cleans a user-typed name: Unicode NFC, invisible and control characters removed, whitespace collapsed and trimmed. */
export function sanitizeName(raw: string): string {
  return String(raw ?? '').normalize('NFC').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
}

/** Returns the cleaned name or throws 'invalid-name' (empty, too long, '.'/'..', or containing a slash or backslash). */
export function validName(raw: string): string {
  const name = sanitizeName(raw);
  if (!name || [...name].length > MAX_NAME_LENGTH || name === '.' || name === '..' || /[/\\]/.test(name)) {
    throw new DocVaultError('invalid-name');
  }
  return name;
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function childrenOf(index: DocIndex, parentId: string | null): { folders: DocFolder[]; files: DocFile[] } {
  return { folders: index.folders.filter((f) => f.parentId === parentId), files: index.files.filter((f) => f.parentId === parentId) };
}

function nameTaken(index: DocIndex, parentId: string | null, name: string, exceptId?: string): boolean {
  const { folders, files } = childrenOf(index, parentId);
  return [...folders, ...files].some((e) => e.id !== exceptId && sameName(e.name, name));
}

/** `name`, or `name (2).ext`, `name (3).ext`, ... until it is free in the folder (used when adding files). */
export function uniqueName(index: DocIndex, parentId: string | null, name: string): string {
  if (!nameTaken(index, parentId, name)) return name;
  const dot = name.lastIndexOf('.');
  const hasExt = dot > 0 && dot >= name.length - 10;
  const stem = hasExt ? name.slice(0, dot) : name;
  const ext = hasExt ? name.slice(dot) : '';
  for (let n = 2; n < MAX_ENTRIES + 2; n++) {
    const suffix = ` (${n})`;
    const candidate = `${[...stem].slice(0, MAX_NAME_LENGTH - suffix.length - ext.length).join('')}${suffix}${ext}`;
    if (!nameTaken(index, parentId, candidate)) return candidate;
  }
  throw new DocVaultError('name-exists');
}

export function findFolder(index: DocIndex, id: string | null): DocFolder | undefined {
  return id === null ? undefined : index.folders.find((f) => f.id === id);
}

/** Root-first chain of folders down to `id` (empty for the root). */
export function folderPath(index: DocIndex, id: string | null): DocFolder[] {
  const out: DocFolder[] = [];
  let cur = findFolder(index, id);
  const seen = new Set<string>();
  while (cur && !seen.has(cur.id)) { seen.add(cur.id); out.unshift(cur); cur = findFolder(index, cur.parentId); }
  return out;
}

export const depthOf = (index: DocIndex, id: string | null): number => folderPath(index, id).length;

/** Ids of the folder and every folder below it. */
export function subtreeIds(index: DocIndex, id: string): Set<string> {
  const ids = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of index.folders) if (f.parentId !== null && ids.has(f.parentId) && !ids.has(f.id)) { ids.add(f.id); grew = true; }
  }
  return ids;
}

/** Levels in the folder's subtree, counting the folder itself (1 = no subfolders). */
function subtreeHeight(index: DocIndex, id: string): number {
  const kids = index.folders.filter((f) => f.parentId === id);
  return 1 + kids.reduce((m, k) => Math.max(m, subtreeHeight(index, k.id)), 0);
}

function requireParent(index: DocIndex, parentId: string | null): void {
  if (parentId !== null && !findFolder(index, parentId)) throw new DocVaultError('not-found');
}

const entries = (index: DocIndex) => index.folders.length + index.files.length;
const bump = (index: DocIndex, patch: Partial<DocIndex>): DocIndex => ({ ...index, ...patch, rev: index.rev + 1 });

export function addFolder(index: DocIndex, folder: DocFolder): DocIndex {
  const name = validName(folder.name);
  requireParent(index, folder.parentId);
  if (entries(index) >= MAX_ENTRIES) throw new DocVaultError('too-many');
  if (depthOf(index, folder.parentId) + 1 > MAX_DEPTH) throw new DocVaultError('too-deep');
  if (nameTaken(index, folder.parentId, name)) throw new DocVaultError('name-exists');
  return bump(index, { folders: [...index.folders, { ...folder, name }] });
}

/** Adds a file; a clashing name gets a " (2)" suffix instead of failing. */
export function addFile(index: DocIndex, file: DocFile): DocIndex {
  requireParent(index, file.parentId);
  if (entries(index) >= MAX_ENTRIES) throw new DocVaultError('too-many');
  const name = uniqueName(index, file.parentId, validName(file.name));
  return bump(index, { files: [...index.files, { ...file, name }] });
}

export function renameEntry(index: DocIndex, kind: DocKind, id: string, rawName: string): DocIndex {
  const name = validName(rawName);
  const list: Array<DocFolder | DocFile> = kind === 'folder' ? index.folders : index.files;
  const item = list.find((e) => e.id === id);
  if (!item) throw new DocVaultError('not-found');
  if (nameTaken(index, item.parentId, name, id)) throw new DocVaultError('name-exists');
  return kind === 'folder'
    ? bump(index, { folders: index.folders.map((f) => (f.id === id ? { ...f, name } : f)) })
    : bump(index, { files: index.files.map((f) => (f.id === id ? { ...f, name } : f)) });
}

/** Moves a file or a folder (with everything inside it). A folder cannot move into itself or its own subtree. */
export function moveEntry(index: DocIndex, kind: DocKind, id: string, targetId: string | null): DocIndex {
  requireParent(index, targetId);
  if (kind === 'file') {
    const file = index.files.find((f) => f.id === id);
    if (!file) throw new DocVaultError('not-found');
    if (file.parentId === targetId) return index;
    if (nameTaken(index, targetId, file.name)) throw new DocVaultError('name-exists');
    return bump(index, { files: index.files.map((f) => (f.id === id ? { ...f, parentId: targetId } : f)) });
  }
  const folder = findFolder(index, id);
  if (!folder) throw new DocVaultError('not-found');
  if (folder.parentId === targetId) return index;
  if (targetId !== null && subtreeIds(index, id).has(targetId)) throw new DocVaultError('invalid-move');
  if (depthOf(index, targetId) + subtreeHeight(index, id) > MAX_DEPTH) throw new DocVaultError('too-deep');
  if (nameTaken(index, targetId, folder.name)) throw new DocVaultError('name-exists');
  return bump(index, { folders: index.folders.map((f) => (f.id === id ? { ...f, parentId: targetId } : f)) });
}

/** Removes a file, or a folder and everything inside it. Returns the blob keys that must be deleted. */
export function removeEntry(index: DocIndex, kind: DocKind, id: string): { index: DocIndex; blobKeys: string[] } {
  if (kind === 'file') {
    const file = index.files.find((f) => f.id === id);
    if (!file) throw new DocVaultError('not-found');
    return { index: bump(index, { files: index.files.filter((f) => f.id !== id) }), blobKeys: [file.blobKey] };
  }
  if (!findFolder(index, id)) throw new DocVaultError('not-found');
  const ids = subtreeIds(index, id);
  const gone = index.files.filter((f) => f.parentId !== null && ids.has(f.parentId));
  return {
    index: bump(index, { folders: index.folders.filter((f) => !ids.has(f.id)), files: index.files.filter((f) => !gone.includes(f)) }),
    blobKeys: gone.map((f) => f.blobKey),
  };
}

/** Files and folders in the folder's subtree (folder included), for the delete confirmation. */
export function subtreeCounts(index: DocIndex, id: string): { folders: number; files: number } {
  const ids = subtreeIds(index, id);
  return { folders: ids.size - 1, files: index.files.filter((f) => f.parentId !== null && ids.has(f.parentId)).length };
}

export const totalBytes = (index: DocIndex): number => index.files.reduce((s, f) => s + f.size, 0);

export type SortKey = 'name' | 'date' | 'size';

/** Sorted copy: name A-Z (numeric aware), newest first, or largest first. Ties fall back to the name. */
export function sortEntries<T extends { name: string; createdAt: string; size?: number }>(items: T[], key: SortKey): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  const cmp = (a: T, b: T) => {
    if (key === 'date' && a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
    if (key === 'size' && (a.size ?? 0) !== (b.size ?? 0)) return (b.size ?? 0) - (a.size ?? 0);
    return byName(a, b);
  };
  return [...items].sort(cmp);
}

/** Case-insensitive name search across the whole vault. */
export function searchEntries(index: DocIndex, query: string): { folders: DocFolder[]; files: DocFile[] } {
  const q = sanitizeName(query).toLowerCase();
  if (!q) return { folders: [], files: [] };
  const hit = (n: string) => n.toLowerCase().includes(q);
  return { folders: index.folders.filter((f) => hit(f.name)), files: index.files.filter((f) => hit(f.name)) };
}

const MIME_RE = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,63}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,126}$/;

/** A safe lowercase MIME type, or application/octet-stream. */
export function cleanMime(raw: string | undefined | null): string {
  const m = String(raw ?? '').toLowerCase().split(';')[0].trim();
  return MIME_RE.test(m) ? m : 'application/octet-stream';
}

/**
 * Strictly validates a decrypted index. Anything unexpected (unknown ids, broken parents, cycles, duplicate blob
 * keys, invalid names, oversize) throws 'corrupt' instead of being repaired silently.
 */
export function parseIndex(text: string, maxFileBytes: number): DocIndex {
  const bad = () => new DocVaultError('corrupt');
  let o: Record<string, unknown>;
  try { o = JSON.parse(text); } catch { throw bad(); }
  if (!o || typeof o !== 'object' || o.v !== 1 || !Number.isInteger(o.rev) || !Array.isArray(o.folders) || !Array.isArray(o.files)) throw bad();
  if (o.folders.length + o.files.length > MAX_ENTRIES) throw bad();
  const str = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
  const ids = new Set<string>();
  const folders: DocFolder[] = (o.folders as Record<string, unknown>[]).map((f) => {
    if (!f || !ID_RE.test(String(f.id)) || ids.has(f.id as string) || !str(f.name, MAX_NAME_LENGTH * 2) || !str(f.createdAt, 40)
      || !(f.parentId === null || ID_RE.test(String(f.parentId)))) throw bad();
    if (validNameOrNull(f.name as string) !== f.name) throw bad();
    ids.add(f.id as string);
    return { id: f.id as string, name: f.name as string, parentId: f.parentId as string | null, createdAt: f.createdAt as string };
  });
  const folderIds = new Set(folders.map((f) => f.id));
  const blobs = new Set<string>();
  const files: DocFile[] = (o.files as Record<string, unknown>[]).map((f) => {
    if (!f || !ID_RE.test(String(f.id)) || ids.has(f.id as string) || !ID_RE.test(String(f.blobKey)) || blobs.has(f.blobKey as string)
      || !str(f.name, MAX_NAME_LENGTH * 2) || !str(f.createdAt, 40) || typeof f.mime !== 'string' || cleanMime(f.mime) !== f.mime
      || !Number.isInteger(f.size) || (f.size as number) < 0 || (f.size as number) > maxFileBytes
      || !(f.parentId === null || folderIds.has(String(f.parentId)))) throw bad();
    if (validNameOrNull(f.name as string) !== f.name) throw bad();
    ids.add(f.id as string); blobs.add(f.blobKey as string);
    return { id: f.id as string, name: f.name as string, parentId: f.parentId as string | null, mime: f.mime, size: f.size as number, createdAt: f.createdAt as string, blobKey: f.blobKey as string };
  });
  const index: DocIndex = { v: 1, rev: o.rev as number, folders, files };
  for (const f of folders) {
    if (f.parentId !== null && !folderIds.has(f.parentId)) throw bad();
    // A cycle makes the chain revisit a folder before reaching the root; depth must also respect the limit.
    const chain = folderPath(index, f.id);
    if (chain.length > MAX_DEPTH || chain[0]?.parentId !== null) throw bad();
  }
  return index;
}

function validNameOrNull(raw: string): string | null {
  try { return validName(raw); } catch { return null; }
}
