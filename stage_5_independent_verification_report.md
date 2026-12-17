# Stage 5 — Independent Verification Audit Report

**Project:** `C:\Projects\FBM_GAME`  
**Audit Date:** 2026-11-28  
**Mode:** Verification-Only (No source, test, configuration, or database modifications performed)

---

## 1. Executive Verdict

**VERIFIED COMPLETE WITH DOCUMENTED LIMITATIONS**

Stage 5 (Career Gameplay & Application Integration) is functionally implemented end-to-end across services, API routes, and all 9 frontend pages, and the Stage 5 E2E suite (`stage-5-career-gameplay-e2e.test.ts`) passes 2/2. However, the previous completion report's **252/252 TAP** claim was **not reproduced** in full:
- **Engine (8 suites):** `81/81` TAP passed (`tsc` build exit 0).
- **Web Batch 1 (7 suites):** `99/99` TAP passed.
- **Web Batch 2 (8 suites, parallel run):** `67/72` TAP passed (`5` failed across `stage-2-post-match-processing.test.ts` and `stage-3-6-3-snapshot-lock-ordering.test.ts`).
- **Serial re-run of failing Batch 2 suites:** `stage-2-post-match-processing.test.ts` passed (`0` failures), confirming its Batch 2 failure was parallel SQLite/CPU contention; `stage-3-6-3-snapshot-lock-ordering.test.ts` passed `13/14` subtests, with **subtest 10** failing deterministically because its test-configured `lockTimeoutMs: 50` expires during `CareerService.loadCareerWorld()` snapshot deserialization before `startPostMatchProcessing()` is reached.
- **Typecheck (`@fbm/web`):** `tsc --noEmit` passed (exit 0).
- **Known limitation (`stage-3-1-save-preservation-audit.test.ts`):** Still reproducible (`ERR_INVALID_STATE: statement has been finalized` on `saveStmt.iterate()` under Node `v22.14.0`).
- **Minor UI gap (`live/page.tsx`):** The primary bottom "Proceed to Dashboard" CTA is properly gated on `postMatchStatus === 'COMPLETED'`, but the secondary top-right header `Dashboard` `<Link>` remains clickable during `IDLE`/`PROCESSING`/`FAILED`.

---

## 2. Initial Repository and Database Baseline

| Metric | Previously Reported | Observed Initial Baseline | Match |
| --- | --- | --- | --- |
| Git Branch | — | `master` | — |
| Git HEAD | `c19e382af19dce297f87c606ecf506a5c9a7667e` | `c19e382af19dce297f87c606ecf506a5c9a7667e` | Yes |
| Staged Changes | — | `0` | — |
| Unstaged Modified Files | — | `30` | — |
| Untracked Entries | — | `17` `??` entries (`22` files total) | — |
| Core DB SHA-256 (`data/fbm_core.db`) | `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` | `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` | Yes |
| Core DB Size | — | `1,349,169,152` bytes | — |
| Core DB `save_games` Count | `219` | `219` | Yes |
| `PRAGMA integrity_check` | `ok` | `ok` | Yes |
| `PRAGMA foreign_key_check` | `0` violations | `[]` (`0` violations) | Yes |
| `apps/web/tsconfig.tsbuildinfo` | — | Exists, `139,633` bytes, SHA-256 `601DBC2597FE1BFEED3FFA3F15299689E8A40C641C9419570B94C35FE492F33F` | — |

Environment: Node `v22.14.0`, pnpm `12.18.0`, test env `apps/web/.env.test` (`DATABASE_URL="file:./data/fbm_test.db"`, `FBM_TEST_MODE="1"`).

---

## 3. Actual Stage 5 Architecture Inspection

