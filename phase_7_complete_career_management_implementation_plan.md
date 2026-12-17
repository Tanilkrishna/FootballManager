# Phase 7 — Complete Career Management Implementation Plan

**Project:** `C:\Projects\FBM_GAME`  
**Phase:** Phase 7 — Complete Career Management  
**Mode:** Read-Only Architectural Audit & Implementation Planning (No Phase 7 source edits authorized yet)  
**Prerequisite Frozen Baseline:** Phase 6 (`COMPLETE — PRODUCTION AND BEHAVIOR VERIFIED — FROZEN`, 307/307 TAP entries, 33 suites, 219/219 saves preserved)

---

## 1. Executive Summary

Phase 7 transforms FBM from a single-club career simulation into a persistent, multi-season, multi-club **managerial career** inside a single continuous `FootballWorld`. A human manager will maintain a persistent identity (profile, nationality, age, experience, reputation, tactical philosophy, career history, achievements, and retirement status) independent of whichever club currently employs them.

The defining architectural invariant of Phase 7 is **world continuity**: resigning, being dismissed, spending time unemployed, applying for vacancies, negotiating contracts, and switching clubs **never** creates a new `saveId` or resets `FootballWorld`. All clubs, players, fixtures, standings, transfers, financial ledgers, and AI managers continue seamlessly while human control (`world.setHumanControlled` + `humanLineups` + `metadata.clubId`) transfers atomically, restoring AI management to any vacated club.

---

## 2. Existing Architecture Audit

Audited directly across `@fbm/engine`, `@fbm/db`, and `@fbm/web`:

### 2.1 Implemented & Authoritative Systems
- **World & Human Ownership (`packages/engine/src/world/football-world.ts`):**
  - `FootballWorld` stores `_managers: Map<string, AIManager>` (keyed by `clubId`), `_humanClubs: Set<string>`, and `_humanLineups: Map<string, TeamLineup>`.
  - `setHumanControlled(clubId, isHuman)` updates `_humanClubs` and propagates to `TransferMarket.setHumanControlled(clubId, isHuman)`.
  - `advanceDay()` advances `WorldCalendar`, `TransferMarket` (including daily loans, contract expiries, AI recruitment), player recovery, and AI match preparation.
  - `advanceSeason()` concludes league standings, executes `PromotionRelegationTransition`, rolls `currentSeason`, and generates next season's league fixtures.
- **Manager Profile & AI Decision Engine (`packages/engine/src/manager/`):**
  - `ManagerProfile` (`manager-types.ts`) models `id`, `name`, `clubId`, `preferredFormations`, `tacticalPhilosophy`, mentality/pressing/line preferences, rotation/youth/risk tendencies, and substitution tendencies.
  - `ManagerProfileFactory` (`manager-profile.ts`) creates tactical profiles (`createBalancedProfile`, `createGegenpressProfile`, etc.).
  - `AIManager` (`ai-manager.ts`) and `ManagerEvaluation` (`manager-evaluation.ts`) handle squad selection, tactical alignment, and in-match adaptation.
- **Club Finances & Ledger (`packages/engine/src/transfer/financial-engine.ts`, `transfer-types.ts`):**
  - `FinancialEngine` tracks `ClubFinances` (`balanceEur`, `transferBudgetEur`, `weeklyWageBudgetEur`, `committedWeeklyWagesEur`) and `FinancialTransaction` (`WAGE_PAYMENT`, `SIGNING_BONUS`, `MISC`, `isSimulated`, `dataSource`).
  - `PlayerContract` / `ContractEngine` models player employment contracts (`startDate`, `endDate`, `weeklyWageEur`, `status`).
- **Career Persistence & Isolation (`apps/web/src/server/services/career.service.ts`, `packages/db/src/repository.ts`):**
  - `save_games` stores serialized `FootballWorld` + `careerMetadata` with optimistic CAS (`version`) and `worldRepository.saveWorldSnapshot`.
  - Stage 5 post-match lifecycle (`post_match_processing`), lease fencing, and Phase 6 interactive match sessions (`match_sessions`, `match_session_requests`) enforce strict per-career isolation and `advanceCareerDay` guards (`findActiveMatchSession`, `findPendingPostMatchFixture`).

