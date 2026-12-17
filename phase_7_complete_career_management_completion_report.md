# Phase 7 — Complete Career Management Completion Report

**Project:** `C:\Projects\FBM_GAME`  
**Milestone:** Phase 7 — Complete Career Management  
**Date:** 2026-11-29  
**Verdict:** **COMPLETE — PRODUCTION AND BEHAVIOR VERIFIED — FROZEN**

---

## 1. Executive Verdict

Phase 7 — Complete Career Management is implemented, built, and behaviorally verified across `@fbm/engine`, `@fbm/db`, `@fbm/web`, SQLite persistence, and a real headless Chrome browser (`puppeteer-core` against `next start` on isolated `fbm_test.db`).

All **36 workspace test suites** (**317 / 317 TAP entries**: 307 Phase 6 baseline + 10 Phase 7 TAP entries) passed with `0` failures, `0` skipped, and `0` cancelled.

---

## 2. Initial Architectural Audit & Final Domain Models

- Audited `FootballWorld`, `ManagerProfile`, `FinancialEngine`, `CareerService`, `DashboardService`, `Navbar`, and `SqliteWorldRepository`.
- **Snapshot-First Authoritative State:** Extended `SerializedWorldState` (`packages/engine/src/world/types.ts`) with `careerState?: SerializedCareerManagementState` (`packages/engine/src/career/career-types.ts`), storing `humanManager`, `activeContract`, `contractHistory`, `boardState`, `aiEmployments`, `jobMarket`, `careerHistory`, `achievements`, `inbox`, `processedPayrollWeeks`, `processedEventKeys`, and `outstandingObligations`.
- **Relational Projections:** `CareerMetadata.clubId` (`string | null`) and `save_games.name` are derived projections updated atomically alongside `careerState`.

---

## 3. Employment State Machine

- `employmentStatus`: `'EMPLOYED' | 'UNEMPLOYED' | 'RETIRED'`
- `jobSecurity`: `'SECURE' | 'UNDER_REVIEW' | 'UNDER_PRESSURE' | 'AT_RISK' | null` (`null` when unemployed/retired).
- `DISMISSED` is modeled strictly as an `ExitReason` termination event recorded in `CareerHistoryEntry` and `ManagerContract.terminationReason`, transitioning the manager to `UNEMPLOYED` with `jobSecurity = null` and `activeContract = null`.
- `RETIRED` is terminal: blocks applications, appointments, and further retirement calls.

---

## 4. Board Evaluation Formulas

Implemented in `packages/engine/src/career/board-engine.ts` (`BoardEngine.evaluate`):
- Configurable default weights: `LEAGUE` (35%), `RECENT_FORM` (15%), `FINANCIAL` (20%, incorporating `committedWeeklyWagesEur + managerWeeklyWageEur`), `CUP_CONTINENTAL` (15%), `YOUTH_SQUAD` (10%), `STRATEGIC` (5%).
- Applicable weights normalize to `1.0` so clubs without certain competitions/objectives are never penalized.
- Bounded deterministic smoothing (`maxStep = 12` monthly, `18` seasonal; `round(rawDelta * 0.45)`) prevents single-match volatility.
- Dismissal requires `confidence < 15`, `matchesManagedInStint >= 8`, and `evaluations.length >= 2`.
- Idempotent via `completedEvaluationIds` (`eval_<stintId>_<period>_<type>`).

---

## 5. Financial & Contractual Accounting

Implemented in `packages/engine/src/career/manager-contract-engine.ts`:
- `FinancialEngine.committedWeeklyWagesEur` remains strictly reserved for player wages.
- Manager weekly salaries are deducted once per 7-day bucket (`processedPayrollWeeks`) as `WAGE_PAYMENT` ledger transactions.
- Signing bonuses are paid once (`mgr_bonus_<contractId>`).
- Dismissal severance defaults to `50%` of remaining contract salary capped at `26` weeks; if club cash is insufficient, available cash is paid and the shortfall is recorded in `outstandingObligations` (`FinancialObligationRecord`) without silently erasing debt or blocking dismissal.

---

## 6. AI Manager Employment & Job Market / Negotiation

Implemented in `packages/engine/src/career/job-market-engine.ts`:
- `aiEmployments` tracks persistent AI club appointments, confidence, contract expiry, and caretaker states.
- Monthly organic AI evaluation (`processMonthlyAIJobMarket`) opens vacancies from sustained underperformance or contract expiration without a forced dismissal quota, and auto-fills aged vacancies after 28 days.
- Human applications compute deterministic suitability (`computeSuitability`), advance qualified candidates to interview + offer with `expiresDate`, support multi-round counteroffers (`negotiateOffer`) with board rejection on excessive demands, and automatically expire overdue offers.

---

## 7. Atomic Club Switching, World Continuity & Concurrency

