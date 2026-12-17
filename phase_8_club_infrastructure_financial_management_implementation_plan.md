# Phase 8 — Club Infrastructure, Financial Management & Final Release Readiness Implementation Plan

**Project:** `C:\Projects\FBM_GAME`  
**Phase:** Phase 8 — Club Infrastructure, Financial Management & Final Release Readiness (**FINAL DEVELOPMENT PHASE — No Phase 9**)  
**Mode:** Read-Only Architectural Audit & Implementation Planning (No Phase 8 source edits authorized yet)  
**Prerequisite Frozen Baseline:** Phase 7 (`COMPLETE — PRODUCTION AND BEHAVIOR VERIFIED — FROZEN`, 317/317 TAP entries, 36 suites, 219/219 saves preserved)  
**Target Milestone Completion Record (Post-Verification):** `FBM_GAME — VERSION 1.0 — DEVELOPMENT COMPLETE`

---

## 1. Executive Summary

Phase 8 is the **final development milestone** for `FBM_GAME`. There will be no Phase 9. Accordingly, Phase 8 encompasses both its planned club infrastructure and financial management systems and the **final integration, defect resolution, performance optimization, usability, stability, documentation, and release-readiness verification** of the entire game across all eight development phases.

On the gameplay and domain side, Phase 8 transforms clubs inside `FootballWorld` from squad-and-fixture containers into complete, persistent football organizations. Managers will oversee multi-stream club finances and cash-flow forecasts, employ coaching/medical/analysis/recruitment staff (reusing existing `Scout` infrastructure), run weekly training schedules and individual development plans, manage youth academy intakes and promotions, operate stadiums (attendance, ticket pricing, matchday revenue, expansions), and request board approval for facility and budget investments.

Every Phase 8 subsystem extends existing authoritative engines (`FinancialEngine`, `ScoutingEngine`, `PlayerProgressionEngine`, `RecoveryEngine`, `InjuryEngine`, `BoardEngine`, `ManagerContractEngine`) and persists atomically inside `SerializedWorldState` (`save_games.payload_json`) with strict idempotent event keys, zero retroactive debt on legacy saves, and full preservation of `data/fbm_core.db`.

On the release-readiness side, Phase 8 resolves outstanding critical defects (including supported abandoned knockout fixture administration and any unfinished/disabled frontend controls), optimizes performance and memory for an **Intel Core i5-1135G7 / 8 GB RAM** target environment, verifies multi-season managerial progression end-to-end on desktop and mobile viewports, reproduces the `317/317` baseline plus Phase 8 suites, validates all `219/219` legacy saves, and delivers installation, configuration, and user documentation for **Version 1.0**.

---

## 2. Existing Architecture Audit

Audited directly across `@fbm/engine`, `@fbm/db`, and `@fbm/web`:

### 2.1 Existing Authoritative & Completed Systems
- **Financial Ledger & Installments (`packages/engine/src/transfer/financial-engine.ts`, `transfer-types.ts`):**
  - `FinancialEngine` tracks `ClubFinances` (`balanceEur`, `transferBudgetEur`, `weeklyWageBudgetEur`, `committedWeeklyWagesEur`, `transferSpendingSeasonEur`, `transferIncomeSeasonEur`), `FinancialTransaction` (`TRANSFER_FEE`, `WAGE_PAYMENT`, `SIGNING_BONUS`, `AGENT_FEE`, `LOAN_FEE`, `PRIZE_MONEY`, `SPONSORSHIP`, `MATCHDAY_INCOME`, `MISC`), `ScheduledInstallment` (`processInstallments`), `awardPrizeMoney`, `applyRelegationFinancialImpact`, and `checkFinancialSustainability` (`HEALTHY | STABLE | DEBT_CONCERN | INSOLVENT`).
- **Scouting Staff (`packages/engine/src/scouting/scouting-types.ts`, `scouting-engine.ts`):**
  - `Scout` already models `id`, `name`, `clubId`, `judgingAbility`, `judgingPotential`, `adaptability`, `nationality`, `salaryWeeklyEur`, `activeAssignmentId`, `isGeneratedStaff`, `provenance: 'SIMULATION_GENERATED_STAFF'`.
- **Player Progression, Recovery & Injuries (`packages/engine/src/progression/`, `calendar/recovery-engine.ts`, `injury/`):**
  - `PlayerProgressionEngine` computes match XP, age multipliers (`DEVELOPMENT` <= 21 through `DECLINE` 34+), and asymptotic potential headroom damping (`potentialRating - overallRating`).
  - `RecoveryEngine` handles daily condition recovery, chronic fatigue dissipation, and inactivity `matchSharpness` decay.
  - `InjuryEngine` handles granular match injuries and daily healing ticks (`advanceHealing`).
  - Stage 5 `PostMatchProcessingService` owns post-match condition, progression, injury, and disciplinary mutations.
