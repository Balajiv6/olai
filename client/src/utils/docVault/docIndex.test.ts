import { describe, it, expect } from 'vitest';
import {
  MAX_DEPTH, MAX_NAME_LENGTH, addFile, addFolder, childrenOf, cleanMime, depthOf, emptyIndex, folderPath, moveEntry, parseIndex,
  removeEntry, renameEntry, sanitizeName, searchEntries, sortEntries, subtreeCounts, totalBytes, uniqueName, validName,
  type DocFile, type DocFolder, type DocIndex,
} from './docIndex';
import { DocVaultError } from './docErrors';

const hex = (n: number) => n.toString(16).padStart(32, '0');
let seq = 1;
const folder = (name: string, parentId: string | null = null, id = hex(seq++)): DocFolder => ({ id, name, parentId, createdAt: '2026-01-01T00:00:00.000Z' });
const file = (name: string, parentId: string | null = null, over: Partial<DocFile> = {}): DocFile => ({
  id: hex(seq++), name, parentId, mime: 'application/pdf', size: 10, createdAt: '2026-01-02T00:00:00.000Z', blobKey: hex(seq++), ...over,
});
const codeOf = (fn: () => unknown): string => { try { fn(); return 'ok'; } catch (e) { return (e as DocVaultError).code; } };

/** root: A (A1 (A1x)), B; files: a.pdf in A, r.txt in root, x.pdf in A1x */
function tree() {
  const A = folder('A'); const B = folder('B'); const A1 = folder('A1', A.id); const A1x = folder('A1x', A1.id);
  let idx: DocIndex = emptyIndex();
  for (const f of [A, B, A1, A1x]) idx = addFolder(idx, f);
  const fa = file('a.pdf', A.id); const fr = file('r.txt', null, { mime: 'text/plain', size: 5 }); const fx = file('x.pdf', A1x.id, { size: 100 });
  for (const f of [fa, fr, fx]) idx = addFile(idx, f);
  return { idx, A, B, A1, A1x, fa, fr, fx };
}

describe('names', () => {
  it('sanitises: NFC, invisible and control characters removed, whitespace collapsed', () => {
    expect(sanitizeName('  my\u0000  file\t.pdf ')).toBe('my file.pdf'); // tab is a control character: removed
    expect(sanitizeName('my \u00a0 file')).toBe('my file');
    expect(sanitizeName('cod\u202Efdp.exe')).toBe('codfdp.exe');
    expect(sanitizeName('e\u0301')).toBe('\u00e9');
    expect(sanitizeName('a\u200Bb')).toBe('ab');
  });

  it('rejects path traversal, separators, dots-only and empty names', () => {
    for (const bad of ['', '   ', '.', '..', '../etc/passwd', 'a/b', 'a\\b', '..\\..\\x', '\u0000']) {
      expect(codeOf(() => validName(bad))).toBe('invalid-name');
    }
    expect(validName('...hidden')).toBe('...hidden');
  });

  it('limits the length in characters', () => {
    expect(validName('x'.repeat(MAX_NAME_LENGTH))).toHaveLength(MAX_NAME_LENGTH);
    expect(codeOf(() => validName('x'.repeat(MAX_NAME_LENGTH + 1)))).toBe('invalid-name');
  });

  it('uniqueName adds (2), (3) before the extension and keeps the length limit', () => {
    let idx = addFile(emptyIndex(), file('scan.pdf'));
    expect(uniqueName(idx, null, 'scan.pdf')).toBe('scan (2).pdf');
    idx = addFile(idx, file('scan.pdf'));
    expect(idx.files.map((f) => f.name)).toEqual(['scan.pdf', 'scan (2).pdf']);
    expect(uniqueName(idx, null, 'SCAN.PDF')).toBe('SCAN (3).PDF');
    expect(uniqueName(idx, null, 'other')).toBe('other');
    const long = `${'y'.repeat(MAX_NAME_LENGTH - 4)}.pdf`;
    const withLong = addFile(emptyIndex(), file(long));
    expect([...uniqueName(withLong, null, long)].length).toBeLessThanOrEqual(MAX_NAME_LENGTH);
  });

  it('cleanMime keeps valid types and falls back otherwise', () => {
    expect(cleanMime('Application/PDF; charset=x')).toBe('application/pdf');
    expect(cleanMime('')).toBe('application/octet-stream');
    expect(cleanMime('<script>')).toBe('application/octet-stream');
    expect(cleanMime(undefined)).toBe('application/octet-stream');
  });
});

