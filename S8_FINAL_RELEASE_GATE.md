# S8 Final Release Gate — FBM_GAME

**Gate:** `S8.3-FINAL` — Targeted Release Safety Verification & Core Engine Freeze  
**Date:** 2026-12-06  
**Core Database:** `data/fbm_core.db` (`SHA256: 23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`, `219` saves, unchanged)

---

## 1. Gate Verdict & Mandatory Closure Criteria

| Mandatory Criterion | Status | Evidence |
| :--- | :---: | :--- |
| No committed-state / archive inconsistency | **PASS** | `save_generations` (`STAGED` -> `COMMITTED`) visibility + `s8-final-release-gate.test.ts` (`3/3` PASS) |
| No duplicate or suppressed financial effects | **PASS** | `career_financial_idempotency` + `S8.3-3` & `S8-FINAL-2` (`STAGED` keys never suppress payments) |
| Correct 30-season accounting | **PASS** | Reconciled 29->30 rollover discrepancy and completed Season 30 (`81,960 = 30 × 2,732` completed matches, `0` postponed/blocked) |
| Existing historical records preserved | **PASS** | `career_player_archives` lossless archival (`S8.3-1`, `S8.3-2`, `S8-FINAL-1`) |
| Final-version compatibility established | **PASS** | Canonical state save/reload exact match on Seed `1337` (S10) & Seed `4242` (S10); Season 30 completed on final code (`Seed 7777`) |
| Targeted regression suites pass | **PASS** | Engine `199/199`, Supplemental `19/19`, Diagnose `28/28`, Web `tsc` + `next build` + `8/8` key suites |
| Production database unchanged & 219 saves preserved | **PASS** | `data/fbm_core.db` SHA-256 verified identical, `219` saves intact |

**Verdict: PASS — S8 Core Simulation Frozen as Stable Baseline for S9 Gameplay Development.**

---

## 2. Staged Archive Atomicity Fix (`S8.3-FINAL` Section 2)

- **Concern:** In S8.3, `SqliteWorldRepository.saveWorldWithArchive()` staged per-category archive batches in separate transactions prior to the final `save_games` CAS update, which could allow uncommitted or CAS-rejected archive rows to become visible to readers or `getFinancialIdempotencyKeys()`.
- **Fix (`packages/db/src/repository.ts`):**
  - Added `save_generations (career_id, generation_id, expected_version, status, created_at, committed_at)` and `generation_id TEXT` column on all 5 archive tables (`career_fixture_archives`, `career_manager_log_archives`, `career_transaction_archives`, `career_player_archives`, `career_financial_idempotency`).
  - `saveWorldWithArchive()` stages archive deltas under a unique `generationId` (`status = 'STAGED'`), then atomically commits `save_games` CAS (`WHERE id = ? AND version = ?`) and `UPDATE save_generations SET status = 'COMMITTED'` in one dedicated short transaction, cleaning up `generationId` on any error.
  - All archive readers (`getArchivedFixtureEvents`, `queryArchivedFixtures`, `getArchivedManagerLogs`, `queryArchivedTransactions`, `getArchivedPlayer`, `getArchivedPlayers`, `getFinancialIdempotencyKeys`, `hasFinancialIdempotencyKey`, `getCareerStorageStats`) enforce `VISIBLE_GEN_SQL` (`generation_id IS NULL OR generation_id IN (SELECT generation_id FROM save_generations WHERE career_id = ? AND status = 'COMMITTED')`).
- **Tests (`packages/engine/test/s8-final-release-gate.test.ts`):**
  - `S8-FINAL-1`: Concurrent writers racing on `expectedVersion = 1` with disjoint archives -> exactly 1 commits (`v2`), loser throws `ConcurrencyConflictError`, loser's `fixtureEvents`/`players`/`financialIdempotency` are invisible.
  - `S8-FINAL-2`: Simulated process crash after staging (`status = 'STAGED'`) -> all readers return `null`/`false` (zero payment suppression), retry at `v1` overwrites stale `STAGED` rows and commits `v2`.
  - `S8-FINAL-3`: `ArchiveConflictError` on `COMMITTED` row leaves `save_games` at `v1` and cleans up all `STAGED` rows.

