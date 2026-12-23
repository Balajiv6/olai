import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const css = fs.readFileSync(path.resolve(__dirname, '../index.css'), 'utf8');

describe('app font token', () => {
  it('defines --pp-font with the bundled Plus Jakarta Sans family and the system fallback', () => {
    const match = css.match(/--pp-font:\s*([^;]+);/);
    expect(match).not.toBeNull();
    expect(match![1]).toContain("'Plus Jakarta Sans Variable'");
    expect(match![1]).toContain('-apple-system');
    expect(match![1]).toContain('sans-serif');
  });

  it('body uses the token instead of a hardcoded stack', () => {
    expect(css).toMatch(/body\s*\{\s*font-family:\s*var\(--pp-font\);/);
  });
});
