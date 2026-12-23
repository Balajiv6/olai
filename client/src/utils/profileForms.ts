import type { CredentialItem, PersonalInfoItem } from '../types';

export type BankTemplate = {
  country: string;
  routingLabel: string;
  routingPlaceholder: string;
  showIban?: boolean;
  showSwiftBic?: boolean;
};

/** Bank field layout for a country name (free text). Unknown countries get a generic template. */
export const resolveBankTemplate = (country?: string): BankTemplate => {
  const normalized = (country || '').trim().toLowerCase();
  if (normalized.includes('india')) {
    return { country: 'India', routingLabel: 'IFSC Code', routingPlaceholder: 'e.g. SBIN0001234' };
  }
  if (normalized.includes('belgium')) {
    return { country: 'Belgium', routingLabel: 'National Bank Code', routingPlaceholder: 'e.g. 001', showIban: true, showSwiftBic: true };
  }
  if (normalized.includes('united kingdom') || normalized.includes('uk')) {
    return { country: 'United Kingdom', routingLabel: 'Sort Code', routingPlaceholder: 'e.g. 12-34-56', showSwiftBic: true };
  }
  if (normalized.includes('united states') || normalized.includes('usa')) {
    return { country: 'United States', routingLabel: 'Routing Number', routingPlaceholder: 'e.g. 021000021', showSwiftBic: true };
  }
  if (normalized.includes('canada')) {
    return { country: 'Canada', routingLabel: 'Transit / Institution Code', routingPlaceholder: 'e.g. 12345-001', showSwiftBic: true };
  }
  return {
    country: country?.trim() || 'Other',
    routingLabel: 'Routing / Bank Code',
    routingPlaceholder: 'Routing, clearing, or local bank code',
    showSwiftBic: true,
  };
};

export const normalizeUpper = (value?: string) => (value || '').trim().toUpperCase();

const CARD_CREDENTIAL_TYPES = new Set(['Debit Card', 'Credit Card']);
export const isCardCredentialType = (type?: string) => CARD_CREDENTIAL_TYPES.has((type || '').trim());
export const isBankInfoType = (type?: string) => type === 'Bank info' || type === 'Bank Info';

export const validateBankTemplateFields = (input: {
  bankCountry?: string;
  bankRoutingCode?: string;
  ifscCode?: string;
  iban?: string;
  swiftBic?: string;
}): string | null => {
  const template = resolveBankTemplate(input.bankCountry);
  const country = template.country.toLowerCase();
  const routing = normalizeUpper(input.bankRoutingCode || input.ifscCode);
  const iban = normalizeUpper(input.iban).replace(/\s+/g, '');
  const swiftBic = normalizeUpper(input.swiftBic);

  if (routing) {
    if (country.includes('india') && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(routing)) {
      return 'Invalid IFSC format. Expected 4 letters, 0, then 6 alphanumeric characters.';
    }
    if (country.includes('belgium') && !/^\d{3}$/.test(routing)) {
      return 'Invalid Belgium bank code. Expected 3 digits.';
    }
    if (country.includes('united kingdom') && !/^\d{2}-?\d{2}-?\d{2}$/.test(routing)) {
      return 'Invalid UK sort code. Expected format 12-34-56.';
    }
    if (country.includes('united states') && !/^\d{9}$/.test(routing)) {
      return 'Invalid US routing number. Expected 9 digits.';
    }
    if (country.includes('canada') && !/^\d{5}-?\d{3}$/.test(routing)) {
      return 'Invalid Canada transit/institution code. Expected format 12345-001.';
    }
    if (!country.includes('india')
      && !country.includes('belgium')
      && !country.includes('united kingdom')
      && !country.includes('united states')
      && !country.includes('canada')
      && !/^[A-Z0-9\-/ ]{2,24}$/.test(routing)) {
      return 'Invalid routing/bank code format.';
    }
  }
  if (iban && !/^[A-Z]{2}[0-9A-Z]{13,32}$/.test(iban)) return 'Invalid IBAN format.';
  if (swiftBic && !/^[A-Z0-9]{8}([A-Z0-9]{3})?$/.test(swiftBic)) return 'Invalid SWIFT/BIC format.';
  return null;
};