---

## 3. 30-Season Fixture Accounting Reconciliation (`S8.3-FINAL` Section 4)

- **Root Cause of `79,228` vs `81,960`:** Querying `data/fbm_test_diag_sim_1796457633361.db` confirmed `completedTransitions: 29` (`2024/2025`–`2052/2053`, `2,732` completed each = `79,228` unique fixtures) and `calDate: 2053-07-01` (`2053/2054` had `2,732` `SCHEDULED`, `0` `COMPLETED`).
- **Resolution:** Resumed `fbm_test_diag_sim_1796457633361.db` for 1 season (`diag-2026-12-06T04-07-25-086Z`) on the final committed-generation persistence code:
  - **Completed Seasons:** `30` (`2024/2025`–`2053/2054`)
  - **Completed Matches:** **`81,960`** (`30 × 2,732`)
  - **Postponed / Blocked / Fallback / Synthetic:** `0 / 0 / 0 / 0`
  - **Active Snapshot:** `65.07 MiB` (`68,230,422` bytes), `saveMs: 7,617 ms`, `loadMs: 7,674 ms`, persistence verified.

---

## 4. Itemized Financial Ledger Reconciliation (`S8.3-FINAL` Section 3)

Queried from all committed `career_transaction_archives` + active `transferMarket.transactions` on both Season 10 checkpoints:

| Transaction Type | Seed `1337` S10 Count / Sum (EUR) | Seed `4242` S10 Count / Sum (EUR) |
| :--- | :---: | :---: |
| `MATCHDAY_INCOME` | `28,629` / `+25,225,209,623` | `28,629` / `+25,225,209,623` |
| `PRIZE_MONEY` | `15,351` / `+20,520,326,200` | `15,351` / `+20,520,326,200` |
| `SPONSORSHIP` | `14,161` / `+7,156,969,400` | `14,161` / `+7,156,969,400` |
| `WAGE_PAYMENT` | `122,808` / `-24,264,291,956` | `122,808` / `-24,998,750,054` |
| `MISC` (Maintenance/Debt) | `14,875` / `-7,363,208,300` | `14,875` / `-7,363,603,100` |
| `AGENT_FEE` | `1,314` / `-40,669,515` | `1,775` / `-65,039,441` |
| `SIGNING_BONUS` | `1,314` / `-456,648,960` | `1,775` / `-614,007,132` |
| `TRANSFER_FEE` (Internal) | `2,628` / **`0`** | `3,550` / **`0`** |
| **Net Ledger Sum** | **`+20,777,686,492`** | **`+19,861,105,496`** |
| **Closing Combined Cash** | **`22,123,700,776`** | **`21,207,119,780`** |
| **Implied Opening Cash** | **`1,346,014,284`** | **`1,346,014,284`** |

- Exact `€0` internal `TRANSFER_FEE` zero-sum across all legs, exact `€1,346,014,284` implied opening cash across both independent 10-season simulations, and zero unclassified transaction types.

---

## 5. Final-Version Compatibility & Verification Matrix

- **Canonical State Compatibility (`task-1377`):**
  - Seed `1337` S10 (`fbm_test_diag_sim_1796458717792.db`): `postSaveReloadExactMatch: true` (`119` clubs, `8,970` players).
  - Seed `4242` S10 (`fbm_test_diag_sim_1796525856301.db`): `postSaveReloadExactMatch: true` (`119` clubs, `8,703` players).
- **Test Suites:**
  - `@fbm/engine` configured suite: **199/199 PASS**
  - Supplemental engine (`s8-1-ecosystem-stabilization`, `s8-3-closure`, `s8-final-release-gate`, `phase-8-club-infrastructure`): **19/19 PASS**
  - `tools/diagnose` unit tests: **28/28 PASS**
  - `@fbm/web` `tsc --noEmit` & `next build`: **PASS**
  - `@fbm/web` persistence & E2E suites (`persistence-optimization-s7-sqlite`, `s8-persistence-safety`, `stage-5-career-gameplay-e2e`): **8/8 PASS**