describe('folders and files', () => {
  it('adds folders with unique case-insensitive names and an existing parent', () => {
    const { idx, A } = tree();
    expect(codeOf(() => addFolder(idx, folder('a')))).toBe('name-exists');
    expect(codeOf(() => addFolder(idx, folder('New', hex(999999))))).toBe('not-found');
    expect(childrenOf(addFolder(idx, folder('New', A.id)), A.id).folders.map((f) => f.name)).toEqual(['A1', 'New']);
  });

  it('enforces the maximum depth', () => {
    let idx = emptyIndex();
    let parent: string | null = null;
    for (let i = 0; i < MAX_DEPTH; i++) { const f = folder(`L${i}`, parent); idx = addFolder(idx, f); parent = f.id; }
    expect(depthOf(idx, parent)).toBe(MAX_DEPTH);
    expect(codeOf(() => addFolder(idx, folder('deeper', parent)))).toBe('too-deep');
  });

  it('every change bumps the revision and never mutates the input', () => {
    const { idx, fa } = tree();
    const before = JSON.stringify(idx);
    const next = renameEntry(idx, 'file', fa.id, 'b.pdf');
    expect(next.rev).toBe(idx.rev + 1);
    expect(JSON.stringify(idx)).toBe(before);
  });

  it('rename: sanitised, unique among siblings, not-found for unknown ids', () => {
    const { idx, A, fa, fr } = tree();
    expect(renameEntry(idx, 'folder', A.id, '  Alpha  ').folders.find((f) => f.id === A.id)?.name).toBe('Alpha');
    expect(codeOf(() => renameEntry(idx, 'folder', A.id, 'b'))).toBe('name-exists');
    expect(renameEntry(idx, 'folder', A.id, 'a').folders.find((f) => f.id === A.id)?.name).toBe('a'); // own name, other case
    expect(codeOf(() => renameEntry(idx, 'file', fa.id, '../evil'))).toBe('invalid-name');
    expect(codeOf(() => renameEntry(idx, 'file', 'nope', 'x'))).toBe('not-found');
    expect(renameEntry(idx, 'file', fr.id, 'notes.txt').files.find((f) => f.id === fr.id)?.name).toBe('notes.txt');
  });

  it('moves a file and refuses a name clash in the target', () => {
    const { idx, B, fa, fr } = tree();
    const moved = moveEntry(idx, 'file', fa.id, B.id);
    expect(moved.files.find((f) => f.id === fa.id)?.parentId).toBe(B.id);
    expect(moveEntry(idx, 'file', fr.id, null)).toBe(idx); // same folder: no change
    const clash = addFile(idx, file('a.pdf', B.id));
    expect(codeOf(() => moveEntry(clash, 'file', fa.id, B.id))).toBe('name-exists');
    expect(codeOf(() => moveEntry(idx, 'file', 'nope', B.id))).toBe('not-found');
    expect(codeOf(() => moveEntry(idx, 'file', fa.id, hex(424242)))).toBe('not-found');
  });

  it('moves a folder with its whole subtree, never into itself or a descendant', () => {
    const { idx, A, B, A1, A1x, fx } = tree();
    const moved = moveEntry(idx, 'folder', A1.id, B.id);
    expect(folderPath(moved, A1x.id).map((f) => f.name)).toEqual(['B', 'A1', 'A1x']);
    expect(moved.files.find((f) => f.id === fx.id)?.parentId).toBe(A1x.id);
    expect(codeOf(() => moveEntry(idx, 'folder', A.id, A.id))).toBe('invalid-move');
    expect(codeOf(() => moveEntry(idx, 'folder', A.id, A1x.id))).toBe('invalid-move');
    expect(moveEntry(idx, 'folder', A1.id, A.id)).toBe(idx);
    expect(moveEntry(idx, 'folder', A1.id, null).folders.find((f) => f.id === A1.id)?.parentId).toBeNull();
    expect(codeOf(() => moveEntry(idx, 'folder', 'nope', null))).toBe('not-found');
  });

  it('a folder move respects the maximum depth of the moved subtree', () => {
    let idx = emptyIndex();
    let parent: string | null = null;
    for (let i = 0; i < MAX_DEPTH - 1; i++) { const f = folder(`D${i}`, parent); idx = addFolder(idx, f); parent = f.id; }
    const top = folder('T'); const child = folder('C', top.id);
    idx = addFolder(addFolder(idx, top), child);
    expect(codeOf(() => moveEntry(idx, 'folder', top.id, parent))).toBe('too-deep'); // depth 7 + 2 levels
    expect(moveEntry(idx, 'folder', child.id, parent).folders.find((f) => f.id === child.id)?.parentId).toBe(parent);
  });

  it('removes a file, or a folder subtree with all its blob keys', () => {
    const { idx, A, fa, fx, fr } = tree();
    const one = removeEntry(idx, 'file', fr.id);
    expect(one.blobKeys).toEqual([fr.blobKey]);
    expect(one.index.files).toHaveLength(2);
    const all = removeEntry(idx, 'folder', A.id);
    expect(all.blobKeys.sort()).toEqual([fa.blobKey, fx.blobKey].sort());
    expect(all.index.folders.map((f) => f.name)).toEqual(['B']);
    expect(all.index.files.map((f) => f.name)).toEqual(['r.txt']);
    expect(codeOf(() => removeEntry(idx, 'file', 'nope'))).toBe('not-found');
    expect(codeOf(() => removeEntry(idx, 'folder', 'nope'))).toBe('not-found');
  });

  it('counts, totals, sort and search', () => {
    const { idx, A } = tree();
    expect(subtreeCounts(idx, A.id)).toEqual({ folders: 2, files: 2 });
    expect(totalBytes(idx)).toBe(115);
    const items = [{ name: 'b10', createdAt: '2026-01-01', size: 1 }, { name: 'b9', createdAt: '2026-03-01', size: 3 }, { name: 'a', createdAt: '2026-02-01', size: 3 }];
    expect(sortEntries(items, 'name').map((i) => i.name)).toEqual(['a', 'b9', 'b10']);
    expect(sortEntries(items, 'date').map((i) => i.name)).toEqual(['b9', 'a', 'b10']);
    expect(sortEntries(items, 'size').map((i) => i.name)).toEqual(['a', 'b9', 'b10']);
    expect(searchEntries(idx, 'A1').folders.map((f) => f.name)).toEqual(['A1', 'A1x']);
    expect(searchEntries(idx, '.PDF').files.map((f) => f.name)).toEqual(['a.pdf', 'x.pdf']);
    expect(searchEntries(idx, '   ')).toEqual({ folders: [], files: [] });
  });

  it('caps the number of entries', async () => {
    const mod = await import('./docIndex');
    const big: DocIndex = { ...emptyIndex(), files: Array.from({ length: mod.MAX_ENTRIES }, (_, i) => file(`f${i}`)) };
    expect(codeOf(() => addFile(big, file('one more')))).toBe('too-many');
    expect(codeOf(() => addFolder(big, folder('one more')))).toBe('too-many');
  });
});

