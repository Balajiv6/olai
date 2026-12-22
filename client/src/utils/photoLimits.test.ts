import { describe, it, expect } from 'vitest';
import { MAX_PHOTO_BYTES, photoIssue } from './photoLimits';

describe('photoIssue', () => {
  it('accepts normal photos up to the limit', () => {
    expect(photoIssue({ type: 'image/jpeg', size: 1000 })).toBeNull();
    expect(photoIssue({ type: 'image/png', size: MAX_PHOTO_BYTES })).toBeNull();
    expect(photoIssue({ type: 'image/heic', size: 10 })).toBeNull();
  });
  it('refuses other types, including SVG and an empty type', () => {
    expect(photoIssue({ type: 'image/svg+xml', size: 10 })).toBe('type');
    expect(photoIssue({ type: 'application/pdf', size: 10 })).toBe('type');
    expect(photoIssue({ type: '', size: 10 })).toBe('type');
  });
  it('refuses files over the limit', () => {
    expect(photoIssue({ type: 'image/png', size: MAX_PHOTO_BYTES + 1 })).toBe('size');
  });
});