- **Club & Stadium Persistence (`packages/db/prisma/schema.prisma`):**
  - `Club` already stores `trainingFacilities` (1–100), `youthFacilities` (1–100), `stadiumId`, `balanceEur`, `transferBudgetEur`, `weeklyWageBudgetEur`.
  - `Stadium` already stores `id`, `name`, `capacity`, `city`, `country`, `latitude`, `longitude`.
- **Phase 7 Governance & Financial Obligations (`packages/engine/src/career/`):**
  - `BoardEngine` evaluates financial management (20% weight) including `committedWeeklyWagesEur + managerWeeklyWageEur`.
  - `ManagerContractEngine` tracks `processedPayrollWeeks` and `outstandingObligations` (`FinancialObligationRecord`).
- **Fixture & Match Session Lifecycle (`packages/engine/src/types/index.ts`, `packages/db/src/repository.ts`):**
  - `FixtureStatus` and `match_sessions.status` support `'ABANDONED'` alongside `'COMPLETED'` and active states, with lock-conflict guards in `acquireSimulationLock`.

### 2.2 Partially Implemented / Missing Functionality & Outstanding Final-Phase Gaps
- **Finances:** `MATCHDAY_INCOME`, `SPONSORSHIP`, broadcasting revenue, debt/loan servicing, facility maintenance, and multi-month cash-flow forecasting are not yet generated by daily/matchday ticks.
- **Staff:** Only `Scout` exists; coaching, medical, fitness, youth, and performance analysis staff are missing.
- **Training & Youth Academy:** No weekly training schedules, individual development plans, tactical familiarity, or deterministic youth academy intake/promotion pipeline exist.
- **Facilities & Stadium Operations:** `Club.trainingFacilities`, `Club.youthFacilities`, and `Stadium.capacity` are static read-only fields; no attendance/ticket pricing, medical/analysis facilities, upgrade projects, or board infrastructure requests exist.
- **UI Navigation (`Navbar.tsx`) & Controls:** Currently links `Dashboard`, `Squad`, `Tactics`, `Scouting`, `Transfers`, `Board`, `Jobs`, `Inbox`, `Profile` (no `Finances`, `Staff`, `Training`, `Academy`, or `Infrastructure` pages). Existing pages must also be audited for any previously disabled features, unfinished buttons, or non-functional gameplay controls.
- **Abandoned Knockout Fixture Administration:** Knockout/cup fixtures marked `'ABANDONED'` require deterministic administrative resolution under supported competition rules so bracket progression, tie-breaking, and season advancement never stall.
- **Performance, Memory & Save Growth Verification:** Deserialization, daily/seasonal simulation cost, DB query indexing/transaction duration, heap/RSS memory bounds, frontend rendering cost, and multi-season `save_games.payload_json` size growth must be profiled and bounded for Intel Core i5-1135G7 / 8 GB RAM hardware.
- **Release Documentation:** Version 1.0 installation, configuration, backup/safeguards, and user gameplay documentation are not yet finalized.

---

## 3. Reusable Functionality Inventory

| Existing Module | Phase 8 Reuse |
| :--- | :--- |
| `FinancialEngine` & `TransactionType` | Reuse `recordTransaction`, `ScheduledInstallment`, `awardPrizeMoney`, `checkFinancialSustainability`, and existing `MATCHDAY_INCOME`, `SPONSORSHIP`, `WAGE_PAYMENT`, `MISC` types. |
| `Scout` & `ScoutingEngine` | Reuse `Scout` directly for recruitment staff rather than duplicating a second scout entity. |
| `PlayerProgressionEngine` | Reuse `calculateAgeMultiplier`, `calculatePotentialHeadroomMultiplier`, and `calculateOvr` for bounded training development. |
| `RecoveryEngine` & `InjuryEngine` | Reuse condition ceiling, chronic fatigue, sharpness, and healing rates, applying bounded staff/facility modifiers. |
| `Club` & `Stadium` DB models | Reuse `Club.trainingFacilities`, `Club.youthFacilities`, and `Stadium.capacity` as authoritative starting baselines. |
| `BoardEngine` & `InboxEngine` | Reuse board confidence/financial position and idempotent inbox notifications for infrastructure approvals and budget warnings. |
| `CompetitionEngine` & `match_sessions` | Reuse existing competition rule definitions and `acquireSimulationLock` / `match_sessions` lifecycle for abandoned knockout fixture resolution. |

