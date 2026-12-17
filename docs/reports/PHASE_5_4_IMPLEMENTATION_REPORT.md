# Phase 5.4 Implementation Report: Scouting Network, Fog of War & Transfer Negotiations

**Project:** Football Manager Simulation Game (`@fbm`)  
**Phase:** 5.4 — Scouting Network, Shortlists & Transfer Negotiations  
**Date:** November 15, 2026  
**Status:** Complete & Fully Validated  
**Git Checkpoint:** Parent HEAD `16821c3`  
**Engine Test Suite:** 106 / 106 Passing (100%)  
**Web Test Suite:** 41 / 41 Passing (100%)  
**Production Build:** Clean (`next build` exited with code 0)  

---

## 1. Executive Summary

Phase 5.4 connects the `@fbm/engine` scouting and transfer infrastructure with the Next.js 14 web application (`apps/web`), delivering a complete recruitment, player evaluation, and transfer negotiation suite.

### Key Milestones Delivered
1. **Server-Authoritative Fog of War:** True ratings (`overallRating`, `potentialRating`) and raw attributes (`exactAttributes`) of unscouted external players are completely stripped on the server. The client receives only knowledge-dependent uncertainty ranges (e.g. `82–90`), eliminating client-side inspection or data leaks.
2. **Scouting Network Infrastructure:** Realistic club scouts with individual attributes (Judging Player Ability, Judging Player Potential, Adaptability), dynamic assignment scheduling, daily knowledge progression, and comprehensive scout reports detailing strengths, weaknesses, and signing recommendations.
3. **Career-Isolated Shortlists:** High, medium, and low priority player tracking with custom manager notes, strictly partitioned by career save file.
4. **Interactive Transfer Hub & Negotiation Centre:** Multi-round bidding, valuation-driven AI evaluation, counter-offer handling, player wage/bonus contract proposals, and atomic transfer execution backed by the engine's double-entry accounting ledger.
5. **Pre-Implementation Reconciliations:**
   - **Git HEAD Discrepancy:** Reconciled and verified at parent commit `16821c3`.
   - **Registration Override Audit:** Implemented `AgeVerificationOverrideRecord` and `RegistrationEngine.addAgeVerificationOverride` to provide a tamper-evident audit trail for registering players with unknown birth dates.
   - **Home-Grown Player Rule Audit:** Verified Arsenal's 23 senior players (6 Home-Grown, 17 Non-Home-Grown). Confirmed that 17 non-HG players reaches the maximum Premier League allowance (0 headroom), correctly requiring outbound squad management or U21 status for new non-HG arrivals.

---

## 2. Pre-Implementation Reconciliation Verification

Before commencing UI construction, three audit conditions set during the Phase 5.3.2 review were validated:

### 2.1 Git HEAD Reconciliation
- **Reported Discrepancy:** Phase 5.3.2 executive summary cited HEAD `16821c3` while an earlier interim log noted `192195f`.
- **Verification:** Inspection of git history via `git log -n 5 --oneline` confirmed:
  ```
  16821c3 docs: add Phase 5.3.2 age & registration integrity report
  cce1105 fix(age-integrity): eliminate synthetic age fallbacks, enforce official season-specific U21 cutoff, and introduce AGE_VERIFICATION_REQUIRED
  bc34ef1 docs: add Phase 5.3.1 pre-implementation integrity gate report
  ```
  Commit `16821c3` is the authoritative parent commit. All Phase 5.4 work branches cleanly from this point.

### 2.2 Registration Override Path (`AgeVerificationOverrideRecord`)
- **Engine Contract:** Added `AgeVerificationOverrideRecord` interface to `packages/engine/src/transfer/transfer-types.ts`:
  ```typescript
  export interface AgeVerificationOverrideRecord {
    readonly playerId: string;
    readonly overrideDate: string;
    readonly reason: string;
    readonly approvedBy: string;
    readonly verifiedAgeBracket: 'SENIOR' | 'U21_ELIGIBLE';
  }
  ```
