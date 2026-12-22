#!/usr/bin/env node
/**
 * Renames the product in one command:  npm run rename-app -- "New Name"
 *
 * 1. Updates `brand.config.json` (the single source of truth: the client reads it at build time).
 * 2. Updates the display-name strings in files that cannot read the config (index.html, Capacitor config,
 *    iOS project display name and permission texts).
 * The bundle id is never touched: it is stable after release.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Files with display names, and which lines of them carry the name (all lines when `lines` is omitted). */
export const DERIVED_FILES = [
  { file: 'client/index.html' },
  { file: 'client/capacitor.config.ts', lines: /appName:|biometricTitle:/ },
  { file: 'ios-native/project.yml', lines: /^name:|CFBundleDisplayName:|UsageDescription:/ },
];

/** Returns an error message for a name that cannot be used, or null. */
export function validateName(name) {
  const n = String(name ?? '').trim();
  if (!n) return 'Give the new name, for example: npm run rename-app -- "My Name"';
  if (n.length > 30) return 'The name is too long (30 characters at most).';
  if (/[<>"{}\\/\n\r]/.test(n)) return 'The name contains characters that are not allowed.';
  return null;
}

/** Replaces `from` by `to` in the lines of `text` selected by `lines` (all lines when no filter). */
export function replaceName(text, from, to, lines) {
  if (!from || from === to) return text;
  return text
    .split('\n')
    .map((line) => (!lines || lines.test(line) ? line.split(from).join(to) : line))
    .join('\n');
}

/** Applies the rename under `root`. Returns the list of changed files. */
export function renameApp(newName, root = ROOT) {
  const name = String(newName).trim();
  const error = validateName(name);
  if (error) throw new Error(error);
  const configPath = path.join(root, 'brand.config.json');
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const oldName = config.appName;
  const changed = [];
  const next = { ...config, appName: name, shortName: config.shortName === oldName ? name : config.shortName };
  fs.writeFileSync(configPath, `${JSON.stringify(next, null, 2)}\n`);
  changed.push('brand.config.json');
  for (const { file, lines } of DERIVED_FILES) {
    const full = path.join(root, file);
    if (!fs.existsSync(full)) continue;
    const before = fs.readFileSync(full, 'utf8');
    const after = replaceName(before, oldName, name, lines);
    if (after !== before) { fs.writeFileSync(full, after); changed.push(file); }
  }
  return changed;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const changed = renameApp(process.argv.slice(2).join(' '));
    console.log(`Renamed. Updated: ${changed.join(', ')}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