---

## 4. Missing Functionality Inventory

1. **Engine (`@fbm/engine/src/club/` & Competition Resolution):** `OrganizationFinanceEngine` (cash-flow forecasting, recurring revenues/expenses, debt/obligations, regulation checks), `StaffEngine` (coaching/medical/analysis staff, contracts, payroll, gameplay modifiers), `TrainingEngine` (weekly schedules, individual focus, workload/sharpness/familiarity), `YouthAcademyEngine` (youth squad, intake generation, promotions, homegrown tracking), `InfrastructureEngine` (facilities, stadium matchday operations, upgrade projects, board approval requests), and supported abandoned knockout fixture administrative resolution.
2. **Web Services & APIs (`@fbm/web`):** `FinancesService`, `StaffService`, `TrainingService`, `AcademyService`, `InfrastructureService`, and `/api/careers/[saveId]/finances|staff|training|academy|infrastructure/...` routes.
3. **Frontend (`@fbm/web`):** `finances`, `staff`, `training`, `academy`, and `infrastructure` pages integrated cleanly into `Navbar.tsx` under a compact `Club` / `Operations` menu or tab group, plus resolution of any previously disabled or non-functional controls across existing pages and full desktop/mobile responsiveness.
4. **Release & Documentation Deliverables:** Performance/memory profiling & optimization pass, multi-season end-to-end verification, Version 1.0 installation/configuration/user documentation, and the Final Release Acceptance Report.

---

## 5. Financial Architecture

- **Authoritative Extension of `FinancialEngine`:** Do NOT create a separate ledger. Extend `FinancialEngine` / `ClubFinances` with:
  - `managerAndStaffWeeklyWagesEur` (separate from `committedWeeklyWagesEur`, which remains player-only).
  - `debtBalanceEur` and `debtWeeklyRepaymentEur` (optional club loans/obligations).
  - `ticketPriceEur` and `seasonTicketHolders`.
  - `sponsorshipAnnualEur` and `broadcastingAnnualEur` (explicitly tagged `SIMULATION_INITIALIZED` when derived from `club.reputation` and competition tier).
- **Provenance Distinction:** Verified DB `balanceEur` / `transferBudgetEur` / `weeklyWageBudgetEur` / `Stadium.capacity` remain intact; simulation-derived sponsorship, broadcasting, and matchday ticket models are explicitly tagged `isSimulated: true`, `dataSource: 'SIMULATION_INITIALIZED' | 'SIMULATED_TRANSACTION'`.
- **Idempotency:** Every recurring revenue/expense (matchday gate receipts `gate_<fixtureId>`, monthly sponsorship `spon_<clubId>_<YYYY-MM>`, weekly staff payroll `staff_pay_<clubId>_w<bucket>`, facility maintenance `maint_<clubId>_<YYYY-MM>`) uses stable `processedEventKeys` / `referenceId` guards so repeated ticks or reloads never double-credit or double-deduct.

---

## 6. Revenue and Expense Models

### 6.1 Revenue Streams
- **Matchday Ticket Income (`MATCHDAY_INCOME`):** Credited on home fixtures (post-match or matchday tick) using `attendance * ticketPriceEur * (1 - awayShareOrTaxPct)`.
- **Season Ticket Income (`MATCHDAY_INCOME` / `SPONSORSHIP`):** Credited once per season-start window (`season_<clubId>_<season>`) based on `seasonTicketHolders` and `ticketPriceEur`.
- **Sponsorship & Commercial (`SPONSORSHIP`):** Paid monthly (`1/12` of `sponsorshipAnnualEur`), scaled by `club.reputation` and stadium/commercial tier.
- **Broadcasting & Prize Money (`PRIZE_MONEY`):** Monthly/seasonal competition distributions scaled by league tier and final standings via `FinancialEngine.awardPrizeMoney`.
- **Existing Transfer & Loan Income:** Preserved untouched in `FinancialEngine`.

### 6.2 Expenditure Streams
- **Player, Manager & Staff Wages (`WAGE_PAYMENT`):** Weekly deductions keyed by week bucket; total personnel cost = `committedWeeklyWagesEur + managerWeeklyWageEur + staffWeeklyWagesEur`.
- **Stadium Operating & Facility Maintenance (`MISC`):** Monthly upkeep scaled by `stadium.capacity` and facility levels (`1–100`).
- **Infrastructure & Academy Investments (`MISC`):** Upfront or staged construction payments deducted only upon board approval.
- **Debt & Severance Obligations (`MISC`):** Scheduled repayments of `debtBalanceEur` and `FinancialObligationRecord` settlements when liquidity permits.

