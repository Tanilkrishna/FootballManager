# FBM_GAME — S9.1 Frontend, Backend & Database Traceability

**Date:** 2026-12-06  
**Scope:** End-to-end technical traceability across all 14 reviewed gameplay areas (A–N) using directly observed repository symbols.

---

## 1. Entry & Career Creation (Areas A & B)

### 1.1 Career Save Listing & Loading
1. **Feature:** Career save slot listing & loading
2. **Purpose:** Display existing single-player careers and open a career dashboard
3. **Frontend Route:** `/` (`apps/web/src/app/page.tsx`)
4. **React Components:** `HomePage`, `Navbar`, `ClubBadge` (imported, unused)
5. **Hooks / State:** `useState` (`saves`, `loading`), `useEffect`
6. **API Endpoint:** `GET /api/careers`, `GET /api/careers/[saveId]` (`apps/web/src/app/api/careers/route.ts`, `[saveId]/route.ts`)
7. **Contracts:** `GET /api/careers` -> `200 { saves: CareerSaveSummary[] }`; `GET /api/careers/[saveId]` -> `200 { saveId, metadata, club, currentDate, currentSeason }`
8. **Backend Service:** `CareerService.listCareers()`, `CareerService.loadCareerWorld(saveId)` (`apps/web/src/server/services/career.service.ts`)
9. **Engine / DB:** `FootballWorld.loadWorld` (`packages/engine/src/world/football-world.ts`), `SqliteWorldRepository.loadWorldSnapshotWithMeta` (`packages/db/src/repository.ts`)
10. **DB Tables:** `save_games` (`payload_json` extracted via `json_extract` for `clubId`, `managerName`, `employmentStatus`), `clubs`
11. **Validation / Concurrency / Error:** `404` if save missing; `500` on parse/DB error
12. **Test Coverage:** `apps/web/test/career-backend.test.ts`, `stage-1-db-isolation.test.ts`
13. **Observed Behavior:** Lists saves cleanly; no delete action, no auth/user scoping, no settings
14. **Missing Integration / Fix:** Add `DELETE /api/careers/[saveId]` wired to `worldRepository.deleteSaveGame`

### 1.2 New Career Creation
1. **Feature:** 3-step Manager & Club creation wizard
2. **Purpose:** Appoint manager, browse/inspect real clubs, initialize deterministic world
3. **Frontend Route:** `/career/new` (`apps/web/src/app/career/new/page.tsx`)
4. **React Components:** `NewCareerPage`, `ManagerForm`, `ClubBrowser`, `ClubDetailModal`
5. **Hooks / State:** Local `useState` step wizard (`1..3`), `managerData`, `selectedClubId`
6. **API Endpoint:** `GET /api/clubs`, `GET /api/clubs/[clubId]`, `POST /api/careers`
7. **Contracts:** `POST /api/careers` `{ managerName, nationality, tacticalPhilosophy, clubId }` -> `201 CareerInitResult`
8. **Backend Service:** `ClubService.listClubs`, `ClubService.getClubDetails`, `CareerService.createCareer`
9. **Engine / DB:** `WorldDataLoader.createFreshWorld(1337)` (`apps/web/src/server/engine/world-loader.ts`), `RoundRobinGenerator.generateDoubleRoundRobin`, `ManagerProfileFactory`, `FootballWorld.initializeAllClubsOrgState`, `worldRepository.saveWorldWithArchive`
10. **DB Tables:** Reads `competitions`, `clubs`, `players`, `player_attributes`, `player_positions`, `fixtures`; writes `save_games` + `save_generations`
11. **Validation / Concurrency / Error:** `createCareerSchema` (`apps/web/src/lib/validation.ts`), `400` ZodError, `404` club not found
12. **Test Coverage:** `stage-5-career-gameplay-e2e.test.ts`, `world-initialization-s3.test.ts`
13. **Observed Behavior:** Works end-to-end; creates valid career in ~2–3s
14. **Missing Integration / Fix:** Un-hardcode seed `1337` and `"16 August 2024"` display string; add debounced search in `ClubBrowser`

---

## 2. Dashboard, Inbox & Calendar Progression (Areas C, D & E)

