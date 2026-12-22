import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, 'index.css'), 'utf-8');
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const token = (block: RegExp, name: string) => new RegExp(`${name}:(#[0-9a-f]{6})`, 'i').exec(css.match(block)![0])![1];

describe('page header title colour', () => {
  it('uses the dedicated --pp-title token', () => {
    expect(css).toMatch(/\.pp-pageheader \.pp-pageheader__title\{[^}]*color:var\(--pp-title\)/);
  });
  it('has AA contrast against the page background in light and dark', () => {
    const light = /:root\{\s*--pp-a:[^}]*\}/;
    const dark = /:root\[data-theme='dark'\]\{\s*--pp-title[^}]*\}/;
    expect(contrast(token(light, '--pp-title'), token(light, '--pp-bg'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token(dark, '--pp-title'), token(dark, '--pp-bg'))).toBeGreaterThanOrEqual(4.5);
  });
});
