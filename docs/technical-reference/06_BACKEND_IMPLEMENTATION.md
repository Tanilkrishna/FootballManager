# 06. Complete Backend Implementation (`apps/web/src/server/`)

## 1. Backend Architecture

The server-side application runs inside Next.js 14 App Router (`apps/web/src/app/api/**`) and delegates all business logic to **20 static service classes** in `apps/web/src/server/services/`, backed by:
- **`apps/web/src/server/db/client.ts`**: Singleton `PrismaClient` and `SqliteWorldRepository` (`@fbm/db`), with fail-closed `DATABASE_URL` resolution and test-environment core DB protection (`assertDatabaseAccessAllowed`).
- **`apps/web/src/server/engine/world-loader.ts`**: `WorldDataLoader` loads static reference data (`Competition`, `Club`, `Player`, `Fixture`) from SQLite and constructs fresh `FootballWorld` instances with generated double round-robin schedules for active `LEAGUE` competitions.

### Dependency Flow
`HTTP Route Handler (Zod validation)` → `Backend Service (Domain validation & CAS orchestration)` → `@fbm/engine (FootballWorld & Subsystem Engines)` → `@fbm/db (SqliteWorldRepository / PrismaClient)` → `SQLite`

---

## 2. Database & Engine Infrastructure (`apps/web/src/server/`)

### `apps/web/src/server/db/client.ts`
- **Exports:** `prisma`, `worldRepository`, `findRepoRoot`, `StaleFencingTokenError`, `ConcurrencyConflictError`, and repository types.
- **Initialization (`L29-68`):** If `DATABASE_URL` is unset, throws in test environments (`isTestEnvironment()`); otherwise probes `data/fbm_core.db`, `../../data/fbm_core.db`, and `C:/Projects/FBM_GAME/data/fbm_core.db`. Calls `assertDatabaseAccessAllowed` and normalizes via `resolveDatabaseFilePath`. Caches singletons on `globalThis` when `NODE_ENV !== 'production'`.

### `apps/web/src/server/engine/world-loader.ts`
- **`WorldDataLoader.loadPristineWorldData()` (`L23-222`):** Loads competitions, clubs, players, and `2024/2025` fixtures via `worldRepository`, normalizes non-Europe `GROUP_KNOCKOUT` competitions to `LEAGUE`, converts `BigInt` budgets to `Number`, and builds fallback `PlayerAttributes` from `overallRating` if missing.
- **`WorldDataLoader.createFreshWorld(seed = 1337)` (`L227-266`):** Calls `loadPristineWorldData()`, replaces historical/empty `LEAGUE` schedules with `RoundRobinGenerator.generateDoubleRoundRobin(...)`, and returns `new FootballWorld(...)`.

---

## 3. Complete Backend Service Reference (20 Services)

All 20 services use static methods and stateless execution (except `CareerService.saveLocks` in-process mutex map and `PostMatchProcessingService.registeredSteps` registry).

### 3.1 `CareerService` (`apps/web/src/server/services/career.service.ts`)
- **`saveLocks = new Map<string, Promise<any>>()` (`L58`):** In-process per-`saveId` serialization mutex.
- **`requireClubId(metadata)` (`L64-69`):** Throws `ManagerUnemployed` if `metadata.clubId` is null.
- **`assertNoActiveMatchOrPostMatch(saveId)` (`L75-116`):** Queries `match_sessions` (`IN_PROGRESS`), `match_simulations` (`IN_PROGRESS`), and `match_simulations LEFT JOIN post_match_processing` (`COMPLETED` without `COMPLETED` post-match). Throws `ActiveMatchSessionPending`, `BatchSimulationInProgress`, or `PostMatchProcessingPending`.
- **`createCareer(dto)` (`L121-250`):** Validates club in Prisma, builds fresh `FootballWorld(1337)`, sets human control, creates `ManagerProfile` via `ManagerProfileFactory`, hydrates `careerState`, inserts into `save_games` via `insertNewCareerWorld`, and verifies reloadability.
- **`loadCareerWorld(saveId)` (`L255-298`):** Loads snapshot + `version` via `loadWorldSnapshotWithMeta`, instantiates `new FootballWorld([], [], [], [])`, calls `world.loadWorld(...)`, and returns `{ world, metadata, version }`.
- **`saveCareerWorld(saveId, world, metadata, expectedVersion?, options?)` (`L303-394`):** Acquires `saveLocks`, serializes world, and commits via `commitCareerEmploymentMutationTx` (if `options?.requireNoActiveMatch`) or `saveWorldSnapshot`.
- **`commitEmploymentMutation(saveId, world, metadata, expectedVersion)` (`L400-445`):** Acquires `saveLocks`, syncs `metadata.clubId`, and commits atomically via `worldRepository.commitCareerEmploymentMutationTx`.
- **`advanceCareerDay(saveId, expectedVersion?)` (`L450-537`):** Blocks if active match session or pending post-match exists, verifies `expectedVersion`, executes `await world.advanceDay()`, and saves snapshot with CAS.
- **`listCareers()` (`L542-595`):** Queries `save_games` using `SQLite json_extract(...)` (avoiding full world hydration) and enriches club names via `prisma.club.findMany`.