### 2.1 Manager Dashboard
- **Route / Components:** `/career/[saveId]/dashboard` (`CareerDashboardPage`) -> `Navbar`, `DashboardHeader`, `NextMatchCard`, `StandingsWidget`, `SquadConditionWidget`, `FinancesWidget`, `ActivityFeed`
- **API / Service:** `GET /api/careers/[saveId]/dashboard` -> `DashboardService.getDashboardData(saveId)` -> `200 DashboardData`
- **Engine / DB:** `FootballWorld` (`competitionManager.getStandings`, `calendar`, `transferMarket.finances`, `careerState`), `worldRepository.findActiveMatchSession`, `findPendingPostMatchFixture`
- **Observed Behavior:** Loads real state; `StandingsWidget` renders all 22 teams; `ActivityFeed` only populates `'MATCH'` events; `Navbar` lacks unread inbox count
- **Recommended Correction:** Window `StandingsWidget` to Top 6 + Human Club (with expand toggle), populate `TRANSFER`/`INJURY` in `ActivityFeed`, pass `unreadInboxCount` to `Navbar`

### 2.2 Inbox & Notifications
- **Route / Components:** `/career/[saveId]/inbox` (`CareerInboxPage`) -> `Navbar` (missing `manager`/`club`/`calendar` props!)
- **API / Service:** `GET /api/careers/[saveId]/inbox`, `POST /api/careers/[saveId]/inbox/[messageId]/read` -> `InboxService.getInbox`, `InboxService.markRead` (`_phase7Error.ts`)
- **Engine / DB:** `InboxEngine` (`addMessage`, `markRead`, `markAllRead`), `CareerInboxMessage`, persisted in `save_games.payload_json`
- **Concurrency:** `expectedVersion` check -> `409 ConcurrencyConflict`
- **Missing Integration:** No inline decision handlers; silent error handling in `CareerInboxPage`; missing `Navbar` context props

### 2.3 Calendar Advancement
- **Route / API:** `POST /api/careers/[saveId]/advance-day` (`{ expectedVersion? }`)
- **Service:** `CareerService.advanceCareerDay(saveId, expectedVersion)` (per-`saveId` `saveLocks` mutex + `findActiveMatchSession` / `findPendingPostMatchFixture` `409` guards)
- **Engine:** `FootballWorld.advanceDay()` -> `WorldCalendar.advanceDay()`, `TransferMarket.processDay()`, fixture simulation, `processCareerDailyTick()`, `processClubOrgDailyTick()`, `transitionSeason()`
- **DB:** `worldRepository.saveWorldWithArchive({ expectedVersion, archive })`
- **Missing Integration:** `CareerDashboardPage` omits `expectedVersion`; `advanceDay()` auto-simulates human fixtures instead of stopping for match prep; `FootballWorld.advanceToNextMatchday()` is unexposed

---

## 3. Squad, Tactics & Training (Areas F, G & H)

### 3.1 Squad Management
- **Route / Components:** `/career/[saveId]/squad` (`SquadPage`, `PlayerProfileModal`)
- **API / Service:** `GET /api/careers/[saveId]/squad`, `GET /api/careers/[saveId]/players/[playerId]` -> `SquadService.getSquadOverview`, `SquadService.getPlayerProfile` (delegates external players to `ScoutingService.getPlayerProfile`)
- **Engine:** `PlayerValuationEngine`, `isPlayerSuspendedInCompetition`, `RegistrationEngine.isPlayerEligible`, `ContractEngine.getActiveContract`
- **Test Coverage:** `squad-tactics.test.ts`, `squad-sustainability-s2.test.ts`

