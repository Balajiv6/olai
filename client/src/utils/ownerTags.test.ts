import { describe, it, expect } from 'vitest';
import { ownerTags, filterByOwner, ownerUsage, renameOwner } from './profileForms';

const rec = (id: string, belongsTo?: string) => ({ id, belongsTo });

describe('owner tags', () => {
  it('lists family members first, then tags still in use, without case duplicates', () => {
    expect(ownerTags(['Self', 'Spouse'], ['spouse', 'Grandma', '', undefined, ' Self '])).toEqual(['Self', 'Spouse', 'Grandma']);
  });

  it('keeps a tag whose family member was removed, so its records stay filterable', () => {
    expect(ownerTags(['Self'], ['Child 1'])).toContain('Child 1');
  });

  it('filters by tag, or returns everything without one', () => {
    const items = [rec('a', 'Self'), rec('b', 'spouse'), rec('c')];
    expect(filterByOwner(items, null)).toHaveLength(3);
    expect(filterByOwner(items, 'Spouse').map((i) => i.id)).toEqual(['b']);
    expect(filterByOwner(items, 'Nobody')).toEqual([]);
  });

  it('counts the records carrying a tag', () => {
    expect(ownerUsage([rec('a', 'Self'), rec('b', 'self'), rec('c', 'X')], 'Self')).toBe(2);
  });

  it('renames a tag on every record that carries it and leaves the others alone', () => {
    const items = [rec('a', 'Child 1'), rec('b', 'Self')];
    const out = renameOwner(items, 'Child 1', 'Mia');
    expect(out.map((i) => i.belongsTo)).toEqual(['Mia', 'Self']);
    expect(out[1]).toBe(items[1]);
  });
});