- **A. Career creation & persistence (`apps/web/src/server/services/career.service.ts`):** `CareerService.createCareer` validates club existence via Prisma, instantiates a fresh `FootballWorld` via `WorldDataLoader.createFreshWorld(1337)`, attaches human control (`world.setHumanControlled`), registers `AIManager` with the chosen tactical philosophy, persists to `save_games`, and immediately verifies reloadability. `saveCareerWorld` uses an in-memory per-save mutex (`saveLocks`) plus repository CAS `expectedVersion`.
- **B. Dashboard (`apps/web/src/server/services/dashboard.service.ts`):** `DashboardService.getDashboardData` loads authoritative `FootballWorld` state, computes calendar flags via `SeasonCalendar`, squad condition/injuries/suspensions via `isPlayerSuspendedInCompetition`, finances via `world.transferMarket.finances.getFinances(clubId)`, standings via `world.getStandings`, next fixture & form from `world.fixtures`, and recent completed match activity. No fabricated/mock gameplay records are used.
- **C. Squad & player profiles (`apps/web/src/server/services/squad.service.ts`):** Loads squad players from the career's `FootballWorld`, computes registration categories, injury/suspension availability, valuation (`PlayerValuationEngine`), and provenance metadata.
- **D. Tactics & lineup (`apps/web/src/server/services/tactics.service.ts`):** `getTactics`, `updateTactics`, and `updateLineup` persist formation, tactical instructions, starting XI, substitutes, captain, and roles with optimistic locking (`expectedVersion`), exact 11-starter checks, duplicate checks, club ownership checks, injury/suspension rejection, and competition registration eligibility checks.
- **E. Matchday preparation (`apps/web/src/server/services/matchday.service.ts`):** Connects next fixture context, opponent intel (`OpponentIntelGenerator`), squad availability, and 20-point `PreMatchValidator` enforcement.
- **F. Match simulation (`apps/web/src/server/services/match-simulation.service.ts`):** `MatchSimulationService.simulateMatch` enforces `READY` preparation + `PreMatchValidator` for human fixtures, derives deterministic seed `(world.seed + (fixture.round || 1) * 73 + (fixture.matchday || 1) * 197) >>> 0`, clones starter/sub player objects before calling `MatchSimulationEngine.simulate`, preserves idempotency via `loadMatchSimulation` + `acquireSimulationLock`, and updates fixture + standings without mutating persistent player lifecycle fields.
- **H. Date advancement & recovery (`apps/web/src/server/services/career.service.ts`):** `advanceCareerDay` serializes per-save requests via `saveLocks`, calls `world.advanceDay()`, and commits atomically via `worldRepository.saveWorldSnapshot(..., version)`.

---

## 4. Live Matchday Post-Match Integration Audit (`CRITICAL`)

Inspected `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/live/page.tsx`, `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/post-match/route.ts`, `simulate/route.ts`, `simulation-status/route.ts`, and `apps/web/src/server/services/post-match-processing.service.ts`:

1. **Newly simulated match triggers `POST .../post-match`:** Verified (`handleStartSimulation` invokes `executePostMatchProcessing()` for both `INSTANT` and `WATCH` modes, calling `POST /api/careers/${saveId}/matches/${fixtureId}/post-match`).
2. **Already simulated fixture checks `GET .../post-match`:** Verified (`init()` checks `simulation-status`; if `isCompleted`, fetches `report` and `GET /api/careers/${saveId}/matches/${fixtureId}/post-match`).
3. **Incomplete post-match processing resumed safely:** Verified (if `pmRes` is non-OK or `pmJson.status !== 'COMPLETED'`, `init()` invokes `executePostMatchProcessing()`).
4. **Processing status represented correctly:** Verified (`postMatchStatus` states `'IDLE' | 'PROCESSING' | 'COMPLETED' | 'FAILED'` rendered at lines 906–938).
5. **Processing errors visible:** Verified (line 934 renders `postMatchError` when `FAILED`).
6. **Retry available when appropriate:** Verified (lines 940–947 render "Retry Post-Match Processing" button on `FAILED`).
7. **Lifecycle summary shown only when supported by authoritative results:** Verified (`postMatchSummary` populated from `json.stageResults` on `POST` or `parsed?.stageData` on `GET`; falls back to generic persisted message if `null`).
8. **Dashboard navigation disabled until `COMPLETED`:** **Partially enforced** — the bottom CTA ("Proceed to Dashboard", lines 951–967) is disabled until `postMatchStatus === 'COMPLETED'`, **but** the top-right header `Dashboard` `<Link>` (lines 332–337) remains clickable in all states.
9. **Duplicate requests do not cause duplicate mutations:** Verified in `PostMatchProcessingService.processPostMatch` (`loadPostMatchProcessing` + `acquirePostMatchLock` returning `ALREADY_COMPLETED`, `CONCURRENT_IN_PROGRESS` -> HTTP 409, `StaleFencingTokenError`, and `saveWorldSnapshotInTx` CAS `expectedVersion`).
10. **UI cannot report completion after failed/incomplete request:** Verified (`executePostMatchProcessing` throws on `!res.ok` and sets `FAILED`; `init()` only sets `COMPLETED` when `pmJson.status === 'COMPLETED'`).

Stage 3.6 ownership boundary is intact: `MatchSimulationService` owns simulation; `PostMatchProcessingService` owns persistent player lifecycle updates (condition/fatigue/sharpness, progression, injury, discipline) with CAS, lease fencing, idempotency, rollback, and cleanup.

