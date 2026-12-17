# 07. Complete API Reference (`apps/web/src/app/api/`)

All **72 HTTP route handlers** are implemented under `apps/web/src/app/api/`. A machine-readable OpenAPI 3.0.3 specification is provided in [openapi.yaml](openapi.yaml) and [API_INVENTORY.json](API_INVENTORY.json).

## 1. Error Mapping Conventions

- **Phase 7/8 Routes (`_phase7Error.ts`):** `SyntaxError` → `400`; `ConcurrencyConflictError` / `ActiveMatchSessionPending` / `BatchSimulationInProgress` / `PostMatchProcessingPending` → `409`; `NotFound` → `404`; domain/employment errors (`ManagerUnemployed`, `DomainValidation`, etc.) → `400`; fallback → `500`.
- **Interactive Match Session Routes (`session/_error.ts`):** `NotFound` → `404`; `Unauthorized*` → `403`; `ConcurrencyConflictError` / `SessionVersionConflict` / `DuplicateRequestIdPayloadMismatch` → `409` (includes `authoritativeSession`); phase/lineup/sub errors → `400`; fallback → `500`.

## 2. Endpoint Reference by Domain

### 2.1 Clubs & Careers (7 Endpoints)
| Method | Route | Handler File | Service Called | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/clubs` | `apps/web/src/app/api/clubs/route.ts` | `ClubService.listClubs` | `200`, `400`, `500` |
| `GET` | `/api/clubs/[clubId]` | `apps/web/src/app/api/clubs/[clubId]/route.ts` | `ClubService.getClubDetails` | `200`, `400`, `404`, `500` |
| `GET` | `/api/careers` | `apps/web/src/app/api/careers/route.ts` | `CareerService.listCareers` | `200`, `500` |
| `POST` | `/api/careers` | `apps/web/src/app/api/careers/route.ts` | `CareerService.createCareer` | `201`, `400`, `500` |
| `GET` | `/api/careers/[saveId]` | `apps/web/src/app/api/careers/[saveId]/route.ts` | `CareerService.loadCareerWorld` | `200`, `404`, `500` |
| `POST` | `/api/careers/[saveId]/advance-day` | `apps/web/src/app/api/careers/[saveId]/advance-day/route.ts` | `CareerService.advanceCareerDay` | `200`, `400`, `404`, `409`, `500` |
| `GET` | `/api/careers/[saveId]/dashboard` | `apps/web/src/app/api/careers/[saveId]/dashboard/route.ts` | `DashboardService.getDashboardData` | `200`, `404`, `500` |

### 2.2 Squad, Players & Tactics (5 Endpoints)
| Method | Route | Handler File | Service Called | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/careers/[saveId]/squad` | `.../squad/route.ts` | `SquadService.getSquadOverview` | `200`, `404`, `500` |
| `GET` | `/api/careers/[saveId]/players/[playerId]` | `.../players/[playerId]/route.ts` | `SquadService` / `ScoutingService` | `200`, `404`, `500` |
| `GET` | `/api/careers/[saveId]/tactics` | `.../tactics/route.ts` | `TacticsService.getTactics` | `200`, `404`, `500` |
| `PUT` | `/api/careers/[saveId]/tactics` | `.../tactics/route.ts` | `TacticsService.updateTactics` | `200`, `400`, `404`, `409`, `500` |
| `PUT` | `/api/careers/[saveId]/lineup` | `.../lineup/route.ts` | `TacticsService.updateLineup` | `200`, `400`, `404`, `409`, `500` |