### 6.3 Financial Forecasting
- **Monthly & Seasonal Cash-Flow Forecast:** Pure deterministic projection computed on demand from:
  - *Committed Outflows:* `(committedWeeklyWagesEur + managerWeeklyWageEur + staffWeeklyWagesEur) * weeks` + scheduled `installments` (`BUYER`) + active `outstandingObligations` + facility maintenance + active construction payments.
  - *Projected Inflows (flagged as Forecast / Uncertain):* Expected home matchday gate receipts, monthly sponsorship, scheduled `installments` (`SELLER`), and conservative broadcasting baseline.
- **Risk Classification:** `HEALTHY`, `STABLE`, `TIGHT_CASHFLOW`, `FFP_WATCH`, `INSOLVENT`.

---

## 7. Financial Regulation Strategy

- **Competition- & Season-Versioned Rules (`FinancialRegulationConfig`):**
  - Rules are keyed by `competitionId` and `season` (never applying one league's rules universally to all competitions).
  - *Example Supported Models:* Squad Cost Ratio cap (`totalPersonnelWages / projectedAnnualRevenue <= ratio`, e.g., UEFA/top-tier style soft/hard warning) and 3-season rolling net-loss / wage-budget compliance check.
  - *Unsupported Real-World Legal Sanctions:* Complex legal/tribunal points deductions or external accounting restatements are explicitly documented as unsupported; breaches trigger deterministic **Board Warnings**, **Transfer/Wage Budget Freezes**, or **Registration Wage Caps** rather than fabricated legal proceedings.

---

## 8. Staff Employment Architecture

- **Unified Staff Model (`ClubStaffMember`):**
  - Roles: `'ASSISTANT_MANAGER' | 'FIRST_TEAM_COACH' | 'GK_COACH' | 'FITNESS_COACH' | 'YOUTH_COACH' | 'HEAD_PHYSIO' | 'SPORTS_SCIENTIST' | 'PERFORMANCE_ANALYST'` (plus existing `Scout` in `ScoutingEngine` exposed in the unified Staff UI).
  - Attributes (`1–100`): `coachingTechnical`, `coachingTactical`, `coachingFitness`, `coachingGoalkeeping`, `coachingYouth`, `medicalCare`, `tacticalAnalysis`, `manManagement`.
  - Contract fields: `id`, `clubId`, `role`, `name`, `nationality`, `weeklyWageEur`, `contractEndDate`, `isGeneratedStaff: true`, `provenance: 'SIMULATION_GENERATED_STAFF'`.
- **Capacity & Market:** Each club has role slots (expandable via facilities/board approval), deterministic free-agent staff candidates, hiring/negotiation, renewal, and termination (using `ManagerContractEngine` severance helpers).
- **Measurable Gameplay Effects (Bounded):**
  - *Coaching Staff:* `+0%` to `+20%` training XP multiplier by focus area and faster tactical familiarity gain.
  - *Fitness & Medical Staff:* `+0%` to `+15%` daily condition/fatigue recovery rate and `-0%` to `-15%` injury recovery days (bounded so players cannot become immune to fatigue/injury).
  - *Youth Coaches:* `+0%` to `+15%` youth intake quality/readiness modifier.
  - *Performance Analysts:* Pre-match tactical preparation insight accuracy.

---

## 9. Youth Academy Architecture

- **Academy Squad & Intake:**
  - Separate `AcademyPlayer` / `youthSquad` pool per club (ages 15–18) with explicit `isSynthetic: true`, `provenance: 'SIMULATION_GENERATED_YOUTH'` (never modifying `data/fbm_core.db` real players).
  - **Annual Youth Intake:** Triggered deterministically once per season (keyed by `intake_<clubId>_<season>`) using `DeterministicPRNG`, scaled by `club.youthFacilities`, `youthRecruitmentLevel`, and `YOUTH_COACH` rating without inflating every prospect to 90+ potential.
- **Development, Promotion & Release:**
  - Youth players train under youth coaches, can be assigned individual development focuses, and can be **Promoted to First Team** (creates a `SimPlayer` in `world.players` with a youth/pro contract and homegrown club history, respecting `RegistrationEngine` U21 rules) or **Released** cleanly.

---

## 10. Training and Development Integration

- **Weekly Training Schedule (`TrainingSchedule`):**
  - Configurable weekly slots (e.g., `TACTICAL`, `TECHNICAL`, `PHYSICAL`, `RECOVERY`, `REST`, `MATCH_PREP`), automatically respecting fixture dates (no heavy physical training on matchdays or day-before-match).
- **Coherent Integration with Existing Engines:**
  - *Condition & Fatigue:* Heavy physical/tactical sessions slightly reduce daily recovery (`RecoveryEngine`) or add minor fatigue; `RECOVERY`/`REST` sessions boost fatigue dissipation.
  - *Match Sharpness & Tactical Familiarity:* Training maintains `matchSharpness` for bench/rotation players and builds `tacticalFamiliarity` (`0–100`) for the active formation.
  - *Progression Ownership:* Daily training accumulates bounded `trainingXp` toward attribute growth (respecting `PlayerProgressionEngine.calculatePotentialHeadroomMultiplier` and `calculateAgeMultiplier`), while Stage 5 `PostMatchProcessingService` remains the sole owner of post-match lifecycle mutations.

---

## 11. Club Facilities and Stadium Architecture

- **Club Facilities (`ClubInfrastructureState`):**
  - Seeded from `Club.trainingFacilities` and `Club.youthFacilities`, plus simulation-initialized `youthRecruitment` (1–100), `medicalFacilities` (1–100), `analysisFacilities` (1–100), and `scoutingNetworkLevel` (1–100).
  - Tracks active `FacilityUpgradeProject` (`facilityType`, `fromLevel`, `toLevel`, `costEur`, `startDate`, `completionDate`, `status: 'IN_PROGRESS' | 'COMPLETED'`).
- **Stadium Operations (`StadiumOperationsState`):**
  - Seeded from `Stadium.capacity` (never exceeding `Stadium.capacity` on attendance).
  - **Attendance Formula:** Deterministic function of `stadium.capacity`, `club.reputation`, `opponent.reputation`, `competition.reputation`, recent home form, match importance, and `ticketPriceEur` elasticity.
  - Supports `STADIUM_EXPANSION` projects (requires board approval, funding, and construction duration).

---

## 12. Board Governance

- **Board Requests (`BoardRequest`):**
  - Supported request types: `INCREASE_TRANSFER_BUDGET`, `INCREASE_WAGE_BUDGET`, `EXPAND_STAFF_CAPACITY`, `UPGRADE_FACILITY`, `EXPAND_STADIUM`.
  - **Evaluation Policy:** Deterministic check against `clubFinances.balanceEur`, `outstandingObligations`, `financialSustainability`, `boardState.confidence`, and project cost. Rejects requests that would breach minimum cash reserves or safety thresholds — users cannot bypass financial constraints via board requests.

---

## 13. AI Club Operations

- **Performance & Scalability:** To avoid expensive daily loops over 100+ clubs and 5,000+ players:
  - AI training uses lightweight club-level weekly presets (no per-player daily UI overhead).
  - AI staff hiring, facility upgrades, and financial sustainability checks run **monthly** (or **seasonally** for youth intakes), keyed by `YYYY-MM` / `season`.
  - AI clubs operate under the exact same `ClubFinances` constraints as the human club (no unlimited cash).

---

## 14. Persistence and Migration Strategy

- **Authoritative Snapshot (`SerializedWorldState.clubOrgState`):**
  - Store `staffByClub`, `trainingByClub`, `academyByClub`, `infrastructureByClub`, `stadiumOpsByClub`, `boardRequests`, `financialForecastCache?` (derived on read), and `processedOrgEventKeys` inside `SerializedWorldState` so `advanceDay()`, `advanceSeason()`, `switchHumanClub()`, and CAS `saveWorldSnapshot` remain 100% atomic.
- **Snapshot Size Control:** Keep `processedOrgEventKeys` pruned by rolling window or compact prefix/epoch keys (`staff_pay_<clubId>_w<bucket>`, `gate_<fixtureId>`) and cap transaction logs if needed while preserving summary ledgers.
- **Idempotency:** All financial, training, intake, and construction-completion events use deterministic `eventKey`s so repeated ticks or reloads never duplicate effects.

---

## 15. Performance, Memory & Long-Term Save Growth Optimization

Targeted specifically for smooth execution on an **Intel Core i5-1135G7 with 8 GB RAM**:

| Area | Optimization & Profiling Requirement |
| :--- | :--- |
| **Career Loading** | Eliminate redundant `save_games.payload_json` deserializations per request/page navigation; reuse parsed snapshots within a request/service boundary and lazy-hydrate Phase 8 org state. |
| **Simulation** | Keep `advanceDay()` bounded (lightweight weekly payroll bucket checks, construction completions, active-club training/recovery); batch AI club operations, sponsorship/maintenance, and youth intakes to monthly/seasonal ticks. |
| **Database** | Ensure indexed queries on `save_games`, `match_sessions`, and career metadata; keep SQLite/Prisma transaction durations short and lock-ordered to prevent contention. |
| **Memory** | Profile Node/Next.js heap and RSS across multi-season simulations; prevent unbounded in-memory world-state caches, stale session maps, or retained match buffers. |
| **Frontend** | Keep `Navbar.tsx` compact and responsive; avoid unnecessary full-tree re-renders, oversized client payloads, or expensive table recalculations on route transitions. |
| **Save Files** | Perform long-term `save_games.payload_json` size growth analysis across multi-season runs; bound `processedOrgEventKeys`, prune expired/completed transient logs while preserving career history, and lazily initialize AI club org state. |
| **Mobile** | Ensure all Phase 1–8 management screens, modals, tables, and matchday controls adapt cleanly to mobile and narrow viewports without horizontal overflow or unreachable buttons. |

---

## 16. Final Phase Defect Resolution & Integration Scope

Because Phase 8 is the **final development phase**, all remaining critical gameplay, administrative, and UI defects must be resolved within Phase 8 rather than deferred:

1. **Supported Abandoned Knockout Fixture Administration:**
   - Implement deterministic administrative resolution for `ABANDONED` knockout/cup fixtures using supported competition rules (e.g., rule-driven reschedule, replay, or administrative forfeit/bye resolution) so knockout brackets, cup rounds, and `advanceSeason()` transitions never deadlock or leave orphaned sessions.
   - Preserve `acquireSimulationLock` and `match_sessions` mutual exclusion invariants.
2. **Complete Frontend & Navigation Audit:**
   - Audit every existing page (`Dashboard`, `Squad`, `Tactics`, `Scouting`, `Transfers`, `Board`, `Jobs`, `Inbox`, `Profile`, `Matchday`) and new Phase 8 pages (`Finances`, `Staff`, `Training`, `Academy`, `Infrastructure`) to verify all navigation links, previously disabled features, and action buttons.
   - Ensure zero unfinished buttons, dead links, or non-functional gameplay controls remain.
3. **Career Lifecycle, Multi-Season & Provenance Integrity:**
   - Verify career creation, career deletion, save loading, and crash/session recovery.
   - Verify complete multi-season managerial progression (contract negotiations, job offers, unemployment, club switching, promotion/relegation, competition transitions, player development, retirement, career history, achievements, and persistent football universe).
   - Preserve the explicit distinction between real-world database records (`data/fbm_core.db`) and simulated football events (`isSimulated`, `SIMULATION_INITIALIZED`, `SIMULATION_GENERATED_STAFF`, `SIMULATION_GENERATED_YOUTH`, `SIMULATED_TRANSACTION`).
4. **Scope Guardrails:**
   - Do not introduce unnecessary features outside the approved game scope.
   - Do not remove existing functionality to simplify release verification.
   - Do not postpone unresolved mandatory Phase 8 requirements to a hypothetical Phase 9.

---

## 17. Proposed Files and Modules

- **Engine (`packages/engine/src/club/` & Competition Knockout Resolution):**
  - `club-org-types.ts`, `organization-finance-engine.ts`, `staff-engine.ts`, `training-engine.ts`, `youth-academy-engine.ts`, `infrastructure-engine.ts`, `club-org-hydrator.ts`, `index.ts`, plus knockout abandoned-fixture administrative helper in `@fbm/engine/src/competition/`.
- **Web Services (`apps/web/src/server/services/`):**
  - `finances.service.ts`, `staff.service.ts`, `training.service.ts`, `academy.service.ts`, `infrastructure.service.ts`, plus any targeted performance/deserialization & abandoned-knockout service fixes.
- **API Routes (`apps/web/src/app/api/careers/[saveId]/`):**
  - `finances/route.ts`, `staff/route.ts`, `staff/hire/route.ts`, `staff/[staffId]/release/route.ts`, `training/route.ts`, `academy/route.ts`, `academy/promote/route.ts`, `academy/release/route.ts`, `infrastructure/route.ts`, `infrastructure/request/route.ts`.
- **Frontend (`apps/web/src/app/career/[saveId]/`):**
  - `finances/page.tsx`, `staff/page.tsx`, `training/page.tsx`, `academy/page.tsx`, `infrastructure/page.tsx`, plus clean navigation grouping in `Navbar.tsx` and mobile/desktop responsiveness polish.
- **Documentation (Repo Root / `docs/`):**
  - Version 1.0 installation, configuration, startup, database/Git safeguards, and user gameplay documentation, plus the Final Release Acceptance Report.

---

## 18. API Contracts

All mutating endpoints enforce `saveId` isolation, `CareerService.requireClubId(metadata)` (rejecting `UNEMPLOYED`/`RETIRED`), CAS `expectedVersion`, and `409`/`400` domain error mapping:
- `GET /api/careers/[saveId]/finances` — Balance, budgets, personnel commitments, revenue/expense breakdown, cash-flow forecast, regulations status, ledger transactions.
- `GET /api/careers/[saveId]/staff`, `POST .../staff/hire`, `POST .../staff/[staffId]/release` — Current staff (including `Scout`s), available candidates, hire/release actions.
- `GET /api/careers/[saveId]/training`, `POST .../training` — Weekly schedule, individual player focuses, workload/sharpness summary.
- `GET /api/careers/[saveId]/academy`, `POST .../academy/promote`, `POST .../academy/release` — Youth squad, intake history, promote to first team / release.
- `GET /api/careers/[saveId]/infrastructure`, `POST .../infrastructure/request` — Facilities, stadium ops/ticket price, active projects, submit board upgrade/budget request.

---

## 19. Frontend Architecture

- **Navbar (`Navbar.tsx`):** Group `Finances`, `Staff`, `Training`, `Academy`, and `Facilities` cleanly (e.g., an expandable `Club` menu or secondary sub-nav on club pages) so the top header remains uncluttered on both desktop and mobile.
- **Pages & Responsiveness:** Dedicated, responsive views for `Finances`, `Staff`, `Training`, `Youth Academy`, and `Club Infrastructure`, with explicit loading, empty, error (CAS/insufficient funds/unemployed), and read-only `RETIRED` states. Every button across all Phase 1–8 pages maps to a real persisted backend action, and all layouts are verified on both desktop and mobile viewports.

---

## 20. Implementation Dependency Order

1. **Step 1 — Engine Domain, Knockout Fix & World Integration (`@fbm/engine`):** `club-org-types.ts`, `organization-finance-engine.ts`, `staff-engine.ts`, `training-engine.ts`, `youth-academy-engine.ts`, `infrastructure-engine.ts`, `club-org-hydrator.ts`, `FootballWorld` daily/monthly/seasonal hooks & lazy hydration, plus supported abandoned knockout fixture resolution.
2. **Step 2 — Engine Unit & Determinism Tests (`@fbm/engine`):** Full Phase 8 engine test suite + abandoned knockout fixture tests.
3. **Step 3 — Web Services, Performance Optimization & API Routes (`@fbm/web`):** `FinancesService`, `StaffService`, `TrainingService`, `AcademyService`, `InfrastructureService`, deserialization/query/memory optimizations, and all API handlers.
4. **Step 4 — Frontend Pages, Navigation & Desktop/Mobile Polish (`@fbm/web`):** 5 new club organization pages, `Navbar` integration, audit/fix of any unfinished or disabled controls, and responsive mobile/desktop verification.
5. **Step 5 — Integration, Profiling, Legacy Saves, E2E, Documentation & Final Release Verification:**
   - Multi-season gameplay & financial/academy/facility integration tests.
   - Memory profiling & long-term `payload_json` save growth analysis on i5-1135G7 / 8 GB RAM target constraints.
   - `219/219` legacy save compatibility verification (with `data/fbm_core.db` untouched).
   - Production build & `next start` runtime verification, plus desktop & mobile headless Chrome E2E covering the full 7-stage career lifecycle.
   - Complete workspace regression reproducing the `317/317` baseline + all Phase 8 suites.
   - Installation, configuration & user documentation + Final Release Acceptance Report.

---

## 21. Comprehensive Verification Plan

- **Engine & Financial Tests:** Revenue/expense accounting, zero duplicate payroll/gate/sponsorship transactions, cash-flow forecasting, staff hiring/termination & bounded gameplay modifiers, youth intake & promotion with `RegistrationEngine` U21 compliance, training workload vs `RecoveryEngine`, facility upgrades, stadium attendance <= `capacity`, board request approval/rejection, AI club operations, and abandoned knockout fixture resolution.
- **Integration, Concurrency & Legacy Save Migration:** CAS conflicts on budget/staff/facility mutations, save/reload persistence, cross-career isolation, career creation/deletion/session recovery, isolated `fbm_core.db` `219/219` legacy save hydration without retroactive debt, and multi-season stability.
- **Performance & Memory Profiling:** Benchmark career loading, `advanceDay()`, `advanceSeason()`, DB transaction durations, Node heap/RSS memory stability, and multi-season `save_games.payload_json` size growth against i5-1135G7 / 8 GB RAM budgets.
- **Full Gameplay Verification (7-Stage End-to-End Flow):**
  1. **Create a new career** — Select a club, initialize the manager, and establish board expectations.
  2. **Manage the football club** — Squad, tactics, scouting, transfers, staff, academy, and training.
  3. **Play competitive matches** — Interactive matchday, substitutions, tactical changes, and post-match processing.
  4. **Manage club operations** — Finances, wages, facilities, stadium operations, and board requests.
  5. **Complete multiple seasons** — Transfers, promotion, relegation, competition transitions, and player development.
  6. **Develop your managerial career** — Contract negotiations, job offers, unemployment, and club switching.
  7. **Complete the career** — Retirement, career history, achievements, and persistent football universe.
- **Production Runtime, Desktop/Mobile Browser E2E & Full Regression:** Production build + `next start` headless Chrome workflow across desktop and mobile viewports (Phases 1–8, verifying zero non-functional controls), plus full workspace regression reproducing the `317/317` baseline + Phase 8 suites.

---

## 22. Final Release Acceptance Criteria (Version 1.0)

### 22.1 Architectural & Functional Invariants
1. `FinancialEngine` remains the single financial ledger; player `committedWeeklyWagesEur` is preserved alongside explicit manager/staff commitments.
2. `Scout` is reused for recruitment staff without duplicate scout models.
3. Stadium attendance never exceeds `Stadium.capacity`; youth academy promotions obey `RegistrationEngine` rules.
4. Board infrastructure/budget requests enforce real financial constraints and cannot bypass solvency rules.
5. Abandoned knockout fixtures resolve deterministically under supported competition rules without stalling brackets or breaking simulation locks.
6. Legacy `219/219` saves hydrate deterministically without retroactive debt or modifying `data/fbm_core.db`.
7. All Stage 5, Phase 6, and Phase 7 frozen invariants (`317/317` baseline) remain 100% passing.

### 22.2 Final Game Release Tracker (18 Acceptance Targets)
All 18 targets must be verified and checked off before recording `FBM_GAME — VERSION 1.0 — DEVELOPMENT COMPLETE`:

1. [ ] All eight development phases integrated
2. [ ] Complete club financial management
3. [ ] Staff employment and gameplay effects
4. [ ] Youth academy and development
5. [ ] Training and recovery integration
6. [ ] Club facilities and stadium operations
7. [ ] Board governance
8. [ ] Autonomous AI club operations
9. [ ] Outstanding critical defects resolved
10. [ ] Multi-season gameplay verified
11. [ ] Desktop and mobile browser verification
12. [ ] Performance and memory profiling
13. [ ] Complete workspace regression
14. [ ] Production builds and startup
15. [ ] Legacy save compatibility
16. [ ] Database and Git safeguards
17. [ ] Installation and user documentation
18. [ ] Final release acceptance report

---

## 23. Risks and Genuine Open Design Decisions

| Topic | Risk / Decision | Recommended Resolution |
| :--- | :--- | :--- |
| **Snapshot Size Growth** | Storing full staff & academy pools for all 119+ clubs across multiple seasons could bloat `save_games.payload_json` and slow 8 GB RAM loading. | Lazily initialize detailed staff/academy pools for human-controlled & top-tier clubs, keep AI club org state compact, and prune `processedOrgEventKeys` by rolling window. |
| **Training vs Match Fatigue Balance** | Excessive training fatigue could cripple AI or human squads during fixture congestion. | Cap daily training fatigue delta and auto-switch matchday/day-before slots to `RECOVERY`/`MATCH_PREP`. |
| **Financial Regulation Scope** | Real-world FFP/PSR rules vary across leagues and seasons. | Implement configurable per-competition `FinancialRegulationConfig` (starting with Squad Cost Ratio / Wage Budget compliance) and document unsupported legal sanctions. |
| **Abandoned Knockout Resolution** | Unresolved `'ABANDONED'` knockout fixtures can block cup progression or season transitions. | Apply deterministic competition-rule-based resolution (replay/reschedule or administrative result) in `@fbm/engine` with full `match_sessions` lock safety. |

---

## 24. Preservation of Frozen Architectural Boundaries

- **Stage 5 Post-Match Lifecycle:** Preserved untouched; `PostMatchProcessingService` remains sole owner of post-match mutations.
- **Phase 6 Interactive Matchday:** Preserved untouched (`match_sessions`, `match_session_requests`, `acquireSimulationLock`).
- **Phase 7 Career Management:** Preserved untouched (`commitCareerEmploymentMutationTx`, `switchHumanClub`, `BoardEngine`, `ManagerContractEngine`).
- **Protected Core Database:** `data/fbm_core.db` (`23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`, `219` saves, `0` FK violations) remains strictly read-only.