---

## 5. API and Frontend Verification

- **API Routes:** `apps/web/src/app/api` contains 33 `route.ts` files covering clubs, careers, dashboard, squad, player profiles, tactics, lineup, advance-day, matchday (`next`, `availability`, `opponent-report`, `preparation`, `validate`, `ready`), matches (`[fixtureId]`, `simulate`, `simulation-status`, `report`, `events`, `statistics`, `post-match`), scouting (5 routes), and transfers (5 routes). Inspected match simulation and post-match routes directly; route handlers validate inputs, delegate to services, and map domain/concurrency errors to 400/403/404/409/500.
- **Frontend Pages (9 pages):**
  - `apps/web/src/app/page.tsx` (`GET /api/careers`)
  - `apps/web/src/app/career/new/page.tsx` (`POST /api/careers`, `ClubBrowser` -> `/api/clubs`)
  - `apps/web/src/app/career/[saveId]/dashboard/page.tsx` (`GET /dashboard`, `POST /advance-day`)
  - `apps/web/src/app/career/[saveId]/squad/page.tsx` (`GET /squad`, `GET /players/[playerId]`)
  - `apps/web/src/app/career/[saveId]/tactics/page.tsx` (`GET/PATCH /tactics`, `PUT /lineup`)
  - `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/page.tsx` (`next`, `availability`, `opponent-report`, `preparation`, `validate`, `ready`)
  - `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/live/page.tsx` (`simulation-status`, `simulate`, `report`, `post-match`, `preparation`, `next`)
  - `apps/web/src/app/career/[saveId]/scouting/page.tsx` (`dashboard`, `scouting`, `shortlist`, `network`, `players/[playerId]`, `assign`, `transfers/offers`)
  - `apps/web/src/app/career/[saveId]/transfers/page.tsx` (`transfers`, `offers/[offerId]/respond`, `contracts`, `finalize`)

---

## 6. Acceptance Criteria Audit Matrix