### 2.3 Scouting & Transfers (13 Endpoints)
| Method | Route | Service Called | Status Codes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/careers/[saveId]/scouting` | `ScoutingService.searchPlayers` | `200`, `404`, `500` |
| `GET` | `/api/careers/[saveId]/scouting/players/[playerId]` | `ScoutingService.getPlayerProfile` | `200`, `404`, `500` |
| `GET` | `/api/careers/[saveId]/scouting/network` | `ScoutingService.getScoutNetwork` | `200`, `404`, `500` |
| `POST` | `/api/careers/[saveId]/scouting/assign` | `ScoutingService.assignScoutToPlayer` | `200`, `400`, `404` |
| `DELETE` | `/api/careers/[saveId]/scouting/assign` | `ScoutingService.cancelAssignment` | `200`, `400`, `404` |
| `GET` | `/api/careers/[saveId]/scouting/shortlist` | `ScoutingService.getShortlist` | `200`, `404`, `500` |
| `POST` | `/api/careers/[saveId]/scouting/shortlist` | `ScoutingService.addToShortlist` | `200`, `400`, `404` |
| `DELETE` | `/api/careers/[saveId]/scouting/shortlist` | `ScoutingService.removeFromShortlist` | `200`, `400`, `404` |
| `GET` | `/api/careers/[saveId]/transfers` | `TransferService.getTransferHub` | `200`, `404`, `500` |
| `POST` | `/api/careers/[saveId]/transfers/offers` | `TransferService.submitTransferOffer` | `200`, `400`, `404` |
| `POST` | `/api/careers/[saveId]/transfers/offers/[offerId]/respond` | `TransferService.respondTo*` | `200`, `400`, `404` |
| `POST` | `/api/careers/[saveId]/transfers/contracts` | `TransferService.submitContractProposal` | `200`, `400`, `404` |
| `POST` | `/api/careers/[saveId]/transfers/finalize` | `TransferService.finalizeTransfer` | `200`, `400`, `404` |

### 2.4 Matchday Preparation, Simulation, Interactive Session & Post-Match (24 Endpoints)
| Method | Route | Service Called | Status Codes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/careers/[saveId]/matchday/next` | `MatchdayService.getNextFixtureContext` | `200`, `404`, `500` |
| `GET` | `/api/careers/[saveId]/matchday/[fixtureId]/availability` | `MatchdayService.getSquadAvailability` | `200`, `403`, `404`, `500` |
| `GET` | `/api/careers/[saveId]/matchday/[fixtureId]/opponent-report` | `MatchdayService.getOpponentReport` | `200`, `403`, `404`, `500` |
| `GET` | `/api/careers/[saveId]/matchday/[fixtureId]/preparation` | `MatchdayService.getPreparation` | `200`, `403`, `404`, `500` |
| `PUT` | `/api/careers/[saveId]/matchday/[fixtureId]/preparation` | `MatchdayService.savePreparation` | `200`, `400`, `403`, `404`, `409`, `500` |
| `POST` | `/api/careers/[saveId]/matchday/[fixtureId]/validate` | `MatchdayService.validatePreparation` | `200`, `403`, `404`, `500` |
| `POST` | `/api/careers/[saveId]/matchday/[fixtureId]/ready` | `MatchdayService.markPreparationReady` | `200`, `400`, `403`, `404`, `409`, `500` |
| `GET` | `/api/careers/[saveId]/matches/[fixtureId]` | `MatchSimulationService.getMatchSimulation` | `200`, `404`, `500` |
| `POST` | `/api/careers/[saveId]/matches/[fixtureId]/simulate` | `MatchSimulationService.simulateMatch` | `200`, `400`, `403`, `404`, `409`, `500` |
| `GET` | `/api/careers/[saveId]/matches/[fixtureId]/simulation-status` | `worldRepository.loadMatchSimulation` | `200`, `500` |
| `GET` | `/api/careers/[saveId]/matches/[fixtureId]/events` | `MatchSimulationService.getMatchEvents` | `200`, `404`, `500` |
| `GET` | `/api/careers/[saveId]/matches/[fixtureId]/statistics` | `MatchSimulationService.getMatchStatistics` | `200`, `404`, `500` |
| `GET` | `/api/careers/[saveId]/matches/[fixtureId]/report` | `MatchSimulationService.getMatchReport` | `200`, `404`, `500` |
| `GET` | `/api/careers/[saveId]/matches/[fixtureId]/post-match` | `PostMatchProcessingService.getProcessingStatus` | `200`, `404`, `500` |
| `POST` | `/api/careers/[saveId]/matches/[fixtureId]/post-match` | `PostMatchProcessingService.processPostMatch` / `renewLease` | `200`, `400`, `404`, `409`, `500` |
| `PATCH` | `/api/careers/[saveId]/matches/[fixtureId]/post-match` | `PostMatchProcessingService.renewLease` | `200`, `400`, `409`, `500` |
| `GET` | `/api/careers/[saveId]/matches/[fixtureId]/session` | `InteractiveMatchService.inspectSession` | `200`, `403`, `404`, `500` |
| `POST` | `/api/careers/[saveId]/matches/[fixtureId]/session` | `InteractiveMatchService.startOrResumeSession` | `200`, `400`, `403`, `404`, `409`, `500` |
| `POST` | `/api/careers/[saveId]/matches/[fixtureId]/session/advance` | `InteractiveMatchService.advanceSession` | `200`, `400`, `403`, `404`, `409`, `500` |
| `POST` | `/api/careers/[saveId]/matches/[fixtureId]/session/continue` | `InteractiveMatchService.continueFromBreak` | `200`, `400`, `403`, `404`, `409`, `500` |
| `POST` | `/api/careers/[saveId]/matches/[fixtureId]/session/skip-halftime` | `InteractiveMatchService.skipToHalfTime` | `200`, `400`, `403`, `404`, `409`, `500` |
| `PATCH` | `/api/careers/[saveId]/matches/[fixtureId]/session/tactics` | `InteractiveMatchService.applyTactics` | `200`, `400`, `403`, `404`, `409`, `500` |
| `POST` | `/api/careers/[saveId]/matches/[fixtureId]/session/substitute` | `InteractiveMatchService.applySubstitutions` | `200`, `400`, `403`, `404`, `409`, `500` |
| `POST` | `/api/careers/[saveId]/matches/[fixtureId]/session/complete` | `InteractiveMatchService.completeMatch` | `200`, `400`, `403`, `404`, `409`, `500` |

### 2.5 Phase 7 & Phase 8 Career & Club Organization (23 Endpoints)
All 23 endpoints use `handlePhase7ApiError` (`400`, `404`, `409`, `500`):
- **Training:** `GET/POST /api/careers/[saveId]/training` (`TrainingService`)
- **Academy:** `GET /api/careers/[saveId]/academy`, `POST .../promote`, `POST .../release` (`AcademyService`)
- **Staff:** `GET /api/careers/[saveId]/staff`, `POST .../hire`, `POST .../[staffId]/release`, `POST .../[staffId]/renew` (`StaffService`)
- **Finances:** `GET/POST /api/careers/[saveId]/finances` (`FinancesService`)
- **Infrastructure:** `GET /api/careers/[saveId]/infrastructure`, `POST .../request` (`InfrastructureService`)
- **Board:** `GET /api/careers/[saveId]/board`, `POST .../contract/respond` (`BoardService`)
- **Inbox:** `GET /api/careers/[saveId]/inbox`, `POST .../[messageId]/read` (`InboxService`)
- **Jobs:** `GET /api/careers/[saveId]/jobs`, `POST .../[vacancyId]/apply`, `POST .../offers/[offerId]/respond` (`JobMarketService`)
- **Manager:** `GET /api/careers/[saveId]/manager`, `POST .../resign`, `POST .../retire` (`ManagerCareerService`)
