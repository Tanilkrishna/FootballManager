# FBM_GAME — Backend Audit & Upgrade Report (Stages / Phases 1–8)

**Project:** `C:\Projects\FBM_GAME`  
**Date:** 2026-11-30  
**Verdict:** **BACKEND AND LIVE GAMEPLAY VERIFIED — READY FOR FINAL USER ACCEPTANCE**  
**Scope:** Full-stack backend audit, atomic concurrency closure, hydration equivalence, SQLite runtime configuration, input validation, and final consolidated regression across `@fbm/db`, `@fbm/engine`, and `@fbm/web`.

---

## 1. Executive Summary

All 8 stages/phases of the backend (`@fbm/db`, `@fbm/engine`, and all 20 services + API routes in `@fbm/web`) were audited, upgraded, and verified on the final production source state:
- **Builds & Type-Check (`task-1208`):** `@fbm/db` (`tsc`), `@fbm/engine` (`tsc`), `@fbm/web` (`tsc --noEmit`), and Next.js production build (`next build`) all passed with **exit code `0`**.
- **Final Consolidated Regression:**
  - `@fbm/engine` (`task-1208`): **160 / 160 PASS** across 18 suites (`0` failed, `0` skipped, `exitCode 0`, `45.7s`).
  - `@fbm/web` (`task-1212`): **262 / 262 PASS** across 42 suites (`0` failed, `0` skipped, `exitCode 0`, `798.0s`).
  - **Combined Final Workspace Regression:** **422 / 422 PASS** (exceeding the 417/417 pre-demo baseline with new atomic concurrency, fresh-world, and gameplay closure tests).

---

## 2. Stage-by-Stage Audit & Upgrades Implemented

### Stages 1–2 (`@fbm/db` & `@fbm/engine` Foundation, Calendar, Competition)
- **Automatic SQLite Runtime Configuration (`packages/db/src/repository.ts`):** Added `SqliteWorldRepository.ensureRuntimePragmas()` (invoked via `ensureSaveGameTable()`) configuring `PRAGMA busy_timeout = 5000`, `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, and `PRAGMA synchronous = NORMAL` on all writable runtime databases, while explicitly skipping `WAL` / write-pragmas on the protected `data/fbm_core.db`.
- **Cross-League Playable Season Initialization (`apps/web/src/server/engine/world-loader.ts`):**
  - Normalized domestic `ES1` (La Liga) from `GROUP_KNOCKOUT` to `LEAGUE` format in `WorldDataLoader.loadPristineWorldData()` so both `createFreshWorld()` and `advanceSeason()` generate full domestic schedules.
  - Updated `WorldDataLoader.createFreshWorld()` to replace any league containing historical `COMPLETED` or `isVerified` fixtures (including `ES1` and `IT1` which previously retained partial historical schedules) with a clean, balanced `2024/2025` `RoundRobinGenerator.generateDoubleRoundRobin` schedule (`isVerified: false`, `isHistorical: false`, `scheduleProvenance: 'PROCEDURALLY_GENERATED_SCHEDULE'`).
- **Round-Robin Score Consistency & Non-Scheduled Guard (`packages/engine/src/competition/round-robin-generator.ts`, `packages/engine/src/world/football-world.ts`):**
  - Initialized generated `SCHEDULED` fixtures with `homeScore: null, awayScore: null`.
  - Hardened `FootballWorld.advanceDay()` to skip any fixture where `fixture.status !== 'SCHEDULED'` (preventing `ABANDONED`, `POSTPONED`, or `CANCELLED` fixtures from being simulated on calendar advancement).

### Stage 5 / Phase 5 (`@fbm/web` Career, Matchday, Post-Match)
- **Eliminated P0 `listCareers()` NAPI Crash (`apps/web/src/server/services/career.service.ts`):** Replaced full `payload_json` selection/parsing across 219 saves (~1.35 GB) with SQLite `json_extract` + `prisma.club` lookup.
- **Optimized World Hydration (`apps/web/src/server/services/career.service.ts`):** `loadCareerWorld()` passes empty initial arrays to `new FootballWorld([], [], [], [], ...)` prior to `world.loadWorld(...)`, avoiding duplicate initialization passes while restoring 100% of world state.

### Phases 6–8 (`@fbm/web` Atomic Lifecycle Guards & Input Validation)
- **Atomic Phase 8 Lifecycle Guards (`apps/web/src/server/services/career.service.ts`, `finances.service.ts`, `staff.service.ts`, `training.service.ts`, `academy.service.ts`, `infrastructure.service.ts`):**
  - Extended `CareerService.saveCareerWorld()` with `options?: { requireNoActiveMatch?: boolean }` routing through `worldRepository.commitCareerEmploymentMutationTx(...)`.
  - Updated all 8 mutating calls across `FinancesService`, `StaffService`, `TrainingService`, `AcademyService`, and `InfrastructureService` so `match_sessions`, `match_simulations`, `post_match_processing`, and `expectedVersion` CAS checks execute **atomically inside the same SQLite transaction** as `saveWorldSnapshotInTx`, closing the TOCTOU gap.
- **Strict Input Validation:** Verified finite-number, range, enum, malformed JSON (`400`), and missing-resource (`404`) handling across both service unit tests and live HTTP routes.

---

## 3. Focused Closure Verification Results

| Verification Area | Suite / Evidence | Result |
| :--- | :--- | :---: |
| **Atomic Phase 8 Lifecycle Guards** | `test/backend-closure-verification.test.ts` #1 — cross-connection `match_sessions` / `match_simulations` / `post_match_processing` TOCTOU injection & stale `expectedVersion` CAS | **PASS** |
| **Optimized Hydration Equivalence** | `test/backend-closure-verification.test.ts` #2 — `new FootballWorld([], [], [], [])` + `loadWorld()` deep equality on players, clubs, fixtures, standings, calendar, `transferMarket`, `careerState`, `clubOrgState` | **PASS** |
| **SQLite Connection Configuration** | `test/backend-closure-verification.test.ts` #3 & `test/demo-closure-verification.test.ts` #1 — independent connections confirm `journal_mode=wal`, `busy_timeout=5000`, `foreign_keys=1`, concurrent reads | **PASS** |
| **Input Validation (Service + Live HTTP)** | `test/backend-closure-verification.test.ts` #4 & live HTTP `POST`/`PATCH` checks (`{bad json`, negative price, invalid enum, missing fields, bad ID) -> `400`/`404` with `0` state mutation | **PASS** |
| **5-League Fresh-World & Season Transition** | `test/demo-closure-verification.test.ts` #2–#3 & `test/gameplay-gaps-closure.test.ts` #6 — `GB1`, `ES1`, `IT1`, `L1`, `FR1` clean `2024/2025` & `2025/2026` schedules | **PASS** |

---

## 4. Database & Git Safeguards

- **Protected Core Database:** `data/fbm_core.db` — SHA-256 `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`, size `1,349,169,152` bytes, `219` saves preserved, `PRAGMA integrity_check = ok`, `0` foreign-key violations.
- **Git HEAD:** `c19e382af19dce297f87c606ecf506a5c9a7667e` (no files staged or committed).
- **Playable Demo Career:** `career_1795941793942_v54hn6` (`Mikel Demo - Arsenal FC`, `data/fbm_demo.db`, `http://127.0.0.1:3000/career/career_1795941793942_v54hn6/dashboard`).
