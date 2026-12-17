# FBM_GAME — S9.3 Financial Idempotency Report

**Date:** 2026-12-06

---

## 1. Canonical Gate Receipt Key & Guards

All three execution paths (AI Batch, Instant, Interactive) invoke `OrganizationFinanceEngine.processMatchdayGateReceipts()` with the same canonical reference key:

- **Reference ID:** `gate_${fixture.id}`
- **Transaction Type:** `MATCHDAY_INCOME`
- **Multi-Layer Idempotency Check (`OrganizationFinanceEngine.isAlreadyProcessed`):**
  1. `clubOrgState.idempotency.processedGateFixtureIds` (persisted in `save_games` snapshot).
  2. `financialEngine.getTransactions(homeClubId)` matching `referenceId === gate_${fixture.id}` (persisted in `save_games` snapshot).
  3. `world.durableIdempotencyGuard` (`career_financial_idempotency` table).
  4. `post_match_processing` table status (`COMPLETED` short-circuits before any pipeline step executes).

## 2. Failure & Retry Guarantees

- **Retry `POST /post-match`:** Returns `alreadyCompleted: true` with persisted `stageResults` and zero additional transactions.
- **Next Calendar Day (`advanceCareerDay`):** `processedGateFixtureIds` and `gate_${fixture.id}` remain present, preventing any duplicate gate receipt.
- **Injected Failure After In-Memory Financial Mutation:** `commitPostMatchProcessing` is never called; `save_games` version is unchanged; balance & ledger remain untouched; `failPostMatchProcessing` releases the lock for clean retry.
- **Stale Worker / Expired Lease:** `StaleFencingTokenError` (`409`) aborts stale commits cleanly.
