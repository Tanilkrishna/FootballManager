# FBM_GAME — Stabilization S8: Long-Term Career Verification & Final Stabilization Report

**Generated:** 2026-12-04  
**Technical Readiness Verdict:** **PASS WITH LIMITATIONS**  
**Gameplay Readiness Verdict:** **FAIL** (Blocked at Seasons 5–7 by AI squad-planning/GK-depletion/wage-budget lock & long-term cash accumulation)  
**Recommended Next Stage:** **S9 — Gameplay Balance, AI Squad Planning & Remaining Web Defect Closure**

---

## 1. Executive Summary

S8 executed targeted S7 persistence safety audits, SQLite performance & physical storage measurements, regression & API/browser E2E suites, and progressive multi-season endurance simulations across two independent deterministic seeds (`1337` and `4242`) using incremental SQLite archival.

**Key Achievements & Verified Fixes:**
1. **S7 Carryover Persistence Safety Closed (Run A):**
   - Replaced blind `INSERT OR IGNORE` in `writeArchiveDeltaInTx` (`packages/db/src/repository.ts`) with fast batched insertion + conflict detection (`ArchiveConflictError` on primary-key content mismatch, idempotent skip on identical retries, atomic rollback on CAS failure).
   - Fixed `commitCareerEmploymentMutationTx` and `CareerService.saveCareerWorld` / `commitEmploymentMutation` so employment/club-org saves (`requireNoActiveMatch: true`) atomically persist archive deltas instead of stripping unarchived records from the snapshot.
   - Resolved Prisma 30s interactive transaction expiration during full-season archival by increasing batch chunk sizes (`CHUNK_FIX=500`, `CHUNK_LOG=4000`, `CHUNK_TX=2000`), cutting Season 2–5 SQLite archive write durations to **6.6–7.7 s** (within the 30s limit).
2. **6 Consecutive Complete Seasons Verified on Seed 1337 (Runs B & C):**
   - **Run B (Seasons 1–5):** 5/5 competitive seasons completed (`13,660/13,660` matches), **0 blocked fixtures**, **0 synthetic players**, **0 invariant violations**, SQLite reload digest `match: true`, 14-day determinism `match: true`, and indexed archive retrieval verified across earliest/middle/latest seasons (23–37 ms).
   - **Run C (Seasons 6–10 resumed from Run B SQLite checkpoint):** Season 6 (`2029/2030`) completed `2,732/2,732` fixtures cleanly.
3. **Protected Core Database & 219 Saves Unchanged:**
   - `data/fbm_core.db` SHA-256 before and after: `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` (219 saves, `integrity_check: ok`, 0 FK violations).

**Critical S8 Findings Blocking 10–30 Season Target:**
1. **AI Squad Collapse & Bloat (Seasons 5–7 across both seeds 1337 and 4242):**
   - On seed `1337` Season 7–10, Club `1132` collapsed to **4 players / 0 GKs** (unable to sign free agents due to wage-budget lock), causing **33 → 42 → 92 → 224 postponed fixtures** (`INSUFFICIENT_ELIGIBLE_SQUAD`). Simultaneously, Club `290` bloated to **194 players (0 GKs)** and Club `995` to **143 players (0 GKs)** due to missing squad-size caps in `runAiRecruitmentCycle`. Global GK count fell from **536 (Season 5) to 438 (Season 10)**.
   - On seed `4242` Run F, Seasons 1–4 completed 100%, but Season 5 hit **53 postponed fixtures** (`Club 131` at 9 players, `Clubs 2687 & 533` at 0 GKs).
   - Per S8 progressive gate rules, seed-1337 20-season and 30-season runs (Runs D & E) were **not executed** after Run C failed competitive completion in Seasons 7–10.
2. **Unbounded Cash Accumulation:** Combined club cash grew from **€1.346B** (initial) → **€20.33B** (Season 5) → **€35.93B** (Season 10).
3. **Active Snapshot Growth:** Active snapshot grew ~3.5–4.1 MiB/season (`9.42 MiB` initial → `29.45 MiB` Season 5 → `49.56 MiB` Season 10), driven by `clubOrgState` (idempotency ledgers + academy history), `players` (retired + active), `fixtures` (summaries), and `transferMarket`.

---

