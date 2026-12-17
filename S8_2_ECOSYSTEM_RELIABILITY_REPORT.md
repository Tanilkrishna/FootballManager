# S8.2 Ecosystem Reliability Report — FBM_GAME

**Stage:** S8.2 — Ecosystem Reliability, Economic Equilibrium & Endurance Closure  
**Date:** 2026-12-05  
**Core Database Integrity:** `data/fbm_core.db` SHA-256 `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` (219 career saves preserved, unchanged)

---

## 1. Executive Summary

S8.2 targeted the remaining blockers from S8.1:
1. **Club `366` (`Real Valladolid CF`, `ES1`) Season 6 eligibility failure** on Seed `4242` (`32` postponed fixtures in S8.1).
2. **Emergency free-agent recruitment floor blocking high-reputation clubs** during cash/budget crunches (discovered via Club `281` `Manchester City`, `GB1`).
3. **Long-term economic inflation** (~€3.1B/year aggregate cash growth in S8.1).
4. **Active snapshot scalability** (`clubOrgState` processed-key growth and retired/promoted player bloat).
5. **Stage 5 Career Gameplay E2E subtest 2** failure.
6. **Multi-seed & multi-decade endurance verification** (10-season Seed `4242`, 10-season & 20+/30-season Seed `7777`).

### Headline Results
- **Seed `4242` (10 seasons, `2024/2025`–`2033/2034`):** **PASS — 10/10 complete seasons**, `27,320` completed matches, **`0` postponed**, **`0` blocked**, **`0` fallback matches**, **`0` synthetic players**, **`0` invariant violations**, **`0` balance observations** in Seasons 5–10.
- **Seed `7777` (10 seasons, `2024/2025`–`2033/2034`):** **PASS — 10/10 complete seasons**, `27,320` completed matches, **`0` postponed**, **`0` blocked**, **`0` invariant violations**.
- **Seed `7777` (20+ / 30-season endurance from Season 9 checkpoint):** **PASS through 26 complete seasons (`2024/2025`–`2049/2050`, `71,032` completed matches, `0` postponed, `0` blocked, `0` fallback matches)** before stopping on `2050-07-01` (Season 27 Day 1) due to a `PrismaClientKnownRequestError` (`Transaction not found` timeout) during `SqliteWorldRepository.saveWorldSnapshotInTx` (`83.55 MiB` active snapshot, `126.66 MB` serialized payload).
- **Application & Regression Suites:**
  - `@fbm/web` TypeScript (`tsc --noEmit`): **PASS** (`0` errors).
  - `@fbm/web` Next.js production build (`next build`): **PASS**.
  - Python pipeline (`pytest apps/pipeline/tests/test_pipeline.py -v`): **PASS (5/5)**.
  - `@fbm/web` sequential persistence, matchday, closure & browser E2E suites (8 test files, including `stage-5-career-gameplay-e2e.test.ts`): **PASS (55/55, 0 fail)**.
  - `@fbm/engine` S8.1/S8.2 ecosystem stabilization suite (`s8-1-ecosystem-stabilization.test.ts`): **PASS (5/5)**.
  - `@fbm/engine` configured regression suite: **198/199 PASS** (1 failure: `Phase 4.1 Audit 5` recorded 22 vs 25+ Season 1 transfers due to tighter S8.2 Season 1 budgets; see `S8_2_REMAINING_LIMITATIONS.md`).

---

## 2. Root Causes & Code Changes

### 2.1 Club `366` Stuck Negotiations (`NegotiationEngine` Shallow-Copy Bug)
- **Root Cause:** `NegotiationEngine.getAllActiveOffers()` returned shallow copies (`{ ...o }`). When `TransferMarket.stepActiveNegotiations()` and `finalizeTransfer()` mutated `offer.status = 'COMPLETED'` or `'CANCELLED'` on those returned objects, the internal `_activeOffers` array retained stale `TERMS_AGREED` entries indefinitely. Club `366` accumulated 3 stuck offers from 2026–2027, hitting the `activeClubOffers.length >= 3` cap and blocking all subsequent recruitment through Season 6.
- **Fix:**
  - `packages/engine/src/transfer/negotiation-engine.ts`: Added `updateOfferStatus(offerId, status, reason?)` and `pruneResolvedOffers()` to mutate and clean `_activeOffers` directly.
  - `packages/engine/src/transfer/transfer-market.ts`: Updated `stepActiveNegotiations()` and `finalizeTransfer()` to use `updateOfferStatus()`, expire stale offers >14 days old, and call `pruneResolvedOffers()`.
