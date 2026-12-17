# Stage 11 — Complete Regression Report

| Suite | Command | Result |
|---|---|---|
| Workspace Build + Typecheck + Lint | `pnpm diagnose:quick` | **PASS** (`environment`, `build`, `typecheck`, `lint` all PASS; `data/fbm_core.db` unchanged, 219 saves) |
| Engine Configured Suite | `pnpm --filter @fbm/engine run test` | **234/234 PASS** (`30.93 s`, `0` fail, `0` skipped) |
| S11 Engine Hot-Path, Sustainability & Economy | `packages/engine/test/s11-1-hotpath-equivalence.test.ts`, `s11-5-6-sustainability-economy.test.ts`, `s10-closure-perf-compare.test.ts`, `s10-closure-human-career.test.ts` | **6/6 PASS** (`10.94 s`) |
| Web Backend, API, Persistence & Browser E2E (`pnpm diagnose:test`) | `web-tests` across 47 files | **316/316 PASS** (`1,753.50 s`, `0` fail) |
| Python Pipeline (Isolated DB, `pnpm diagnose:test`) | `python -m pytest apps/pipeline/tests/test_pipeline.py -v` | **5/5 PASS** (`4.62 s`, `0` deselected) |
| S9.10 & S10.10 Release Gates | `apps/web/test/s9-10-release-gate.test.ts`, `apps/web/test/s10-10-release-gate.test.ts` | **PASS** (`4/4` + `4/4`) |
| 23-Scenario Browser E2E | `apps/web/test/s10-closure-browser-23.test.ts` | **PASS** (`44.43 s`) |
| Legacy Save Compatibility & 30 Mutation/Reloads | `apps/web/test/s11-legacy-saves-compat.test.ts` | **219/219** deserialized, **30/30** advanced/saved(v3)/reloaded (`122.15 s`) |