## 2. S7 Carryover Verification & Changed-File Inventory

| Item | Status | Evidence |
| :--- | :--- | :--- |
| **Archive conflict handling (4.A)** | **Fixed & Verified** | `ArchiveConflictError` in [repository.ts](file:///c:/Projects/FBM_GAME/packages/db/src/repository.ts); tested in `s8-persistence-safety.test.ts` (3/3 pass) |
| **Financial history dependencies (4.B)** | **Verified** | `OrgEventIdempotencyLedger` retained in active `clubOrgState`; `ScheduledInstallment` preserved; `keepRecentPerClub=60` preserved for `FinancesService` |
| **Persistence pathway consistency (4.C)** | **Fixed & Verified** | `commitCareerEmploymentMutationTx` & [career.service.ts](file:///c:/Projects/FBM_GAME/apps/web/src/server/services/career.service.ts) now atomically persist archive deltas |
| **Comparable SQLite timings (4.D)** | **Measured** | Run A: init `1,892 ms`, ordinary save `1,059 ms`, active load `260 ms`, archive query `12 ms`. Run B (5-season): ordinary save `2,476 ms`, active load `968 ms`, archive save `6.6–7.7 s` |
| **Physical DB size (4.E)** | **Measured** | Run B (5-season): active `29.45 MiB`, archive logical `174.03 MiB`, SQLite main `394.70 MiB` + WAL `104.26 MiB` + SHM `0.22 MiB` = `499.18 MiB` |
| **Incremental archival in diagnostics (4.F)** | **Implemented & Verified** | [world-runner.mjs](file:///c:/Projects/FBM_GAME/tools/diagnose/simulation/world-runner.mjs) now persists incrementally via `SqliteStorageAdapter` at every season checkpoint |

**Files Modified in S8:**
- [packages/db/src/repository.ts](file:///c:/Projects/FBM_GAME/packages/db/src/repository.ts) — `ArchiveConflictError`, conflict-checked batched `writeArchiveDeltaInTx`, archive support + 30s timeout in `commitCareerEmploymentMutationTx`.
- [apps/web/src/server/db/client.ts](file:///c:/Projects/FBM_GAME/apps/web/src/server/db/client.ts) — Re-export `ArchiveConflictError`.
- [apps/web/src/server/services/career.service.ts](file:///c:/Projects/FBM_GAME/apps/web/src/server/services/career.service.ts) — Atomic archive delta persistence in `saveCareerWorld` (`requireNoActiveMatch`) and `commitEmploymentMutation`.
- [tools/diagnose/cli.mjs](file:///c:/Projects/FBM_GAME/tools/diagnose/cli.mjs), [tools/diagnose/checks/season.mjs](file:///c:/Projects/FBM_GAME/tools/diagnose/checks/season.mjs), [tools/diagnose/simulation/world-runner.mjs](file:///c:/Projects/FBM_GAME/tools/diagnose/simulation/world-runner.mjs), [tools/diagnose/simulation/invariants.mjs](file:///c:/Projects/FBM_GAME/tools/diagnose/simulation/invariants.mjs) — Incremental SQLite archival, checkpoint resume (`--resume-db`, `--resume-career`), wealth percentiles, and physical DB tracking.
- [apps/web/test/s8-persistence-safety.test.ts](file:///c:/Projects/FBM_GAME/apps/web/test/s8-persistence-safety.test.ts) — New S8 Run A persistence safety & SQLite benchmark suite.

---

## 3. Multi-Season Endurance Results (Runs B, C, F)

### Seed 1337 Trajectory (Runs B & C)
| Season | Label | Fixtures Completed | Postponed | Active Snap | Archive Logical | Combined Club Cash | Active Players | GKs |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Initial | `2024/2025` | 0 | 0 | 9.42 MiB | 0 MiB | €1.346B | 5,067 | — |
| 1 | `2024/2025` | 2,732 / 2,732 | 0 | 15.04 MiB | 32.44 MiB | €6.123B | 4,948 | — |
| 2 | `2025/2026` | 2,732 / 2,732 | 0 | 17.88 MiB | 67.74 MiB | €9.742B | 4,992 | — |
| 3 | `2026/2027` | 2,732 / 2,732 | 0 | 21.47 MiB | 103.19 MiB | €13.290B | 5,225 | — |
| 4 | `2027/2028` | 2,732 / 2,732 | 0 | 25.30 MiB | 138.79 MiB | €16.310B | 5,522 | — |
| 5 | `2028/2029` | 2,732 / 2,732 | 0 | 29.45 MiB | 174.03 MiB | €20.334B | 5,834 | 536 |
| 6 | `2029/2030` | 2,732 / 2,732 | 0 | 33.49 MiB | 209.27 MiB | €24.46B | 6,129 | 514 |
| 7 | `2030/2031` | 2,699 / 2,732 | **33** | 37.47 MiB | 244.44 MiB | €28.42B | 6,386 | 502 |
| 8 | `2031/2032` | 2,690 / 2,732 | **42** | 41.61 MiB | 279.72 MiB | €32.30B | 6,652 | 487 |
| 9 | `2032/2033` | 2,640 / 2,732 | **92** | 45.47 MiB | 314.52 MiB | €35.45B | 6,853 | 468 |
| 10 | `2033/2034` | 2,508 / 2,732 | **224** | 49.56 MiB | 348.01 MiB | €35.93B | 7,055 | 438 |

### Alternative Seed 4242 (Run F)
- Seasons 1–4 (`2024/2025`–`2027/2028`): **4/4 complete** (`2,732/2,732` fixtures each, 0 postponed).
- Season 5 (`2028/2029`): `2,679/2,732` completed, **53 postponed** (`Club 131` at 9 players; `Clubs 2687 & 533` at 0 GKs).

---

## 4. Regression, API & Browser E2E Summary

| Suite / Check | Result | Notes |
| :--- | :--- | :--- |
| `engine-tests` | **199/199 PASS** | 3 omitted files passed **19/19** in `engine-supplemental-tests` |
| `python-tests` | **4/4 PASS** | 1 unsafe test (`test_datapack_import_export`) safety-blocked |
| `s8-persistence-safety.test.ts` | **3/3 PASS** | Archive conflicts, employment save pathway, SQLite benchmarks |
| `persistence-optimization-s7-sqlite.test.ts` | **2/2 PASS** | Includes legacy 219-save isolated migration check |
| `phase-6-closure-verification` + `interactive-matchday` | **9/9 PASS** | Sequential execution (`--test-concurrency=1`) |
| `phase-7-browser-e2e.test.ts` (Puppeteer) | **PASS** (22.4s) | Board, Inbox, Resign, Unemployed, Apply/Switch, Retire |
| `phase-8-browser-e2e.test.ts` (Puppeteer) | **PASS** (13.6s) | Desktop & Mobile: Finances, Staff, Training, Academy, Infra |
| `gameplay-gaps-closure.test.ts` | **6/6 PASS** | Sequential execution (failed under parallel 30s SQLite contention) |
| `stage-5-career-gameplay-e2e.test.ts` | **FAIL** | Fails at `TacticsService.updateTactics` (lineup undefined after `getTactics`) |
| `phase-5-5-2-matchday.test.ts` | **FAIL (1 subtest)** | Subtest 3.1 `MatchPreparation` expectedVersion 1 conflict |
| `diagnose:api` | **FAIL (24 defects)** | 66/72 handlers executed; `PUT /tactics` HTTP 500 (same `TacticsService` bug) |
| `diagnose:quick` (`typecheck`, `lint`) | **FAIL** | `@fbm/web tsc --noEmit` exit 1; ESLint not configured in `@fbm/web` |

---

## 5. Recommendations for S9 (Next Stage)

1. **AI Squad Planning & GK Replenishment:** Enforce max squad cap (~32–35) in `runAiRecruitmentCycle`, call `autoRegisterSquad` after free-agent signings, allow emergency minimum-wage/academy GK promotion when a club has `<1` GK or `<14` players, and increase GK share in youth intake.
2. **Long-Term Economic Rebalancing:** Address the €1.35B → €35.93B cash accumulation across 10 seasons (review matchday/commercial revenue vs payroll/operating costs).
3. **Web Defect Closure:** Fix `TacticsService.updateTactics` (reload `world` & `version` after `getTactics()`), resolve `@fbm/web` `tsc --noEmit` errors, and fix `phase-5-5-2-matchday.test.ts` subtest 3.1.