### 3.2 `ClubService` (`apps/web/src/server/services/club.service.ts`)
- **`listClubs(query)` (`L78-203`):** Queries competitions and clubs with stadiums/players, computes `squadValueEur` and `weeklyWageBillEur`, filters, sorts, and paginates.
- **`getClubDetails(clubId)` (`L205-288`):** Returns detailed club, stadium, competition, and player roster.

### 3.3 `DashboardService` (`apps/web/src/server/services/dashboard.service.ts`)
- **`getDashboardData(saveId)` (`L102-375`):** Loads world, checks pending post-match and active match session, handles unemployed/retired branch (`club: null`), and aggregates standings, squad condition, finances, next fixture + recent form, and recent results.

### 3.4 `SquadService` (`apps/web/src/server/services/squad.service.ts`)
- **`getSquadOverview(saveId)` (`L134-328`):** Computes competition-aware suspensions, registration eligibility, ages, active contracts, and valuations (`PlayerValuationEngine`).
- **`getPlayerProfile(saveId, playerId)` (`L333-565`):** Enforces club ownership (`UnauthorizedAccess`), builds full attributes, contract, registration, and career stats from `matchEventsJson`.

### 3.5 `TacticsService` (`apps/web/src/server/services/tactics.service.ts`)
- **`getTactics(saveId)` (`L53-162`):** Returns tactical state; if `!world.getHumanLineup(clubId)`, generates default XI via `TacticalEngine` + `SquadSelector` and persists it.
- **`updateTactics(saveId, dto)` (`L167-237`):** CAS-checked (`expectedVersion`) formation/tactics update; re-selects XI if formation slot count mismatches.
- **`updateLineup(saveId, dto)` (`L243-405`):** CAS-checked lineup update validating 11 starters, 1+ GK, no duplicates, club ownership, injury/suspension/registration eligibility, and captain presence.

### 3.6 `ScoutingService` (`apps/web/src/server/services/scouting.service.ts`)
- **`searchPlayers` (`L85-236`), `getPlayerProfile` (`L241-276`), `getShortlist` (`L384-425`):** Enforces server-side attribute masking via `FogOfWarEngine.maskPlayerProfile`.
- **`getScoutNetwork` (`L281-330`), `assignScoutToPlayer` (`L335-360`), `cancelAssignment` (`L365-379`), `addToShortlist` (`L430-455`), `removeFromShortlist` (`L460-467`):** Mutates `world.transferMarket.scouting` and persists via `CareerService.saveCareerWorld`.

### 3.7 `TransferService` (`apps/web/src/server/services/transfer.service.ts`)
- **`getTransferHub` (`L76-184`):** Returns budgets, window/deadline flags, masked offers, contracts, installments, and transfer history.
- **`submitTransferOffer` (`L189-274`), `respondToIncomingOffer` (`L279-335`), `respondToOutgoingCounter` (`L340-416`), `submitContractProposal` (`L421-482`), `finalizeTransfer` (`L487-526`):** Orchestrates `TransferNegotiationEngine`, `ContractEngine`, and `TransferMarket.finalizeAgreedTransfer`.

