# S8.3 Transfer Regression Report — FBM_GAME

**Stage:** S8.3.4 Part A — Resolve `Phase 4.1 Audit 5` (`transfer-validation.test.ts:786`)  
**Date:** 2026-12-06

---

## 1. Original Issue & Root Cause

- **Failing Test:** `Phase 4.1 Audit 5: Full-World Multi-Competition 365-Day Simultaneous Benchmark` (`packages/engine/test/transfer-validation.test.ts:786`), which asserts `history.length >= 25` completed transfers across Season 1 (`2024-07-01` to `2025-07-01`, Seed `4242`).
- **Observed Failure:** `22` completed transfers (`16` permanent, `0` loans, `6` free-agent signings).
- **Confirmed Root Cause (via funnel instrumentation):**
  - `7` permanent transfer offers submitted on Transfer Deadline Day (`2024-09-01` and `2025-02-01`) remained in `OFFER_SUBMITTED` because `TransferMarket.processDay()` ran `stepActiveNegotiations()` **before** `runAiRecruitmentCycle()`, and then the transfer window closed the next day.
  - When the next window opened 4 months later (`2025-01-01` and `2025-07-01`), S8.2's 14-day stale-offer expiration check (`ageDays > 14`) immediately cancelled all `7` deadline-day offers (`'CANCELLED: Offer expired'`).
  - Additionally, `runAiTransferCycle()` capped `offeredFee` at `clubFin.transferBudgetEur` without reserving the `5%` agent fee and `6-week` signing bonus charged by `executePermanentTransfer()`.

---

## 2. Implemented Fix

- **Source File:** `packages/engine/src/transfer/transfer-market.ts`
- **Methods:** `TransferMarket.processDay()` and `TransferMarket.runAiRecruitmentCycle()`
- **Changes:**
  1. In `processDay()`, when `isDeadlineDay && newOffersCount > 0`, run `stepActiveNegotiations(dateStr, season)` after `runAiRecruitmentCycle()` so deadline-day AI offers are evaluated and finalized before the window closes.
  2. In `runAiRecruitmentCycle()`, compute `maxAffordableFee = Math.floor((clubFin.transferBudgetEur - estSigningBonus) / 1.05)` so clubs do not submit offers they cannot afford to finalize.

---

## 3. Verification

- `Phase 4.1 Audit 5` now passes without any modification to the test or assertion: **`25` completed transfers** (`19` permanent + `6` free-agent signings, `1354` matches, `7586 ms`).
- Full `@fbm/engine` configured regression suite: **199/199 PASS** (`0` failures).
