# FBM_GAME — S9 Implementation Roadmap (S9.2 – S9.10)

**Date:** 2026-12-06  
**Prerequisite (Stage S9.0 / Baseline Freeze):** Commit verified S8 source changes (excluding `data/fbm_test*.db*`, `.env`, caches, build artifacts), tag `s8-core-stable`, and record the commit hash in `S8_FINAL_BASELINE.json`.

---

## Stage Summary & Implementation Order

The proposed S9.2–S9.10 stages are **validated and refined** based on repository evidence. Priorities shift toward **wiring existing engines** and **closing the daily loop** rather than building new simulation engines:

1. **S9.2 — Manager Dashboard & Navigation Polish**
2. **S9.3 — Inbox & Actionable Decision System**
3. **S9.4 — Calendar Progression & Matchday Stopping Rules**
4. **S9.5 — Squad Management, Contract Renewals & Registration**
5. **S9.6 — Training, Staff & Facility Gameplay Wiring**
6. **S9.7 — Match Preparation & Tactics Unification**
7. **S9.8 — Interactive Matchday & Tactical Engine Wiring**
8. **S9.9 — Post-Match Experience (Morale, Gate Receipts & Consequences)**
9. **S9.10 — Complete Gameplay Integration & Mobile/Desktop Verification**

---

## Detailed Stage Breakdown

### S9.2 — Manager Dashboard & Navigation Polish
- **Existing:** `CareerDashboardPage`, `DashboardService`, `StandingsWidget`, `ActivityFeed`, `Navbar`.
- **Missing:** Compact standings (Top 6 + human club), `TRANSFER`/`INJURY` items in `ActivityFeed`, `unreadInboxCount` in `Navbar`, consistent `Navbar` props on all career subpages (`/inbox`, `/matchday/[fixtureId]`), save-slot deletion (`DELETE /api/careers/[saveId]`) on `HomePage`.
- **Changes:**
  - *Frontend:* Update `StandingsWidget` (top 6 + human club with expand toggle), `Navbar` (add `unreadInboxCount` badge), `CareerInboxPage` & `MatchdayPreparationPage` (pass `manager`/`club`/`calendar` to `Navbar`), `HomePage` (add `ClubBadge` + delete confirmation).
  - *Backend:* Populate `TRANSFER` & `INJURY` items in `DashboardService.getDashboardData`; add `DELETE /api/careers/[saveId]` calling `worldRepository.deleteSaveGame`.
  - *DB:* None.
- **Reuse:** `DashboardService`, `worldRepository.deleteSaveGame`, `ClubBadge`.
- **Acceptance & Tests:** Compact standings verified; unread badge updates after mark-read; save deletion removes only target save; `data/fbm_core.db` untouched.

### S9.3 — Inbox & Actionable Decision System
- **Existing:** `CareerInboxPage`, `InboxService`, `InboxEngine`, `BoardService`, `JobMarketService`, `TransferService`.
- **Missing:** Inline decision handlers in Inbox (accept/reject/counter transfer offers, manager renewals, job offers), error UI on `409`/`500`, urgent-decision categorization.
- **Changes:**
  - *Frontend:* Add action buttons & inline modal/drawer on actionable `CareerInboxMessage` items; add error banner on `409 ConcurrencyConflict`.
  - *Backend:* Add `POST /api/careers/[saveId]/inbox/[messageId]/action` (or delegate cleanly to `TransferService`, `BoardService`, `JobMarketService` with `expectedVersion` CAS) and mark linked message `actionCompleted`.
  - *DB:* None (uses `save_games` payload).
- **Dependencies:** S9.2 (`Navbar` unread badge).
- **Acceptance & Tests:** Acting from Inbox mutates underlying transfer/contract/job state atomically and clears unread/pending status.

### S9.4 — Calendar Progression & Matchday Stopping Rules
- **Existing:** `POST /api/careers/[saveId]/advance-day`, `CareerService.advanceCareerDay`, `FootballWorld.advanceDay()`, `FootballWorld.advanceToNextMatchday()` (backend-only).
- **Missing:** Stopping `advanceDay()` before auto-simulating a human club's matchday; exposing `Advance to Next Match` / `Advance to Next Event` in API & `DashboardHeader`; passing `expectedVersion` from `CareerDashboardPage`; visually disabling advance buttons when `pendingPostMatchFixtureId` or `activeMatchSessionFixtureId` is set.
- **Changes:**
  - *Frontend:* Add `Advance Day` + `Advance to Match` buttons in `DashboardHeader`, pass `expectedVersion`, show clear "Matchday Ready — Prepare Match" CTA when stopped on matchday or urgent decision.
  - *Backend:* Add `advanceToNextMatchday` option/endpoint in `CareerService` (`/api/careers/[saveId]/advance-to-match` or mode param); guard `advanceDay()` so human fixtures on current date require explicit matchday entry or user confirmation.
  - *DB:* None.
- **Risks:** Must preserve `FootballWorld.advanceDay()` deterministic batch behavior for headless AI/endurance tests (use a flag or human-interactive guard in `CareerService`, not breaking `s8-final-release-gate.test.ts`).

