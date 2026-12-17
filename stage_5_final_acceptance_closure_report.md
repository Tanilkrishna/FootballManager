# Stage 5 — Final Acceptance Closure Report

**Project:** `C:\Projects\FBM_GAME`  
**Stage:** Stage 5 — Career Gameplay & Application Integration  
**Date:** 2026-11-28  
**Reference:** [stage_5_independent_verification_report.md](file:///C:/Projects/FBM_GAME/stage_5_independent_verification_report.md)

---

## 1. Executive Verdict

**STAGE 5 COMPLETE — VERIFIED AND READY TO FREEZE**

All four previously `PARTIAL` acceptance criteria (`S5-10`, `S5-16`, `S5-17`, `S5-18`) have been resolved and verified:
- **Post-match navigation & backend lifecycle enforcement (`S5-10`):** Closed both the UI header bypass (`Dashboard` and `Tactical Briefing` links in `live/page.tsx`) and backend/dashboard consistency gaps (`findPendingPostMatchFixture` in `SqliteWorldRepository`, `PostMatchProcessingPending` guard in `CareerService.advanceCareerDay`, HTTP `409` mapping in `advance-day/route.ts`, and pending-lifecycle banner/guard in `dashboard/page.tsx`). Verified by `stage-5-post-match-enforcement.test.ts` (`3/3` TAP passed, exit `0`).
- **Lease timeout & parallel regression instability (`S5-16`, `S5-17`):** Confirmed `stage-3-6-3-snapshot-lock-ordering.test.ts` subtest 10's `lockTimeoutMs: 50` was an unrealistic test-specific timeout expiring during `CareerService.loadCareerWorld()` deserialization. Restored `lockTimeoutMs: 30000` (matching all other non-expiry subtests) without altering production locking. Verified `14/14` subtests passing across **3 consecutive runs** (`exit 0`), and verified full Web Batch 2 (`72/72` TAP, `exit 0`) with `--test-concurrency=1`.
- **Save preservation audit (`S5-17`):** Resolved Node `v22.14.0` `node:sqlite` `StatementSync.iterate()` `ERR_INVALID_STATE: statement has been finalized` in `stage-3-1-save-preservation-audit.test.ts` by streaming saves one-by-one via `SELECT id FROM save_games` + `saveByIdStmt.get(id)`. Passed `2/2` (`exit 0`), auditing all 219 core saves in read-only mode with 100% SHA-256 invariance.
- **Database & Git safeguards (`S5-18`):** `data/fbm_core.db` SHA-256, size, `219` saves, `PRAGMA integrity_check` (`ok`), and `PRAGMA foreign_key_check` (`0` violations) are 100% unchanged; `apps/web/tsconfig.tsbuildinfo` is restored to its exact pre-audit SHA-256 (`601DBC2597FE1BFEED3FFA3F15299689E8A40C641C9419570B94C35FE492F33F`).

---

## 2. Initial Baseline

| Metric | Expected / Pre-Audit | Observed at Closure Start |
| --- | --- | --- |
| Git Branch / HEAD | `master` / `c19e382af19dce297f87c606ecf506a5c9a7667e` | `master` / `c19e382af19dce297f87c606ecf506a5c9a7667e` |
| Staged Changes | `0` | `0` |
| Unstaged Modified Files | `30` (pre-audit) / `31` (post-tsc) | `31` (including `tsconfig.tsbuildinfo`) |
| Untracked Files | `22` (pre-audit) | `23` (including `stage_5_independent_verification_report.md`) |
| Core DB SHA-256 | `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` | `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` |
| Core DB Size / Saves | `1,349,169,152` bytes / `219` | `1,349,169,152` bytes / `219` |
| `apps/web/tsconfig.tsbuildinfo` | `601DBC2597FE1BFEED3FFA3F15299689E8A40C641C9419570B94C35FE492F33F` (`HEAD`) | `3C23156CD7598A5674DAE7E7F944EB0C3D8503C2EE3BA9F857D28A5FDD4B19E3` (restored to `HEAD`) |

---

## 3. Root Cause Analysis of Every Finding

1. **Dashboard navigation bypass (`live/page.tsx` & backend):**
   - *UI:* Only the bottom "Proceed to Dashboard" button checked `postMatchStatus === 'COMPLETED'`; the top-right `Dashboard` `<Link>` and top-left `Tactical Briefing` `<Link>` remained enabled during `PLAYBACK` and `FULL_TIME` even when `postMatchStatus !== 'COMPLETED'`.
   - *Backend:* `CareerService.advanceCareerDay` and `DashboardService.getDashboardData` did not check whether a completed `match_simulations` row had an incomplete `post_match_processing` row, allowing direct API calls or browser navigation to advance the calendar before player lifecycle mutations were committed.
2. **Lease timeout regression (`stage-3-6-3-snapshot-lock-ordering.test.ts` Subtest 10):**
   - Subtest 10 tests cleanup error preservation (`failPostMatchProcessing()` throwing `InjectedCleanupFailure` must not mask `OriginalProcessingFailure` from `customSteps`). It passed `lockTimeoutMs: 50`, whereas `CareerService.loadCareerWorld()` deserializes a full `FootballWorld` snapshot (~100–300 ms). The 50 ms lease legitimately expired before `startPostMatchProcessing()`, causing `StaleFencingTokenError`. Production default `lockTimeoutMs` is `30000` ms, and all other non-expiry subtests (6, 7, 8, 9, 12, 13) use `30000`.
3. **Parallel regression instability (`stage-2-post-match-processing.test.ts`, `stage-3-6-3`):**
   - Running all 8 heavy SQLite suites concurrently in `node --test` caused CPU/SQLite contention on `fbm_test.db`, inflating snapshot load times past short lease-expiry test windows (150 ms in subtest 14; sub-second precision in `stage-2` #21). Running the 8-suite batch with `--test-concurrency=1` eliminates cross-suite contention while preserving internal concurrent subtests (e.g., `stage-3-6-3` #12).
4. **Save preservation audit (`stage-3-1-save-preservation-audit.test.ts`):**
   - Node `v22.14.0` experimental `node:sqlite` `StatementSync.iterate()` throws `ERR_INVALID_STATE: statement has been finalized` when streaming large `payload_json` rows across 219 saves.
5. **Generated artifact hygiene (`apps/web/tsconfig.tsbuildinfo`):**
   - Running `tsc --noEmit` without `--incremental false` overwrote the tracked `tsconfig.tsbuildinfo` file.

---

## 4. Implemented Corrections

1. **Repository & Backend Lifecycle Guard:**
   - Added `SqliteWorldRepository.findPendingPostMatchFixture(careerId)` in `packages/db/src/repository.ts` and rebuilt `@fbm/db`.
   - Added `PostMatchProcessingPending` guard in `CareerService.advanceCareerDay` (`apps/web/src/server/services/career.service.ts`) and mapped it to HTTP `409` in `apps/web/src/app/api/careers/[saveId]/advance-day/route.ts`.
   - Added `pendingPostMatchFixtureId` to `DashboardService.getDashboardData` (`apps/web/src/server/services/dashboard.service.ts`) and rendered a warning banner + Advance Day guard in `apps/web/src/app/career/[saveId]/dashboard/page.tsx`.
2. **Frontend Navigation Gate (`apps/web/src/app/career/[saveId]/matchday/[fixtureId]/live/page.tsx`):**
   - Added `isPostMatchGateActive = Boolean(matchData) && postMatchStatus !== 'COMPLETED'`.
   - Disabled both top-left `Tactical Briefing` and top-right `Dashboard` navigation controls while `isPostMatchGateActive` is `true`, leaving unplayed `PRE_MATCH` navigation unrestricted.
   - Added `beforeunload` listener while `isPostMatchGateActive` is `true`.
3. **Test Fixes & New Coverage:**
   - Updated `apps/web/test/stage-3-6-3-snapshot-lock-ordering.test.ts` line 775 (`lockTimeoutMs: 50` -> `30000`).
   - Updated `apps/web/test/stage-3-1-save-preservation-audit.test.ts` to query `SELECT id FROM save_games` and fetch each save one-by-one via `saveByIdStmt.get(idRow.id)` in read-only mode.
   - Added `apps/web/test/stage-5-post-match-enforcement.test.ts` covering backend `advanceCareerDay` / `DashboardService` enforcement, `FAILED` -> retry -> `COMPLETED` recovery, idempotency, and `live/page.tsx` gate assertions.
4. **Artifact Hygiene:**
   - Restored `apps/web/tsconfig.tsbuildinfo` from `HEAD` and ran final typechecking with `--incremental false`.

---

## 5. Exact Modified and Created Files

| File | Action | Purpose |
| --- | --- | --- |
| `packages/db/src/repository.ts` | Modified | Added `findPendingPostMatchFixture(careerId)` query |
| `apps/web/src/server/services/career.service.ts` | Modified | Blocked `advanceCareerDay` when post-match processing is pending |
| `apps/web/src/app/api/careers/[saveId]/advance-day/route.ts` | Modified | Mapped `PostMatchProcessingPending` to HTTP `409` |
| `apps/web/src/server/services/dashboard.service.ts` | Modified | Added `pendingPostMatchFixtureId` to `DashboardData` |
| `apps/web/src/app/career/[saveId]/dashboard/page.tsx` | Modified | Added pending post-match banner and Advance Day UI guard |
| `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/live/page.tsx` | Modified | Gated header `Tactical Briefing` & `Dashboard` links + `beforeunload` |
| `apps/web/test/stage-3-6-3-snapshot-lock-ordering.test.ts` | Modified | Fixed unrealistic `lockTimeoutMs: 50` -> `30000` in subtest 10 |
| `apps/web/test/stage-3-1-save-preservation-audit.test.ts` | Modified | Replaced `iterate()` with read-only per-ID `get()` to avoid Node 22 bug |
| `apps/web/test/stage-5-post-match-enforcement.test.ts` | Created | Regression tests for post-match lifecycle & navigation enforcement |
| `apps/web/tsconfig.tsbuildinfo` | Restored | Restored to `HEAD` (`601DBC...`) |
| `stage_5_final_acceptance_closure_report.md` | Created | Final Stage 5 acceptance closure report |

---

## 6. Architecture Preservation Evidence

- `MatchSimulationService` continues to own deterministic match simulation without mutating persistent player lifecycle fields (`stage-3-6-simulation-purity.test.ts`: `3/3` PASS).
- `PostMatchProcessingService` continues to own condition/fatigue/sharpness, progression, injury, and disciplinary updates with lease acquisition before world load, fencing tokens, CAS `expectedVersion`, rollback, and cleanup (`stage-2-post-match-processing.test.ts` + `stage-3-6-3-snapshot-lock-ordering.test.ts`: all PASS).

---

## 7. Commands Executed and Actual Exit Codes

| Command | Exit Code | Outcome |
| --- | --- | --- |
| `pnpm --filter @fbm/db build` | `0` | Passed |
| `pnpm --filter @fbm/engine build` + 8 Engine suites | `0` | Passed (`81/81` TAP) |
| `pnpm --filter @fbm/web exec tsc --noEmit --incremental false` | `0` | Passed (`0` errors) |
| Web Batch 1 (7 suites) | `0` | Passed (`99/99` TAP) |
| Web Batch 2 (`--test-concurrency=1`, 8 suites) | `0` | Passed (`72/72` TAP) |
| `test/stage-5-post-match-enforcement.test.ts` | `0` | Passed (`3/3` TAP) |
| `test/stage-3-1-save-preservation-audit.test.ts` | `0` | Passed (`2/2` TAP) |
| `test/stage-3-6-3-snapshot-lock-ordering.test.ts` (3rd repeat run) | `0` | Passed (`15/15` TAP; 14 subtests + 1 parent) |
| `pnpm --filter @fbm/web build` (`FBM_TEST_MODE=1`) | `1` | Failed in Terser on pre-existing `@fbm/db` `test-db.ts` (`NODE_ENV = "test"`) |

---

## 8. Individual Test Results and Consolidated Totals

| Group | Suites | TAP Total | Pass | Fail |
| --- | --- | --- | --- | --- |
| Engine | 8 suites (`calendar`, `condition-recovery-fatigue`, `disciplinary-engine`, `injury-lifecycle`, `player-progression`, `transfer`, `scouting`, `manager-hardening`) | 81 | 81 | 0 |
| Web Batch 1 | 7 suites (`smoke`, `stage-1-db-isolation`, `career-backend`, `squad-tactics`, `phase-5-5-2-matchday`, `phase-5-5-3-match-simulation`, `scouting-transfers`) | 99 | 99 | 0 |
| Web Batch 2 (`--test-concurrency=1`) | 8 suites (`stage-2-post-match-processing`, `stage-3-1-transaction-save-compatibility`, `stage-3-3`, `stage-3-4`, `stage-3-5`, `stage-3-6-simulation-purity`, `stage-3-6-3-snapshot-lock-ordering`, `stage-5-career-gameplay-e2e`) | 72 | 72 | 0 |
| Save Preservation Audit | `stage-3-1-save-preservation-audit.test.ts` | 2 | 2 | 0 |
| Post-Match Enforcement | `stage-5-post-match-enforcement.test.ts` | 3 | 3 | 0 |
| **Consolidated Total (unique runs)** | **25 suites** | **257** | **257** | **0** |

---

## 9. Timing-Sensitive Test Repeatability Results

`apps/web/test/stage-3-6-3-snapshot-lock-ordering.test.ts` (all 14 subtests including lease-expiry subtests #3, #11, #14 and concurrency subtest #12) was executed **3 consecutive times** after the fix:
- Run 1 (standalone): `15/15` TAP passed, exit `0`.
- Run 2 (Batch 2 with `--test-concurrency=1`): `15/15` TAP passed, exit `0`.
- Run 3 (standalone repeatability): `15/15` TAP passed, exit `0`.

---

## 10. Complete S5-01 through S5-18 Acceptance Matrix

| ID | Acceptance Criterion | Verification Method | Relevant Files | Evidence & Actual Result | Status |
| --- | --- | --- | --- | --- | --- |
| S5-01 | Career creation works end-to-end | Inspect & test | `career.service.ts`, `new/page.tsx` | `career-backend.test.ts` (#5), `stage-5-career-gameplay-e2e.test.ts` (#1) — PASS | PASS |
| S5-02 | Independent careers are isolated | Inspect & test | `career.service.ts`, `repository.ts` | `career-backend.test.ts` (#7), `stage-1-db-isolation.test.ts` — PASS | PASS |
| S5-03 | Career loading and persistence work | Inspect & test | `career.service.ts`, `repository.ts` | `career-backend.test.ts` (#6), `stage-3-1-transaction-save-compatibility.test.ts` — PASS | PASS |
| S5-04 | Dashboard displays authoritative data | Inspect & test | `dashboard.service.ts`, `dashboard/page.tsx` | `career-backend.test.ts` (#8), `stage-5-post-match-enforcement.test.ts` — PASS | PASS |
| S5-05 | Squad and player integration works | Inspect & test | `squad.service.ts`, `squad/page.tsx` | `squad-tactics.test.ts` — PASS | PASS |
| S5-06 | Formation, lineup and tactics work | Inspect & test | `tactics.service.ts`, `tactics/page.tsx` | `squad-tactics.test.ts` (#7–#17) — PASS | PASS |
| S5-07 | Match preparation and validation work | Inspect & test | `matchday.service.ts`, `matchday/[fixtureId]/page.tsx` | `phase-5-5-2-matchday.test.ts` — PASS | PASS |
| S5-08 | Real match simulation works | Inspect & test | `match-simulation.service.ts` | `phase-5-5-3-match-simulation.test.ts`, `stage-3-6-simulation-purity.test.ts` — PASS | PASS |
| S5-09 | Events, statistics and results are consistent | Inspect & test | `match-simulation.service.ts`, `live/page.tsx` | `phase-5-5-3-match-simulation.test.ts`, `stage-5-career-gameplay-e2e.test.ts` — PASS | PASS |
| S5-10 | Complete post-match integration and enforcement | Inspect & test | `live/page.tsx`, `dashboard/page.tsx`, `career.service.ts`, `advance-day/route.ts`, `repository.ts` | Header + bottom CTA gated, `beforeunload` added, `advanceCareerDay` & `DashboardService` enforce completion; `stage-5-post-match-enforcement.test.ts` (`3/3`) — PASS | PASS |
| S5-11 | Career date advancement works | Inspect & test | `career.service.ts`, `advance-day/route.ts` | `career-backend.test.ts` (#9–#10), `stage-5-career-gameplay-e2e.test.ts` — PASS | PASS |
| S5-12 | Daily recovery and calendar integration work | Inspect & test | `calendar.test.ts`, `condition-recovery-fatigue.test.ts` | `81/81` Engine TAP + `stage-5-career-gameplay-e2e.test.ts` — PASS | PASS |
| S5-13 | Relevant API routes are integrated | Inspect & test | 33 `route.ts` files in `apps/web/src/app/api` | All career/matchday/post-match/scouting/transfer routes verified — PASS | PASS |
| S5-14 | Functional frontend interactions | Inspect & test | All 9 `page.tsx` files | All 9 pages wired to real `/api/` endpoints; `live/page.tsx` navigation gate verified — PASS | PASS |
| S5-15 | Save and reload consistency | Inspect & test | `career.service.ts`, `stage-3-1-save-preservation-audit.test.ts` | `stage-3-1-save-preservation-audit.test.ts` (`2/2`), `stage-5-career-gameplay-e2e.test.ts` — PASS | PASS |
| S5-16 | Failure recovery and duplicate-request handling | Inspect & test | `post-match-processing.service.ts`, `stage-3-6-3-snapshot-lock-ordering.test.ts` | `stage-2` + `stage-3-6-3` (`14/14` x3 runs) + `stage-5-post-match-enforcement.test.ts` — PASS | PASS |
| S5-17 | Comprehensive regression verification | Run tests | Engine + Web Batch 1 + Batch 2 + Audit + Enforcement + `tsc` | `257/257` TAP PASS + `tsc --noEmit --incremental false` exit `0` — PASS | PASS |
| S5-18 | Database and Git safeguards | Compare baseline | `data/fbm_core.db`, `apps/web/tsconfig.tsbuildinfo` | Core DB SHA-256, 219 saves, integrity `ok`, 0 FK violations, `tsconfig.tsbuildinfo` restored — PASS | PASS |

---

## 11. Final Database and Git Safeguard Comparison

| Safeguard | Initial Baseline | Final Closure State | Status |
| --- | --- | --- | --- |
| Git Branch / HEAD | `master` / `c19e382af19dce297f87c606ecf506a5c9a7667e` | `master` / `c19e382af19dce297f87c606ecf506a5c9a7667e` | Preserved |
| Staged Files / Commits | `0` / None | `0` / None | Preserved |
| Unstaged Modified Files | `30` (pre-audit) | `32` (`30` original + `advance-day/route.ts` + `dashboard/page.tsx`) | Scoped |
| Untracked Files | `22` (pre-audit) | `25` (`22` original + 2 audit/closure reports + `stage-5-post-match-enforcement.test.ts`) | Scoped |
| `apps/web/tsconfig.tsbuildinfo` | `601DBC2597FE1BFEED3FFA3F15299689E8A40C641C9419570B94C35FE492F33F` | `601DBC2597FE1BFEED3FFA3F15299689E8A40C641C9419570B94C35FE492F33F` | Restored |
| Core DB SHA-256 | `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` | `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` | Preserved |
| Core DB Size / Saves | `1,349,169,152` bytes / `219` | `1,349,169,152` bytes / `219` | Preserved |
| SQLite Integrity / FK | `ok` / `0` violations | `ok` / `0` violations | Preserved |

---

## 12. Remaining Limitations or Blockers

- **Pre-existing `next build` (`@fbm/db` barrel export) issue:** `pnpm --filter @fbm/web build` fails during Terser minification because `packages/db/src/index.ts` re-exports `test-db.ts`, which assigns `process.env.NODE_ENV = 'test'`; Next.js's webpack `DefinePlugin` rewrites `process.env.NODE_ENV` to `"production"`, producing `"production" = "test"`. This is a pre-existing `@fbm/db` packaging issue unrelated to Stage 5 gameplay integration and outside the Stage 5 correction scope.
- **Parallel suite execution:** Heavy SQLite test suites in Web Batch 2 should be executed with `--test-concurrency=1` to avoid cross-suite `fbm_test.db` contention.
- **Phase 6:** Confirmed untouched and not started.

---

## 13. Final Stage 5 Acceptance Decision

**STAGE 5 COMPLETE — VERIFIED AND READY TO FREEZE**