### 2.2 Partially Implemented / Coupling Points
- **Career Metadata Coupling (`career.service.ts`, `dashboard.service.ts`):**
  - `CareerMetadata.clubId` is typed as a required `string`. `DashboardService.getDashboardData` throws if `clubId` is missing/invalid, preventing unemployed or retired states.
  - `CareerService.createCareer` registers an `AIManager` under `dto.clubId` for the human manager, conflating "human manager identity" with "club's AI manager slot".
- **Navigation (`apps/web/src/components/layout/Navbar.tsx`):**
  - Top navbar has `Dashboard`, `Squad`, `Tactics`, `Scouting`, `Transfers`, plus disabled placeholders (`Finances`, `Calendar`). There is no Career/Board/Inbox/Jobs navigation.

### 2.3 Missing Functionality
- Persistent **Human Manager Identity** independent of club (`reputation`, `experience`, `birthDate`, `employmentStatus`, `contract`, `careerHistory`, `achievements`, `retiredAt`).
- **Board Objectives & Evaluation Engine** (competition-aware expectations, progress tracking, `boardConfidence`, warnings, seasonal reviews, dismissal/renewal triggers).
- **Manager Contract & Negotiation Engine** (salary, duration, severance/compensation, renewals, resignations, terminations integrated with `FinancialEngine`).
- **Managerial Job Market & AI Manager Hiring** (vacancies from dismissals/expiries/retirements, candidate scoring, applications, interviews, offers, AI club hiring).
- **Authoritative Career Inbox / Notification System** (persisted, idempotent messages tied to simulation events).
- **Unemployed & Retired Career Modes** + **Atomic Club-Switching Transaction**.

---

## 3. Reusable Functionality Inventory

| Existing Module | Reuse in Phase 7 |
| :--- | :--- |
| `packages/engine/src/manager/manager-profile.ts` | Reuse `ManagerProfileFactory` to generate replacement `AIManager`s when a human vacates a club and to generate AI candidates in the job market. |
| `packages/engine/src/world/football-world.ts` | Reuse `setHumanControlled`, `registerManager`, `advanceDay`, `advanceSeason`, and `competitions.getStandings` for board evaluation & world continuity. |
| `packages/engine/src/transfer/financial-engine.ts` | Reuse `FinancialEngine.recordTransaction` / `ClubFinances` for manager wages, signing bonuses, and dismissal severance (`WAGE_PAYMENT` / `MISC`). |
| `packages/engine/src/transfer/transfer-types.ts` | Reuse `DataSource` (`SIMULATION_INITIALIZED` / `SIMULATED_TRANSACTION`) provenance tagging for all generated manager/board records. |
| `packages/db/src/repository.ts` | Reuse `saveWorldSnapshot` CAS, `findActiveMatchSession`, `findPendingPostMatchFixture`, and `ensure*Table` migration patterns. |
| `apps/web/src/components/layout/Navbar.tsx` | Reuse `Navbar` shell and `ClubBadge` (supporting "Unemployed / Free Agent" and "Retired" header states). |

---

## 4. Missing Functionality Inventory

1. **Engine (`@fbm/engine`):** `HumanManagerState`, `ManagerContract`, `BoardObjective`, `BoardEvaluationRecord`, `ManagerJobVacancy`, `JobApplication`, `ManagerJobOffer`, `CareerHistoryEntry`, `CareerInboxMessage`, `BoardEngine`, `ManagerContractEngine`, `JobMarketEngine`, `CareerHistoryTracker`.
2. **Database (`@fbm/db`):** Optional/minimal relational index or metadata columns if needed for career list summaries (e.g., unemployed status), while keeping the single authoritative `FootballWorld` snapshot in `save_games` as the source of truth (see Section 11).
3. **Web Services & APIs (`@fbm/web`):** `ManagerCareerService`, `BoardService`, `JobMarketService`, `InboxService`, updates to `CareerService` & `DashboardService`, and `/api/careers/[saveId]/...` routes.
4. **Frontend (`@fbm/web`):** Manager Profile & History, Board Room & Contract, Job Centre & Applications, Career Inbox, Unemployed Dashboard, Retirement Summary.

---

## 5. Final Architectural Design

- **Single Source of Truth:** All Phase 7 simulation state (`humanManager`, `boardState`, `jobMarket`, `careerHistory`, `inbox`) lives inside `SerializedWorldState` (in `FootballWorld`), serialized atomically in `save_games.payload_json` under existing optimistic CAS (`version`).
- **Why Snapshot-First Persistence:** Manager state, board confidence, club finances, competition standings, AI managers, and calendar dates must advance **atomically** in `advanceDay()`, `processPostMatch()`, and `switchClub()`. Storing board confidence or employment in separate relational tables would risk split-brain state if a snapshot CAS rollback occurred.
- **Provenance & Data Integrity:** Human manager profiles, board objectives, contracts, and AI managerial appointments are explicitly tagged `isSimulated: true`, `dataSource: 'SIMULATION_INITIALIZED' | 'SIMULATED_TRANSACTION'`, preserving `data/fbm_core.db` real-world provenance boundaries.

