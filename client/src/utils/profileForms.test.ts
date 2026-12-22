import { describe, it, expect } from 'vitest';
import {
  resolveBankTemplate, validateBankTemplateFields, hydrateBankTemplateFields, normalizeBankItem,
  getRoutingCodeMeta, normalizeCredentialByType, maskValue, initialsOf, groupBy, isCardCredentialType, isBankInfoType,
} from './profileForms';
import type { CredentialItem, PersonalInfoItem } from '../types';

const info = (p: Partial<PersonalInfoItem>): PersonalInfoItem => ({ id: 'a', name: 'n', value: '', type: 'Bank info', belongsTo: '', ...p } as PersonalInfoItem);

describe('resolveBankTemplate', () => {
  it.each([
    ['India', 'IFSC Code'], ['Belgium', 'National Bank Code'], ['United Kingdom', 'Sort Code'],
    ['USA', 'Routing Number'], ['Canada', 'Transit / Institution Code'], ['Mars', 'Routing / Bank Code'],
  ])('%s uses %s', (country, label) => {
    expect(resolveBankTemplate(country).routingLabel).toBe(label);
  });
  it('shows IBAN only for Belgium and defaults empty to Other', () => {
    expect(resolveBankTemplate('Belgium').showIban).toBe(true);
    expect(resolveBankTemplate('India').showIban).toBeUndefined();
    expect(resolveBankTemplate('').country).toBe('Other');
    expect(resolveBankTemplate('Mars').country).toBe('Mars');
  });
});

describe('validateBankTemplateFields', () => {
  it('accepts valid and empty values', () => {
    expect(validateBankTemplateFields({ bankCountry: 'India', bankRoutingCode: 'sbin0001234' })).toBeNull();
    expect(validateBankTemplateFields({ bankCountry: 'Belgium', bankRoutingCode: '001', iban: 'BE68 5390 0754 7034', swiftBic: 'KREDBEBB' })).toBeNull();
    expect(validateBankTemplateFields({})).toBeNull();
  });
  it.each([
    [{ bankCountry: 'India', bankRoutingCode: 'XYZ' }, /IFSC/],
    [{ bankCountry: 'Belgium', bankRoutingCode: '12' }, /Belgium/],
    [{ bankCountry: 'UK', bankRoutingCode: '1' }, /UK/],
    [{ bankCountry: 'USA', bankRoutingCode: '12' }, /US/],
    [{ bankCountry: 'Canada', bankRoutingCode: '1' }, /Canada/],
    [{ bankCountry: 'Mars', bankRoutingCode: '!' }, /routing/],
    [{ bankCountry: 'Mars', iban: '123' }, /IBAN/],
    [{ bankCountry: 'Mars', swiftBic: 'abc' }, /SWIFT/],
  ])('rejects %j', (input, re) => {
    expect(validateBankTemplateFields(input)).toMatch(re);
  });
  it('accepts a generic routing code for other countries', () => {
    expect(validateBankTemplateFields({ bankCountry: 'Mars', bankRoutingCode: 'AB-12' })).toBeNull();
  });
});

describe('bank item normalisation', () => {
  it('hydrates legacy ifsc items and leaves other types alone', () => {
    const legacy = hydrateBankTemplateFields(info({ ifscCode: 'sbin0001234' }));
    expect(legacy.bankCountry).toBe('India');
    expect(legacy.bankRoutingCode).toBe('SBIN0001234');
    const other = info({ type: 'ID card' });
    expect(hydrateBankTemplateFields(other)).toBe(other);
    expect(hydrateBankTemplateFields(info({})).bankCountry).toBe('Other');
  });
  it('normalizeBankItem upper-cases codes and syncs ifsc for India only', () => {
    const india = normalizeBankItem(info({ bankCountry: 'india', bankRoutingCode: 'sbin0001234', iban: ' ab12 ', swiftBic: 'x' }));
    expect(india.ifscCode).toBe('SBIN0001234');
    expect(india.iban).toBe('AB12');
    const be = normalizeBankItem(info({ bankCountry: 'Belgium', bankRoutingCode: '001', ifscCode: 'keep' }));
    expect(be.ifscCode).toBe('keep');
  });
  it('getRoutingCodeMeta falls back to ifsc then generic', () => {
    expect(getRoutingCodeMeta(info({ ifscCode: 'X' }))).toEqual({ routingLabel: 'IFSC Code', routingValue: 'X' });
    expect(getRoutingCodeMeta(info({}))).toEqual({ routingLabel: 'Routing / Bank Code', routingValue: '' });
    expect(getRoutingCodeMeta(info({ bankRoutingCodeLabel: 'Sort', bankRoutingCode: '1' }))).toEqual({ routingLabel: 'Sort', routingValue: '1' });
  });
  it('type guards', () => {
    expect(isCardCredentialType(' Debit Card ')).toBe(true);
    expect(isCardCredentialType('Bank')).toBe(false);
    expect(isCardCredentialType()).toBe(false);
    expect(isBankInfoType('Bank Info')).toBe(true);
    expect(isBankInfoType('Other')).toBe(false);
  });
});

describe('credentials and display helpers', () => {
  const cred = { id: 'c', name: 'n', type: 'x', belongsTo: '', username: 'u', password: 'p', pin: '1', cardNumber: '4', cvv: '5', expiryDate: '6' } as CredentialItem;
  it('keeps only the fields of the kind', () => {
    expect(normalizeCredentialByType({ ...cred, type: 'Debit Card' })).toMatchObject({ username: '', password: '', pin: '1', cardNumber: '4' });
    expect(normalizeCredentialByType(cred)).toMatchObject({ username: 'u', password: 'p', pin: '', cardNumber: '', cvv: '', expiryDate: '' });
  });
  it('masks to the last four characters at most', () => {
    expect(maskValue('1234567890')).toBe('xxxx 7890');
    expect(maskValue('abc')).toBe('xxxx');
    expect(maskValue(' ')).toBe('');
    expect(maskValue(undefined)).toBe('');
  });
  it('builds initials', () => {
    expect(initialsOf('Gmail account work')).toBe('GA');
    expect(initialsOf('visa')).toBe('V');
    expect(initialsOf('')).toBe('?');
  });
  it('groups preserving order with a fallback key', () => {
    const g = groupBy([{ k: 'a' }, { k: '' }, { k: 'a' }, { k: undefined }], (x) => x.k, 'none');
    expect(g.map(([k, v]) => [k, v.length])).toEqual([['a', 2], ['none', 2]]);
  });
});
