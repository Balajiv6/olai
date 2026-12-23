import { EURO_SCHEMA_VERSION } from './euroMigration';

/** Helpers for building exports (backup, "my data", full PDF). */

/** Copy of the data with the credentials vault emptied, for exports that must not carry secrets. */
export function withoutCredentials<T extends { credentials?: unknown }>(data: T): T {
  return { ...data, credentials: [] };
}

/**
 * Euro-only export: no secondary list, rate or secondary currency, plus the schema version so an import knows the
 * file is already migrated. Old readers ignore the missing legacy keys (all optional).
 */
export function withEuroSchema<T extends { settings?: unknown }>(data: T): T {
  const { indiaExpenses: _legacyList, ...rest } = data as T & { indiaExpenses?: unknown };
  const s = (rest.settings ?? {}) as Record<string, unknown>;
  const { eurToInrRate: _rate, secondaryCurrencyCode: _second, ...settings } = s;
  return { ...rest, settings: { ...settings, baseCurrencyCode: 'EUR', displayCurrency: 'EUR', schemaVersion: EURO_SCHEMA_VERSION } } as T;
}