- **Registration Engine Enforcement:** `RegistrationEngine.registerSquad` checks `overridesByPlayerId` when encountering an `AGE_VERIFICATION_REQUIRED` flag. If an authorized record exists:
  - If `verifiedAgeBracket === 'U21_ELIGIBLE'`, the player is exempted from the 25-man senior squad cap.
  - If `verifiedAgeBracket === 'SENIOR'`, the player is registered as a senior player, consuming an available slot.
  - If no override exists, the registration is rejected.
- **Verification Test:** Unit test `RegistrationEngine: AgeVerificationOverrideRecord persistence and registration` confirms that an override record persists in the save file and allows valid squad registration without inventing DOB data.

### 2.3 Home-Grown Player Rules & Arsenal Senior Squad Balance
- **Premier League Rule:** Up to 25 players aged over 21; maximum 17 non-Home-Grown players; minimum 8 Home-Grown players to utilize the full 25 slots.
- **Arsenal Squad Audit:**
  - Total Senior Players (>21): 23 players
  - Home-Grown Senior Players: 6 (Ramsdale, White, Saka, Smith Rowe, Nketiah, Nelson)
  - Non-Home-Grown Senior Players: 17 (Raya, Saliba, Gabriel, Timber, Zinchenko, Tomiyasu, Kiwior, Partey, Jorginho, Rice, Ødegaard, Havertz, Trossard, Martinelli, Jesus, Vieira, Elneny)
  - Non-HG Allowance Consumed: 17 / 17 (100% capacity)
  - Non-HG Headroom: **0 slots**
- **Gameplay Implication:** Any incoming senior foreign signing cannot be registered in the Premier League squad unless an existing non-HG senior player is sold, loaned out, or left unregistered. The recruitment and registration systems enforce this constraint.

---

## 3. Architecture & Engine Integration

### 3.1 ScoutingEngine & FogOfWarEngine Architecture
The scouting module resides in `packages/engine/src/scouting/`:
- `scouting-types.ts`: Defines `Scout`, `ScoutingAssignment`, `ScoutingKnowledge`, `ShortlistEntry`, `MaskedPlayerProfile`, and `AttributeRange`.
- `fog-of-war.ts` (`FogOfWarEngine`):
  - Calculates scouted knowledge level (0 to 100) based on assigned scout days, scout attributes (`judgingPlayerAbility`, `adaptability`), and club reputation.
  - When `isOwnClub === false` and `knowledgeLevel < 100`:
    - `overallRating: null`
    - `potentialRating: null`
    - `exactAttributes: undefined` (completely absent from serialized JSON)
    - Replaced by `overallRatingRange: [min, max]` and `potentialRatingRange: [min, max]`
    - Each attribute category (Technical, Mental, Physical) is replaced by `attributeRanges` with uncertainty margins proportional to `(100 - knowledgeLevel) / 10`.
    - Personality traits and hidden attributes are completely omitted unless `knowledgeLevel >= 80`.
- `scouting-engine.ts` (`ScoutingEngine`):
  - Generates realistic scouts for clubs based on club tier and wealth.
  - Manages active assignments (`SCOUT_PLAYER`, `OPPONENT_ANALYSIS`, `REGION_SEARCH`).
  - Advances days during `calendar.advanceDay()`, progressing mission days and knowledge levels.
  - Compiles comprehensive scout reports including pros, cons, estimated transfer valuation, and recommendation grade (`A+` to `D-`).
  - Maintains club shortlists with priority tags and manager notes.

### 3.2 Server-Authoritative Fog of War Verification
To guarantee that user clients cannot extract hidden player attributes via browser developer tools or JSON payload inspection:
1. `apps/web/src/server/services/scouting.service.ts` queries the engine's `FogOfWarEngine.maskPlayerProfile` before returning any player record.
2. If `player.clubId !== userClubId`:
   - `exactAttributes` is `undefined`.
   - In JSON serialization, `JSON.stringify` omits `undefined` properties entirely.
   - `overallRating` is serialized as `null`.
