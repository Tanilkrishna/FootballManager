# S8.3 Financial Idempotency Report — FBM_GAME

**Stage:** S8.3.2 — Durable Financial Idempotency  
**Date:** 2026-12-06

---

## 1. Confirmed Defect

- **Source File:** `packages/engine/src/club/organization-finance-engine.ts` (`OrganizationFinanceEngine`)
- **Previous Implementation:** S8.2 introduced `pushBounded()` with in-memory array caps (`processedGateFixtureIds`: 6,000; `processedSponsorshipKeys`: 3,000; `processedBroadcastKeys`: 3,000; `processedMaintenanceKeys`: 3,000; `processedPlayerPayrollWeeks`: 7,000), while `processedStaffPayrollWeeks` and `processedDebtWeeks` remained unbounded.
- **Architectural Risk:** Evicting old keys from bounded in-memory arrays meant that replaying an evicted event (or recovering from a checkpoint) could double-pay gate receipts, sponsorship, broadcasting, maintenance, or payroll.

---

## 2. Revised Architecture & Data Flow

1. **Durable SQLite Table (`packages/db/src/repository.ts`):**
   - Added `career_financial_idempotency (career_id, event_category, event_key, club_id, tx_id, amount_eur, created_at)` with `PRIMARY KEY (career_id, event_category, event_key)`.
   - Added `getFinancialIdempotencyKeys(careerId)` and `hasFinancialIdempotencyKey(careerId, eventCategory, eventKey)`.
   - `writeArchiveDeltaInTx()` persists `archive.financialIdempotency` via batched `INSERT OR IGNORE` (`CHUNK_IDEM = 1500`).
2. **Engine Guard & Compact Cache (`packages/engine/src/club/organization-finance-engine.ts`, `packages/engine/src/world/football-world.ts`):**
   - Introduced `DurableIdempotencyGuard` interface (`hasKey`, `recordKey`) and `OrganizationFinanceEngine.isAlreadyProcessed()`, which checks:
     1. Bounded in-memory array (`maxLen` reduced to `1,000` across all 7 high-volume event categories, including `STAFF_PAYROLL` and `DEBT_SERVICING`),
     2. `DurableIdempotencyGuard.hasKey(category, key)` (backed by `FootballWorld._durableIdempotencyKeys`, loaded from `career_financial_idempotency` via `SqliteStorageAdapter.loadFinancialIdempotencyKeys()`),
     3. Current-season `FinancialEngine.getTransactions()` by deterministic `referenceId`.
   - `FootballWorld.commitArchivedState(archive)` clears `_pendingFinancialIdempotency` only after the SQLite transaction commits.

---

## 3. Regression Tests & Verification

- `packages/engine/test/s8-3-closure.test.ts` (`S8.3-3`):
  - Advances a career, persists to SQLite, verifies `career_financial_idempotency` rows exist, clears all bounded in-memory caches (`processedSponsorshipKeys`, `processedBroadcastKeys`, `processedMaintenanceKeys`, `processedPlayerPayrollWeeks`), reloads into a fresh `FootballWorld`, replays the exact same monthly/weekly events, and asserts `0` duplicate payouts and identical club balance. (**PASS**)
- Existing `s8-persistence-safety.test.ts` (`3/3`) and `phase-8-club-infrastructure.test.ts` (`7/7`) continue to pass with zero regressions.