/** Fills the generic bank fields of legacy items (which only had `ifscCode`). */
export const hydrateBankTemplateFields = (item: PersonalInfoItem): PersonalInfoItem => {
  if (!isBankInfoType(item.type)) return item;
  const inferredCountry = item.bankCountry || (item.ifscCode ? 'India' : 'Other');
  const template = resolveBankTemplate(inferredCountry);
  const routingCode = normalizeUpper(item.bankRoutingCode || item.ifscCode);
  return {
    ...item,
    bankCountry: template.country,
    bankRoutingCodeLabel: item.bankRoutingCodeLabel || template.routingLabel,
    bankRoutingCode: routingCode,
    ifscCode: item.ifscCode || (template.routingLabel === 'IFSC Code' ? routingCode : undefined),
    iban: normalizeUpper(item.iban),
    swiftBic: normalizeUpper(item.swiftBic),
  };
};

/** Normalised copy of a bank item ready to be stored (template applied, codes upper-cased). */
export const normalizeBankItem = (item: PersonalInfoItem): PersonalInfoItem => {
  const template = resolveBankTemplate(item.bankCountry);
  const routing = normalizeUpper(item.bankRoutingCode || item.ifscCode);
  return {
    ...item,
    bankCountry: template.country,
    bankRoutingCodeLabel: template.routingLabel,
    bankRoutingCode: routing,
    iban: normalizeUpper(item.iban),
    swiftBic: normalizeUpper(item.swiftBic),
    ifscCode: template.routingLabel === 'IFSC Code' ? routing : item.ifscCode,
  };
};

export const getRoutingCodeMeta = (item: PersonalInfoItem) => ({
  routingLabel: item.bankRoutingCodeLabel || (item.ifscCode ? 'IFSC Code' : 'Routing / Bank Code'),
  routingValue: item.bankRoutingCode || item.ifscCode || '',
});

/** Keeps only the fields that belong to the credential kind (card vs login). */
export const normalizeCredentialByType = (cred: CredentialItem): CredentialItem => {
  if (isCardCredentialType(cred.type)) return { ...cred, username: '', password: '' };
  return { ...cred, pin: '', cardNumber: '', cvv: '', expiryDate: '' };
};

/** "xxxx 1234" style mask that never reveals more than the last four characters. */
export const maskValue = (value?: string): string => {
  const v = (value || '').trim();
  if (!v) return '';
  return v.length > 4 ? `xxxx ${v.slice(-4)}` : 'xxxx';
};

/** Up to two upper-case initials from a label. */
export const initialsOf = (label?: string): string =>
  (label || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?';

/** Groups items by a key, preserving first-seen order; empty key goes under `fallback`. */
export function groupBy<T>(items: T[], key: (item: T) => string | undefined, fallback: string): [string, T[]][] {
  const map = new Map<string, T[]>();
  items.forEach((item) => {
    const k = (key(item) || '').trim() || fallback;
    map.set(k, [...(map.get(k) || []), item]);
  });
  return Array.from(map.entries());
}

type Tagged = { belongsTo?: string };
const sameTag = (a: string | undefined, b: string) => (a || '').trim().toLowerCase() === b.trim().toLowerCase();

/** Person tags: the family members first, then any other tag already used on a record (so removing a member never hides its records). */
export function ownerTags(family: string[], used: (string | undefined)[]): string[] {
  const out: string[] = [];
  [...family, ...used].forEach((raw) => {
    const tag = (raw || '').trim();
    if (tag && !out.some((o) => sameTag(o, tag))) out.push(tag);
  });
  return out;
}

/** Records tagged with `owner` (all records when `owner` is empty). */
export function filterByOwner<T extends Tagged>(items: T[], owner: string | null): T[] {
  return owner ? items.filter((i) => sameTag(i.belongsTo, owner)) : items;
}

/** How many records carry the tag. */
export const ownerUsage = (items: Tagged[], owner: string): number => items.filter((i) => sameTag(i.belongsTo, owner)).length;

/** Moves every record tagged `from` to `to` (a renamed family member keeps its records). */
export function renameOwner<T extends Tagged>(items: T[], from: string, to: string): T[] {
  return items.map((i) => (sameTag(i.belongsTo, from) ? { ...i, belongsTo: to } : i));
}