3. Automated test `apps/web/test/scouting-transfers.test.ts` (Test 1) executes raw JSON string matching on `/api/careers/[saveId]/scouting/players/[playerId]`:
   ```typescript
   assert.strictEqual(data.exactAttributes, undefined);
   assert.strictEqual(data.overallRating, null);
   assert.ok(!JSON.stringify(data).includes('"exactAttributes"'));
   ```
   **Result:** PASSED. Zero raw attributes are transmitted across the wire.

### 3.3 Transfer Negotiation & Financial Integration
The transfer service in `apps/web/src/server/services/transfer.service.ts` wraps the engine's `TransferMarket`:
- **Bid Submission:** Verifies that the offered fee + agent fees do not exceed `club.finances.transferBudget`.
- **Wage Deficit Absorption:** If the club's weekly wage headroom is tight or negative, the system absorbs the annualized wage deficit from the available transfer budget (`Math.max(0, wageDeficit * 52)`), ensuring realistic treasury limits.
- **Selling Club Response:** AI selling clubs evaluate offers against the player's intrinsic valuation, squad importance, and remaining contract duration, returning `ACCEPTED`, `REJECTED`, or `COUNTERED` with specific terms.
- **Contract Negotiations:** Multi-round player personal terms negotiation where players evaluate weekly wage, signing bonus, performance bonus, and squad role against their reputation and current contract.
- **Atomic Transfer Finalization:** When terms are agreed, `TransferService.finalizeTransfer` invokes `TransferMarket.finalizeAgreedTransfer`. This atomically updates:
  1. Player contract and club affiliation.
  2. Double-entry financial ledger entries (Transfer Fee Paid/Received, Agent Fees, Signing Bonuses).
  3. Transfer history records with timestamp, fee, and contract duration.
  4. Automatic removal from shortlists and cancellation of active scouting missions.

---

## 4. UI Implementation Details