### 3.2 Tactics & Lineup
- **Route / Components:** `/career/[saveId]/tactics` (`TacticsPage`, `PitchBoard`, `TacticalInstructionsPanel`)
- **API / Service:** `GET/PUT /api/careers/[saveId]/tactics`, `PUT /api/careers/[saveId]/lineup` -> `TacticsService.getTactics`, `updateTactics`, `updateLineup`
- **Validation:** `updateTacticsSchema`, `updateLineupSchema` (`apps/web/src/lib/validation.ts`) + server checks (11 starters, >=1 GK, no duplicates, club ownership, not injured/suspended, registered, `expectedVersion` CAS)
- **Engine:** `SquadSelector`, `TacticalEngine`, `FootballWorld.setHumanLineup` -> `match-kernel.ts`
- **Missing Integration:** `width`, `counterAttack`, `defensiveTransition`, `buildUp`, `roles`, `captainId` are ignored in `match-kernel.ts`; `match-kernel.ts` uses `primaryPosition` instead of slot `assignedPosition`; UI duplicates `/matchday/[fixtureId]` Tab 4

### 3.3 Training & Progression
- **Route / Components:** `/career/[saveId]/training` (`TrainingPage`)
- **API / Service:** `GET/POST /api/careers/[saveId]/training` -> `TrainingService.getTrainingOverview`, `updateTraining`
- **Engine:** `TrainingEngine.processClubDailyTraining`, `PlayerProgressionEngine.applyTrainingXp`, `StaffEngine.computeStaffEffects`
- **Validation:** `intensity` (`LOW | NORMAL | INTENSE`), `schedule` days, `playerPlan.focus`, `expectedVersion` CAS, `assertNoActiveMatchOrPostMatch`
- **Missing Integration:** `tacticalFamiliarity` is computed daily and shown in UI but ignored in `match-kernel.ts`

---

## 4. Scouting, Transfers & Registration (Area I)

### 4.1 Scouting & Fog of War
- **Route / Components:** `/career/[saveId]/scouting` (`ScoutingPage`)
- **API / Service:** `GET /scouting`, `GET /scouting/players/[playerId]`, `GET /scouting/network`, `POST/DELETE /scouting/assign`, `GET/POST/DELETE /scouting/shortlist` -> `ScoutingService`
- **Engine:** `ScoutingEngine`, `FogOfWarEngine.maskPlayerProfile` (hides exact OVR/pot/attributes when `knowledgeLevel < 100`)
- **Missing Integration:** `ScoutingEngine.assignScoutToRegion` has no API/UI; `ratingRange` sort & wage/value filters sort/filter on exact server values before masking

### 4.2 Transfers, Contracts & Registration
- **Route / Components:** `/career/[saveId]/transfers` (`TransfersPage`)
- **API / Service:** `GET /transfers`, `POST /transfers/offers`, `POST /transfers/offers/[offerId]/respond`, `POST /transfers/contracts`, `POST /transfers/finalize` -> `TransferService`
- **Engine:** `TransferMarket`, `NegotiationEngine`, `ContractEngine`, `LoanEngine`, `RegistrationEngine`, `TransferExecutionEngine`
- **Persistence:** Serialized inside `FootballWorld.transferMarket` (`save_games`) + `career_transaction_archives` / `career_player_archives`
- **Test Coverage:** `scouting-transfers.test.ts`, `transfer.test.ts`, `transfer-validation.test.ts`, `s8-3-closure.test.ts`
- **Missing Integration:** Own-club player contract renewal API/UI missing; `ScoutingPage` hardcodes `type: 'PERMANENT'` (loans hidden); manual squad registration API/UI missing

---

## 5. Match Preparation, Interactive Matchday & Post-Match (Areas J, K & L)

### 5.1 Match Preparation
- **Route / Components:** `/career/[saveId]/matchday/[fixtureId]` (`MatchdayPreparationPage`, `MatchHeader`, `OpponentIntelligenceCard`, `SquadAvailabilityAudit`, `MatchdayTacticsAndLineup`, `PreMatchValidationPanel`)
- **API / Service:** `GET /matchday/next`, `GET /matchday/[fixtureId]/{availability,opponent-report,preparation}`, `PUT /matchday/[fixtureId]/preparation`, `POST /matchday/[fixtureId]/{validate,ready}` -> `MatchdayService`
- **Engine / DB:** `PreMatchValidator.validate` (20 checks), `OpponentIntelGenerator.generateBriefing`, `match_preparations` table (`expectedVersion` CAS) + syncs `world.setHumanLineup`

