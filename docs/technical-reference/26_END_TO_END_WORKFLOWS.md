# 26. End-to-End Gameplay Workflows

Every workflow trace below is grounded in actual UI handlers, API routes, backend services, engine methods, and SQLite repository operations.

## 1. Create Career (`/career/new` → `/career/[saveId]/dashboard`)
1. `NewCareerPage.handleInitializeCareer` → `POST /api/careers` (`createCareerSchema` Zod check).
2. `CareerService.createCareer` → `prisma.club.findUnique` → `WorldDataLoader.createFreshWorld(1337)` (`RoundRobinGenerator.generateDoubleRoundRobin`) → `world.setHumanControlled(clubId, true)` → `ManagerProfileFactory` + `world.getOrHydrateCareerState()`.
3. `worldRepository.insertNewCareerWorld` → `INSERT INTO save_games (..., version=1)`.
4. `CareerService.loadCareerWorld` verifies reloadability → returns `201` `{ saveId, ... }` → `router.push(/career/${saveId}/dashboard)`.

## 2. Advance Simulation Day (`/career/[saveId]/dashboard`)
1. `DashboardHeader` `Advance Day` button → `CareerDashboardPage.handleAdvanceDay` → `POST /api/careers/[saveId]/advance-day` `{ expectedVersion }`.
2. `CareerService.advanceCareerDay`: acquires `saveLocks`, blocks if `findActiveMatchSession` or `findPendingPostMatchFixture` returns a fixture (`409`), loads world, checks `expectedVersion === version` (`409`), runs `await world.advanceDay()` (Calendar/Recovery → TransferMarket → Matchday Fixtures → Career Daily Tick → ClubOrg Daily Tick).
3. `worldRepository.saveWorldSnapshot(..., expectedVersion)` → CAS `UPDATE save_games SET version = version + 1 WHERE id=? AND version=?`.
4. UI updates `advanceFeedback` and re-fetches `GET /api/careers/[saveId]/dashboard`.

## 3. Matchday Preparation → Live Match → Post-Match Gate
1. **Preparation (`/career/[saveId]/matchday/[fixtureId]`):**
   - `Save Match Preparation` → `PUT .../preparation` → `MatchdayService.savePreparation` → `PreMatchValidator.validate` → `saveMatchPreparation` + `saveCareerWorld` (with rollback on error).
   - `CONFIRM & MARK READY` → `POST .../ready` → `MatchdayService.markPreparationReady` → sets `status = 'READY'`.
2. **Interactive Live Match (`/career/[saveId]/matchday/[fixtureId]/live`):**
   - `Play Live Match` → `POST .../session` → `InteractiveMatchService.startOrResumeSession` → `createMatchSessionIfAbsent` (`INSERT INTO match_sessions`).
   - Playback loop (`setInterval`) → `POST .../session/advance` `{ minutes, expectedVersion, requestId }` → `checkIdempotentRequest` → `InteractiveMatchSession.advanceMinutes` → `updateMatchSessionCAS` + `saveSessionRequest`.
   - `PATCH .../session/tactics` / `POST .../session/substitute` / `POST .../session/skip-halftime` / `POST .../session/continue` / `POST .../session/complete` → on `COMPLETED` or `ABANDONED`, `finalizeInteractiveMatchTx` atomically updates `save_games`, `match_simulations`, and `match_sessions` in one SQLite `$transaction`.
3. **Instant Result Alternative:** `POST .../simulate` → `MatchSimulationService.simulateMatch` → `acquireSimulationLock` → `MatchSimulationEngine.simulate` → `saveMatchSimulation` + `saveCareerWorld`.
4. **Authoritative Post-Match Processing:**
   - UI automatically triggers `POST .../post-match` → `PostMatchProcessingService.processPostMatch`.
   - `acquirePostMatchLock` → `startPostMatchProcessing` → 4 steps (`RecoveryEngine`, `PlayerProgressionEngine`, `InjuryEngine`, `DisciplinaryEngine`) + `recordCompletedMatchForCareer` → `commitPostMatchProcessing` (atomic `$transaction` updating `save_games` + `post_match_processing = COMPLETED`).
   - UI clears `isPostMatchGateActive` and enables `Proceed to Dashboard`.

## 4. Transfers & Scouting
- **Assign Scout:** `ScoutingPage` → `POST .../scouting/assign` → `ScoutingService.assignScoutToPlayer` → `ScoutingEngine.assignScoutToPlayer` → `saveCareerWorld`.
- **Transfer Bid → Contract → Finalize:** `POST .../transfers/offers` → `POST .../transfers/offers/[id]/respond` → `POST .../transfers/contracts` → `POST .../transfers/finalize` (`TransferMarket.finalizeAgreedTransfer` → `TransferExecutionEngine.executePermanentTransfer` with atomic in-memory rollback on error → `saveCareerWorld`).

## 5. Club Operations & Manager Career
- **Club Ops (`/finances`, `/staff`, `/training`, `/academy`, `/infrastructure`):** All mutations call `assertNoActiveMatchOrPostMatch`, verify `expectedVersion`, mutate `clubOrgState`, and commit via `saveCareerWorld(..., { requireNoActiveMatch: true })` → `commitCareerEmploymentMutationTx`.
- **Manager Career (`/board`, `/jobs`, `/profile`):** `BoardService.respondToRenewalOffer`, `JobMarketService.respondToOffer` (`world.switchHumanClub`), `ManagerCareerService.resign`, and `ManagerCareerService.retire` all commit atomically via `CareerService.commitEmploymentMutation` → `commitCareerEmploymentMutationTx`.
