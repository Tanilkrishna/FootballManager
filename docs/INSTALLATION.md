# FBM_GAME Version 1.0 — Installation & Configuration Guide

## 1. System Requirements
- **Operating System:** Windows 11 (verified), Windows 10, macOS, or Linux
- **Target Hardware:** Intel Core i5-1135G7 (or equivalent 4-core CPU), 8 GB RAM, SSD storage
- **Runtime:** Node.js v22.14+ (`--experimental-strip-types` supported), pnpm 9+

## 2. Dependency Installation & Build
```powershell
pnpm install
pnpm --filter @fbm/db build
pnpm --filter @fbm/engine build
pnpm --filter @fbm/web build
```

## 3. Environment Configuration
Create `apps/web/.env` for local runtime (never commit real secrets):
```dotenv
# Writable runtime copy of the database (recommended: copy data/fbm_core.db to data/fbm_runtime.db)
DATABASE_URL="file:../../data/fbm_runtime.db"
NODE_ENV="production"
FBM_OVERRIDE_HMAC_SECRET="replace-with-your-local-random-secret"
```

> **Important Database Distinction:**
> - **Source / Core Database (`data/fbm_core.db`):** Protected baseline dataset (`219` existing saves). Keep a read-only backup of `data/fbm_core.db` and copy it to a writable runtime path (e.g. `data/fbm_runtime.db`) for gameplay, because creating/advancing careers requires persistent SQLite writes.
> - **Test Database (`apps/web/data/fbm_test.db`):** Isolated test database prepared automatically by `@fbm/db/testing` (`prepareTestDatabase()`). Never use test-only `FBM_TEST_MODE=1` configuration in production.

## 4. Production Startup & Local Access
```powershell
# Copy core DB to writable runtime DB (first-time setup)
Copy-Item data\fbm_core.db data\fbm_runtime.db

# Start production Next.js server
pnpm --filter @fbm/web start
```
Open `http://127.0.0.1:3000` in Chrome, Edge, or a mobile browser on the same machine.

## 5. Development Startup
```powershell
pnpm --filter @fbm/web dev
```

## 6. Security & Deployment Boundary
FBM_GAME Version 1.0 is designed and verified as a **local single-user desktop/web application**. Multi-user authentication, public internet hosting, and online multiplayer are not included in Version 1.0.

## 7. Troubleshooting
- **Missing Prisma Client / `NODE_PATH` errors:** Run `pnpm --filter @fbm/db build` before starting `@fbm/web`.
- **Database locked / read-only error:** Ensure `DATABASE_URL` points to a writable copy (`data/fbm_runtime.db`), not a read-only file.
