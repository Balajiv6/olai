# Olai client

React 19 + Vite + Ant Design + Capacitor. Part of the Olai monorepo; overview in `../README.md`.

## Layout
- `src/utils/` pure calculation functions with unit tests (EMI, budgets, currency, month keys).
- `src/components/` feature folders (Dashboard, Expenses, SavingsGoals, Loans, Planner, Fitness, Profile, Layout, Auth, Legal),
  `ui/` shared building blocks, `visuals/` charts, `shared/` cross-feature pieces. `Layout/navConfig.tsx` is the single route list.
- `src/context/` auth, theme (dark/light, 8 palettes, 3 menu styles via `data-theme`, `data-navstyle`, `--pp-a`, `--pp-a2`), data.
- Routes: `/dashboard`, `/expenses`, `/savings`, `/loans`, `/fitness`, `/planner`, `/profile`, public `/privacy-policy`. Legacy `/todos`, `/notes`, `/settings`, `/personal-info`, `/fitness/*` redirect.
- `public/` holds the logo (`icon.svg`, `mark.svg`, `wordmark.svg`, `icons/`); `resources/icon.png` is the native icon source. `ios/` and `android/` are generated and gitignored.
- `src/services/` `DataService` adapters: `WebApiService` (Express API) and `SQLiteService` (on-device, Capacitor).
- `src/i18n/locales/` `en`, `fr`, `nl`, `hi`. All UI text goes through i18n.
- `src/config.ts` API base from `VITE_SERVER_URL` (default `http://localhost:3001`).
- `capacitor.config.ts` appId `com.bal.olie.app`, `webDir: dist`, offline SQLite on device.

## Commands
```sh
npm run dev              # Vite dev server (usually via the root `npm run dev`, which also starts the API)
npm run build            # production build to dist/
npm run preview          # serve the build
npx vitest run           # unit tests (npm run test:coverage for coverage)
npx tsc -p tsconfig.app.json --noEmit
npm run lint
npm run build:mobile     # build + npx cap sync
npm run build:ios        # + open Xcode (Mac); simulator steps (iPhone 17): ../docs/iphone-install.md
```
Set the API for a phone or test instance: `VITE_SERVER_URL=http://<host>:<port> npx vite --host`.

## More
iPhone and Android install: `../docs/iphone-install.md`. Run/troubleshoot: `../docs/operations.md`. Design:
`../docs/design-system.md`.