---

## 6. Manager Employment State Machine

```text
EMPLOYED (Security: SECURE | UNDER_REVIEW | UNDER_PRESSURE | AT_RISK)
   ├── [Resign / Contract Expired without Renewal] ──> UNEMPLOYED
   ├── [Board Dismissal (confidence < threshold after review)] ──> UNEMPLOYED
   ├── [Accepted New Club Offer while employed] ──> EMPLOYED (new club, atomic switch)
   └── [Retire] ──> RETIRED (terminal)

UNEMPLOYED
   ├── [Accepted Club Offer] ──> EMPLOYED (new club, atomic switch)
   └── [Retire] ──> RETIRED (terminal)

RETIRED (terminal — calendar/match actions disabled; Career Legacy & Hall of Fame view)
```

- **Separation of Concerns:** `employmentStatus` (`'EMPLOYED' | 'UNEMPLOYED' | 'RETIRED'`) is strictly separated from `jobSecurity` (`'SECURE' | 'UNDER_REVIEW' | 'UNDER_PRESSURE' | 'AT_RISK' | null`). `DISMISSED` is treated as an **employment termination event** recorded in `CareerHistoryEntry.exitReason` (with the `ManagerContract` marked `'TERMINATED'`, `employmentStatus` set to `'UNEMPLOYED'`, and `jobSecurity` set to `null`), never as an enduring job-security status.
- **Single Authoritative Employment & Club Ownership:** At most one active `ManagerContract` and at most one human-controlled club (`world._humanClubs.size <= 1`) can exist at any time.
- **Lifecycle Guard:** Resignation, dismissal, club switching, and retirement are **blocked** if `findActiveMatchSession(saveId)` or `findPendingPostMatchFixture(saveId)` is non-null, preserving Stage 5 and Phase 6 invariants.

---

## 7. Board Evaluation Architecture

- **Club-Specific Objective Generation:** Generated at season start or upon club appointment based on club `reputation`, squad average OVR vs league peers, `ClubFinances`, and active competitions:
  - *League Performance:* e.g., Title Challenge / Top 4 / Mid-Table Finish / Avoid Relegation (mandatory, `HIGH`/`CRITICAL` priority).
  - *Domestic & Continental Cups:* Target round derived from club reputation tier.
  - *Financial & Wage Discipline:* Maintain `committedWeeklyWagesEur <= weeklyWageBudgetEur` and positive/bounded `balanceEur`.
  - *Youth / Squad Development:* Minutes or appearances for U21/youth players (optional/medium priority).
- **Evaluation Cadence & Idempotency:**
  - Evaluated at deterministic intervals (monthly + end-of-season), keyed by `lastEvaluatedDate` (`YYYY-MM-DD`) so repeated ticks or reloads never double-apply confidence deltas or duplicate warnings. Never fires a manager after a single defeat.
  - `boardConfidence` (`0–100`, initialized at `60` on appointment) moves deterministically using weighted deltas: league position vs expected rank, recent 5-match form, financial compliance, and objective progress.
  - Thresholds: `>= 65` `SECURE`, `45–64` `UNDER_REVIEW`, `30–44` `UNDER_PRESSURE` (board warning inbox message), `15–29` `AT_RISK` (formal board meeting / ultimatum), `< 15` (after minimum grace period of 8 league matches or 60 days) -> triggers **Dismissal Termination Event** (`employmentStatus = 'UNEMPLOYED'`, `jobSecurity = null`, `contract.status = 'TERMINATED'`, `exitReason = 'DISMISSED'`).
- **Seasonal Review & Renewals:** At season end (or within final 6 months of contract when `boardConfidence >= 55`), board offers a `ManagerContract` renewal.

---

## 8. Contract and Job-Market Architecture

