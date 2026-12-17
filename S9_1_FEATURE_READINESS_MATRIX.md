# FBM_GAME — S9.1 Feature Readiness Matrix

**Date:** 2026-12-06  
**Classification Taxonomy:** `COMPLETE AND CONNECTED` | `IMPLEMENTED BUT PARTIALLY CONNECTED` | `BACKEND ONLY` | `FRONTEND ONLY` | `PLACEHOLDER` | `BROKEN` | `DUPLICATED` | `MISSING` | `NOT VERIFIED`

---

## 1. Authentication, Entry & Career Setup (Areas A & B)

| Feature | Classification | Evidence |
| :--- | :--- | :--- |
| **Main Menu & Career Save Listing** | `COMPLETE AND CONNECTED` | `apps/web/src/app/page.tsx` (`HomePage`) -> `GET /api/careers` -> `CareerService.listCareers()` -> `save_games` SQLite table. |
| **Load Existing Career** | `COMPLETE AND CONNECTED` | `HomePage` links to `/career/[saveId]/dashboard`; `GET /api/careers/[saveId]` -> `CareerService.loadCareerWorld`. |
| **New Career Wizard (Manager + Existing Club)** | `COMPLETE AND CONNECTED` | `apps/web/src/app/career/new/page.tsx` (`NewCareerPage`), `ManagerForm`, `ClubBrowser`, `ClubDetailModal` -> `GET /api/clubs`, `POST /api/careers` -> `CareerService.createCareer` -> `WorldDataLoader.createFreshWorld(1337)`. |
| **Authentication / Login / Registration / Google Auth** | `MISSING` | No `/login`, `/register`, `/api/auth/*`, or user/session model in `apps/web/src` or `packages/db/prisma/schema.prisma`. |
| **Career Save Deletion** | `MISSING` | `worldRepository.deleteSaveGame` exists in `packages/db/src/repository.ts`, but no `DELETE /api/careers/[saveId]` route or delete button in `HomePage`. |
| **Application Settings** | `MISSING` | No `/settings` route, component, or settings API exists. |
| **Custom Club Creation** | `MISSING` | `CareerService.createCareer` requires an existing `prisma.club` ID; no custom club UI/API. |
| **Starting Seed / Difficulty Selection** | `MISSING` | `CareerService.createCareer` hardcodes `WorldDataLoader.createFreshWorld(1337)`; `NewCareerPage` hardcodes `"16 August 2024"`. |

---

## 2. Manager Dashboard, Inbox & Calendar Progression (Areas C, D & E)

| Feature | Classification | Evidence |
| :--- | :--- | :--- |
| **Dashboard Overview (Next Match, Finances, Squad Readiness, Board)** | `COMPLETE AND CONNECTED` | `apps/web/src/app/career/[saveId]/dashboard/page.tsx` -> `GET /api/careers/[saveId]/dashboard` -> `DashboardService.getDashboardData`. |
| **Dashboard League Standings** | `IMPLEMENTED BUT PARTIALLY CONNECTED` | `StandingsWidget` renders all 20–22 league clubs instead of a compact top-6 + human club view. |
| **Dashboard Activity Feed** | `IMPLEMENTED BUT PARTIALLY CONNECTED` | `DashboardData.recentActivity` types `'MATCH' | 'TRANSFER' | 'INJURY'`, but `DashboardService.getDashboardData` only populates `'MATCH'`. |
| **Navbar Unread Inbox Badge & Subpage Context** | `IMPLEMENTED BUT PARTIALLY CONNECTED` | `NavbarProps` (`apps/web/src/components/layout/Navbar.tsx`) has no `unreadInboxCount`; `CareerInboxPage` and `MatchdayPreparationPage` omit `manager`/`club`/`calendar` props from `<Navbar>`. |
| **Inbox Listing & Mark Read** | `COMPLETE AND CONNECTED` | `apps/web/src/app/career/[saveId]/inbox/page.tsx` -> `GET /api/careers/[saveId]/inbox`, `POST .../inbox/[messageId]/read` -> `InboxService` -> `InboxEngine`. (Note: no error UI on `409`/`500`.) |
| **Inbox Inline Decision Handlers** | `MISSING` | `CareerInboxPage` is read-only + `actionUrl` links; no inline accept/reject/negotiate handlers for offers or renewals. |
| **Advance One Day** | `IMPLEMENTED BUT PARTIALLY CONNECTED` | `POST /api/careers/[saveId]/advance-day` -> `CareerService.advanceCareerDay` -> `FootballWorld.advanceDay()`. **Flaw:** auto-simulates human matchdays instead of pausing for match prep; `CareerDashboardPage` omits `expectedVersion` in request body. |
| **Advance to Next Matchday / Event** | `BACKEND ONLY` | `FootballWorld.advanceToNextMatchday()` and `WorldCalendar.advanceToNextMatchday()` exist in `packages/engine`, but have no `CareerService`, API route, or UI button. |