describe('parseIndex', () => {
  const MAX = 1000;
  const s = (o: unknown) => JSON.stringify(o);

  it('accepts a valid index', () => {
    const { idx } = tree();
    expect(parseIndex(s(idx), MAX)).toEqual(idx);
  });

  it('rejects malformed or tampered content as corrupt', () => {
    const { idx, A, fa } = tree();
    const bad = (o: unknown) => codeOf(() => parseIndex(typeof o === 'string' ? o : s(o), MAX));
    expect(bad('{')).toBe('corrupt');
    expect(bad({ ...idx, v: 2 })).toBe('corrupt');
    expect(bad({ ...idx, folders: 'x' })).toBe('corrupt');
    expect(bad({ ...idx, files: [...idx.files, { ...fa }] })).toBe('corrupt'); // duplicate id and blob key
    expect(bad({ ...idx, files: idx.files.map((f) => ({ ...f, blobKey: '../meta' })) })).toBe('corrupt');
    expect(bad({ ...idx, files: idx.files.map((f) => ({ ...f, name: '../../x' })) })).toBe('corrupt');
    expect(bad({ ...idx, files: idx.files.map((f) => ({ ...f, size: MAX + 1 })) })).toBe('corrupt');
    expect(bad({ ...idx, files: idx.files.map((f) => ({ ...f, mime: 'TEXT/<x>' })) })).toBe('corrupt');
    expect(bad({ ...idx, files: idx.files.map((f) => ({ ...f, parentId: hex(777777) })) })).toBe('corrupt');
    expect(bad({ ...idx, folders: idx.folders.map((f) => ({ ...f, parentId: f.id === A.id ? hex(777777) : f.parentId })) })).toBe('corrupt');
    expect(bad({ ...idx, folders: idx.folders.map((f) => ({ ...f, name: `${f.name}\u0000` })) })).toBe('corrupt');
  });

  it('rejects folder cycles and over-deep trees', () => {
    const a = folder('a'); const b = folder('b', a.id);
    expect(codeOf(() => parseIndex(s({ v: 1, rev: 1, files: [], folders: [{ ...a, parentId: b.id }, b] }), MAX))).toBe('corrupt');
    const chain: DocFolder[] = [];
    let parent: string | null = null;
    for (let i = 0; i <= MAX_DEPTH; i++) { const f = folder(`d${i}`, parent); chain.push(f); parent = f.id; }
    expect(codeOf(() => parseIndex(s({ v: 1, rev: 1, files: [], folders: chain }), MAX))).toBe('corrupt');
  });
});