- **Manager Contracts (`ManagerContract`):**
  - Fields: `id`, `managerId`, `clubId`, `startDate`, `endDate`, `weeklyWageEur`, `signingBonusEur`, `releaseCompensationPct`, `status` (`ACTIVE | EXPIRING | EXPIRED | TERMINATED`).
  - Integrates with `FinancialEngine`: weekly manager salary is recorded once per 7-day payroll tick keyed by `lastPayrollDate` (zero duplicate deductions) as a `WAGE_PAYMENT` / `MISC` ledger entry, and early board dismissal pays balanced deterministic severance compensation (`MISC` debit on club finances, bounded to prevent insolvency) when `balanceEur` supports it.
- **Job Market (`JobMarketEngine`):**
  - Vacancies arise organically from: AI club underperformance/sackings (evaluated monthly), AI manager contract expiries/retirements, or human resignation/dismissal.
  - Each `ManagerJobVacancy` records `clubId`, `competitionId`, `minReputation`, `offeredWageRange`, `targetObjectivesPreview`, `openedDate`, `status` (`OPEN | INTERVIEWING | FILLED | CLOSED`).
  - Human manager can apply (`submitApplication`); suitability is scored deterministically from `manager.reputation`, `club.reputation`, past trophies/promotions, and tactical alignment.
  - Passing suitability triggers an interview (`INTERVIEW_SCHEDULED`) and deterministic club `ManagerJobOffer` with explicit `expiresDate` (`YYYY-MM-DD`), eligibility validation (`employmentStatus !== 'RETIRED'`, `offer.status === 'PENDING'`, `currentDate <= expiresDate`, vacancy still `OPEN`), and negotiable salary/duration. Expired offers transition automatically to `'EXPIRED'` during `advanceDay()`.
  - AI clubs also evaluate and hire available AI managers if the human does not apply or declines within the vacancy window.

---

## 9. Club-Switching Transaction Design

Executed atomically inside `CareerService` + `FootballWorld.switchHumanClub(newClubId, newContract)` and persisted via `worldRepository.saveWorldSnapshot` (CAS `expectedVersion`):

1. **Pre-Flight Guards:** Verify `findActiveMatchSession(saveId) === null` and `findPendingPostMatchFixture(saveId) === null`. Verify `humanManager.employmentStatus !== 'RETIRED'` and valid accepted `ManagerJobOffer` for `newClubId`.
2. **Vacate Previous Club (if `oldClubId !== null`):**
   - `world.setHumanControlled(oldClubId, false)` (clears `_humanClubs` and `TransferMarket` human lock).
   - Delete `oldClubId` from `world._humanLineups`.
   - Restore AI management: if no AI manager exists for `oldClubId`, generate and register a deterministic `AIManager` via `ManagerProfileFactory`.
   - Close previous `CareerHistoryEntry` (`endDate`, final record, `exitReason: 'RESIGNED' | 'DISMISSED' | 'HIRED_AWAY'`).
3. **Assume Control of `newClubId`:**
   - Terminate/replace `newClubId`'s outgoing `AIManager` (opening/closing any AI vacancy record).
   - `world.setHumanControlled(newClubId, true)`.
   - Update `humanManager.currentClubId = newClubId`, `employmentStatus = 'EMPLOYED'`, `currentContract = newContract`, `jobSecurity = 'SECURE'`.
   - Generate initial `BoardObjective[]` for `newClubId`, open new `CareerHistoryEntry`, and post appointment `CareerInboxMessage`.
   - Update `careerMetadata.clubId = newClubId` (for save summary & dashboard).
4. **Atomic Persist:** Single `worldRepository.saveWorldSnapshot` call with `expectedVersion`. On CAS conflict, zero partial writes occur.

---

## 10. Unemployed Career Progression

- When `employmentStatus === 'UNEMPLOYED'`, `careerMetadata.clubId = null`.
- `DashboardService.getDashboardData` returns an **Unemployed Manager** payload (`club: null`, `nextFixture: null`, `standings: []` or followed league standings, plus active `vacancies`, `applications`, `offers`, and `inbox`).
- `CareerService.advanceCareerDay` continues to advance `FootballWorld` normally (AI matches, transfers, standings, seasonal transitions, job market ticks, interview/offer responses) without requiring a controlled club.
- Matchday, Squad, Tactics, Scouting, and Transfers routes gracefully show an "Unemployed — Visit Job Centre" state rather than crashing.

---

## 11. Data Models and Migration Strategy

- **Authoritative Storage:** Extend `SerializedWorldState` with optional `careerState?: SerializedCareerManagementState`:
  - `humanManager: HumanManagerProfile`
  - `boardStateByClub` / active `boardState: BoardState | null`
  - `jobMarket: SerializedJobMarketState`
  - `careerHistory: CareerHistoryEntry[]`
  - `inbox: CareerInboxMessage[]`