### 3.8 `MatchdayService` (`apps/web/src/server/services/matchday.service.ts`)
- **`getNextFixtureContext` (`L122-243`), `getSquadAvailability` (`L248-380`), `getOpponentReport` (`L385-420`), `getPreparation` (`L425-466`), `savePreparation` (`L471-641`), `validatePreparation` (`L646-679`), `markPreparationReady` (`L685-787`):** Manages `match_preparations` with `PreMatchValidator` and manual rollback (`restoreMatchPreparation` / `deleteMatchPreparation`) if `CareerService.saveCareerWorld` fails.

### 3.9 `MatchSimulationService` (`apps/web/src/server/services/match-simulation.service.ts`)
- **`simulateMatch(saveId, fixtureId, options?)` (`L68-382`):** Idempotent Instant Result execution. Validates `READY` preparation and `PreMatchValidator`, acquires `acquireSimulationLock`, runs `MatchSimulationEngine.simulate`, records result, and commits `saveMatchSimulation` + `saveCareerWorld` (rolling back `deleteMatchSimulation` on failure).
- **`getMatchSimulation`, `getMatchEvents`, `getMatchStatistics`, `getMatchReport` (`L387-475`):** Read-only simulation result accessors.

### 3.10 `InteractiveMatchService` (`apps/web/src/server/services/interactive-match.service.ts`)
- **`inspectSession` (`L94-150`), `startOrResumeSession` (`L155-345`):** Read-only inspection and transactional session creation (`createMatchSessionIfAbsent`).
- **Command methods (`L521-720`):** `advanceSession`, `continueFromBreak`, `skipToHalfTime`, `applyTactics`, `applySubstitutions`, `completeMatch`. All enforce `requestId` idempotency (`match_session_requests` + SHA-256 `payloadHash`), CAS `expectedVersion` (`updateMatchSessionCAS`), and atomic finalization (`finalizeInteractiveMatchTx`).

### 3.11 `PostMatchProcessingService` (`apps/web/src/server/services/post-match-processing.service.ts`)
- **`processPostMatch(careerId, fixtureId, options?)` (`L385-569`):** Acquires fenced lease (`acquirePostMatchLock`), transitions to `PROCESSING` (`startPostMatchProcessing`), runs 4 default steps (`RecoveryEngine`, `PlayerProgressionEngine`, `InjuryEngine`, `DisciplinaryEngine`) + `recordCompletedMatchForCareer`, and commits atomically via `commitPostMatchProcessing`.
- **`renewLease` (`L574-588`), `getProcessingStatus` (`L593-598`).**

### 3.12 Phase 7 & Phase 8 Services (9 Services)
- **`BoardService`** (`board.service.ts`): `getBoardState`, `respondToRenewalOffer` (atomic via `commitEmploymentMutation`).
- **`JobMarketService`** (`job-market.service.ts`): `getJobMarketState`, `applyToVacancy`, `respondToOffer` (atomic club switch via `commitEmploymentMutation`).
- **`ManagerCareerService`** (`manager-career.service.ts`): `getManagerProfile`, `resign`, `retire` (atomic via `commitEmploymentMutation`).
- **`InboxService`** (`inbox.service.ts`): `getInbox`, `markRead` (`ALL` or single message).
- **`FinancesService`** (`finances.service.ts`): `getFinancesOverview` (30d/90d cash-flow forecast & financial policy), `updateTicketPricing` (10–200 EUR, `requireNoActiveMatch: true`).
- **`StaffService`** (`staff.service.ts`): `getStaffOverview`, `hireStaff`, `releaseStaff`, `renewStaff` (`requireNoActiveMatch: true`).
- **`TrainingService`** (`training.service.ts`): `getTrainingOverview`, `updateTraining` (`requireNoActiveMatch: true`).
- **`AcademyService`** (`academy.service.ts`): `getAcademyOverview`, `promotePlayer`, `releasePlayer` (`requireNoActiveMatch: true`).
- **`InfrastructureService`** (`infrastructure.service.ts`): `getInfrastructureOverview`, `submitBoardRequest` (`requireNoActiveMatch: true`).
