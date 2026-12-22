import { describe, it, expect } from 'vitest';
import en from './locales/en';
import fr from './locales/fr';
import nl from './locales/nl';
import hi from './locales/hi';

describe('ui kit i18n keys', () => {
  it('exist and are non-empty in every locale', () => {
    for (const l of [en, fr, nl, hi]) {
      Object.values(l.ui).forEach((v) => expect(v.length).toBeGreaterThan(0));
      expect(Object.keys(l.ui).sort()).toEqual(Object.keys(en.ui).sort());
    }
  });
});