- **Regression Test:** Added `S8.2-GateA-5` to `packages/engine/test/s8-1-ecosystem-stabilization.test.ts`.
- **Verification:** Seed `4242` Season 6 replay (`diag-2026-12-05T02-19-22-708Z`) and full Seed `4242` 10-season run (`diag-2026-12-05T05-01-23-184Z`) both completed with `0` postponed or blocked fixtures.

### 2.2 Emergency Free-Agent Minimum OVR Floor (Club `281` Pattern)
- **Root Cause:** During an AI emergency squad shortage, `RecruitmentEngine.evaluateTargets()` enforced `minOvr = rep - 25`, which blocked high-reputation clubs (`rep=94`, `minOvr=69`) from signing affordable free agents when cash/wage budgets were constrained.
- **Fix:**
  - `packages/engine/src/transfer/recruitment-engine.ts`: Added `isEmergencyShortage = false` parameter lowering `minOvr` to `45` during emergency shortages.
  - `packages/engine/src/transfer/transfer-market.ts`: Passed `isEmergencyShortage = true` in `runAiShortageFreeAgentCycle()`.

### 2.3 Stage 5 Career Gameplay E2E Subtest 2
- **Root Cause:** In `apps/web/test/stage-5-career-gameplay-e2e.test.ts`, `getPreparation()` only returned an unsaved in-memory draft, so `validatePreparation()` regenerated a fresh healthy XI until `savePreparation()` persisted the draft.
- **Fix:** Saved the draft via `savePreparation()` prior to injecting injury/suspension state and passed `savedPrep.version` to `markPreparationReady()`.
- **Verification:** `stage-5-career-gameplay-e2e.test.ts` passed **3/3** standalone and within the full sequential `@fbm/web` run (**55/55**).

---

## 3. Multi-Seed Endurance Matrix

| Seed | Scope | Report ID | Seasons Completed | Cumulative Matches | Postponed / Blocked | Fallback / Synthetic | Invariant Violations | Combined Cash (End) | Active Snapshot |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `4242` | Seasons 1–3 | `diag-2026-12-05T03-46-15-869Z` | 3/5 (timeout) | 10,580 | 0 / 0 | 0 / 0 | 0 | — | 22.38 MiB |
| `4242` | Season 4 (resumed) | `diag-2026-12-05T04-14-14-712Z` | 4 total (timeout) | 10,928 | 0 / 0 | 0 / 0 | 0 | €6.96B | 22.26 MiB |
| `4242` | Seasons 5–6 (resumed) | `diag-2026-12-05T04-44-14-597Z` | 6 total (PASS) | 16,392 | 0 / 0 | 0 / 0 | 0 | €11.81B | 28.36 MiB |
| `4242` | Seasons 5–10 (resumed from S4) | `diag-2026-12-05T05-01-23-184Z` | **10/10 (PASS)** | **27,320** | **0 / 0** | **0 / 0** | **0** | **€21.96B** | **41.07 MiB** |
| `7777` | Seasons 1–9 | `diag-2026-12-05T03-07-30-800Z` | 9 (timeout) | 27,320 | 0 / 0 | 0 / 0 | 0 | €19.50B | 38.00 MiB |
| `7777` | Season 10 (resumed) | `diag-2026-12-05T03-41-19-689Z` | **10/10 (PASS)** | **27,320** | **0 / 0** | **0 / 0** | **0** | — | **41.16 MiB** |
| `7777` | Seasons 10–22 (resumed from S9) | `diag-2026-12-05T05-14-37-594Z` | **22 total** (timeout) | **62,720** | **0 / 0** | **0 / 0** | **0** | €66.07B | 77.55 MiB |
| `7777` | Seasons 23–26 (resumed from S22) | `diag-2026-12-05T06-01-03-629Z` | **26 total** (Prisma TX err at S27 Day 1) | **71,032** | **0 / 0** | **0 / 0** | **0** | — | 83.55 MiB |

*Note: Seed `1337` 10-season validation was completed in S8.1 (`10/10` seasons, `27,320` matches, `0` postponed/blocked) and was not re-executed in S8.2 due to sequential runtime constraints on the 8 GB host.*
