# Stage 11 — Financial Idempotency Optimization & Verification

## 1. Architecture (`stage-11@96b1672`)
- **`SqliteWorldRepository.loadActiveFinancialIdempotencyKeys(careerId, limit = 15000)`**: Loads at most 15,000 recent committed keys on `loadWorld()` instead of materializing all `766,686` historical rows across the Prisma NAPI bridge.
- **`SqliteWorldRepository.getExistingFinancialIdempotencyKeys(careerId, keys)`**: Groups candidate keys by `event_category` and queries in batches of 500 with `WHERE career_id = ? AND event_category = ? AND event_key IN (?, ...) AND VISIBLE_GEN_SQL`.
  - Verified with `EXPLAIN QUERY PLAN`: `SEARCH career_financial_idempotency USING COVERING INDEX sqlite_autoindex_career_financial_idempotency_1 (career_id=? AND event_category=? AND event_key=?)` (fixed from initial 200-way `OR` which scanned `career_id=?`).
- **`FootballWorld.hasDurableIdempotencyKey(category, key)` & `invalidateFinancialKeyCache()`**: Resolves evicted historical keys directly against SQLite with bounded absent-key caching (`50,000` cap) cleared on `recordKey`, `loadWorld`, and explicit invalidation.
- **`FootballWorld.prefetchDailyFinancialIdempotencyKeys(todayMatchIds)`**: Prefetches today's `GATE_REVENUE`, `STAFF_PAYROLL`, `PLAYER_PAYROLL`, and month-start keys in one batched query before match simulation and `processClubOrgDailyTick()`.

## 2. Verification Evidence
- `apps/web/test/s11-f5-idempotency-and-binary-archives.test.ts`: **3/3 PASS** (`S11.F5-2` staged generation isolation, historical lookup, batched lookup, cache invalidation; `S11.F5-3` `16,000`-key dataset confirming active hydration stays capped at `15,000` while `hist_s1_0` resolves via SQLite).
- `Seed 7777` `30/30` seasons (`diag-2026-12-13T05-44-53-304Z`): `loadMs: 6,607 ms` (down from `15,072 ms` — **-56.2%**), `persistenceResult.match: true`, `totalBalance: 93,640,112,422` preserved identically across save/reload.