### S9.5 — Squad Management, Contract Renewals & Registration
- **Existing:** `SquadPage`, `ScoutingPage`, `TransfersPage`, `ContractEngine.renewContract`, `LoanEngine`, `RegistrationEngine`.
- **Missing:** Human-club player contract renewal API/UI; Loan bid & recall UI in `ScoutingPage`/`TransfersPage`; manual squad registration UI/API.
- **Changes:**
  - *Frontend:* Add "Renew Contract" modal in `PlayerProfileModal` / `SquadPage`; add `PERMANENT | LOAN` toggle in `ScoutingPage` offer modal + loan recall action in `SquadPage`; add Registration tab/modal in `SquadPage`.
  - *Backend:* Add `POST /api/careers/[saveId]/players/[playerId]/renew` (calling `ContractEngine.renewContract` / `evaluateContractProposal` with wage headroom checks + `expectedVersion` CAS); add `POST /api/careers/[saveId]/transfers/loans/[loanId]/recall`; add `GET/PUT /api/careers/[saveId]/registration`.
  - *DB:* None.
- **Acceptance & Tests:** Human manager can renew an expiring player's contract, submit loan offers, and manage squad registration; state persists across `advanceDay` and reload.

### S9.6 — Training, Staff & Facility Gameplay Wiring
- **Existing:** `TrainingPage`, `StaffPage`, `InfrastructurePage`, `TrainingEngine`, `StaffEngine`, `InfrastructureEngine`.
- **Missing:** Wiring `StaffEngine` (`injuryRecoveryReductionPct`, `matchPrepInsightLevel`) and `Infrastructure` (`MEDICAL`, `ANALYSIS`, `SCOUTING_NETWORK`) into `InjuryEngine`, `OpponentIntelGenerator`, and `ScoutingEngine`.
- **Changes:**
  - *Backend/Engine:* Pass `medicalFacilities` + `injuryRecoveryReductionPct` into `InjuryEngine.advanceDay` / `generateMatchInjury`; pass `analysisFacilities` + `matchPrepInsightLevel` into `OpponentIntelGenerator.generateBriefing`; pass `scoutingNetworkLevel` into `ScoutingEngine.processDay` knowledge gain.
  - *Frontend:* Display active facility/staff bonus breakdowns on `/training`, `/staff`, `/infrastructure`, and `/scouting`.
- **Risks:** Keep S8 deterministic PRNG consumption order intact when optional bonuses are zero/default so S8 endurance tests remain unaffected.

### S9.7 — Match Preparation & Tactics Unification
- **Existing:** `TacticsPage` (`/tactics`, bench max 7), `MatchdayPreparationPage` (`/matchday/[fixtureId]`, bench max 9), `MatchdayTacticsAndLineup`, `PitchBoard`.
- **Missing:** Unified bench limit (use `CompetitionConfigRegistry` max subs), shared lineup/tactics editor component, tactical presets & set-piece takers.
- **Changes:**
  - *Frontend:* Consolidate `PitchBoard` / `MatchdayTacticsAndLineup` into a single shared component; standardize bench size; add tactical presets (e.g. `Gegenpress`, `Counter-Attack`, `Park the Bus`) and set-piece taker selectors.
  - *Backend:* Ensure `/tactics` and `/matchday/[fixtureId]/preparation` stay cleanly synchronized without duplicate validation logic.

### S9.8 — Interactive Matchday & Tactical Engine Wiring
- **Existing:** `InteractiveMatchSession`, `MatchSimulationEngine`, `match-kernel.ts` (already reads `mentality`, `defensiveLine`, `pressingIntensity`, `tempo`, `passingStyle`, and live substitutions).
- **Missing:** Engine consumption of `width`, `counterAttack`, `defensiveTransition`, `buildUp`, `tacticalFamiliarity`, and slot `assignedPosition` suitability penalty (instead of filtering solely by `player.primaryPosition`).
- **Changes:**
  - *Engine:* Update `match-kernel.ts` sector/chance calculations to incorporate `width`, `counterAttack`, `buildUp`, `defensiveTransition`, `tacticalFamiliarity` multiplier, and `SquadSelector.getPositionSuitability` penalty for out-of-position starters.
  - *Frontend:* Surface clear live tactical feedback in `MatchLiveSimulationPage` & `AssistantManagerPanel`.
- **Tests:** `tactics-match-simulation.test.ts` and `interactive-match.test.ts` must verify deterministic outcomes and measurable impact of tactical settings.

### S9.9 — Post-Match Experience (Morale, Gate Receipts & Consequences)
- **Existing:** `PostMatchProcessingService` (condition, fatigue, sharpness, XP, injuries, suspensions, career history) with fenced lease & CAS.
- **Missing:** Player **morale** update step and **matchday gate receipts** step (`OrganizationFinanceEngine.processMatchdayGateReceipts`) in `PostMatchProcessingService`, plus richer post-match tactical/financial summary on `FULL_TIME` view.
- **Changes:**
  - *Backend:* Add idempotent `createMoraleStep` and `createGateReceiptsStep` (keyed via `career_financial_idempotency`!) to `PostMatchProcessingService.processPostMatch`.
  - *Frontend:* Display gate receipts, attendance, and morale/condition deltas on `MatchLiveSimulationPage` `FULL_TIME` report.
- **Risks:** Gate receipts in `PostMatchProcessingService` **must** use the same idempotency key format as `FootballWorld` so `advanceDay()` never double-pays gate receipts.

### S9.10 — Complete Gameplay Integration & Verification
- **Existing:** `stage-5-career-gameplay-e2e.test.ts`, `phase-6-browser-e2e.test.ts`, `phase-7-browser-e2e.test.ts`, `phase-8-browser-e2e.test.ts`.
- **Scope:** Full desktop (`1440×900`) and mobile (`390×844`) E2E walkthrough covering career creation -> inbox decisions -> advance-to-match -> contract renewal -> loan -> training -> match prep -> live match -> post-match morale/gate receipts -> save/reload -> 1-season verification, with zero regressions to `S8_FINAL_RELEASE_GATE.md` suites and `data/fbm_core.db` intact.