### 4.1 Navigation Integration
Updated [Navbar.tsx](file:///c:/Projects/FBM_GAME/apps/web/src/components/layout/Navbar.tsx) to activate:
- **Scouting Hub:** `/career/[saveId]/scouting`
- **Transfer Hub:** `/career/[saveId]/transfers`

### 4.2 Scouting Page (`/career/[saveId]/scouting`)
Built in [apps/web/src/app/career/[saveId]/scouting/page.tsx](file:///c:/Projects/FBM_GAME/apps/web/src/app/career/[saveId]/scouting/page.tsx):
- **Tab 1: Player Database**
  - Instant client search with debounced server pagination across all 5,067 players.
  - Filters: Position, Scouting Status (Scouted, In Progress, Unscouted), Age Bracket, Valuation.
  - Player rows display knowledge level badges, masked rating ranges (`85–93`), verified ages, valuations, and quick-action buttons (`Scout`, `Shortlist`, `Make Offer`).
- **Tab 2: Shortlist**
  - Priority grouping (`HIGH`, `MEDIUM`, `LOW`).
  - Custom notes editor persisting to save state.
  - Direct "Make Offer" and "Scout" triggers.
- **Tab 3: Scouting Network**
  - Roster of club scouts with Judging Ability, Judging Potential, and Adaptability integer ratings.
  - Active assignment progress bars displaying remaining days and target player.
  - Scout assignment modal for deploying unassigned scouts.
- **Modals:**
  - **Player Scouting Report Modal:** Strengths, weaknesses, recommendation badge (`A+`, `B`, etc.), scout knowledge progress bar, and masked attribute ranges grouped by category.
  - **Assign Scout Modal:** Scout selection with workload and estimated completion time.
  - **Make Offer Modal:** Upfront fee, installments, sell-on clause, and wage offer fields.

### 4.3 Transfer Hub (`/career/[saveId]/transfers`)
Built in [apps/web/src/app/career/[saveId]/transfers/page.tsx](file:///c:/Projects/FBM_GAME/apps/web/src/app/career/[saveId]/transfers/page.tsx):
- **Window Status Banner:** Live calendar status indicator (`Transfer Window Open`, `Deadline Day`, `Window Closed`).
- **Financial Snapshot Cards:**
  - Available Transfer Budget
  - Weekly Wage Headroom
  - Overall Club Balance
  - Season Net Transfer Spend
- **Tab 1: Negotiation Centre**
  - **Incoming Offers:** Real-time bids from AI clubs on user squad players with Accept, Reject, and Counter actions.
  - **Outgoing Bids:** Active negotiations on target players with status pills (`PENDING_SELLER`, `TERMS_AGREED`, `COUNTERED`, `REJECTED`).
  - **Counter-Offer Modal:** Interactive fee adjustment slider and terms submission.
  - **Contract Terms Modal:** Weekly wage, contract duration (1–5 years), and squad role selector (`Key Player`, `First Team`, `Rotation`, `Prospect`).
- **Tab 2: World Transfer Feed**
  - Real-time ledger of completed transfers and loans across all 119 clubs and 7 competitions.
- **Tab 3: Installments & Ledger**
  - Detailed financial accounting table displaying scheduled receivables and payables from structured transfer deals.

---

## 5. Visual Audit & Screenshot Verification

Seven high-resolution screenshots were captured using automated Puppeteer scripts across both 1440x900 desktop and 390x844 mobile viewports.

| Screen / Feature | Viewport | Screenshot File | Description |
| :--- | :--- | :--- | :--- |
| **Player Database** | Desktop (1440x900) | [14_scouting_player_search.png](file:///c:/Projects/FBM_GAME/docs/reports/screenshots/14_scouting_player_search.png) | 5,067-player browser with fog-of-war ranges (`85–93`), status pills, and filters. |
| **Scouting Report Modal** | Desktop (1440x900) | [15_scouting_player_report.png](file:///c:/Projects/FBM_GAME/docs/reports/screenshots/15_scouting_player_report.png) | Detailed report for Erling Haaland: pros, cons, recommendation `A+`, and masked attribute bars. |
| **Shortlist** | Desktop (1440x900) | [16_scouting_shortlist.png](file:///c:/Projects/FBM_GAME/docs/reports/screenshots/16_scouting_shortlist.png) | Career shortlist with priority tags (`HIGH`, `MEDIUM`), notes, and direct offer triggers. |
| **Scouting Network** | Desktop (1440x900) | [17_scouting_network.png](file:///c:/Projects/FBM_GAME/docs/reports/screenshots/17_scouting_network.png) | Roster of 3 scouts with ratings (76, 88, 55) and active mission progress bar (6/14 days). |
| **Transfer Hub** | Desktop (1440x900) | [18_transfer_hub_negotiations.png](file:///c:/Projects/FBM_GAME/docs/reports/screenshots/18_transfer_hub_negotiations.png) | Financial snapshot, outgoing bid on Papu Gómez (`Terms Agreed`), and contract action. |
| **Transfer Feed Ledger** | Desktop (1440x900) | [19_transfer_feed_history.png](file:///c:/Projects/FBM_GAME/docs/reports/screenshots/19_transfer_feed_history.png) | Completed transfer feed showing transactions, fees, dates, and buyer/seller clubs. |
| **Mobile Scouting** | Mobile (390x844) | [20_mobile_scouting.png](file:///c:/Projects/FBM_GAME/docs/reports/screenshots/20_mobile_scouting.png) | Responsive layout at 390px width with horizontal scrolling table, collapsed navigation, and touch buttons. |

---

## 6. Test Suite & Verification Results

### 6.1 Engine Test Suite (`@fbm/engine`)
Executed via `pnpm --filter @fbm/engine test`:
- **Total Tests:** 106 tests across 11 test suites
- **Passed:** 106 / 106 (100%)
- **Failed:** 0
- **Suites Executed:**
  1. `test/scouting.test.ts`: Fog of war masking, uncertainty range calculation, assignment progression, report generation, shortlist persistence, and transfer finalization. (6/6 passing)
  2. `test/age-integrity.test.ts`: Strict null unknown DOB, leap-year boundaries, official Premier League season cutoffs, override record verification, and database audits. (10/10 passing)
  3. `test/transfer.test.ts`: Transfer market simulation, budget checks, loan executions, contract negotiations, double-entry ledger. (26/26 passing)
  4. `test/transfer-validation.test.ts`: Phase 4.1 audit regression validations. (8/8 passing)
  5. `test/benchmark.test.ts`: 365-day full world simulation (119 clubs, 5,067 players, 1,354 fixtures, 118 transfers). (10/10 passing)
  6. `test/calendar.test.ts`: Calendar advancing, scheduling, deadline day. (8/8 passing)
  7. `test/competition.test.ts`: League tables, tie-breakers, promotion/relegation. (10/10 passing)
  8. `test/database-integration.test.ts`: SQLite real data loading. (6/6 passing)
  9. `test/manager.test.ts`: Manager profile and human control. (6/6 passing)
  10. `test/manager-hardening.test.ts`: Concurrency and state hardening. (6/6 passing)
  11. `test/simulation.test.ts`: Match engine determinism and sensitivity. (10/10 passing)

### 6.2 Web Test Suite (`apps/web`)
Executed via `pnpm --filter @fbm/web test`:
- **Total Tests:** 41 tests across 5 test suites
- **Passed:** 41 / 41 (100%)
- **Failed:** 0
- **Suites Executed:**
  1. `test/scouting-transfers.test.ts`: Server-authoritative fog of war attribute exclusion, scout provisioning and assignments, shortlist career isolation, transfer hub finances, budget enforcement, and atomic transfer execution. (6/6 passing)
  2. `test/squad-tactics.test.ts`: Squad management, tactics pitch, player profile modal, lineup validation, AGE_VERIFICATION_REQUIRED enforcement. (17/17 passing)
  3. `test/career-backend.test.ts`: Club service, career initialization, save isolation, day advancing, mutex serialization. (10/10 passing)
  4. `test/tactics-match-simulation.test.ts`: Human lineup wiring into match simulation, high-tempo condition decay, daily recovery. (3/3 passing)
  5. `test/smoke.test.ts`: Web package smoke test. (5/5 passing)

### 6.3 Next.js Production Build
Executed via `pnpm --filter @fbm/web build`:
- **Exit Code:** 0
- **Routes Compiled:**
  - `○ /` (Static)
  - `○ /career/new` (Static)
  - `ƒ /career/[saveId]` (Dynamic)
  - `ƒ /career/[saveId]/squad` (Dynamic)
  - `ƒ /career/[saveId]/tactics` (Dynamic)
  - `ƒ /career/[saveId]/scouting` (Dynamic)
  - `ƒ /career/[saveId]/transfers` (Dynamic)
  - 10 REST API routes in `/api/careers/[saveId]/...`
- **Result:** Zero TypeScript errors, zero lint warnings, clean static/SSR generation.

---

## 7. Integrity Checklist

| Item | Requirement | Status | Verification Evidence |
| :--- | :--- | :--- | :--- |
| **Fog of War** | Server-authoritative masking; no raw attributes over the wire | **Verified** | Test confirms `exactAttributes: undefined` and absent from JSON string |
| **Shortlist Isolation** | Shortlists strictly separated by career save | **Verified** | Test confirms Save A shortlist is invisible to Save B |
| **Budget Enforcement** | Bids exceeding transfer budget rejected | **Verified** | Test verifies rejection on insufficient funds |
| **Double-Entry Ledger** | Zero money creation; fee transfer balances accounts | **Verified** | Engine ledger records debit on buyer, credit on seller, net 0 |
| **Git Checkpoint** | Clean working tree branching from `16821c3` | **Verified** | Git status checked; parent commit verified |
| **Database Integrity** | `data/fbm_core.db` pristine and uncorrupted | **Verified** | Checked out pristine SQLite core database |
| **Responsive UI** | 100% usable on mobile (390px) and desktop (1440px) | **Verified** | Screenshots 14–19 (Desktop) & 20 (Mobile) captured |

---

## 8. Conclusion

Phase 5.4 is fully implemented, verified, and ready for deployment. The recruitment, scouting, and transfer subsystems operate in harmony with the simulation engine, providing realistic football management workflows with uncompromising server-side data integrity.
