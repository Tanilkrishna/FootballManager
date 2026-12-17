# 33. Installation, Setup & Runtime Lifecycle (Windows PowerShell)

## 1. Prerequisites
- **Node.js:** `v22.14+` (required for `--experimental-strip-types` and `node:sqlite`)
- **pnpm:** `v9+`
- **Python:** `3.11+` (optional, only for running `apps/pipeline` or `pytest`)

## 2. Installation & Build Order
```powershell
pnpm install
pnpm --filter @fbm/db run prisma:generate
pnpm --filter @fbm/db run build
pnpm --filter @fbm/engine run build
pnpm --filter @fbm/web run build
```

## 3. Database & Environment Setup
Do **not** point runtime gameplay directly at `data/fbm_core.db` if you wish to keep it pristine. Copy `data/fbm_core.db` to `data/fbm_runtime.db` (or use `data/fbm_demo.db`) and configure `apps/web/.env`:
```env
DATABASE_URL="file:C:/Projects/FBM_GAME/data/fbm_runtime.db"
FBM_OVERRIDE_HMAC_SECRET="replace_with_32_char_random_secret"
```

## 4. Starting & Accessing the Application
```powershell
pnpm --filter @fbm/web run start -p 3000
# Open http://127.0.0.1:3000
```

## 5. Runtime Startup Lifecycle
1. Next.js initializes `apps/web/src/server/db/client.ts` on first API route invocation.
2. `SqliteWorldRepository` runs `assertDatabaseAccessAllowed()`, normalizes `DATABASE_URL`, and caches `prisma` + `worldRepository` singletons.
3. On first DB write/load, `ensureRuntimePragmas()` applies `busy_timeout=5000`, `foreign_keys=ON`, `journal_mode=WAL`, and `synchronous=NORMAL` (unless `fbm_core.db`).
4. `ensureSaveGameTable()` / `ensureMatchSessionTable()` / `ensurePostMatchProcessingTable()` idempotently ensure runtime tables exist.
5. `CareerService.loadCareerWorld(saveId)` loads `save_games.payload_json` and hydrates `FootballWorld` via `world.loadWorld(snapshot)`.
