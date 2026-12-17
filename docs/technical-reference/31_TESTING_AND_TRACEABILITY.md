# 31. Testing & Requirement-to-Test Traceability

## 1. Test Infrastructure Summary
- **`@fbm/engine` (`packages/engine/test/`):** 21 `.test.ts` files (`204` test cases total; `package.json` `test` script executes 18 suites / `160` tests via `node --test --experimental-strip-types`).
- **`@fbm/web` (`apps/web/test/`):** 33 `.test.ts` files (`255` top-level tests / `262` TAP entries in full regression) + 5 Puppeteer browser E2E scripts (`run_browser_closure.mjs`, etc.). DB-backed suites use `prepareTestDatabase()` from `@fbm/db/testing` and `--test-concurrency=1` to avoid port `3000` collisions.
- **`apps/pipeline/tests/`:** `test_pipeline.py` (5 `pytest` tests).

## 2. Historical Verification Baselines (From Project Reports)
- **Historical Full Regression:** `417/417` across 47 suites.
- **Post-Demo Targeted Regression:** `15/15`.
- **Latest Backend Targeted Regression:** `81/81` across 9 suites.
- **Final V1.0 Consolidated Regression (`FBM_GAME_V1_FINAL_RELEASE_ACCEPTANCE_REPORT.md`):** `422/422` PASS (`160/160` `@fbm/engine` across 18 suites + `262/262` `@fbm/web` across 42 suites, exit code `0`) + `run_browser_closure.mjs` PASS (`0` console errors, `0` 404s).
*(Note: No test suites were re-executed during this read-only documentation task.)*

## 3. Feature-to-Test Traceability Matrix

| Feature Area | Source Modules | Test Suites |
| :--- | :--- | :--- |
| Core Engine, PRNG, OVR | `world/`, `simulation/`, `rating/` | `simulation.test.ts`, `benchmark.test.ts`, `database-integration.test.ts` |
| Calendar & Competitions | `calendar/`, `competition/` | `calendar.test.ts`, `competition.test.ts`, `competition-foundation.test.ts`, `competition-lifecycle-edge-cases.test.ts`, `disciplinary-engine.test.ts` |
| AI Managers & Tactics | `manager/`, `tactics.service.ts` | `manager.test.ts`, `manager-hardening.test.ts`, `squad-tactics.test.ts`, `tactics-match-simulation.test.ts` |
| Transfers, Contracts & Scouting | `transfer/`, `scouting/` | `transfer.test.ts`, `transfer-validation.test.ts`, `age-integrity.test.ts`, `scouting.test.ts`, `scouting-transfers.test.ts`, `phase-5-4-*.test.ts` |
| Matchday, Live Session & Post-Match | `match/`, `matchday/`, `interactive-match.service.ts`, `post-match-processing.service.ts` | `match-simulation.test.ts`, `interactive-match.test.ts`, `phase-5-5-*.test.ts`, `phase-6-*.test.ts`, `stage-2-*.test.ts`, `stage-3-*.test.ts`, `stage-5-*.test.ts` |
| Player Progression, Recovery & Injury | `progression/`, `injury/`, `recovery-engine.ts` | `player-progression.test.ts`, `condition-recovery-fatigue.test.ts`, `injury-lifecycle.test.ts` |
| Manager Career (Phase 7) | `career/`, `board/jobs/manager/inbox.service.ts` | `phase-7-career-management.test.ts`, `phase-7-career-integration.test.ts`, `phase-7-browser-e2e.test.ts` |
| Club Infrastructure & Finances (Phase 8) | `club/`, `finances/staff/training/academy/infrastructure.service.ts` | `phase-8-club-infrastructure.test.ts`, `phase-8-club-integration.test.ts`, `phase-8-browser-e2e.test.ts`, `backend-closure-verification.test.ts` |
| DB Isolation & Legacy Saves | `packages/db/src/*` | `stage-1-db-isolation.test.ts`, `stage-3-1-*.test.ts`, `smoke.test.ts` |
| Data Pipeline | `apps/pipeline/*.py` | `apps/pipeline/tests/test_pipeline.py` |