- **Legacy Save Migration (Zero Destructive DB Changes & Zero Historical Fabrication):**
  - When loading any of the 219 existing `fbm_core.db` saves (where `careerState` is `undefined`), a pure deterministic **lazy hydrator** (`hydrateLegacyCareerState(world, metadata)`) synthesizes the current active `HumanManagerProfile`, `ManagerContract` starting from `world.currentDate`, initial `BoardObjective[]`, and welcome `CareerInboxMessage` from `metadata` and `world.clubs` without fabricating unrecorded past trophies, past employment stints, or historical board reviews, and without touching `data/fbm_core.db`.
- **Save List Summary:** `save_games.club_id` / `CareerSaveSummary` updated to handle `clubId: '' | null` ("Free Agent" / "Retired") cleanly.

---

## 12. Proposed Files and Modules

- **Engine (`packages/engine/src/`):**
  - `career/career-types.ts` (Manager identity, contracts, board objectives, job market, inbox, history types)
  - `career/board-engine.ts` (Objective generation, confidence evaluation, warnings, dismissals, renewals)
  - `career/manager-contract-engine.ts` (Contract creation, renewal, negotiation, severance)
  - `career/job-market-engine.ts` (Vacancies, AI hiring, human applications, interviews, offers)
  - `career/career-history-tracker.ts` (Stints, matches, W/D/L, trophies, promotions/relegations, reputation updates)
  - `career/inbox-engine.ts` (Idempotent event-keyed career notifications)
- **Web Services (`apps/web/src/server/services/`):**
  - `manager-career.service.ts` (Profile, contract actions, resign, retire, club switching)
  - `board.service.ts` (Board room state, confidence breakdown, contract renewal response)
  - `job-market.service.ts` (Browse vacancies, apply, interview, accept/reject offers)
  - `inbox.service.ts` (List, mark read, unread count)
- **Frontend (`apps/web/src/app/career/[saveId]/`):**
  - `board/page.tsx` (Board Room, Objectives, Confidence, Contract & Renewal/Resign)
  - `jobs/page.tsx` (Job Centre, Vacancies, Applications, Offers)
  - `inbox/page.tsx` (Career Inbox)
  - `profile/page.tsx` (Manager Profile, Reputation, Career History, Trophies, Retire)

---

## 13. API Contracts

All endpoints under `/api/careers/[saveId]/...` enforce `saveId` isolation and CAS/lifecycle guards:
- `GET /api/careers/[saveId]/manager` — Manager profile, employment status, contract, reputation, career history, achievements.
- `POST /api/careers/[saveId]/manager/resign` — Resign from current club (blocked if active match session or pending post-match).
- `POST /api/careers/[saveId]/manager/retire` — Retire from management (terminal state).
- `GET /api/careers/[saveId]/board` — Board objectives, confidence score, security status, evaluation history, pending renewal offer.
- `POST /api/careers/[saveId]/board/contract/respond` — Accept/negotiate/decline board renewal offer.
- `GET /api/careers/[saveId]/jobs` — Open managerial vacancies, active applications, pending offers.
- `POST /api/careers/[saveId]/jobs/[vacancyId]/apply` — Submit application for a vacancy.
- `POST /api/careers/[saveId]/jobs/offers/[offerId]/respond` — Accept (triggers atomic club switch) or decline job offer.
- `GET /api/careers/[saveId]/inbox` & `POST /api/careers/[saveId]/inbox/[messageId]/read` — Read/acknowledge career messages.

---

## 14. Frontend Component Architecture

- **Navbar Integration (`Navbar.tsx`):** Keep top-level bar uncluttered by grouping Phase 7 routes cleanly (`Board`, `Jobs`, `Inbox` with unread badge, and Manager Profile link on the manager pill), and adapting links when `employmentStatus` is `UNEMPLOYED` or `RETIRED`.
- **Dashboard (`dashboard/page.tsx`):**
  - *Employed:* Add compact Board Confidence & Inbox Summary cards alongside existing widgets.
  - *Unemployed:* Dedicated Unemployed Manager Dashboard showing Free Agent banner, Advance Day controls, active Applications/Offers, and quick link to Job Centre.
  - *Retired:* Career Legacy & Hall of Fame summary (read-only).
