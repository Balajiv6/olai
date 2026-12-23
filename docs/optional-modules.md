# Optional modules

Some features can be switched on and off per user (Profile > Setup > Modules). Today: **Loans** (off by default).
Core areas (dashboard, expenses, savings, planner, fitness, profile, documents) are not modules and cannot be switched off.

## How to add a module
1. Add an entry to `MODULES` in `client/src/utils/modules.ts`: `id`, `labelKey`, `hintKey`, `icon`, `defaultEnabled`, `routes`,
   optional `dependsOn` (other module ids) and `hasData(data)` (true when the document already holds this module's data).
2. Add `modules.<id>` and `modules.<id>Hint` to `en`, `fr`, `nl`, `hi`, and map the icon name in `components/Profile/ModulesSheet.tsx`.
3. Gate every surface (see below). Add a gating test per surface.

## State and rules
- Flag: `settings.modules[id]: boolean` (optional, backward compatible; also in `server/src/types`).
- `isModuleEnabled(settings, id)`: explicit flag wins, else `defaultEnabled`. `isModuleOn(data, id)` also applies the migration rule.
- Migration: no flag AND `hasData` is true means enabled. `migrateModules` persists that on load (`AppContext.loadMigrated`) and on
  import (`sanitizeBackup`), so existing users and restored backups keep working. A new user starts with defaults.
- Imports: `sanitizeModules` keeps boolean values for known ids only; unknown keys are dropped.

## Where gating happens
- Navigation: `visibleGroups(disabledRoutes(data))` in `Layout/navConfig.tsx`, used by `TopNav` and `AppLayout` (tab bar and sub-sheet).
- Routes: `<ModuleGate id>` in `App.tsx` redirects a disabled module's route to `/dashboard`.
- Dashboard: attention items from the module are not built (`DashboardPage`).
- Exports: PDF section in `Profile/profile.tsx`; Excel sheets in `server/src/services/excelExporter.ts` (explicit `false` skips them).
- Demo data enables every module.

## Data retention
Turning a module off only hides its UI. Its data stays in storage, in JSON backups and in exports of other modules, and is visible
again when the module is turned back on. The Modules sheet says "Your data is kept".