---

## 3. Squad, Tactics & Training (Areas F, G & H)

| Feature | Classification | Evidence |
| :--- | :--- | :--- |
| **Squad Roster, Filters & Player Profile Modal** | `COMPLETE AND CONNECTED` | `apps/web/src/app/career/[saveId]/squad/page.tsx` + `PlayerProfileModal` -> `GET /squad`, `GET /players/[playerId]` -> `SquadService`. |
| **Youth Academy vs Senior Squad Separation** | `COMPLETE AND CONNECTED` | `org.academyByClub[clubId].players` is separate from `world.players` until `YouthAcademyEngine.promoteAcademyPlayer`. |
| **Lineup Selection & Core Tactical Instructions** | `COMPLETE AND CONNECTED` | `TacticsPage` -> `PUT /tactics`, `PUT /lineup` -> `TacticsService` -> `world.setHumanLineup`. `mentality`, `defensiveLine`, `pressingIntensity`, `tempo`, `passingStyle` directly affect `match-kernel.ts`. |
| **Extended Tactical Controls (`width`, `counterAttack`, `defensiveTransition`, `buildUp`, `roles`, `captainId`)** | `IMPLEMENTED BUT PARTIALLY CONNECTED` | Persisted via `TacticsService` / `MatchdayService` and shown in UI, but **not read** by `match-kernel.ts` or `match-simulation-engine.ts`. |
| **Out-of-Position Slot Penalty** | `MISSING` | `match-kernel.ts` filters sector ratings by `player.primaryPosition` rather than slot `assignedPosition`. |
| **Set-Piece Takers & Tactical Presets** | `MISSING` | No UI or engine wiring for corner/free-kick/penalty takers or saved tactical presets on `/tactics`. |
| **Lineup & Tactics Editing Screen** | `DUPLICATED` | Duplicated between `/career/[saveId]/tactics` (bench max 7 in UI, `TacticsService`) and `/career/[saveId]/matchday/[fixtureId]` Tab 4 (`MatchdayTacticsAndLineup`, bench max 9, `MatchdayService`). |
| **Training Schedule & Individual Focus** | `COMPLETE AND CONNECTED` | `TrainingPage` -> `GET/POST /training` -> `TrainingService` -> `TrainingEngine.processClubDailyTraining` -> `PlayerProgressionEngine.applyTrainingXp`. |
| **Tactical Familiarity** | `IMPLEMENTED BUT PARTIALLY CONNECTED` | Computed daily in `TrainingEngine.processClubDailyTraining` and displayed in `TrainingPage`, but **never read** in `match-kernel.ts`. |

---

## 4. Scouting, Transfers & Registration (Area I)

| Feature | Classification | Evidence |
| :--- | :--- | :--- |
| **Player Search, Fog of War, Shortlist & Scout Assignments** | `COMPLETE AND CONNECTED` | `ScoutingPage` -> `/api/careers/[saveId]/scouting/**` -> `ScoutingService` -> `FogOfWarEngine.maskPlayerProfile` & `ScoutingEngine`. |
| **Regional Scouting Assignments** | `BACKEND ONLY` | `ScoutingEngine.assignScoutToRegion` exists in `packages/engine/src/scouting/scouting-engine.ts`, with no API route or UI. |
| **Permanent Transfer Bids, Counteroffers & Finalization** | `COMPLETE AND CONNECTED` | `TransfersPage` -> `/api/careers/[saveId]/transfers/**` -> `TransferService` -> `NegotiationEngine` & `TransferExecutionEngine` (atomic rollback). |
| **Loan Offers & Loan Recalls** | `IMPLEMENTED BUT PARTIALLY CONNECTED` | `LoanEngine` & `POST /transfers/offers` support `LOAN`, and `processLoanReturns` runs in `advanceDay()`, but `ScoutingPage` hardcodes `type: 'PERMANENT'` and no loan recall API/UI exists. |
| **Own-Club Player Contract Renewals** | `MISSING` | `ContractEngine.renewContract` exists; `TransferMarket.runAiContractRenewals` skips human clubs; no human-facing API route or UI exists. |
| **Manual Squad Registration & Age Overrides** | `BACKEND ONLY` | `RegistrationEngine` auto-registers on transfer/day-advance; no API route or UI exists for manual registration management. |

---

## 5. Match Preparation, Interactive Matchday & Post-Match (Areas J, K & L)