- **UI States:** Explicit loading, empty (no vacancies/messages), error (CAS conflict / matchday gate active), and terminal (`RETIRED`) states on every new page.

---

## 15. Implementation Dependency Order

1. **Step 1 — Engine Domain & State (`@fbm/engine`):** `career-types.ts`, `board-engine.ts`, `manager-contract-engine.ts`, `job-market-engine.ts`, `career-history-tracker.ts`, `inbox-engine.ts`, plus `FootballWorld` integration (`switchHumanClub`, `advanceDay` hooks, `advanceSeason` hooks, lazy legacy hydration).
2. **Step 2 — Engine Unit & Determinism Tests:** Full Phase 7 engine test suite (state machine, board math, contracts, job market, club switching, career history, retirement).
3. **Step 3 — Web Services & API Routes (`@fbm/web`):** `manager-career.service.ts`, `board.service.ts`, `job-market.service.ts`, `inbox.service.ts`, `DashboardService` & `CareerService` unemployed/switch support, API route handlers.
4. **Step 4 — Frontend Pages & Navbar (`@fbm/web`):** `board`, `jobs`, `inbox`, `profile`, `Navbar` & `Dashboard` updates.
5. **Step 5 — Integration, Migration, Browser E2E & Full Regression:** Multi-season & club-switching integration tests, legacy 219-save hydration tests, headless Chrome E2E, full workspace regression (`307+` baseline + Phase 7 tests).

---

## 16. Comprehensive Verification Plan

- **Engine Tests:** Manager identity persistence, deterministic board objective generation & evaluation, anti-single-loss dismissal guard, contract wage/severance integration with `FinancialEngine`, AI job market hiring, atomic club switch, unemployed progression, career history & trophy non-double-counting, retirement terminal lock.
- **Backend & DB Tests:** CAS concurrency on club switch / contract response / job offer acceptance, lifecycle gate blocking resignation/switch during active `match_sessions` or pending `post_match_processing`, notification idempotency across retries/reloads, cross-career isolation, legacy 219-save hydration on isolated `fbm_core.db` copy.
- **Browser E2E & Regression:** Production `next start` headless Chrome test covering Board Room -> Inbox -> Resign -> Unemployed Advance Day -> Apply & Accept Offer -> Club Switch -> Verify World Continuity -> Retire, plus full workspace regression (`307/307` Phase 6 baseline + Phase 7).

---

## 17. Acceptance Criteria

1. Human manager identity persists independently of club across multiple clubs and seasons.
2. Changing clubs preserves `saveId`, `FootballWorld`, players, fixtures, standings, transfers, and financial ledgers, and restores AI management to the vacated club.
3. Board objectives, confidence, warnings, renewals, and dismissals are deterministic, explainable, and persisted.
4. Job market generates realistic vacancies, evaluates applications, and supports AI and human hiring.
5. Unemployed and retired modes function cleanly without crashing dashboard/navigation or forcing a new save.
6. All Stage 5 & Phase 6 invariants (`307/307` baseline, `fbm_core.db` untouched, 219 saves preserved) remain 100% intact.

---

## 18. Risks and Genuine Open Design Decisions

| Topic | Risk / Decision | Recommended Resolution |
| :--- | :--- | :--- |
| **Severance vs Club Bankruptcy** | Paying full remaining contract on dismissal could bankrupt small clubs. | Cap dismissal severance at a configurable percentage (e.g., 50% of remaining contract or 26 weeks max) and never block dismissal if club balance is low. |
| **Vacancy Frequency** | Too many or too few AI sackings distort the job market. | Evaluate AI board confidence monthly with a 10–15% annual turnover target across active leagues, seeded deterministically. |
| **Manager Wage Accounting** | Weekly payroll ticks could drift from `FinancialEngine` player wages. | Record manager salary as a distinct `WAGE_PAYMENT` / `MISC` ledger entry without mutating `committedWeeklyWagesEur` (which tracks player wages). |

---

## 19. Preservation of Frozen Architectural Boundaries

- **Stage 5 Post-Match Lifecycle & Fencing:** Preserved untouched; club switching/resignation/retirement are gated behind `findPendingPostMatchFixture === null`.
- **Phase 6 Interactive Matchday & Concurrency:** Preserved untouched; `match_sessions`, `match_session_requests`, and `findActiveMatchSession` guards remain authoritative.
- **Protected Core Database:** `data/fbm_core.db` (SHA-256 `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`, `219` saves, `0` FK violations) remains strictly read-only.