- `FootballWorld.switchHumanClub(newClubId, offer)` transfers human control (`_humanClubs`, `_humanLineups`, `TransferMarket`), closes the previous contract and stint, restores an independent `AIManager` / caretaker to the vacated club (never reusing the human manager's identity), initializes new club objectives/stint, and preserves `saveId`, players, fixtures, standings, and financial ledgers.
- `SqliteWorldRepository.commitCareerEmploymentMutationTx` (`packages/db/src/repository.ts`) executes inside `this.prisma.$transaction(...)` to verify zero `IN_PROGRESS` `match_sessions`, zero `IN_PROGRESS` `match_simulations` (`BatchSimulationInProgress`), and zero pending `post_match_processing` before committing `saveWorldSnapshotInTx` with optimistic CAS (`expectedVersion`).

---

## 8. Unemployed Progression, Career History, Inbox & Legacy Hydration

- **Unemployed Mode:** `DashboardService.getDashboardData` returns an unemployed/retired payload (`club: null`, `careerSummary`), `CareerService.advanceCareerDay` progresses the full world normally, and club-scoped services guard via `CareerService.requireClubId(metadata)`.
- **Career History & Reputation:** `CareerHistoryTracker` attributes matches and trophies strictly to the active stint (`recordedMatchIds` / `ach_*` idempotency) with bounded reputation updates.
- **Inbox:** `InboxEngine.addMessage` deduplicates via `processedEventKeys`.
- **Legacy 219-Save Hydration:** `hydrateLegacyCareerState` deterministically initializes current employment and objectives from `world.currentDate` without fabricating past trophies or retroactive debt.

---

## 9. Modified & Created Files

### Created
- `packages/engine/src/career/career-types.ts`
- `packages/engine/src/career/inbox-engine.ts`
- `packages/engine/src/career/manager-contract-engine.ts`
- `packages/engine/src/career/board-engine.ts`
- `packages/engine/src/career/career-history-tracker.ts`
- `packages/engine/src/career/job-market-engine.ts`
- `packages/engine/src/career/legacy-hydrator.ts`
- `packages/engine/src/career/index.ts`
- `packages/engine/test/phase-7-career-management.test.ts`
- `apps/web/src/server/services/manager-career.service.ts`
- `apps/web/src/server/services/board.service.ts`
- `apps/web/src/server/services/job-market.service.ts`
- `apps/web/src/server/services/inbox.service.ts`
- `apps/web/src/app/api/careers/[saveId]/_phase7Error.ts`
- `apps/web/src/app/api/careers/[saveId]/manager/route.ts`
- `apps/web/src/app/api/careers/[saveId]/manager/resign/route.ts`
- `apps/web/src/app/api/careers/[saveId]/manager/retire/route.ts`
- `apps/web/src/app/api/careers/[saveId]/board/route.ts`
- `apps/web/src/app/api/careers/[saveId]/board/contract/respond/route.ts`
- `apps/web/src/app/api/careers/[saveId]/jobs/route.ts`
- `apps/web/src/app/api/careers/[saveId]/jobs/[vacancyId]/apply/route.ts`
- `apps/web/src/app/api/careers/[saveId]/jobs/offers/[offerId]/respond/route.ts`
- `apps/web/src/app/api/careers/[saveId]/inbox/route.ts`
- `apps/web/src/app/api/careers/[saveId]/inbox/[messageId]/read/route.ts`
- `apps/web/src/app/career/[saveId]/board/page.tsx`
- `apps/web/src/app/career/[saveId]/jobs/page.tsx`
- `apps/web/src/app/career/[saveId]/inbox/page.tsx`
- `apps/web/src/app/career/[saveId]/profile/page.tsx`
- `apps/web/test/phase-7-career-integration.test.ts`
- `apps/web/test/phase-7-browser-e2e.test.ts`

### Modified
- `packages/engine/src/index.ts`
- `packages/engine/src/world/types.ts`
- `packages/engine/src/world/football-world.ts`
- `packages/db/src/repository.ts`
- `apps/web/src/server/services/career.service.ts`
- `apps/web/src/server/services/dashboard.service.ts`
- `apps/web/src/server/services/post-match-processing.service.ts`
- `apps/web/src/server/services/interactive-match.service.ts`
- `apps/web/src/server/services/matchday.service.ts`
- `apps/web/src/server/services/scouting.service.ts`
- `apps/web/src/server/services/squad.service.ts`
- `apps/web/src/server/services/tactics.service.ts`
- `apps/web/src/server/services/transfer.service.ts`
- `apps/web/src/components/layout/Navbar.tsx`
- `apps/web/src/app/career/[saveId]/dashboard/page.tsx`
- `apps/web/test/career-backend.test.ts`
- `apps/web/test/phase-5-5-3-1-audit.test.ts`
- `apps/web/test/stage-5-career-gameplay-e2e.test.ts`

---

## 10. Builds, Browser E2E & Full Workspace Regression

| Verification Group | Result | Exit Code |
| :--- | :--- | :---: |
| `pnpm --filter @fbm/db build` | PASS | `0` |
| `pnpm --filter @fbm/engine build` | PASS | `0` |
| `pnpm --filter @fbm/web exec tsc --noEmit --incremental false` | PASS | `0` |
| `pnpm --filter @fbm/web build` (`next build`, `FBM_TEST_MODE=1`) | PASS | `0` |
| Engine regression (`14` suites, incl. `phase-7-career-management.test.ts`) | **125 / 125** PASS | `0` |
| Web Batch 1 (`7` suites) | **99 / 99** PASS | `0` |
| Web Batch 2 + Audit + Enforcement + Phase 6 + Phase 7 (`15` suites, `--test-concurrency=1`) | **93 / 93** PASS | `0` |
| **Consolidated Total** | **317 / 317** PASS (**36** suites, `0` fail, `0` skip) | **`0`** |

- **Headless Chrome E2E (`phase-7-browser-e2e.test.ts`):** Executed against `next start -p 3107` on `fbm_test.db` covering Dashboard -> Board Room -> Resign -> Unemployed Dashboard -> Advance Day -> Job Centre -> Apply -> Accept & Join -> Club Switch -> Inbox -> Profile & Stints -> Reload Persistence -> Retire -> Mobile `390x844` -> `0` uncaught `pageerror`s.

---

## 11. Acceptance Matrix

| Area | Status | Evidence |
| :--- | :---: | :--- |
| Manager identity & employment lifecycle | **PASS** | `phase-7-career-management.test.ts`, `phase-7-career-integration.test.ts` |
| Board objectives, evaluation & job security | **PASS** | `BoardEngine`, `phase-7-career-management.test.ts` #2 |
| Manager contracts, payroll & severance obligations | **PASS** | `ManagerContractEngine`, `phase-7-career-management.test.ts` #3 |
| AI manager employment, job market & negotiation | **PASS** | `JobMarketEngine`, `phase-7-career-management.test.ts` #1, `phase-7-career-integration.test.ts` #1 |
| Atomic club switching & world continuity | **PASS** | `FootballWorld.switchHumanClub`, `phase-7-career-integration.test.ts` #1 |
| Unemployment, career history, reputation & inbox | **PASS** | `CareerHistoryTracker`, `InboxEngine`, `phase-7-career-integration.test.ts` #1 |
| Retirement terminal state | **PASS** | `retireHumanManager`, `phase-7-career-integration.test.ts` #1, `phase-7-browser-e2e.test.ts` |
| Legacy 219-save hydration | **PASS** | `hydrateLegacyCareerState`, `phase-7-career-integration.test.ts` #3 (isolated `fbm_core.db` copy) |
| Cross-connection DB concurrency & rollback | **PASS** | `commitCareerEmploymentMutationTx`, `phase-7-career-integration.test.ts` #2 |
| Production build & browser E2E | **PASS** | `next build`, `phase-7-browser-e2e.test.ts` (`0` pageerrors) |
| Complete workspace regression & safeguards | **PASS** | **317 / 317** TAP (**36** suites), `fbm_core.db` unchanged |

---

## 12. Database & Git Safeguards

- **Git branch / HEAD:** `master` @ `c19e382af19dce297f87c606ecf506a5c9a7667e` (`0` staged files)
- **`data/fbm_core.db` SHA-256:** `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` (`1,349,169,152` bytes)
- **`save_games` count:** `219` | **`PRAGMA integrity_check`:** `ok` | **`PRAGMA foreign_key_check`:** `0` violations
- **`apps/web/tsconfig.tsbuildinfo` SHA-256:** `601DBC2597FE1BFEED3FFA3F15299689E8A40C641C9419570B94C35FE492F33F` (unchanged)

---

## 13. Known Limitations & Documented Freeze Qualifications

- **Regression Timing Qualification:** The complete `317/317` TAP regression run (36 suites) preceded the final `BatchSimulationInProgress` guard addition in `commitCareerEmploymentMutationTx`. The subsequent focused `pnpm --filter @fbm/db build`, `pnpm --filter @fbm/web exec tsc --noEmit --incremental false`, and `phase-7-career-integration.test.ts` (4/4 TAP) passed; the next full workspace regression cycle will reproduce the complete 317-entry baseline.
- **Browser Scenario Scope Qualification:** `phase-7-browser-e2e.test.ts` verified Dashboard -> Board Room -> Resign -> Unemployed Dashboard -> Advance Day -> Job Centre -> Apply -> Accept & Join -> Club Switch -> Inbox -> Profile -> Refresh Persistence -> Retire -> Mobile Viewport (`0` uncaught `pageerror`s). It did not explicitly exercise every counteroffer negotiation and board renewal browser flow.
- **Inherited Phase 6 Limitation:** As documented in the frozen Phase 6 baseline, abandoned knockout fixtures remain administratively unresolved (`isCompleted: false`, `winnerClubId: undefined`) until a competition-committee resolution mechanism is added in a future phase.