| Feature | Classification | Evidence |
| :--- | :--- | :--- |
| **Pre-Match Validation (20 Server Checks) & Prep Persistence** | `COMPLETE AND CONNECTED` | `MatchdayPreparationPage` -> `/api/careers/[saveId]/matchday/**` -> `MatchdayService` -> `PreMatchValidator.validate` -> `match_preparations` table. |
| **Opponent Intelligence Briefing (Fog-of-War Gated)** | `COMPLETE AND CONNECTED` | `OpponentIntelligenceCard` -> `GET .../opponent-report` -> `OpponentIntelGenerator.generateBriefing`. |
| **Instant Match Simulation** | `COMPLETE AND CONNECTED` | `POST /api/careers/[saveId]/matches/[fixtureId]/simulate` -> `MatchSimulationService.simulateMatch` -> `MatchSimulationEngine.simulate`. |
| **Interactive Matchday Session (Live Advance, Tactics, Subs, Half-Time, Recovery)** | `COMPLETE AND CONNECTED` | `MatchLiveSimulationPage` -> `/api/careers/[saveId]/matches/[fixtureId]/session/**` -> `InteractiveMatchService` -> `InteractiveMatchSession` -> `match-kernel.ts` (live subs & 5 core tactics affect sim). |
| **Live Formation & Width Simulation Effect** | `IMPLEMENTED BUT PARTIALLY CONNECTED` | `PATCH .../session/tactics` updates `homeTactics.formation` & `width` (rendered in `MatchPitchView`), but `match-kernel.ts` does not read them. |
| **Post-Match Processing (Condition, Fatigue, Sharpness, XP, Injuries, Bans, History)** | `COMPLETE AND CONNECTED` | `POST /api/careers/[saveId]/matches/[fixtureId]/post-match` -> `PostMatchProcessingService` (`post_match_processing` fenced lease + CAS). |
| **Post-Match Morale & Gate Receipts (Interactive/Instant Path)** | `MISSING` | `PostMatchProcessingService` has **no morale update step** and **no gate receipts step** (`processMatchdayGateReceipts` only runs in `FootballWorld.advanceDay()`). |

---

## 6. Club Management & Manager Career (Areas M & N)

| Feature | Classification | Evidence |
| :--- | :--- | :--- |
| **Club Finances & Ticket Pricing** | `COMPLETE AND CONNECTED` | `FinancesPage` -> `GET/POST /finances` -> `FinancesService` -> `OrganizationFinanceEngine` (feeds `FootballWorld` weekly/monthly/gate ticks). |
| **Youth Academy (Intake, Weekly Tick, Promote, Release)** | `COMPLETE AND CONNECTED` | `AcademyPage` -> `/api/careers/[saveId]/academy/**` -> `AcademyService` -> `YouthAcademyEngine`. |
| **Staff Management (Hire, Renew, Release, Training/Youth Effects)** | `IMPLEMENTED BUT PARTIALLY CONNECTED` | `StaffPage` -> `/api/careers/[saveId]/staff/**` -> `StaffService` -> `StaffEngine`. Wages & training/youth bonuses are live, but `injuryRecoveryReductionPct` and `matchPrepInsightLevel` are **never consumed**. |
| **Infrastructure & Board Requests** | `IMPLEMENTED BUT PARTIALLY CONNECTED` | `InfrastructurePage` -> `/api/careers/[saveId]/infrastructure/**` -> `InfrastructureService` -> `InfrastructureEngine`. `TRAINING`, `YOUTH_*`, `STADIUM`, budgets, and staff slots work; `MEDICAL`, `ANALYSIS`, `SCOUTING_NETWORK` only affect maintenance & staff slot caps. |
| **Board Objectives, Evaluations, Dismissal & Manager Renewal** | `COMPLETE AND CONNECTED` | `BoardRoomPage` -> `/api/careers/[saveId]/board/**` -> `BoardService` -> `BoardEngine` & `ManagerContractEngine`. |
| **Job Market (Vacancies, Apply, Negotiate, Switch Club)** | `COMPLETE AND CONNECTED` | `JobCentrePage` -> `/api/careers/[saveId]/jobs/**` -> `JobMarketService` -> `JobMarketEngine` & `FootballWorld.switchHumanClub`. |
| **Manager Profile, Resignation, Retirement & Stints** | `COMPLETE AND CONNECTED` | `ManagerProfilePage` -> `/api/careers/[saveId]/manager/**` -> `ManagerCareerService` -> `CareerHistoryTracker`. |
| **Hall of Fame** | `MISSING` | No Hall of Fame model, service, API, or UI exists anywhere in the repository. |