### 5.2 Interactive Matchday & Instant Simulation
- **Route / Components:** `/career/[saveId]/matchday/[fixtureId]/live` (`MatchLiveSimulationPage`, `MatchPitchView`, `TacticalControlsDrawer`, `AssistantManagerPanel`)
- **API / Service:**
  - Instant: `POST /matches/[fixtureId]/simulate`, `GET /matches/[fixtureId]/{simulation-status,report,events,statistics}` -> `MatchSimulationService`
  - Interactive: `GET/POST /matches/[fixtureId]/session`, `POST .../session/{advance,continue,skip-halftime,substitute,complete}`, `PATCH .../session/tactics` -> `InteractiveMatchService`
- **Engine / DB:** `InteractiveMatchSession`, `MatchSimulationEngine`, `match-kernel.ts` (`simulateMatchMinute`), `match_sessions` (CAS `version`), `match_session_requests` (`requestId` SHA-256 idempotency), `match_simulations` (mutual exclusion lock)
- **Test Coverage:** `phase-6-interactive-matchday.test.ts`, `interactive-match.test.ts`, `tactics-match-simulation.test.ts`

### 5.3 Post-Match Processing
- **API / Service:** `GET/POST/PATCH /matches/[fixtureId]/post-match` -> `PostMatchProcessingService`
- **Engine / DB:** `RecoveryEngine`, `PlayerProgressionEngine.applyMatchProgression`, `InjuryEngine.generateMatchInjury`, `DisciplinaryEngine`, `CareerHistoryTracker`; `post_match_processing` table (UUID `lock_token`, monotonic `fencing_version`, `lease_expires_at`, `save_games` CAS commit)
- **Test Coverage:** `stage-2-post-match-processing.test.ts`, `stage-3-3-post-match-pipeline-integration.test.ts`, `stage-5-post-match-enforcement.test.ts`
- **Missing Integration:** Morale update step & `OrganizationFinanceEngine.processMatchdayGateReceipts` step missing from `PostMatchProcessingService`

---

## 6. Club Operations & Manager Career (Areas M & N)

| Feature | Frontend Route & Component | API & Service | Engine & State | Missing Integration |
| :--- | :--- | :--- | :--- | :--- |
| **Finances** | `/finances` (`FinancesPage`) | `GET/POST /finances` -> `FinancesService` | `OrganizationFinanceEngine`, `org.stadiumOpsByClub`, `transferMarket.finances` | Gate receipts missing from `PostMatchProcessingService` |
| **Staff** | `/staff` (`StaffPage`) | `GET /staff`, `POST /staff/{hire,[staffId]/release,[staffId]/renew}` -> `StaffService` | `StaffEngine`, `org.staffByClub` | `injuryRecoveryReductionPct` & `matchPrepInsightLevel` unused |
| **Academy** | `/academy` (`AcademyPage`) | `GET /academy`, `POST /academy/{promote,release}` -> `AcademyService` | `YouthAcademyEngine`, `org.academyByClub` | Complete |
| **Infrastructure** | `/infrastructure` (`InfrastructurePage`) | `GET /infrastructure`, `POST /infrastructure/request` -> `InfrastructureService` | `InfrastructureEngine`, `org.infrastructureByClub` | `MEDICAL`, `ANALYSIS`, `SCOUTING_NETWORK` gameplay effects unused |
| **Board & Contracts** | `/board` (`BoardRoomPage`) | `GET /board`, `POST /board/contract/respond` -> `BoardService` | `BoardEngine`, `ManagerContractEngine`, `commitCareerEmploymentMutationTx` | Complete |
| **Job Market** | `/jobs` (`JobCentrePage`) | `GET /jobs`, `POST /jobs/{[vacancyId]/apply,offers/[offerId]/respond}` -> `JobMarketService` | `JobMarketEngine`, `FootballWorld.switchHumanClub` | Complete |
| **Manager Profile** | `/profile` (`ManagerProfilePage`) | `GET /manager`, `POST /manager/{resign,retire}` -> `ManagerCareerService` | `CareerHistoryTracker`, `FootballWorld.resignHumanManager`/`retireHumanManager` | Hall of Fame missing |
