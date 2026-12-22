# Olai server

Express + TypeScript API for the web version. Stores JSON files on disk. Mobile builds do not use it (they use
on-device SQLite). Overview: `../README.md`. Endpoints: `../docs/api-reference.md`.

## Run
```sh
npm run dev        # tsx watch src/server.ts, listens on 0.0.0.0:$PORT (default 3001)
npm run build      # tsc
npm start          # node dist/server.js
npx jest           # tests (npm run test:coverage for coverage)
```

## Environment variables
| Variable | Purpose |
|----------|---------|
| `PORT` | Listen port, default 3001 |
| `OLAI_DATA_DIR` (legacy `POCKETPILOT_DATA_DIR` still read) | Data folder, default `server/data` (tests and isolated instances use a temp folder) |
| `ENABLE_TEST_ENDPOINTS=1` | Enables the test-only lockout reset in `routes/auth.ts`; ignored in production |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional email sending |

## Layout
`src/app.ts` (CORS, session, routes), `routes/` (auth, data, upload, export, attachments), `middleware/authGuard`,
`services/`, `utils/`, `config.ts`. Data and uploads live in `data/` and `uploads/` (gitignored, personal).

## Security notes
PINs are hashed with bcrypt and sessions last 24 hours. The session secret in `app.ts` is a development placeholder
and CORS allows all origins; keep the server on a trusted network and do not expose it to the internet. See
`../docs/operations.md` (ports, backup) and `../docs/iphone-install.md` (phone access).
