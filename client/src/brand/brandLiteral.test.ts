import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { APP_NAME } from './brand';
// @ts-expect-error plain .mjs script without type declarations
import { replaceName, validateName, renameApp } from '../../../scripts/rename-app.mjs';

const SRC = path.resolve(__dirname, '..');

/**
 * Files allowed to hold the literal name: the brand source, the legacy-name mapping, and storage keys that must
 * keep their stored value so existing installs do not lose data (renaming them would reset user settings).
 */
const ALLOWED = [
  'brand/',
  'utils/appBrand.ts',
  'utils/legacyStorage.ts',
  'context/ThemeContext.tsx',
  'components/Loans/LoansPage.tsx',
  'i18n/index.ts',
  'services/BiometricService.ts',
];

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return walk(full);
    return /\.(ts|tsx|css|json)$/.test(e.name) ? [full] : [];
  });
}

describe('product name lives in one place', () => {
  it('does not appear as a literal in client/src outside brand, legacy mapping, storage keys and tests', () => {
    const re = new RegExp(APP_NAME.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const offenders = walk(SRC)
      .map((f) => path.relative(SRC, f).split(path.sep).join('/'))
      .filter((rel) => !/\.test\.tsx?$/.test(rel) && !rel.startsWith('test/') && !ALLOWED.some((a) => rel === a || rel.startsWith(a)))
      .filter((rel) => re.test(fs.readFileSync(path.join(SRC, rel), 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('allowed storage-key files only use the name inside a quoted key', () => {
    const re = new RegExp(`['"\`]${APP_NAME}[._]`, 'i');
    for (const rel of ['context/ThemeContext.tsx', 'components/Loans/LoansPage.tsx', 'i18n/index.ts', 'services/BiometricService.ts']) {
      const text = fs.readFileSync(path.join(SRC, rel), 'utf8');
      const lines = text.split('\n').filter((l) => new RegExp(APP_NAME, 'i').test(l));
      lines.forEach((l) => expect(re.test(l)).toBe(true));
    }
  });
});

describe('rename-app script core', () => {
  it('validates the new name', () => {
    expect(validateName('')).toMatch(/Give the new name/);
    expect(validateName('x'.repeat(31))).toMatch(/too long/);
    expect(validateName('A<B')).toMatch(/not allowed/);
    expect(validateName('Our Budget')).toBeNull();
  });
  it('replaces only on selected lines', () => {
    const text = 'name: Old\nother: Old\nCFBundleDisplayName: Old';
    expect(replaceName(text, 'Old', 'New', /^name:|CFBundleDisplayName:/)).toBe('name: New\nother: Old\nCFBundleDisplayName: New');
    expect(replaceName(text, 'Old', 'New')).toBe('name: New\nother: New\nCFBundleDisplayName: New');
    expect(replaceName(text, 'Old', 'Old')).toBe(text);
  });
  it('updates the config and derived files in a temp copy and keeps the bundle id', () => {
    const root = fs.mkdtempSync(path.join(fs.realpathSync(require('node:os').tmpdir()), 'rename-'));
    fs.mkdirSync(path.join(root, 'client'));
    fs.writeFileSync(path.join(root, 'brand.config.json'), JSON.stringify({ appName: 'Old', shortName: 'Old', tagline: 't', bundleId: 'com.x.y' }));
    fs.writeFileSync(path.join(root, 'client/index.html'), '<title>Old</title>');
    const changed = renameApp('New Name', root);
    expect(changed).toEqual(['brand.config.json', 'client/index.html']);
    const cfg = JSON.parse(fs.readFileSync(path.join(root, 'brand.config.json'), 'utf8'));
    expect(cfg).toMatchObject({ appName: 'New Name', shortName: 'New Name', bundleId: 'com.x.y' });
    expect(fs.readFileSync(path.join(root, 'client/index.html'), 'utf8')).toBe('<title>New Name</title>');
    expect(() => renameApp('', root)).toThrow();
    fs.rmSync(root, { recursive: true, force: true });
  });
});
