# S9_FINAL_REGRESSION_VERIFICATION

| Suite / Command | Result | Notes |
| --- | --- | --- |
| `pnpm --filter @fbm/engine run build` | **PASS** (exit 0) | Latest engine build |
| `pnpm --filter @fbm/db run build` | **PASS** (exit 0) | Latest DB build |
| `pnpm --filter @fbm/web exec tsc --noEmit` | **PASS** (exit 0) | Strict TypeScript check |
| `pnpm --filter @fbm/web run build` | **PASS** (exit 0) | Production Next.js 14.2.24 build |
| `pnpm --filter @fbm/engine run test` | **199/199 PASS** (`20.60 s`) | Full configured engine suite |
| `s8-final-release-gate.test.ts` + `s9-8-tactical-effects.test.ts` | **9/9 PASS** (`2.67 s`) | Committed-generation + tactical effects |
| `python -m pytest apps/pipeline/tests/test_pipeline.py -k "not test_datapack_import_export" -v` | **4/4 safe PASS** (`0.14 s`) | `1` unsafe test deselected (`SQLITE_DB_PATH`) |
| `apps/web/test/s9-4-squad-management.test.ts` | **5/5 PASS** (`34.66 s`) | Squad, contracts, loans, registration |
| `apps/web/test/s9-5-inbox.test.ts` | **5/5 PASS** (`174.59 s`) | Inbox decisions & calendar stopping |
| `apps/web/test/s9-6-dashboard-navigation.test.ts` | **4/4 PASS** (`60.52 s`) | Dashboard & atomic career deletion |
| `apps/web/test/s9-7-tactics-preparation.test.ts` | **4/4 PASS** (`73.74 s`) | Bench limits, presets, set-pieces |
| `apps/web/test/s9-9-club-development.test.ts` | **5/5 PASS** (`3.37 s`) | Medical, analysis, scouting network |
| `apps/web/test/s9-10-release-gate.test.ts` | **5/5 PASS** (`65.75 s`) | Full career loop + season rollover |
| `apps/web/test/gameplay-gaps-closure.test.ts` (isolated) | **6/6 PASS** (`75.35 s`) | Re-run after `diag-2026-12-06T14-32-35-595Z` timeout |
