# 32. Configuration Reference

## 1. Environment Variables

| Variable | Required | Default / Example | Used By | Purpose |
| :--- | :---: | :--- | :--- | :--- |
| `DATABASE_URL` | Yes (in test) | `file:C:/Projects/FBM_GAME/data/fbm_core.db` | `packages/db`, `apps/web` | SQLite file path for Prisma & `SqliteWorldRepository`. |
| `FBM_OVERRIDE_HMAC_SECRET` | Yes (prod) | `>= 16` chars string | `RegistrationEngine` | HMAC-SHA256 signing key for `AgeVerificationOverrideRecord`. |
| `NODE_ENV` | Optional | `development` / `production` / `test` | `client.ts`, `security.ts`, `registration-engine.ts` | Controls Prisma logging, singleton caching, and test detection. |
| `FBM_TEST_MODE` | Test only | `"1"` | `packages/db/src/security.ts` | Forces test-mode core DB protection (`assertDatabaseAccessAllowed`). |
| `FBM_TEST_RUNNER` | Test only | `"1"` | `packages/db/src/security.ts` | Alternate test-runner detection flag. |
| `TEST_WORKER_ID` | Test only | Worker ID string | `packages/db/src/test-db.ts` | Isolates per-worker `fbm_test_<id>.db` files. |
| `NODE_TEST_CONTEXT` | Auto (Node) | Set by `node --test` | `packages/db/src/test-db.ts` | Triggers `p<pid>` isolated test DB suffix. |

## 2. Package Scripts

| Package | Script | Command | Purpose |
| :--- | :--- | :--- | :--- |
| Root | `build` | `pnpm --filter "@fbm/*" run build` | Builds `@fbm/db`, `@fbm/engine`, and `@fbm/web`. |
| Root | `test` | `pnpm --filter "@fbm/*" run test` | Runs workspace test suites. |
| Root | `pipeline` | `python apps/pipeline/main.py` | Runs Python ETL pipeline. |
| `@fbm/db` | `build` | `tsc` | Compiles `packages/db/src` → `dist/`. |
| `@fbm/db` | `prisma:generate` | `prisma generate` | Generates `@prisma/client` from `schema.prisma`. |
| `@fbm/engine` | `build` | `tsc` | Compiles `packages/engine/src` → `dist/`. |
| `@fbm/engine` | `test` | `node --test --experimental-strip-types ...` | Runs 18 core engine test suites (160 tests). |
| `@fbm/web` | `dev` / `build` / `start` | `next dev` / `next build` / `next start` | Runs Next.js 14 dev/prod server. |
| `@fbm/web` | `test` | `node --env-file=.env.test --test --experimental-strip-types test/**/*.test.ts` | Runs web backend & integration tests. |
