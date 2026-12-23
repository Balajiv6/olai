/**
 * Optional modules: features a user can switch on and off (Settings > Modules). Core areas (dashboard, expenses,
 * savings, planner, fitness, profile, documents) are NOT modules and can never be switched off.
 *
 * HOW TO ADD A MODULE (full guide: docs/optional-modules.md)
 *  1. Add one entry to MODULES below (id, i18n keys, icon name, defaultEnabled, routes, optional hasData / dependsOn).
 *  2. Add the `modules.<id>` and `modules.<id>Hint` strings to the 4 locales and map the icon name in ModulesSheet.
 *  3. Gate every surface: nav (navConfig.visibleRoutes), routes (App.tsx ModuleGate), dashboard, exports, demo data.
 *
 * DATA RETENTION: switching a module off only hides its UI. Its data stays in storage, backups and exports.
 * MIGRATION: a module whose `hasData` finds existing data and that has no explicit flag is treated as enabled
 * (and the flag is persisted on load/import), so existing users and restored backups keep working.
 */
import type { AppData, AppSettings } from '../types';

export interface ModuleDef {
  id: string;
  labelKey: string;
  hintKey: string;
  /** Icon name, resolved to a component by the settings sheet. */
  icon: 'bank';
  defaultEnabled: boolean;
  /** Router paths owned by the module (a disabled module's paths redirect to the dashboard). */
  routes: string[];
  dependsOn?: string[];
  /** True when the document already holds data of this module (drives the migration and the "data is kept" note). */
  hasData?: (data: Partial<AppData>) => boolean;
}

const positive = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0;
const nonEmpty = (v: unknown) => Array.isArray(v) && v.length > 0;

/** Home loan / EMI data present in the document. */
export function hasLoanData(data: Partial<AppData> | null | undefined): boolean {
  if (!data) return false;
  const hl = (data.homeLoan ?? {}) as Partial<AppData['homeLoan']>;
  return positive(hl.loanPrincipal) || positive(hl.loanSanctioned) || nonEmpty(data.emiSchedule) || nonEmpty(data.loanTransactions) || nonEmpty(data.constructionTransactions);
}

export const MODULES: ModuleDef[] = [
  { id: 'loans', labelKey: 'modules.loans', hintKey: 'modules.loansHint', icon: 'bank', defaultEnabled: false, routes: ['/loans'], hasData: hasLoanData },
];

export const MODULE_IDS: string[] = MODULES.map((m) => m.id);

export const getModule = (id: string): ModuleDef | undefined => MODULES.find((m) => m.id === id);

/** Pure flag lookup: the explicit flag wins, else the module default. Unknown ids are off. */
export function isModuleEnabled(settings: Pick<AppSettings, 'modules'> | null | undefined, id: string): boolean {
  const mod = getModule(id);
  if (!mod) return false;
  const flag = settings?.modules?.[id];
  const own = typeof flag === 'boolean' ? flag : mod.defaultEnabled;
  return own && (mod.dependsOn ?? []).every((d) => isModuleEnabled(settings, d));
}

/** Like `isModuleEnabled`, but a module without an explicit flag counts as enabled when the document already has its data. */
export function isModuleOn(data: Partial<AppData> | null | undefined, id: string): boolean {
  const mod = getModule(id);
  if (!mod) return false;
  const flag = data?.settings?.modules?.[id];
  if (typeof flag !== 'boolean' && mod.hasData?.(data ?? {})) return (mod.dependsOn ?? []).every((d) => isModuleOn(data, d));
  return isModuleEnabled(data?.settings, id);
}

/** Persists the migration: modules with data and no explicit flag get `true`. Returns the same object when nothing changed. */
export function migrateModules<T extends Partial<AppData>>(input: T): { data: T; changed: boolean } {
  const settings = input.settings as AppSettings | undefined;
  if (!settings) return { data: input, changed: false };
  const add: Record<string, boolean> = {};
  for (const m of MODULES) if (typeof settings.modules?.[m.id] !== 'boolean' && m.hasData?.(input)) add[m.id] = true;
  if (Object.keys(add).length === 0) return { data: input, changed: false };
  return { data: { ...input, settings: { ...settings, modules: { ...(settings.modules ?? {}), ...add } } }, changed: true };
}

/** Routes of disabled modules (used to hide nav items and redirect). */
export function disabledRoutes(data: Partial<AppData> | null | undefined): string[] {
  return MODULES.filter((m) => !isModuleOn(data, m.id)).flatMap((m) => m.routes);
}

/** True when `pathname` belongs to a disabled module. */
export function isRouteDisabled(data: Partial<AppData> | null | undefined, pathname: string): boolean {
  return disabledRoutes(data).some((r) => pathname === r || pathname.startsWith(`${r}/`));
}

/** Whitelist for imported settings: boolean values for known ids only. */
export function sanitizeModules(v: unknown): Record<string, boolean> | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out: Record<string, boolean> = {};
  for (const id of MODULE_IDS) {
    const f = (v as Record<string, unknown>)[id];
    if (typeof f === 'boolean') out[id] = f;
  }
  return Object.keys(out).length ? out : undefined;
}