| ID | Acceptance criterion | Verification method | Evidence | Result |
| --- | --- | --- | --- | --- |
| S5-01 | Career creation works end-to-end | Inspect & test | `CareerService.createCareer`, `new/page.tsx`, `career-backend.test.ts` (#5), `stage-5-career-gameplay-e2e.test.ts` (#1) | PASS |
| S5-02 | Independent careers are isolated | Inspect & test | `career-backend.test.ts` (#7), `stage-1-db-isolation.test.ts`, `stage-5-career-gameplay-e2e.test.ts` | PASS |
| S5-03 | Career loading and persistence work | Inspect & test | `CareerService.loadCareerWorld`/`saveCareerWorld`, `career-backend.test.ts` (#6), `stage-3-1-transaction-save-compatibility.test.ts` | PASS |
| S5-04 | Dashboard displays authoritative data | Inspect & test | `DashboardService.getDashboardData`, `career-backend.test.ts` (#8), `dashboard/page.tsx` | PASS |
| S5-05 | Squad and player integration works | Inspect & test | `SquadService`, `squad-tactics.test.ts`, `squad/page.tsx` | PASS |
| S5-06 | Formation, lineup and tactics work | Inspect & test | `TacticsService`, `squad-tactics.test.ts` (#7–#17), `tactics/page.tsx` | PASS |
| S5-07 | Match preparation and validation work | Inspect & test | `MatchdayService`, `PreMatchValidator`, `phase-5-5-2-matchday.test.ts`, `matchday/[fixtureId]/page.tsx` | PASS |
| S5-08 | Real match simulation works | Inspect & test | `MatchSimulationService.simulateMatch`, `phase-5-5-3-match-simulation.test.ts`, `stage-3-6-simulation-purity.test.ts` | PASS |
| S5-09 | Events, statistics and results are consistent | Inspect & test | `phase-5-5-3-match-simulation.test.ts`, `stage-5-career-gameplay-e2e.test.ts` (#1) | PASS |
| S5-10 | Post-match processing is fully integrated | Inspect & test | `PostMatchProcessingService`, `post-match/route.ts`, `live/page.tsx` (minor header link exception noted) | PASS |
| S5-11 | Career date advancement works | Inspect & test | `CareerService.advanceCareerDay`, `career-backend.test.ts` (#9–#10), `stage-5-career-gameplay-e2e.test.ts` (#1) | PASS |
| S5-12 | Daily recovery and calendar integration work | Inspect & test | `calendar.test.ts`, `condition-recovery-fatigue.test.ts`, `injury-lifecycle.test.ts`, `advanceCareerDay` | PASS |
| S5-13 | Relevant API routes are integrated | Inspect & test | 33 `route.ts` files verified in `apps/web/src/app/api`; service calls & error codes inspected | PASS |
| S5-14 | Frontend interactions are functional | Inspect & test | All 9 `page.tsx` files verified wired to real `/api/` endpoints | PASS |
| S5-15 | Save/reload consistency is verified | Inspect & test | `squad-tactics.test.ts` (#14), `stage-5-career-gameplay-e2e.test.ts` (#1), `stage-3-1-transaction-save-compatibility.test.ts` | PASS |
| S5-16 | Failure and duplicate-request handling works | Inspect & test | `stage-5-career-gameplay-e2e.test.ts` (#2), `stage-2-post-match-processing.test.ts` (serial pass); `stage-3-6-3` subtest 10 failed (`lockTimeoutMs: 50`) | PARTIAL |
| S5-17 | Relevant regression suites pass | Run tests | Engine `81/81` PASS, Web Batch 1 `99/99` PASS, `tsc --noEmit` PASS, Web Batch 2 `67/72` parallel (`stage-3-6-3` subtest 10 fails serially) | PARTIAL |
| S5-18 | Database and Git safeguards are preserved | Compare baseline | `fbm_core.db` hash, size, 219 saves, integrity `ok`, 0 FK violations unchanged; `tsconfig.tsbuildinfo` updated by `tsc --noEmit` | PASS |

---

## 7. Exact Commands Executed and Exit Codes

1. Baseline Git & DB check: `git branch --show-current; git rev-parse HEAD; ...; Get-FileHash data\fbm_core.db; ...` — Exit `0`.
2. Core DB integrity & save count (`node --input-type=module` read-only `node:sqlite`): Exit `0`.
3. Engine build & 8 suites:
   `pnpm --filter @fbm/engine build; if ($LASTEXITCODE -eq 0) { pushd packages\engine; node --test --experimental-strip-types test/calendar.test.ts test/condition-recovery-fatigue.test.ts test/disciplinary-engine.test.ts test/injury-lifecycle.test.ts test/player-progression.test.ts test/transfer.test.ts test/scouting.test.ts test/manager-hardening.test.ts; popd }` — Exit `0`.
4. Web Batch 1 (7 suites):
   `pushd apps\web; node --env-file=.env.test --test --experimental-strip-types test/smoke.test.ts test/stage-1-db-isolation.test.ts test/career-backend.test.ts test/squad-tactics.test.ts test/phase-5-5-2-matchday.test.ts test/phase-5-5-3-match-simulation.test.ts test/scouting-transfers.test.ts; popd` — Exit `0`.
5. Web Batch 2 (8 suites, parallel):
   `pushd apps\web; node --env-file=.env.test --test --experimental-strip-types test/stage-2-post-match-processing.test.ts test/stage-3-1-transaction-save-compatibility.test.ts test/stage-3-3-post-match-pipeline-integration.test.ts test/stage-3-4-injury-pipeline-integration.test.ts test/stage-3-5-disciplinary-pipeline-integration.test.ts test/stage-3-6-simulation-purity.test.ts test/stage-3-6-3-snapshot-lock-ordering.test.ts test/stage-5-career-gameplay-e2e.test.ts; popd` — Exit `0` (PowerShell `popd` masked node's non-zero exit; TAP reported `fail 5`).
6. Web Typecheck: `pnpm --filter @fbm/web exec tsc --noEmit` — Exit `0`.
7. Serial re-run of Batch 2 failures:
   `node --env-file=.env.test --test --experimental-strip-types test/stage-2-post-match-processing.test.ts` (Exit `0`) and `test/stage-3-6-3-snapshot-lock-ordering.test.ts` (Exit `1`).
8. Known limitation recheck:
   `pushd apps\web; node --env-file=.env.test --test --experimental-strip-types test/stage-3-1-save-preservation-audit.test.ts; popd` — TAP reported `fail 2` (`ERR_INVALID_STATE: statement has been finalized`).
9. Final Git & DB safeguard check: Exit `0`.

---

## 8. Individual Test-Suite Counts and Actual TAP Totals

| Group | Suite(s) | TAP Total | Pass | Fail | Notes |
| --- | --- | --- | --- | --- | --- |
| Engine (8 suites) | `calendar`, `condition-recovery-fatigue`, `disciplinary-engine`, `injury-lifecycle`, `player-progression`, `transfer`, `scouting`, `manager-hardening` | 81 | 81 | 0 | `tsc` build exit 0 |
| Web Batch 1 (7 suites) | `smoke`, `stage-1-db-isolation`, `career-backend`, `squad-tactics`, `phase-5-5-2-matchday`, `phase-5-5-3-match-simulation`, `scouting-transfers` | 99 | 99 | 0 | All 7 suites passed |
| Web Batch 2 (8 suites, parallel) | `stage-2-post-match-processing`, `stage-3-1-transaction-save-compatibility`, `stage-3-3`, `stage-3-4`, `stage-3-5`, `stage-3-6-simulation-purity`, `stage-3-6-3-snapshot-lock-ordering`, `stage-5-career-gameplay-e2e` | 72 | 67 | 5 | `stage-5-career-gameplay-e2e` passed 2/2; `stage-2` had 1 subtest fail (#21); `stage-3-6-3` had 2 subtests fail (#10, #14) |
| Web Batch 2 (serial re-run) | `stage-2-post-match-processing.test.ts` | — | All | 0 | Exit code `0` when run without parallel contention |
| Web Batch 2 (serial re-run) | `stage-3-6-3-snapshot-lock-ordering.test.ts` | 15 (1 suite + 14 subtests) | 13 | 2 | Subtest 14 passed serially; **Subtest 10 failed** (`lockTimeoutMs: 50` expired during `loadCareerWorld()`) |
| **Combined (Parallel Batch 2)** | **23 suites** | **252** | **247** | **5** | **Did not reproduce 252/252** |

---

## 9. Known Limitation Verification

- **Suite:** `apps/web/test/stage-3-1-save-preservation-audit.test.ts`
- **Status:** **Still reproducible**
- **Evidence:** Running under Node `v22.14.0` against read-only `data/fbm_core.db` fails at line 57 (`for (const row of saveStmt.iterate())`) with `ERR_INVALID_STATE: statement has been finalized`.

---

## 10. Findings, Defects, Gaps, and Blocked Checks

1. **`stage-3-6-3-snapshot-lock-ordering.test.ts` Subtest 10 failure:** Uses `lockTimeoutMs: 50`, which expires during `CareerService.loadCareerWorld()` snapshot deserialization (>50 ms) before `startPostMatchProcessing()` is called, throwing `StaleFencingTokenError` instead of reaching the injected `OriginalProcessingFailure`.
2. **Parallel test contention in Batch 2:** Running all 8 heavy SQLite suites concurrently caused timing-sensitive lease failures in `stage-2-post-match-processing.test.ts` (#21) and `stage-3-6-3` (#14), both of which pass when executed serially.
3. **Header Dashboard link in `live/page.tsx` (lines 332–337):** Top-right header `Dashboard` `<Link>` is not disabled while `postMatchStatus !== 'COMPLETED'`, unlike the primary bottom CTA.
4. **Scope Boundaries:** Confirmed interactive mid-match tactical changes, interactive mid-match substitution pauses, and Phase 6 match experience enhancements remain outside Stage 5.

---

## 11. Final Git and Database Safeguard Comparison

| Metric | Initial Baseline | Final Check | Delta |
| --- | --- | --- | --- |
| Git Branch / HEAD | `master` / `c19e382af19dce297f87c606ecf506a5c9a7667e` | `master` / `c19e382af19dce297f87c606ecf506a5c9a7667e` | None |
| Staged Changes | `0` | `0` | None |
| Unstaged Modified Files | `30` | `31` | `+1` (`apps/web/tsconfig.tsbuildinfo` updated by `tsc --noEmit`) |
| Untracked Files | `22` | `22` | None (before writing this report) |
| Core DB SHA-256 | `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` | `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` | None |
| Core DB Size / Saves | `1,349,169,152` bytes / `219` | `1,349,169,152` bytes / `219` | None |
| Integrity / FK Check | `ok` / `0` violations | `ok` / `0` violations | None |

---

## 12. Final Recommendation

Stage 5's core gameplay loop, API routes, frontend pages, and Stage 3.6 post-match ownership boundaries are verified working, and `data/fbm_core.db` remains untouched. Before authorizing Phase 6, review whether to:
1. Increase `lockTimeoutMs` in `stage-3-6-3-snapshot-lock-ordering.test.ts` subtest 10 (and run Batch 2 suites with `--test-concurrency=1` or serially) so the full regression suite passes 252/252 reliably.
2. Disable/gate the top-right header `Dashboard` link in `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/live/page.tsx` while `postMatchStatus !== 'COMPLETED'`.
