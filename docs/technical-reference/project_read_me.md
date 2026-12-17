# FBM_GAME V1.0 — Complete Project Technical Reference (project_read_me.md)

> Unified single-file edition combining all 38 source-verified technical reference documents from docs/technical-reference/.

**Repository:** C:\\Projects\\FBM_GAME  
**Git HEAD:** c19e382af19dce297f87c606ecf506a5c9a7667e  
**Protected Core DB (data/fbm_core.db):** SHA-256 17384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B\n
## Master Table of Contents

- [01. Project Overview](#01-project-overview)
- [02. Repository Structure & Source File Inventory](#02-repository-structure-source-file-inventory)
- [03. Technology Stack](#03-technology-stack)
- [04. System Architecture & Design Patterns](#04-system-architecture-design-patterns)
- [05. Complete Frontend Implementation (`apps/web`)](#05-complete-frontend-implementation-appsweb)
- [06. Complete Backend Implementation (`apps/web/src/server/`)](#06-complete-backend-implementation-appswebsrcserver)
- [07. Complete API Reference (`apps/web/src/app/api/`)](#07-complete-api-reference-appswebsrcappapi)
- [08. Simulation Engine Core (`packages/engine`)](#08-simulation-engine-core-packagesengine)
- [09. Matchday, Interactive Match & Post-Match Processing](#09-matchday-interactive-match-post-match-processing)
- [10. Competitions & World Calendar (`packages/engine`)](#10-competitions-world-calendar-packagesengine)
- [11. AI Manager System (`packages/engine/src/manager/`)](#11-ai-manager-system-packagesenginesrcmanager)
- [12. Transfers, Contracts, Registration & Scouting (`packages/engine`)](#12-transfers-contracts-registration-scouting-packagesengine)
- [13. Player Development, Condition, Injuries & Discipline](#13-player-development-condition-injuries-discipline)
- [14. Manager Career System (`packages/engine/src/career/`)](#14-manager-career-system-packagesenginesrccareer)
- [15. Financial Engine (`transfer/financial-engine.ts` & `club/organization-finance-engine.ts`)](#15-financial-engine-transferfinancial-enginets-cluborganization-finance-enginets)
- [16. Staff, Training & Youth Academy (`packages/engine/src/club/`)](#16-staff-training-youth-academy-packagesenginesrcclub)
- [17. Infrastructure & Stadium Operations (`packages/engine/src/club/infrastructure-engine.ts`)](#17-infrastructure-stadium-operations-packagesenginesrcclubinfrastructure-enginets)
- [18. Database Architecture](#18-database-architecture)
- [19. Complete Database Data Dictionary](#19-complete-database-data-dictionary)
- [20. Career Snapshot Structure (`save_games.payload_json`)](#20-career-snapshot-structure-savegamespayloadjson)
- [21. Database Repository Reference (`packages/db`)](#21-database-repository-reference-packagesdb)
- [22. Data Pipeline & Provenance (`apps/pipeline/` & `data/`)](#22-data-pipeline-provenance-appspipeline-data)
- [23. Complete Function, Method & Constructor Reference](#23-complete-function-method-constructor-reference)
- [24. Complete Class, Interface & Type Reference](#24-complete-class-interface-type-reference)
- [25. Complete Algorithms & Mathematical Formulas Reference](#25-complete-algorithms-mathematical-formulas-reference)
- [26. End-to-End Gameplay Workflows](#26-end-to-end-gameplay-workflows)
- [27. State Machines Reference](#27-state-machines-reference)
- [28. Security, Concurrency & Integrity Architecture](#28-security-concurrency-integrity-architecture)
- [29. Error Handling Reference](#29-error-handling-reference)
- [30. Performance Architecture](#30-performance-architecture)
- [31. Testing & Requirement-to-Test Traceability](#31-testing-requirement-to-test-traceability)
- [32. Configuration Reference](#32-configuration-reference)
- [33. Installation, Setup & Runtime Lifecycle (Windows PowerShell)](#33-installation-setup-runtime-lifecycle-windows-powershell)
- [34. Development History (Phases 1–8)](#34-development-history-phases-18)
- [35. Architectural Decision Register](#35-architectural-decision-register)
- [36. Known Limitations, Confirmed Defects & Technical Debt](#36-known-limitations-confirmed-defects-technical-debt)
- [37. Developer Maintenance Guide](#37-developer-maintenance-guide)
- [38. Documentation Coverage & Validation Report](#38-documentation-coverage-validation-report)

---

# 01. Project Overview

## 1. Identity & Purpose
- **Project Name:** FBM_GAME (Football Manager Simulation Engine & Web Application)
- **Version:** `1.0.0` (Development Phases 1–8 implemented; Version 1.0 remains unfrozen pending final user approval)
- **Repository:** `C:\Projects\FBM_GAME`
- **Purpose:** A realistic, deterministic, single-player local football management simulation game built with a shared TypeScript simulation engine (`@fbm/engine`), a Next.js 14 full-stack web application (`@fbm/web`), a Prisma/SQLite persistence layer (`@fbm/db`), and a Python 3.11 CC0 data ingestion & attribute synthesis pipeline (`apps/pipeline`).
- **Target Audience:** Single-player football management simulation players and developers/researchers studying deterministic sports simulation engines.

## 2. Implemented Scope vs. Conceptual Ambitions

| Capability | Status | Notes |
| :--- | :--- | :--- |
| Deterministic Simulation Engine (`@fbm/engine`) | **Fully Implemented** | Mulberry32 PRNG, tick-based match engine, 6 formations, AI managers, progression, injuries, discipline. |
| Next.js 14 Web Client & 72 API Routes (`@fbm/web`) | **Fully Implemented** | 18 pages covering career creation, dashboard, squad, tactics, matchday prep, live match, scouting, transfers, club ops, board, jobs, inbox, profile. |
| Interactive Live Matchday + Post-Match Gate | **Fully Implemented** | `InteractiveMatchSession` + `match_session_requests` idempotency + `post_match_processing` fenced leases. |
| Career Management & Club Operations (Phases 7–8) | **Fully Implemented** | Board confidence, contracts, vacancies, job applications, finances, staff, training, academy, infrastructure, abandoned knockout resolution. |
| Python ETL & Rating Pipeline (`apps/pipeline`) | **Fully Implemented** | Ingests `transfermarkt-datasets`, `openfootball`, `wikidata` (CC0 1.0) into SQLite. |
| Candidate Data Enrichment (`enrich_candidate_v1.mjs`) | **Implemented (Separate Artifact)** | Generated `data/fbm_enriched_v1.db`; `data/fbm_core.db` remains the untouched baseline. |
| PostgreSQL Production Runtime | **Unsupported / Not Implemented** | `schema.prisma` has a dual-compatibility comment, but runtime uses SQLite-specific SQL (`PRAGMA`, `julianday`, `strftime`). |
| React Native / Expo Mobile & Fastify Server | **Planned / Not Implemented** | Mentioned in `README.md` diagram only; no mobile or Fastify code exists in the repo. |
| Multi-user Auth & Public Hosting | **Unsupported** | Local single-user trust boundary only. |

## 3. All Eight Development Phases
1. **Phase 1 — Core Engine Foundation:** `FootballWorld`, `DeterministicPRNG`, `MatchSimulator`, `calculateOvr`.
2. **Phase 2 — World Calendar & Competition Engine:** `WorldCalendar`, `SeasonCalendar`, `RoundRobinGenerator`, `LeagueTable`, `CupEngine`, `PromotionRelegationManager`, `EuropeanQualificationResolver`.
3. **Phase 3 — AI Managers & Tactical Intelligence:** `AIManager`, `FormationSelector`, `SquadSelector`, `RotationEngine`, `SubstitutionEngine`, `TacticalEngine`.
4. **Phase 4 — Transfers, Contracts, Registration & Scouting:** `TransferMarket`, `NegotiationEngine`, `ContractEngine`, `LoanEngine`, `RegistrationEngine`, `ScoutingEngine`, `FogOfWarEngine`.
5. **Phase 5 — Career Gameplay & Application Integration:** Next.js 14 web app, `SqliteWorldRepository`, `MatchdayService`, `MatchSimulationService`, `PostMatchProcessingService`.
6. **Phase 6 — Advanced Matchday Experience:** `InteractiveMatchSession`, `MatchKernel`, `MatchPhaseEngine`, `MatchIntelligenceEngine`, `match_sessions` & `match_session_requests`.
7. **Phase 7 — Complete Career Management:** `BoardEngine`, `JobMarketEngine`, `ManagerContractEngine`, `CareerHistoryTracker`, `InboxEngine`, `commitCareerEmploymentMutationTx`.
8. **Phase 8 — Club Infrastructure, Financial Management & Release Readiness:** `OrganizationFinanceEngine`, `StaffEngine`, `TrainingEngine`, `YouthAcademyEngine`, `InfrastructureEngine`, `KnockoutResolutionEngine`.

---

# 02. Repository Structure & Source File Inventory

**Generated:** 2026-11-30T06:15:23.884Z  
**Git HEAD:** `c19e382af19dce297f87c606ecf506a5c9a7667e`  
**Total Project-Owned Code Files:** 301

## 1. High-Level Monorepo Layout

```
FBM_GAME/
├── apps/
│   ├── pipeline/          # Python 3.11 ETL pipeline, CC0 provenance & 1-100 rating synthesizer
│   └── web/               # Next.js 14 App Router frontend, API routes & backend services
├── packages/
│   ├── db/                # Prisma schema, SQLite repository, concurrency & security guards
│   └── engine/            # Shared TypeScript deterministic football simulation engine (@fbm/engine)
├── data/                  # Protected core DB (fbm_core.db), demo DB, test DBs, provenance JSON
├── docs/                  # User guide, installation, backup/restore, performance, technical-reference
├── tools/                 # Auxiliary developer utilities
├── package.json           # Root monorepo scripts & TypeScript devDependency
├── pnpm-workspace.yaml    # pnpm workspace definition (packages/*, apps/*)
└── tsconfig.base.json     # Shared strict TypeScript compiler configuration
```

## 2. Module Group Summary

| Module Group | Files | Primary Responsibility | Reference Document |
| :--- | ---: | :--- | :--- |
| `db-src` | 5 | Prisma repository, security guards, test DB isolation (`packages/db/src/**`) | [21_DATABASE_REPOSITORY_REFERENCE.md](21_DATABASE_REPOSITORY_REFERENCE.md) |
| `engine-src` | 90 | Deterministic simulation engine modules (`packages/engine/src/**`) | [08_SIMULATION_ENGINE.md](08_SIMULATION_ENGINE.md) |
| `engine-tests` | 22 | Engine unit, lifecycle, and benchmark tests (`packages/engine/test/**`) | [31_TESTING_AND_TRACEABILITY.md](31_TESTING_AND_TRACEABILITY.md) |
| `pipeline` | 13 | Python ETL pipeline and JS enrichment scripts (`apps/pipeline/**`) | [22_DATA_PIPELINE_AND_PROVENANCE.md](22_DATA_PIPELINE_AND_PROVENANCE.md) |
| `web-api` | 63 | Next.js App Router HTTP route handlers (`apps/web/src/app/api/**`) | [07_API_REFERENCE.md](07_API_REFERENCE.md) |
| `web-components` | 24 | Reusable React UI components (`apps/web/src/components/**`) | [05_FRONTEND_IMPLEMENTATION.md](05_FRONTEND_IMPLEMENTATION.md) |
| `web-config` | 6 | Next.js, Tailwind, and PostCSS configuration (`apps/web/*`) | [32_CONFIGURATION_REFERENCE.md](32_CONFIGURATION_REFERENCE.md) |
| `web-pages` | 19 | Next.js App Router pages and layouts (`apps/web/src/app/**`) | [05_FRONTEND_IMPLEMENTATION.md](05_FRONTEND_IMPLEMENTATION.md) |
| `web-server` | 22 | Backend business services, DB client, world loader (`apps/web/src/server/**`) | [06_BACKEND_IMPLEMENTATION.md](06_BACKEND_IMPLEMENTATION.md) |
| `web-tests` | 37 | Web API, service, concurrency, and browser E2E tests (`apps/web/test/**`) | [31_TESTING_AND_TRACEABILITY.md](31_TESTING_AND_TRACEABILITY.md) |

## 3. Complete Source File Inventory (301 Files)

### db-src (5 files)

| File Path | Lang | Lines | Classes | Interfaces/Types | Functions/Methods | Key Exports |
| :--- | :---: | ---: | ---: | ---: | ---: | :--- |
| `packages/db/src/index.ts` | typescript | 4 | 0 | 0 | 0 | `re-export from @prisma/client`, `re-export from ./repository.js`, `re-export from ./security.js` |
| `packages/db/src/repository.ts` | typescript | 2156 | 4 | 8 | 56 | `StaleFencingTokenError`, `ConcurrencyConflictError`, `SaveNotFoundError`, `PrismaTransactionClient`, `SaveWorldSnapshotInTxParams` (+7) |
| `packages/db/src/security.ts` | typescript | 140 | 0 | 0 | 5 | `findRepoRoot`, `resolveDatabaseFilePath`, `isCoreDatabase`, `isTestEnvironment`, `assertDatabaseAccessAllowed` |
| `packages/db/src/test-db.ts` | typescript | 230 | 0 | 0 | 4 | `resolveDatabaseFilePath`, `isCoreDatabase`, `isTestEnvironment`, `assertDatabaseAccessAllowed`, `findRepoRoot` (+3) |
| `packages/db/src/testing.ts` | typescript | 2 | 0 | 0 | 0 | `re-export from ./test-db.js` |

### engine-src (90 files)

| File Path | Lang | Lines | Classes | Interfaces/Types | Functions/Methods | Key Exports |
| :--- | :---: | ---: | ---: | ---: | ---: | :--- |
| `packages/engine/src/calendar/fixture-scheduler.ts` | typescript | 401 | 1 | 0 | 12 | `GENESIS_HASH`, `AUTHORIZED_SCHEDULING_ROLES`, `isAuthorizedSchedulingAuthority`, `FixtureScheduler` |
| `packages/engine/src/calendar/index.ts` | typescript | 6 | 0 | 0 | 0 | `re-export from ./types.js`, `re-export from ./season-calendar.js`, `re-export from ./recovery-engine.js`, `re-export from ./fixture-scheduler.js`, `re-export from ./world-calendar.js` |
| `packages/engine/src/calendar/recovery-engine.ts` | typescript | 277 | 1 | 0 | 7 | `RecoveryEngine` |
| `packages/engine/src/calendar/season-calendar.ts` | typescript | 300 | 1 | 0 | 13 | `SeasonCalendar` |
| `packages/engine/src/calendar/types.ts` | typescript | 94 | 0 | 12 | 0 | `TransferWindowType`, `TransferWindow`, `InternationalBreak`, `SeasonSchedule`, `SlotType` (+7) |
| `packages/engine/src/calendar/world-calendar.ts` | typescript | 162 | 1 | 0 | 6 | `WorldCalendar` |
| `packages/engine/src/career/board-engine.ts` | typescript | 338 | 1 | 0 | 5 | `DEFAULT_BOARD_WEIGHTS`, `DEFAULT_CONFIDENCE_THRESHOLDS`, `BoardEngine` |
| `packages/engine/src/career/career-history-tracker.ts` | typescript | 195 | 1 | 0 | 5 | `CareerHistoryTracker` |
| `packages/engine/src/career/career-types.ts` | typescript | 312 | 0 | 27 | 0 | `EmploymentStatus`, `JobSecurityStatus`, `ExitReason`, `ObjectiveCategory`, `ObjectivePriority` (+22) |
| `packages/engine/src/career/inbox-engine.ts` | typescript | 66 | 1 | 0 | 3 | `InboxEngine` |
| `packages/engine/src/career/index.ts` | typescript | 8 | 0 | 0 | 0 | `re-export from ./career-types.js`, `re-export from ./inbox-engine.js`, `re-export from ./manager-contract-engine.js`, `re-export from ./board-engine.js`, `re-export from ./career-history-tracker.js` (+2) |
| `packages/engine/src/career/job-market-engine.ts` | typescript | 349 | 1 | 0 | 7 | `JobMarketEngine` |
| `packages/engine/src/career/legacy-hydrator.ts` | typescript | 150 | 0 | 0 | 1 | `hydrateLegacyCareerState` |
| `packages/engine/src/career/manager-contract-engine.ts` | typescript | 214 | 1 | 0 | 8 | `ManagerContractEngine` |
| `packages/engine/src/club/club-org-hydrator.ts` | typescript | 152 | 1 | 0 | 2 | `ClubOrgHydrator` |
| `packages/engine/src/club/club-org-types.ts` | typescript | 312 | 0 | 28 | 0 | `ClubStaffRole`, `ClubStaffAttributes`, `ClubStaffMember`, `StaffEffectSummary`, `TrainingSessionType` (+23) |
| `packages/engine/src/club/index.ts` | typescript | 8 | 0 | 0 | 0 | `re-export from ./club-org-types.js`, `re-export from ./organization-finance-engine.js`, `re-export from ./staff-engine.js`, `re-export from ./training-engine.js`, `re-export from ./youth-academy-engine.js` (+2) |
| `packages/engine/src/club/infrastructure-engine.ts` | typescript | 519 | 1 | 0 | 9 | `InfrastructureEngine` |
| `packages/engine/src/club/organization-finance-engine.ts` | typescript | 539 | 1 | 0 | 8 | `OrganizationFinanceEngine` |
| `packages/engine/src/club/staff-engine.ts` | typescript | 324 | 1 | 0 | 10 | `ALL_CLUB_STAFF_ROLES`, `StaffEngine` |
| `packages/engine/src/club/training-engine.ts` | typescript | 246 | 1 | 0 | 3 | `TrainingEngine` |
| `packages/engine/src/club/youth-academy-engine.ts` | typescript | 387 | 1 | 0 | 8 | `YouthAcademyEngine` |
| `packages/engine/src/competition/competition-config.ts` | typescript | 469 | 1 | 6 | 4 | `CompetitionFormatType`, `QualificationTarget`, `QualificationSlot`, `KnockoutStageConfig`, `RegulatorySourceCitation` (+2) |
| `packages/engine/src/competition/competition-manager.ts` | typescript | 180 | 1 | 0 | 11 | `CompetitionManager` |
| `packages/engine/src/competition/cup-engine.ts` | typescript | 212 | 1 | 0 | 5 | `CupEngine` |
| `packages/engine/src/competition/disciplinary-engine.ts` | typescript | 404 | 1 | 1 | 5 | `DisciplinaryInputEvent`, `DEFAULT_DOMESTIC_REGULATIONS`, `DEFAULT_CONTINENTAL_REGULATIONS`, `DisciplinaryEngine` |
| `packages/engine/src/competition/disciplinary-types.ts` | typescript | 53 | 0 | 7 | 0 | `SuspensionScope`, `YellowCardThresholdRule`, `DisciplinaryRegulations`, `DisciplinaryRecordResult`, `DisciplinaryServedResult` (+2) |
| `packages/engine/src/competition/european-qualification.ts` | typescript | 607 | 1 | 7 | 5 | `LeagueStandingRecord`, `EuropeanQualificationEntry`, `RelegationEntry`, `AssociationCoefficientRecord`, `TitleholderRebalancingResult` (+4) |
| `packages/engine/src/competition/fixture-validator.ts` | typescript | 276 | 1 | 2 | 1 | `FixtureValidationIssue`, `FixtureValidationReport`, `FixtureValidator` |
| `packages/engine/src/competition/index.ts` | typescript | 13 | 0 | 0 | 0 | `re-export from ./types.js`, `re-export from ./competition-config.js`, `re-export from ./european-qualification.js`, `re-export from ./league-table.js`, `re-export from ./round-robin-generator.js` (+7) |
| `packages/engine/src/competition/knockout-resolution.ts` | typescript | 121 | 1 | 0 | 1 | `KnockoutResolutionEngine` |
| `packages/engine/src/competition/league-table.ts` | typescript | 290 | 1 | 1 | 10 | `LeagueTable` |
| `packages/engine/src/competition/promotion-relegation.ts` | typescript | 50 | 1 | 0 | 1 | `PromotionRelegationManager` |
| `packages/engine/src/competition/round-robin-generator.ts` | typescript | 187 | 1 | 2 | 1 | `PairedClubConstraint`, `RoundRobinGenerationOptions`, `RoundRobinGenerator` |
| `packages/engine/src/competition/types.ts` | typescript | 60 | 0 | 5 | 0 | `LeagueRules`, `CupRound`, `CupTie`, `CupRules`, `PromotionRelegationTransition` |
| `packages/engine/src/index.ts` | typescript | 18 | 0 | 0 | 0 | `re-export from ./types/index.js`, `re-export from ./simulation/prng.js`, `re-export from ./simulation/match-engine.js`, `re-export from ./rating/ovr-calculator.js`, `re-export from ./calendar/index.js` (+11) |
| `packages/engine/src/injury/index.ts` | typescript | 4 | 0 | 0 | 0 | `re-export from ./types.js`, `re-export from ./injury-catalog.js`, `re-export from ./injury-engine.js` |
| `packages/engine/src/injury/injury-catalog.ts` | typescript | 97 | 0 | 0 | 0 | `INJURY_CATALOG`, `DEFAULT_INJURY_TYPE` |
| `packages/engine/src/injury/injury-engine.ts` | typescript | 385 | 1 | 0 | 4 | `InjuryEngine` |
| `packages/engine/src/injury/types.ts` | typescript | 49 | 0 | 5 | 0 | `InjuryBodyPart`, `InjurySeverity`, `InjuryTypeDefinition`, `GenerateInjuryOptions`, `InjuryHealingAdvanceResult` |
| `packages/engine/src/manager/ai-manager.ts` | typescript | 211 | 1 | 0 | 7 | `AIManager` |
| `packages/engine/src/manager/formation-selector.ts` | typescript | 141 | 1 | 0 | 1 | `FormationSelector` |
| `packages/engine/src/manager/index.ts` | typescript | 10 | 0 | 0 | 0 | `re-export from ./manager-types.js`, `re-export from ./manager-profile.js`, `re-export from ./squad-selector.js`, `re-export from ./formation-selector.js`, `re-export from ./tactical-engine.js` (+4) |
| `packages/engine/src/manager/manager-evaluation.ts` | typescript | 132 | 1 | 1 | 2 | `SelectionValidationReport`, `ManagerEvaluation` |
| `packages/engine/src/manager/manager-profile.ts` | typescript | 268 | 1 | 0 | 7 | `ManagerProfileFactory` |
| `packages/engine/src/manager/manager-types.ts` | typescript | 108 | 0 | 16 | 0 | `Formation`, `Mentality`, `Tempo`, `PressingIntensity`, `DefensiveLine` (+11) |
| `packages/engine/src/manager/rotation-engine.ts` | typescript | 102 | 1 | 2 | 1 | `PlayerImportance`, `PlayerRotationAssessment`, `RotationEngine` |
| `packages/engine/src/manager/squad-selector.ts` | typescript | 400 | 1 | 1 | 4 | `RequiredSlot`, `SquadSelector` |
| `packages/engine/src/manager/substitution-engine.ts` | typescript | 183 | 1 | 0 | 2 | `SubstitutionEngine` |
| `packages/engine/src/manager/tactical-engine.ts` | typescript | 160 | 1 | 0 | 3 | `TacticalEngine` |
| `packages/engine/src/match/index.ts` | typescript | 9 | 0 | 0 | 0 | `re-export from ./match-types.js`, `re-export from ./match-phase-engine.js`, `re-export from ./penalty-shootout.js`, `re-export from ./player-performance-engine.js`, `re-export from ./match-kernel.js` (+3) |
| `packages/engine/src/match/interactive-match-session.ts` | typescript | 1163 | 1 | 5 | 20 | `INTERACTIVE_SESSION_SCHEMA_VERSION`, `INTERACTIVE_SESSION_ENGINE_VERSION`, `GroupedSubstitutionItem`, `TacticalLogEntry`, `InteractiveMatchSnapshot` (+3) |
| `packages/engine/src/match/match-intelligence.ts` | typescript | 179 | 1 | 3 | 1 | `MatchIntelligenceWarning`, `MatchIntelligenceRecommendation`, `MatchIntelligenceReport`, `MatchIntelligenceEngine` |
| `packages/engine/src/match/match-kernel.ts` | typescript | 725 | 0 | 3 | 14 | `InMatchPlayer`, `MatchSimulationConfig`, `MinuteSubstitutionState`, `simulateMatchMinute`, `decayPlayerCondition` (+12) |
| `packages/engine/src/match/match-phase-engine.ts` | typescript | 59 | 2 | 0 | 4 | `InvalidPhaseTransitionError`, `MatchPhaseEngine` |
| `packages/engine/src/match/match-simulation-engine.ts` | typescript | 607 | 1 | 0 | 3 | `InMatchPlayer`, `MatchSimulationConfig`, `MatchSimulationEngine` |
| `packages/engine/src/match/match-types.ts` | typescript | 169 | 0 | 8 | 0 | `MatchPhase`, `MatchEventType`, `DetailedMatchEvent`, `MatchPenaltyAttempt`, `PlayerMatchPerformance` (+3) |
| `packages/engine/src/match/penalty-shootout.ts` | typescript | 208 | 1 | 1 | 2 | `PenaltyShootoutResult`, `PenaltyShootoutEngine` |
| `packages/engine/src/match/player-performance-engine.ts` | typescript | 184 | 1 | 1 | 2 | `PerformanceTracker`, `PlayerPerformanceEngine` |
| `packages/engine/src/matchday/index.ts` | typescript | 4 | 0 | 0 | 0 | `re-export from ./matchday-types.js`, `re-export from ./opponent-intel-generator.js`, `re-export from ./pre-match-validator.js` |
| `packages/engine/src/matchday/matchday-types.ts` | typescript | 123 | 0 | 11 | 0 | `PreparationStatus`, `MatchdayStarterSlot`, `PlayerInstruction`, `OppositionInstruction`, `KeyOpponentPlayerBrief` (+6) |
| `packages/engine/src/matchday/opponent-intel-generator.ts` | typescript | 135 | 1 | 0 | 1 | `OpponentIntelGenerator` |
| `packages/engine/src/matchday/pre-match-validator.ts` | typescript | 502 | 1 | 1 | 4 | `PreMatchValidationInput`, `PreMatchValidator` |
| `packages/engine/src/progression/index.ts` | typescript | 3 | 0 | 0 | 0 | `re-export from ./types.js`, `re-export from ./progression-engine.js` |
| `packages/engine/src/progression/progression-engine.ts` | typescript | 469 | 1 | 0 | 10 | `DEFAULT_PROGRESSION_CONFIG`, `PlayerProgressionEngine` |
| `packages/engine/src/progression/types.ts` | typescript | 40 | 0 | 5 | 0 | `AgeDevelopmentPhase`, `AttributeProgressionDelta`, `PlayerProgressionResult`, `MatchProgressionOptions`, `ProgressionConfig` |
| `packages/engine/src/rating/ovr-calculator.ts` | typescript | 180 | 0 | 1 | 1 | `POSITIONAL_WEIGHTS`, `calculateOvr` |
| `packages/engine/src/scouting/fog-of-war.ts` | typescript | 205 | 1 | 0 | 5 | `FogOfWarEngine` |
| `packages/engine/src/scouting/index.ts` | typescript | 4 | 0 | 0 | 0 | `re-export from ./scouting-types.js`, `re-export from ./fog-of-war.js`, `re-export from ./scouting-engine.js` |
| `packages/engine/src/scouting/scouting-engine.ts` | typescript | 401 | 1 | 0 | 16 | `ScoutingEngine` |
| `packages/engine/src/scouting/scouting-types.ts` | typescript | 120 | 0 | 11 | 0 | `ScoutingAssignmentType`, `ScoutingAssignmentStatus`, `ScoutRecommendation`, `ShortlistPriority`, `Scout` (+6) |
| `packages/engine/src/simulation/match-engine.ts` | typescript | 663 | 1 | 2 | 12 | `MatchPlayer`, `MatchSimulationOptions`, `MatchSimulator` |
| `packages/engine/src/simulation/prng.ts` | typescript | 71 | 1 | 0 | 8 | `DeterministicPRNG` |
| `packages/engine/src/transfer/contract-engine.ts` | typescript | 320 | 1 | 0 | 13 | `ContractEngine` |
| `packages/engine/src/transfer/financial-engine.ts` | typescript | 616 | 1 | 0 | 22 | `FinancialEngine` |
| `packages/engine/src/transfer/index.ts` | typescript | 11 | 0 | 0 | 0 | `re-export from ./transfer-types.js`, `re-export from ./financial-engine.js`, `re-export from ./contract-engine.js`, `re-export from ./player-valuation.js`, `re-export from ./recruitment-engine.js` (+5) |
| `packages/engine/src/transfer/loan-engine.ts` | typescript | 207 | 1 | 0 | 9 | `LoanEngine` |
| `packages/engine/src/transfer/negotiation-engine.ts` | typescript | 400 | 1 | 0 | 13 | `NegotiationEngine` |
| `packages/engine/src/transfer/player-valuation.ts` | typescript | 200 | 1 | 0 | 3 | `PlayerValuationEngine` |
| `packages/engine/src/transfer/recruitment-engine.ts` | typescript | 298 | 1 | 0 | 3 | `RecruitmentEngine` |
| `packages/engine/src/transfer/registration-engine.ts` | typescript | 895 | 1 | 0 | 22 | `RegistrationEngine` |
| `packages/engine/src/transfer/transfer-execution.ts` | typescript | 252 | 1 | 0 | 6 | `TransferExecutionEngine` |
| `packages/engine/src/transfer/transfer-market.ts` | typescript | 792 | 1 | 1 | 15 | `TransferMarketDayReport`, `TransferMarket` |
| `packages/engine/src/transfer/transfer-types.ts` | typescript | 304 | 0 | 26 | 0 | `DataSource`, `SquadRole`, `ContractStatus`, `TransferType`, `NegotiationStatus` (+21) |
| `packages/engine/src/types/index.ts` | typescript | 384 | 0 | 27 | 0 | `Position`, `PlayerAttributes`, `GranularActiveInjury`, `LegacyUnclassifiedInjury`, `QuarantinedInjuryRecord` (+22) |
| `packages/engine/src/world/football-world.ts` | typescript | 1509 | 1 | 0 | 25 | `FootballWorld` |
| `packages/engine/src/world/index.ts` | typescript | 5 | 0 | 0 | 0 | `re-export from ./types.js`, `re-export from ./storage-adapter.js`, `re-export from ./football-world.js`, `re-export from ./state-normalizer.js` |
| `packages/engine/src/world/state-normalizer.ts` | typescript | 470 | 1 | 2 | 9 | `CompetitionSuspensionCheckResult`, `PlayerSelectionAvailabilityResult`, `isIsoDateString`, `isValidGranularInjury`, `isValidLegacyInjury` (+5) |
| `packages/engine/src/world/storage-adapter.ts` | typescript | 206 | 3 | 1 | 10 | `InMemoryStorageAdapter`, `DelegatedStorageAdapter`, `ISqliteWorldRepository`, `SqliteStorageAdapter` |
| `packages/engine/src/world/types.ts` | typescript | 49 | 0 | 3 | 0 | `SerializedWorldState`, `IWorldStorageAdapter`, `FootballWorldOptions` |

### engine-tests (22 files)

| File Path | Lang | Lines | Classes | Interfaces/Types | Functions/Methods | Key Exports |
| :--- | :---: | ---: | ---: | ---: | ---: | :--- |
| `packages/engine/test/age-integrity.test.ts` | typescript | 316 | 0 | 0 | 1 | — |
| `packages/engine/test/benchmark.test.ts` | typescript | 451 | 0 | 0 | 3 | — |
| `packages/engine/test/benchmark.ts` | typescript | 115 | 0 | 0 | 3 | — |
| `packages/engine/test/calendar.test.ts` | typescript | 298 | 0 | 0 | 0 | — |
| `packages/engine/test/competition-foundation.test.ts` | typescript | 276 | 0 | 0 | 1 | — |
| `packages/engine/test/competition-lifecycle-edge-cases.test.ts` | typescript | 435 | 0 | 0 | 1 | — |
| `packages/engine/test/competition.test.ts` | typescript | 235 | 0 | 0 | 1 | — |
| `packages/engine/test/condition-recovery-fatigue.test.ts` | typescript | 260 | 0 | 0 | 1 | — |
| `packages/engine/test/database-integration.test.ts` | typescript | 101 | 0 | 0 | 0 | — |
| `packages/engine/test/disciplinary-engine.test.ts` | typescript | 428 | 0 | 0 | 2 | — |
| `packages/engine/test/injury-lifecycle.test.ts` | typescript | 383 | 0 | 0 | 1 | — |
| `packages/engine/test/interactive-match.test.ts` | typescript | 263 | 0 | 0 | 3 | — |
| `packages/engine/test/manager-hardening.test.ts` | typescript | 706 | 0 | 0 | 1 | — |
| `packages/engine/test/manager.test.ts` | typescript | 875 | 0 | 0 | 4 | — |
| `packages/engine/test/match-simulation.test.ts` | typescript | 268 | 0 | 0 | 2 | — |
| `packages/engine/test/phase-7-career-management.test.ts` | typescript | 331 | 0 | 0 | 1 | — |
| `packages/engine/test/phase-8-club-infrastructure.test.ts` | typescript | 471 | 0 | 0 | 2 | — |
| `packages/engine/test/player-progression.test.ts` | typescript | 369 | 0 | 0 | 3 | — |
| `packages/engine/test/scouting.test.ts` | typescript | 312 | 0 | 0 | 2 | — |
| `packages/engine/test/simulation.test.ts` | typescript | 124 | 0 | 0 | 2 | — |
| `packages/engine/test/transfer-validation.test.ts` | typescript | 850 | 0 | 0 | 3 | — |
| `packages/engine/test/transfer.test.ts` | typescript | 1214 | 0 | 0 | 3 | — |

### pipeline (13 files)

| File Path | Lang | Lines | Classes | Interfaces/Types | Functions/Methods | Key Exports |
| :--- | :---: | ---: | ---: | ---: | ---: | :--- |
| `apps/pipeline/config.py` | python | 41 | 0 | 0 | 0 | — |
| `apps/pipeline/downloaders/openfootball.py` | python | 65 | 1 | 0 | 3 | `OpenFootballDownloader` |
| `apps/pipeline/downloaders/transfermarkt.py` | python | 69 | 1 | 0 | 3 | `TransfermarktDownloader` |
| `apps/pipeline/enrich_candidate_v1.mjs` | javascript | 216 | 0 | 0 | 2 | — |
| `apps/pipeline/exporters/sqlite_exporter.py` | python | 227 | 1 | 0 | 2 | `SQLiteExporter` |
| `apps/pipeline/main.py` | python | 116 | 0 | 0 | 1 | `run_pipeline` |
| `apps/pipeline/normalizers/fixture_normalizer.py` | python | 205 | 1 | 0 | 2 | `FixtureNormalizer` |
| `apps/pipeline/normalizers/ingest_core.py` | python | 331 | 1 | 0 | 4 | `NormalizationEngine` |
| `apps/pipeline/normalizers/mod_manager.py` | python | 121 | 1 | 0 | 3 | `DataPackManager` |
| `apps/pipeline/registry.py` | python | 110 | 1 | 0 | 3 | `ProvenanceRegistry` |
| `apps/pipeline/synthesizers/rating_engine.py` | python | 260 | 1 | 0 | 3 | `RatingSynthesizer` |
| `apps/pipeline/tests/test_pipeline.py` | python | 124 | 0 | 0 | 5 | `test_provenance_sources_registered`, `test_rating_synthesizer_ovr_bounds`, `test_attribute_synthesis_bounds_and_roles`, `test_sqlite_database_quality_and_fk_integrity`, `test_datapack_import_export` |
| `apps/pipeline/validators/data_validator.py` | python | 137 | 1 | 0 | 2 | `DataQualityValidator` |

### web-api (63 files)

| File Path | Lang | Lines | Classes | Interfaces/Types | Functions/Methods | Key Exports |
| :--- | :---: | ---: | ---: | ---: | ---: | :--- |
| `apps/web/src/app/api/careers/[saveId]/_phase7Error.ts` | typescript | 39 | 0 | 0 | 1 | `handlePhase7ApiError` |
| `apps/web/src/app/api/careers/[saveId]/academy/promote/route.ts` | typescript | 22 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/academy/release/route.ts` | typescript | 21 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/academy/route.ts` | typescript | 17 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/advance-day/route.ts` | typescript | 46 | 0 | 0 | 1 | `dynamic`, `POST` |
| `apps/web/src/app/api/careers/[saveId]/board/contract/respond/route.ts` | typescript | 26 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/board/route.ts` | typescript | 17 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/dashboard/route.ts` | typescript | 23 | 0 | 0 | 1 | `dynamic`, `GET` |
| `apps/web/src/app/api/careers/[saveId]/finances/route.ts` | typescript | 34 | 0 | 0 | 2 | `GET`, `POST` |
| `apps/web/src/app/api/careers/[saveId]/inbox/[messageId]/read/route.ts` | typescript | 18 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/inbox/route.ts` | typescript | 17 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/infrastructure/request/route.ts` | typescript | 25 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/infrastructure/route.ts` | typescript | 17 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/jobs/[vacancyId]/apply/route.ts` | typescript | 18 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/jobs/offers/[offerId]/respond/route.ts` | typescript | 27 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/jobs/route.ts` | typescript | 17 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/lineup/route.ts` | typescript | 41 | 0 | 0 | 1 | `PUT` |
| `apps/web/src/app/api/careers/[saveId]/manager/resign/route.ts` | typescript | 18 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/manager/retire/route.ts` | typescript | 18 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/manager/route.ts` | typescript | 17 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/matchday/[fixtureId]/availability/route.ts` | typescript | 22 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/matchday/[fixtureId]/opponent-report/route.ts` | typescript | 22 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/matchday/[fixtureId]/preparation/route.ts` | typescript | 52 | 0 | 0 | 2 | `GET`, `PUT` |
| `apps/web/src/app/api/careers/[saveId]/matchday/[fixtureId]/ready/route.ts` | typescript | 31 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/matchday/[fixtureId]/validate/route.ts` | typescript | 22 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/matchday/next/route.ts` | typescript | 19 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/events/route.ts` | typescript | 23 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/post-match/route.ts` | typescript | 123 | 0 | 0 | 3 | `POST`, `PATCH`, `GET` |
| `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/report/route.ts` | typescript | 23 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/route.ts` | typescript | 24 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/session/_error.ts` | typescript | 73 | 0 | 0 | 1 | `handleSessionError` |
| `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/session/advance/route.ts` | typescript | 38 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/session/complete/route.ts` | typescript | 36 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/session/continue/route.ts` | typescript | 36 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/session/route.ts` | typescript | 30 | 0 | 0 | 2 | `dynamic`, `GET`, `POST` |
| `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/session/skip-halftime/route.ts` | typescript | 36 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/session/substitute/route.ts` | typescript | 46 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/session/tactics/route.ts` | typescript | 49 | 0 | 0 | 1 | `PATCH` |
| `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/simulate/route.ts` | typescript | 39 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/simulation-status/route.ts` | typescript | 32 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/statistics/route.ts` | typescript | 23 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/players/[playerId]/route.ts` | typescript | 34 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/route.ts` | typescript | 28 | 0 | 0 | 1 | `dynamic`, `GET` |
| `apps/web/src/app/api/careers/[saveId]/scouting/assign/route.ts` | typescript | 61 | 0 | 0 | 2 | `POST`, `DELETE` |
| `apps/web/src/app/api/careers/[saveId]/scouting/network/route.ts` | typescript | 19 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/scouting/players/[playerId]/route.ts` | typescript | 19 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/scouting/route.ts` | typescript | 50 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/scouting/shortlist/route.ts` | typescript | 65 | 0 | 0 | 3 | `GET`, `POST`, `DELETE` |
| `apps/web/src/app/api/careers/[saveId]/squad/route.ts` | typescript | 19 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/staff/[staffId]/release/route.ts` | typescript | 20 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/staff/[staffId]/renew/route.ts` | typescript | 22 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/staff/hire/route.ts` | typescript | 23 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/staff/route.ts` | typescript | 17 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/[saveId]/tactics/route.ts` | typescript | 50 | 0 | 0 | 2 | `GET`, `PUT` |
| `apps/web/src/app/api/careers/[saveId]/training/route.ts` | typescript | 35 | 0 | 0 | 2 | `GET`, `POST` |
| `apps/web/src/app/api/careers/[saveId]/transfers/contracts/route.ts` | typescript | 44 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/transfers/finalize/route.ts` | typescript | 26 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/transfers/offers/[offerId]/respond/route.ts` | typescript | 45 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/transfers/offers/route.ts` | typescript | 50 | 0 | 0 | 1 | `POST` |
| `apps/web/src/app/api/careers/[saveId]/transfers/route.ts` | typescript | 19 | 0 | 0 | 1 | `GET` |
| `apps/web/src/app/api/careers/route.ts` | typescript | 40 | 0 | 0 | 2 | `dynamic`, `GET`, `POST` |
| `apps/web/src/app/api/clubs/[clubId]/route.ts` | typescript | 32 | 0 | 0 | 1 | `dynamic`, `GET` |
| `apps/web/src/app/api/clubs/route.ts` | typescript | 37 | 0 | 0 | 1 | `dynamic`, `GET` |

### web-components (24 files)

| File Path | Lang | Lines | Classes | Interfaces/Types | Functions/Methods | Key Exports |
| :--- | :---: | ---: | ---: | ---: | ---: | :--- |
| `apps/web/src/components/club/ClubBrowser.tsx` | tsx | 376 | 0 | 1 | 3 | `ClubBrowser` |
| `apps/web/src/components/club/ClubDetailModal.tsx` | tsx | 236 | 0 | 1 | 1 | `ClubDetailModal` |
| `apps/web/src/components/dashboard/ActivityFeed.tsx` | tsx | 98 | 0 | 1 | 2 | `ActivityFeed` |
| `apps/web/src/components/dashboard/FinancesWidget.tsx` | tsx | 96 | 0 | 1 | 1 | `FinancesWidget` |
| `apps/web/src/components/dashboard/Header.tsx` | tsx | 121 | 0 | 1 | 1 | `DashboardHeader` |
| `apps/web/src/components/dashboard/NextMatchCard.tsx` | tsx | 196 | 0 | 1 | 1 | `NextMatchCard` |
| `apps/web/src/components/dashboard/SquadConditionWidget.tsx` | tsx | 148 | 0 | 1 | 1 | `SquadConditionWidget` |
| `apps/web/src/components/dashboard/StandingsWidget.tsx` | tsx | 138 | 0 | 1 | 1 | `StandingsWidget` |
| `apps/web/src/components/layout/Navbar.tsx` | tsx | 400 | 0 | 1 | 1 | `Navbar` |
| `apps/web/src/components/manager/ManagerForm.tsx` | tsx | 157 | 0 | 1 | 2 | `ManagerForm` |
| `apps/web/src/components/matchday/AssistantManagerPanel.tsx` | tsx | 119 | 0 | 2 | 1 | `AssistantManagerPanel` |
| `apps/web/src/components/matchday/MatchdayTacticsAndLineup.tsx` | tsx | 597 | 0 | 2 | 5 | `MatchdayTacticsAndLineup` |
| `apps/web/src/components/matchday/MatchHeader.tsx` | tsx | 236 | 0 | 1 | 2 | `MatchHeader` |
| `apps/web/src/components/matchday/MatchPitchView.tsx` | tsx | 194 | 0 | 2 | 2 | `MatchPitchView` |
| `apps/web/src/components/matchday/OpponentIntelligenceCard.tsx` | tsx | 210 | 0 | 1 | 3 | `OpponentIntelligenceCard` |
| `apps/web/src/components/matchday/PreMatchValidationPanel.tsx` | tsx | 225 | 0 | 1 | 1 | `PreMatchValidationPanel` |
| `apps/web/src/components/matchday/SquadAvailabilityAudit.tsx` | tsx | 204 | 0 | 1 | 1 | `SquadAvailabilityAudit` |
| `apps/web/src/components/matchday/TacticalControlsDrawer.tsx` | tsx | 280 | 0 | 3 | 3 | `TacticalControlsDrawer` |
| `apps/web/src/components/shared/ClubBadge.tsx` | tsx | 42 | 0 | 1 | 1 | `ClubBadge` |
| `apps/web/src/components/shared/FormBadge.tsx` | tsx | 27 | 0 | 1 | 1 | `FormBadge` |
| `apps/web/src/components/shared/RatingBadge.tsx` | tsx | 23 | 0 | 1 | 1 | `RatingBadge` |
| `apps/web/src/components/squad/PlayerProfileModal.tsx` | tsx | 387 | 0 | 1 | 2 | `PlayerProfileModal` |
| `apps/web/src/components/tactics/PitchBoard.tsx` | tsx | 211 | 0 | 2 | 1 | `PitchBoard` |
| `apps/web/src/components/tactics/TacticalInstructionsPanel.tsx` | tsx | 206 | 0 | 1 | 1 | `TacticalInstructionsPanel` |

### web-config (6 files)

| File Path | Lang | Lines | Classes | Interfaces/Types | Functions/Methods | Key Exports |
| :--- | :---: | ---: | ---: | ---: | ---: | :--- |
| `apps/web/next.config.mjs` | javascript | 16 | 0 | 0 | 0 | — |
| `apps/web/postcss.config.js` | javascript | 7 | 0 | 0 | 0 | — |
| `apps/web/src/lib/constants.ts` | typescript | 159 | 0 | 3 | 0 | `REAL_NATIONALITIES`, `RealNationality`, `TACTICAL_PHILOSOPHIES`, `TacticalPhilosophyId`, `SUPPORTED_FORMATIONS` (+10) |
| `apps/web/src/lib/formatting.ts` | typescript | 62 | 0 | 0 | 6 | `formatCurrency`, `formatCurrencyEur`, `formatNumber`, `formatDate`, `formatDateTime` (+2) |
| `apps/web/src/lib/validation.ts` | typescript | 73 | 0 | 4 | 0 | `createCareerSchema`, `CreateCareerDto`, `clubQuerySchema`, `ClubQueryDto`, `formationEnum` (+4) |
| `apps/web/tailwind.config.js` | javascript | 37 | 0 | 0 | 0 | — |

### web-pages (19 files)

| File Path | Lang | Lines | Classes | Interfaces/Types | Functions/Methods | Key Exports |
| :--- | :---: | ---: | ---: | ---: | ---: | :--- |
| `apps/web/src/app/career/[saveId]/academy/page.tsx` | tsx | 194 | 0 | 0 | 4 | `AcademyPage` |
| `apps/web/src/app/career/[saveId]/board/page.tsx` | tsx | 254 | 0 | 0 | 4 | `BoardRoomPage` |
| `apps/web/src/app/career/[saveId]/dashboard/page.tsx` | tsx | 317 | 0 | 0 | 3 | `CareerDashboardPage` |
| `apps/web/src/app/career/[saveId]/finances/page.tsx` | tsx | 271 | 0 | 0 | 3 | `FinancesPage` |
| `apps/web/src/app/career/[saveId]/inbox/page.tsx` | tsx | 127 | 0 | 0 | 3 | `CareerInboxPage` |
| `apps/web/src/app/career/[saveId]/infrastructure/page.tsx` | tsx | 234 | 0 | 0 | 3 | `InfrastructurePage` |
| `apps/web/src/app/career/[saveId]/jobs/page.tsx` | tsx | 242 | 0 | 0 | 4 | `JobCentrePage` |
| `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/live/page.tsx` | tsx | 1254 | 0 | 3 | 8 | `MatchLiveSimulationPage` |
| `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/page.tsx` | tsx | 380 | 0 | 0 | 5 | `MatchdayPreparationPage` |
| `apps/web/src/app/career/[saveId]/profile/page.tsx` | tsx | 163 | 0 | 0 | 3 | `ManagerProfilePage` |
| `apps/web/src/app/career/[saveId]/scouting/page.tsx` | tsx | 1158 | 0 | 0 | 7 | `ScoutingPage` |
| `apps/web/src/app/career/[saveId]/squad/page.tsx` | tsx | 518 | 0 | 0 | 3 | `SquadPage` |
| `apps/web/src/app/career/[saveId]/staff/page.tsx` | tsx | 254 | 0 | 0 | 5 | `StaffPage` |
| `apps/web/src/app/career/[saveId]/tactics/page.tsx` | tsx | 646 | 0 | 0 | 11 | `TacticsPage` |
| `apps/web/src/app/career/[saveId]/training/page.tsx` | tsx | 237 | 0 | 0 | 4 | `TrainingPage` |
| `apps/web/src/app/career/[saveId]/transfers/page.tsx` | tsx | 948 | 0 | 0 | 5 | `TransfersPage` |
| `apps/web/src/app/career/new/page.tsx` | tsx | 352 | 0 | 0 | 6 | `NewCareerPage` |
| `apps/web/src/app/layout.tsx` | tsx | 22 | 0 | 0 | 1 | `metadata`, `RootLayout` |
| `apps/web/src/app/page.tsx` | tsx | 208 | 0 | 1 | 1 | `HomePage` |

### web-server (22 files)

| File Path | Lang | Lines | Classes | Interfaces/Types | Functions/Methods | Key Exports |
| :--- | :---: | ---: | ---: | ---: | ---: | :--- |
| `apps/web/src/server/db/client.ts` | typescript | 69 | 0 | 0 | 0 | `findRepoRoot`, `StaleFencingTokenError`, `ConcurrencyConflictError`, `PostMatchProcessingRecord`, `PostMatchLockAcquireResult` (+4) |
| `apps/web/src/server/engine/world-loader.ts` | typescript | 268 | 1 | 1 | 2 | `LoadedEngineData`, `WorldDataLoader` |
| `apps/web/src/server/services/academy.service.ts` | typescript | 153 | 1 | 0 | 3 | `AcademyService` |
| `apps/web/src/server/services/board.service.ts` | typescript | 117 | 1 | 0 | 2 | `BoardService` |
| `apps/web/src/server/services/career.service.ts` | typescript | 597 | 1 | 3 | 12 | `CareerMetadata`, `CareerSaveSummary`, `CareerInitResult`, `CareerService` |
| `apps/web/src/server/services/club.service.ts` | typescript | 290 | 1 | 3 | 2 | `ClubSummary`, `ClubListResult`, `ClubDetailResult`, `ClubService` |
| `apps/web/src/server/services/dashboard.service.ts` | typescript | 405 | 1 | 1 | 2 | `DashboardData`, `DashboardService` |
| `apps/web/src/server/services/finances.service.ts` | typescript | 142 | 1 | 0 | 3 | `FinancesService` |
| `apps/web/src/server/services/inbox.service.ts` | typescript | 46 | 1 | 0 | 2 | `InboxService` |
| `apps/web/src/server/services/infrastructure.service.ts` | typescript | 131 | 1 | 0 | 3 | `InfrastructureService` |
| `apps/web/src/server/services/interactive-match.service.ts` | typescript | 722 | 1 | 1 | 17 | `InteractiveSessionResponse`, `InteractiveMatchService` |
| `apps/web/src/server/services/job-market.service.ts` | typescript | 138 | 1 | 0 | 3 | `JobMarketService` |
| `apps/web/src/server/services/manager-career.service.ts` | typescript | 64 | 1 | 0 | 3 | `ManagerCareerService` |
| `apps/web/src/server/services/match-simulation.service.ts` | typescript | 477 | 1 | 1 | 6 | `FullMatchReport`, `MatchSimulationService` |
| `apps/web/src/server/services/matchday.service.ts` | typescript | 911 | 1 | 4 | 10 | `NextMatchdayResponse`, `PlayerAvailabilityDto`, `SquadAvailabilityResponse`, `SavePreparationDto`, `MatchdayService` |
| `apps/web/src/server/services/post-match-processing.service.ts` | typescript | 600 | 1 | 4 | 11 | `PostMatchStageData`, `PostMatchPipelineContext`, `PostMatchPipelineStep`, `PostMatchExecutionResult`, `PostMatchProcessingService` |
| `apps/web/src/server/services/scouting.service.ts` | typescript | 469 | 1 | 4 | 9 | `ScoutingSearchFilters`, `ShortlistPlayerDto`, `ScoutingSearchResult`, `ScoutNetworkDto`, `calculatePlayerAge` (+1) |
| `apps/web/src/server/services/squad.service.ts` | typescript | 567 | 1 | 3 | 2 | `SquadPlayerDto`, `SquadOverviewDto`, `PlayerProfileDto`, `SquadService` |
| `apps/web/src/server/services/staff.service.ts` | typescript | 176 | 1 | 0 | 4 | `StaffService` |
| `apps/web/src/server/services/tactics.service.ts` | typescript | 407 | 1 | 2 | 3 | `StartingPlayerSlotDto`, `TacticsStateDto`, `TacticsService` |
| `apps/web/src/server/services/training.service.ts` | typescript | 124 | 1 | 0 | 2 | `TrainingService` |
| `apps/web/src/server/services/transfer.service.ts` | typescript | 528 | 1 | 6 | 6 | `ClubFinancesSummaryDto`, `EnrichedTransferOfferDto`, `EnrichedContractProposalDto`, `TransferHubDto`, `SubmitTransferOfferDto` (+2) |

### web-tests (37 files)

| File Path | Lang | Lines | Classes | Interfaces/Types | Functions/Methods | Key Exports |
| :--- | :---: | ---: | ---: | ---: | ---: | :--- |
| `apps/web/test/backend-closure-verification.test.ts` | typescript | 219 | 0 | 0 | 0 | — |
| `apps/web/test/capture_real_madrid.js` | javascript | 69 | 0 | 0 | 2 | — |
| `apps/web/test/capture_scouting_transfers.js` | javascript | 208 | 0 | 0 | 3 | — |
| `apps/web/test/capture_screenshots.js` | javascript | 140 | 0 | 0 | 2 | — |
| `apps/web/test/capture_squad_tactics.js` | javascript | 127 | 0 | 0 | 3 | — |
| `apps/web/test/career-backend.test.ts` | typescript | 184 | 0 | 0 | 0 | — |
| `apps/web/test/demo-closure-verification.test.ts` | typescript | 128 | 0 | 0 | 0 | — |
| `apps/web/test/gameplay-gaps-closure.test.ts` | typescript | 284 | 0 | 0 | 0 | — |
| `apps/web/test/phase-5-4-1-audit.test.ts` | typescript | 449 | 0 | 0 | 0 | — |
| `apps/web/test/phase-5-4-2-final-signoff.test.ts` | typescript | 445 | 0 | 0 | 0 | — |
| `apps/web/test/phase-5-5-1-2-final-signoff.test.ts` | typescript | 796 | 0 | 0 | 1 | — |
| `apps/web/test/phase-5-5-2-matchday.test.ts` | typescript | 1113 | 0 | 0 | 1 | — |
| `apps/web/test/phase-5-5-3-1-audit.test.ts` | typescript | 843 | 0 | 0 | 4 | — |
| `apps/web/test/phase-5-5-3-match-simulation.test.ts` | typescript | 755 | 0 | 0 | 3 | — |
| `apps/web/test/phase-6-browser-e2e.test.ts` | typescript | 284 | 0 | 0 | 4 | — |
| `apps/web/test/phase-6-closure-verification.test.ts` | typescript | 412 | 0 | 0 | 1 | — |
| `apps/web/test/phase-6-interactive-matchday.test.ts` | typescript | 164 | 0 | 0 | 1 | — |
| `apps/web/test/phase-7-browser-e2e.test.ts` | typescript | 192 | 0 | 0 | 3 | — |
| `apps/web/test/phase-7-career-integration.test.ts` | typescript | 244 | 0 | 0 | 0 | — |
| `apps/web/test/phase-8-browser-e2e.test.ts` | typescript | 152 | 0 | 0 | 3 | — |
| `apps/web/test/phase-8-club-integration.test.ts` | typescript | 193 | 0 | 0 | 0 | — |
| `apps/web/test/run_browser_closure.mjs` | javascript | 282 | 0 | 0 | 4 | — |
| `apps/web/test/scouting-transfers.test.ts` | typescript | 313 | 0 | 0 | 0 | — |
| `apps/web/test/smoke.test.ts` | typescript | 18 | 0 | 0 | 0 | — |
| `apps/web/test/squad-tactics.test.ts` | typescript | 380 | 0 | 0 | 0 | — |
| `apps/web/test/stage-1-db-isolation.test.ts` | typescript | 253 | 0 | 0 | 1 | — |
| `apps/web/test/stage-2-post-match-processing.test.ts` | typescript | 1834 | 0 | 0 | 8 | — |
| `apps/web/test/stage-3-1-save-preservation-audit.test.ts` | typescript | 144 | 0 | 0 | 0 | — |
| `apps/web/test/stage-3-1-transaction-save-compatibility.test.ts` | typescript | 962 | 0 | 0 | 2 | — |
| `apps/web/test/stage-3-3-post-match-pipeline-integration.test.ts` | typescript | 682 | 0 | 0 | 7 | — |
| `apps/web/test/stage-3-4-injury-pipeline-integration.test.ts` | typescript | 528 | 0 | 0 | 7 | — |
| `apps/web/test/stage-3-5-disciplinary-pipeline-integration.test.ts` | typescript | 526 | 0 | 0 | 7 | — |
| `apps/web/test/stage-3-6-3-snapshot-lock-ordering.test.ts` | typescript | 1000 | 0 | 0 | 6 | — |
| `apps/web/test/stage-3-6-simulation-purity.test.ts` | typescript | 601 | 0 | 0 | 6 | — |
| `apps/web/test/stage-5-career-gameplay-e2e.test.ts` | typescript | 432 | 0 | 0 | 1 | — |
| `apps/web/test/stage-5-post-match-enforcement.test.ts` | typescript | 222 | 0 | 0 | 0 | — |
| `apps/web/test/tactics-match-simulation.test.ts` | typescript | 168 | 0 | 0 | 1 | — |

---

# 03. Technology Stack

Every technology documented below is verified directly against `package.json`, `apps/web/package.json`, `packages/db/package.json`, `packages/engine/package.json`, `tsconfig.base.json`, `apps/web/tsconfig.json`, `apps/web/next.config.mjs`, `apps/web/tailwind.config.js`, `packages/db/prisma/schema.prisma`, and `apps/pipeline/*.py`.

## 1. Core Languages & Runtime

| Technology | Version / Target | Where Used | Purpose & Integration |
| :--- | :--- | :--- | :--- |
| **TypeScript** | `^5.7.3` | `packages/engine`, `packages/db`, `apps/web` | Strict static typing (`strict: true`, `noImplicitAny: true`, `strictNullChecks: true`) across the monorepo. Target `ES2022`. |
| **Node.js** | `>=22` (`@types/node ^22.13.4`) | Monorepo runtime, Next.js server, `node --test`, `node:sqlite` | Executes Next.js server, backend services, and built-in `node --test --experimental-strip-types` test runner + `node:sqlite` `DatabaseSync` in `test-db.ts`. |
| **Python** | `3.11+` | `apps/pipeline/` | Offline ETL data ingestion (`openfootball`, `transfermarkt`), 1–100 attribute synthesis, data validation, and SQLite export. |
| **JavaScript (ESM)** | ES2022 | `apps/pipeline/enrich_candidate_v1.mjs`, `apps/web/next.config.mjs`, `apps/web/test/*.mjs` | Candidate DB enrichment scripts, Next.js configuration, and Puppeteer browser E2E runners. |

## 2. Monorepo & Package Management

| Technology | Configuration | Purpose |
| :--- | :--- | :--- |
| **pnpm Workspaces** | `pnpm-workspace.yaml` (`packages/*`, `apps/*`) | Workspace dependency resolution (`@fbm/db: workspace:*`, `@fbm/engine: workspace:*`) and filtered build/test execution (`pnpm --filter "@fbm/*" run build`). |
| **TypeScript Project References / Builds** | `tsconfig.base.json` (`NodeNext`), `packages/*/tsconfig.json` | `packages/db` and `packages/engine` compile to `dist/` via `tsc` with `.d.ts` declarations and source maps; `apps/web` uses `transpilePackages: ['@fbm/engine', '@fbm/db']` and `moduleResolution: "bundler"`. |

## 3. Frontend & Web Application (`apps/web`)

| Technology | Version | Where Used | Purpose |
| :--- | :--- | :--- | :--- |
| **Next.js** | `14.2.24` | `apps/web/src/app/**` | App Router full-stack framework serving React pages, layouts, and HTTP API Route Handlers (`/api/careers/**`). |
| **React & React DOM** | `^18.3.1` | `apps/web/src/app/**`, `apps/web/src/components/**` | Client-side interactive UI (`'use client'` pages and components) and root Server Component layout (`layout.tsx`). |
| **Tailwind CSS** | `^3.4.17` | `apps/web/tailwind.config.js`, `globals.css`, all TSX files | Utility-first dark-mode UI styling with custom CSS variables and responsive breakpoints. |
| **PostCSS & Autoprefixer** | `^8.5.2`, `^10.4.20` | `apps/web/postcss.config.js` | CSS processing pipeline for Tailwind CSS. |
| **Lucide React** | `^0.475.0` | `apps/web/src/components/**`, pages | Vector icon library across navigation, matchday, squad, club, and dashboard views. |
| **clsx & tailwind-merge** | `^2.1.1`, `^2.6.0` | `apps/web` UI utilities | Conditional and conflict-free Tailwind class composition. |

## 4. Backend, Validation & Persistence

| Technology | Version | Where Used | Purpose |
| :--- | :--- | :--- | :--- |
| **Zod** | `^3.24.2` | `apps/web/src/app/api/**` | Request payload validation in Next.js API Route Handlers. |
| **Prisma** | `^6.4.1` (`prisma`, `@prisma/client`) | `packages/db/prisma/schema.prisma`, `packages/db/src/repository.ts` | ORM for relational core tables (`Competition`, `Stadium`, `Club`, `Player`, `PlayerPosition`, `PlayerAttributes`, `Fixture`, `PostMatchProcessing`) plus `$queryRawUnsafe` / `$executeRawUnsafe` / `$transaction` for runtime SQLite tables. |
| **SQLite** | File-backed (`data/fbm_core.db`, `data/fbm_demo.db`, `data/fbm_test*.db`) | `packages/db`, `data/` | Embedded relational + JSON snapshot database with `WAL` journal mode, `busy_timeout = 5000`, and `foreign_keys = ON` on writable runtime databases. |

## 5. Testing & Browser Automation

| Technology | Version / Tool | Where Used | Purpose |
| :--- | :--- | :--- | :--- |
| **Node.js Test Runner** | Built-in `node --test --experimental-strip-types` | `packages/engine/test/*.test.ts`, `apps/web/test/*.test.ts` | Executes TypeScript unit, service, concurrency, and integration tests directly without a separate test bundler. |
| **Puppeteer Core** | `^25.17.0` | `apps/web/test/run_browser_closure.mjs` and browser E2E tests | Headless/headed Chromium automation for desktop and mobile end-to-end verification. |
| **pytest** | Python test runner | `apps/pipeline/tests/test_pipeline.py` | Verifies Python ETL pipeline normalization, rating synthesis, and validation. |

## 6. Technologies Mentioned in Legacy Plans but NOT Used in Active Code

- **PostgreSQL:** `packages/db/prisma/schema.prisma` contains a comment `"Dual SQLite & PostgreSQL compatible"`, and `README.md` mentions PostgreSQL, but `datasource db` is configured strictly with `provider = "sqlite"` and all runtime queries in `SqliteWorldRepository` use SQLite-specific SQL (`PRAGMA`, `julianday()`, `strftime()`, `ON CONFLICT(...) DO UPDATE`).
- **React Native / Expo / Fastify:** Mentioned in `README.md` architecture diagram as conceptual cross-platform clients, but **not implemented** in the repository. Only `apps/web` (Next.js 14) exists.

---

# 04. System Architecture & Design Patterns

## 1. Complete System Architecture

```mermaid
flowchart TB
    subgraph Client["Presentation Layer (Browser)"]
        UI["Next.js 14 Client Pages (18 routes)"]
        Comp["React Components (24 reusable components)"]
        UI --> Comp
    end

    subgraph Server["Server Layer (Next.js App Router)"]
        API["API Route Handlers (72 endpoints + Zod)"]
        Services["Backend Services (20 static service classes)"]
        Loader["WorldDataLoader"]
        API --> Services
        Services --> Loader
    end

    subgraph Engine["Simulation Core (@fbm/engine)"]
        World["FootballWorld Aggregate Root"]
        Match["MatchKernel / InteractiveMatchSession / MatchSimulator"]
        Sub["Calendar, Competition, AI, Transfer, Scouting, Career, ClubOrg"]
        World --> Match
        World --> Sub
    end

    subgraph Persistence["Persistence Layer (@fbm/db)"]
        Repo["SqliteWorldRepository + PrismaClient"]
        Guard["Security Guard (assertDatabaseAccessAllowed)"]
        Repo --> Guard
    end

    subgraph Data["SQLite & Data Pipeline"]
        DB[("SQLite (fbm_core.db / fbm_demo.db / fbm_test.db)")]
        Pipe["Python 3.11 ETL Pipeline (apps/pipeline)"]
        Pipe --> DB
    end

    UI -->|"fetch() JSON"| API
    Services --> World
    Services --> Repo
    Loader --> Repo
    Repo --> DB
```

## 2. Monorepo Package Dependencies

```mermaid
flowchart LR
    WEB["@fbm/web (apps/web)"] --> ENGINE["@fbm/engine (packages/engine)"]
    WEB --> DB["@fbm/db (packages/db)"]
    ENGINE -.->|"zero runtime dep"| DB
```

## 3. Runtime Request & Persistence Lifecycle

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant R as API Route Handler
    participant S as Backend Service
    participant E as FootballWorld (@fbm/engine)
    participant D as SqliteWorldRepository (@fbm/db)
    participant SQL as SQLite

    U->>R: HTTP Request (JSON + expectedVersion)
    R->>R: Parse & Zod Validate
    R->>S: Service Method Call
    S->>D: loadWorldSnapshotWithMeta(saveId)
    D->>SQL: SELECT payload_json, version FROM save_games
    SQL-->>D: Snapshot + Version
    S->>E: new FootballWorld([]) + loadWorld(snapshot)
    S->>E: Mutate Domain State
    S->>D: saveWorldSnapshot(..., expectedVersion)
    D->>SQL: UPDATE save_games SET version = version + 1 WHERE id=? AND version=?
    SQL-->>D: Affected Rows (1 or 0 -> 409)
    D-->>S: New Version
    S-->>R: Response DTO
    R-->>U: HTTP 200/201 JSON
```

## 4. Implemented Design Patterns

1. **Aggregate Root + Snapshot Persistence:** `FootballWorld` owns all mutable in-memory career state and serializes/deserializes via `serializeWorld()` / `loadWorld()` into `save_games.payload_json`.
2. **Repository Pattern (`SqliteWorldRepository`):** Centralizes all Prisma queries, raw SQLite DDL/DML, CAS updates, and fenced transactions in `packages/db/src/repository.ts`.
3. **Stateless Service Layer (`apps/web/src/server/services/*`):** 20 static service classes orchestrate validation, world hydration, engine calls, and persistence.
4. **Optimistic Concurrency Control (CAS):** `save_games.version`, `match_preparations.version`, and `match_sessions.version` reject stale writes with `ConcurrencyConflictError` (HTTP `409`).
5. **Leased Fencing Tokens:** `post_match_processing` uses `lock_token` (UUID), monotonically increasing `fencing_version`, and SQLite clock `lease_expires_at` to guarantee exactly-once post-match commits.
6. **Idempotent Command Log:** `match_session_requests` keys `(career_id, fixture_id, request_id)` with SHA-256 `payload_hash` to safely replay retried interactive match commands.
7. **Deterministic Simulation:** `DeterministicPRNG` (Mulberry32) with per-fixture seeds (`(_seed + i * 1013 + round * 37) >>> 0`) guarantees reproducible outcomes.
8. **State Machines:** Explicit transition validation in `MatchPhaseEngine`, `NegotiationEngine`, `PostMatchProcessingService`, and manager employment (`EMPLOYED` / `UNEMPLOYED` / `RETIRED`).

---

# 05. Complete Frontend Implementation (`apps/web`)

## 1. Frontend Architecture

FBM_GAME's frontend is built with **Next.js `14.2.24` (App Router)** and **React `^18.3.1`** inside `apps/web/`.

- **Layout & Rendering Strategy:**
  - `apps/web/src/app/layout.tsx` (`RootLayout`) is the **only Server Component** in the UI layer. It sets `<html lang="en" className="dark">` and loads `globals.css`. There are no nested `layout.tsx`, `loading.tsx`, or `error.tsx` boundaries under `/career/`.
  - All **18 application pages** are **Client Components** (`'use client'`), fetching initial state via `fetch()` in `useEffect` against `/api/careers/**` (or `/api/clubs/**` during career creation) and rendering `<Navbar />` (except `MatchLiveSimulationPage`, which renders a dedicated sticky matchday `<header>`).
- **State Management:**
  - Purely local React state (`useState`, `useEffect`, `useMemo`, `useCallback`, `useRef`) with URL route parameters (`useParams()` for `saveId` and `fixtureId`). No Redux, Zustand, or React Context providers are used.
  - Optimistic concurrency `version` tokens are tracked in component state on `TacticsPage` (`currentVersion`) and `MatchLiveSimulationPage` (`sessionState.version`) and passed in `PUT`/`POST`/`PATCH` payloads.
  - Stale UI prevention: `MatchLiveSimulationPage` uses `inFlightAdvanceRef` to prevent overlapping `setInterval` ticks, and registers a `beforeunload` listener when `isPostMatchGateActive` is true.

---

## 2. Complete Page Inventory (18 Pages + 1 Root Layout)

| Route | Component | File Path | Primary API Endpoints |
| :--- | :--- | :--- | :--- |
| `/` | `HomePage` | `apps/web/src/app/page.tsx` | `GET /api/careers` |
| `/career/new` | `NewCareerPage` | `apps/web/src/app/career/new/page.tsx` | `GET /api/clubs`, `GET /api/clubs/[id]`, `POST /api/careers` |
| `/career/[saveId]/dashboard` | `CareerDashboardPage` | `apps/web/src/app/career/[saveId]/dashboard/page.tsx` | `GET .../dashboard`, `POST .../advance-day` |
| `/career/[saveId]/squad` | `SquadPage` | `apps/web/src/app/career/[saveId]/squad/page.tsx` | `GET .../squad`, `GET .../players/[playerId]` |
| `/career/[saveId]/tactics` | `TacticsPage` | `apps/web/src/app/career/[saveId]/tactics/page.tsx` | `GET/PUT .../tactics`, `PUT .../lineup` |
| `/career/[saveId]/scouting` | `ScoutingPage` | `apps/web/src/app/career/[saveId]/scouting/page.tsx` | `GET .../scouting`, `.../shortlist`, `.../network`, `.../assign`, `POST .../transfers/offers` |
| `/career/[saveId]/transfers` | `TransfersPage` | `apps/web/src/app/career/[saveId]/transfers/page.tsx` | `GET .../transfers`, `POST .../offers/[id]/respond`, `.../contracts`, `.../finalize` |
| `/career/[saveId]/finances` | `FinancesPage` | `apps/web/src/app/career/[saveId]/finances/page.tsx` | `GET/POST .../finances` |
| `/career/[saveId]/training` | `TrainingPage` | `apps/web/src/app/career/[saveId]/training/page.tsx` | `GET/POST .../training` |
| `/career/[saveId]/academy` | `AcademyPage` | `apps/web/src/app/career/[saveId]/academy/page.tsx` | `GET .../academy`, `POST .../academy/promote`, `.../release` |
| `/career/[saveId]/staff` | `StaffPage` | `apps/web/src/app/career/[saveId]/staff/page.tsx` | `GET .../staff`, `POST .../staff/hire`, `.../release`, `.../renew` |
| `/career/[saveId]/infrastructure` | `InfrastructurePage` | `apps/web/src/app/career/[saveId]/infrastructure/page.tsx` | `GET .../infrastructure`, `POST .../infrastructure/request` |
| `/career/[saveId]/board` | `BoardRoomPage` | `apps/web/src/app/career/[saveId]/board/page.tsx` | `GET .../board`, `POST .../board/contract/respond`, `POST .../manager/resign` |
| `/career/[saveId]/inbox` | `CareerInboxPage` | `apps/web/src/app/career/[saveId]/inbox/page.tsx` | `GET .../inbox`, `POST .../inbox/[messageId]/read` |
| `/career/[saveId]/jobs` | `JobCentrePage` | `apps/web/src/app/career/[saveId]/jobs/page.tsx` | `GET .../jobs`, `POST .../jobs/[vacancyId]/apply`, `POST .../jobs/offers/[offerId]/respond` |
| `/career/[saveId]/profile` | `ManagerProfilePage` | `apps/web/src/app/career/[saveId]/profile/page.tsx` | `GET .../manager`, `POST .../manager/retire` |
| `/career/[saveId]/matchday/[fixtureId]` | `MatchdayPreparationPage` | `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/page.tsx` | `GET .../matchday/next`, `.../availability`, `.../opponent-report`, `GET/PUT .../preparation`, `POST .../validate`, `POST .../ready` |
| `/career/[saveId]/matchday/[fixtureId]/live` | `MatchLiveSimulationPage` | `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/live/page.tsx` | `GET .../simulation-status`, `.../report`, `GET/POST .../post-match`, `GET/POST .../session/*`, `POST .../simulate` |

> [!NOTE]
> Pages for `finances`, `training`, `academy`, `staff`, and `infrastructure` render an unemployed guard when `!data?.club`, and disable all mutating buttons when `busy || employmentStatus === 'RETIRED'`. `CareerDashboardPage` switches to an unemployed/retired view when `!dashboard.club`.

---

## 3. Reusable Components (`apps/web/src/components/`)

| Component | File Path | Purpose | Key Props / State |
| :--- | :--- | :--- | :--- |
| `Navbar` | `components/layout/Navbar.tsx` | Sticky top bar, Club dropdown, mobile drawer | `manager?`, `club?`, `calendar?`, `saveId?`; `mobileMenuOpen`, `clubMenuOpen` |
| `ClubBadge` | `components/shared/ClubBadge.tsx` | Dynamic club crest badge with kit colors | `name`, `shortName`, `primaryColor?`, `secondaryColor?`, `size?` |
| `FormBadge` | `components/shared/FormBadge.tsx` | `W`/`D`/`L` form pill | `result`, `score?`, `opponent?` |
| `RatingBadge` | `components/shared/RatingBadge.tsx` | Color-coded OVR/POT badge | `rating`, `label?`, `size?` |
| `ClubBrowser` | `components/club/ClubBrowser.tsx` | Filterable, paginated club selection grid | `selectedClub`, `onSelectClub`, `onBack`, `onNext` |
| `ClubDetailModal` | `components/club/ClubDetailModal.tsx` | Modal showing club finances, stadium, squad | `clubId`, `onClose`, `onSelectClub` |
| `ManagerForm` | `components/manager/ManagerForm.tsx` | Step 1 manager identity & philosophy selector | `name`, `nationality`, `philosophy`, `errors`, `onChange`, `onNext` |
| `DashboardHeader` | `components/dashboard/Header.tsx` | Club banner, league rank, `Advance Day` CTA | `club`, `manager`, `leaguePosition?`, `isAdvancing`, `onAdvanceDay` |
| `NextMatchCard` | `components/dashboard/NextMatchCard.tsx` | Next fixture card & link to matchday prep | `nextFixture`, `userClub`, `saveId?` |
| `StandingsWidget` | `components/dashboard/StandingsWidget.tsx` | Compact league table widget | `standings`, `competitionName` |
| `SquadConditionWidget` | `components/dashboard/SquadConditionWidget.tsx` | Avg condition, injuries, fatigued players | `squadCondition` |
| `FinancesWidget` | `components/dashboard/FinancesWidget.tsx` | Balance, budgets, wage utilization bar | `finances` |
| `ActivityFeed` | `components/dashboard/ActivityFeed.tsx` | Chronological career activity feed | `activities` |
| `PlayerProfileModal` | `components/squad/PlayerProfileModal.tsx` | 4-tab player inspector modal | `player`, `onClose`; `activeTab` |
| `PitchBoard` | `components/tactics/PitchBoard.tsx` | Interactive 2D tactical formation pitch | `formation`, `starters`, `captainId`, `onSelectSlot`, `onRoleChange` |
| `TacticalInstructionsPanel` | `components/tactics/TacticalInstructionsPanel.tsx` | 8 tactical dropdowns + counter-attack toggle | `tactics`, `onChange` |
| `MatchHeader` | `components/matchday/MatchHeader.tsx` | Matchday prep header & status badge | `saveId`, `fixture`, `managedClub`, `opponent?`, `preparationStatus` |
| `OpponentIntelligenceCard` | `components/matchday/OpponentIntelligenceCard.tsx` | Opponent tactical briefing & key threats | `briefing` |
| `SquadAvailabilityAudit` | `components/matchday/SquadAvailabilityAudit.tsx` | Filterable matchday eligibility table | `summary`, `players`, `onSelectPlayer?` |
| `MatchdayTacticsAndLineup` | `components/matchday/MatchdayTacticsAndLineup.tsx` | Pre-match XI/bench/tactics editor | `preparation`, `squadPlayers`, `isSaving`, `onSave` |
| `PreMatchValidationPanel` | `components/matchday/PreMatchValidationPanel.tsx` | Pre-match validation checks & `CONFIRM & MARK READY` | `validation`, `preparationStatus`, `onValidate`, `onMarkReady` |
| `MatchPitchView` | `components/matchday/MatchPitchView.tsx` | Live horizontal 2D pitch + ball zone | `homePlayers`, `awayPlayers`, `homePossessionPct`, `lastEvent?` |
| `TacticalControlsDrawer` | `components/matchday/TacticalControlsDrawer.tsx` | Live tactical changes & substitution queue | `tactics`, `activePlayers`, `benchPlayers`, `subsUsed`, `onApplyTactics`, `onApplySubstitutions` |
| `AssistantManagerPanel` | `components/matchday/AssistantManagerPanel.tsx` | Live AI assistant recommendations | `intelligence`, `isSubmitting`, `onApplyTactics`, `onApplySubstitutions` |

---

## 4. User Action Inventory & Known UI Gaps

All major user controls map cleanly to backend API endpoints (detailed end-to-end traces are in [26_END_TO_END_WORKFLOWS.md](26_END_TO_END_WORKFLOWS.md)). Specific **UI implementation gaps / dead or incomplete controls** observed in source:
1. **`transfers/page.tsx:33, 67`**: `error` state is set on `fetchHub` failure, but never rendered in JSX.
2. **`squad/page.tsx:44` & `scouting/page.tsx:65`**: `loadingProfile` and `loadingPlayerDetail` states are toggled during detail fetches without rendering any loading indicator.
3. **`matchday/[fixtureId]/page.tsx:346-350`**: `SquadAvailabilityAudit` is rendered without passing `onSelectPlayer`, making row clicks a no-op.
4. **Unused Imports**: `RatingBadge` is imported in `PitchBoard.tsx:5`, `MatchdayTacticsAndLineup.tsx:11`, and `PlayerProfileModal.tsx:5` but unused in JSX.
5. **Missing Tailwind Plugin**: `animate-in fade-in` classes are used in `dashboard/page.tsx:164`, `tactics/page.tsx:465,477`, `ClubDetailModal.tsx:48`, and `PlayerProfileModal.tsx:53`, while `tailwind.config.js` has `plugins: []` (no `tailwindcss-animate`).

---

## 5. Styling & Responsive Design

- **Global Styles (`apps/web/src/app/globals.css`):** Defines `--background: #0a0d14`, `--foreground: #f1f5f9`, `font-feature-settings: 'cv02', 'cv03', 'cv04', 'cv11'`, and custom 6px dark WebKit scrollbars.
- **Tailwind Config (`apps/web/tailwind.config.js`):** Extends `colors` (`background`, `card`, `border`, `accent.emerald`, `accent.cyan`) and `fontFamily.sans` (`Inter`). Note that newer Phase 7/8 pages use hardcoded `bg-[#07090e]` / `bg-[#070a10]`.
- **Responsive Breakpoints:** Mobile-first Tailwind breakpoints (`sm` 640px, `lg` 1024px, `xl` 1280px). `Navbar` switches to a mobile hamburger drawer below `xl`; multi-panel layouts (`Dashboard`, `Tactics`, `MatchdayTacticsAndLineup`) use `lg:grid-cols-12`; tables use `overflow-x-auto` and `hidden sm:table-cell`.

---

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

---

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

---

# 08. Simulation Engine Core (`packages/engine`)

## 1. Package Architecture & Exports (`packages/engine/src/index.ts`)

`@fbm/engine` is a zero-database-dependency, deterministic TypeScript simulation package organized into 12 domain subdirectories:
- `world/` (`FootballWorld`, `WorldStateNormalizer`, `storage-adapter`)
- `simulation/` (`DeterministicPRNG`, `MatchSimulator`)
- `rating/` (`calculateOvr`, `POSITIONAL_WEIGHTS`)
- `match/` (`MatchKernel`, `MatchSimulationEngine`, `InteractiveMatchSession`, `MatchPhaseEngine`, `MatchIntelligenceEngine`, `PenaltyShootoutEngine`, `PlayerPerformanceEngine`)
- `matchday/` (`PreMatchValidator`, `OpponentIntelGenerator`)
- `calendar/` (`WorldCalendar`, `SeasonCalendar`, `FixtureScheduler`, `RecoveryEngine`)
- `competition/` (`CompetitionConfigRegistry`, `CompetitionManager`, `RoundRobinGenerator`, `LeagueTable`, `CupEngine`, `PromotionRelegationManager`, `EuropeanQualificationResolver`, `KnockoutResolutionEngine`, `DisciplinaryEngine`, `FixtureValidator`)
- `manager/` (`AIManager`, `FormationSelector`, `SquadSelector`, `RotationEngine`, `SubstitutionEngine`, `TacticalEngine`, `ManagerEvaluation`, `ManagerProfileFactory`)
- `transfer/` (`TransferMarket`, `TransferNegotiationEngine`, `ContractEngine`, `LoanEngine`, `PlayerValuationEngine`, `RecruitmentEngine`, `RegistrationEngine`, `FinancialEngine`, `TransferExecutionEngine`)
- `scouting/` (`ScoutingEngine`, `FogOfWarEngine`)
- `progression/` (`PlayerProgressionEngine`)
- `injury/` (`InjuryEngine`, `INJURY_CATALOG`)
- `career/` (`BoardEngine`, `CareerHistoryTracker`, `InboxEngine`, `JobMarketEngine`, `LegacyCareerHydrator`, `ManagerContractEngine`)
- `club/` (`ClubOrgHydrator`, `InfrastructureEngine`, `OrganizationFinanceEngine`, `StaffEngine`, `TrainingEngine`, `YouthAcademyEngine`)

---

## 2. `FootballWorld` (`packages/engine/src/world/football-world.ts`)

`FootballWorld` is the central in-memory aggregate root for a career universe.

### 2.1 Initialization & State Ownership
- **Constructor (`L47-1508`):** Normalizes all players via `WorldStateNormalizer.normalizePlayer()`, seeds `DeterministicPRNG(seed ?? 1337)`, instantiates `WorldCalendar` and `CompetitionManager`, replays any `COMPLETED` fixtures into `LeagueTable`s, registers `AIManager` instances per club (`mgrSeed = (_seed + i * 73) >>> 0`), and initializes `TransferMarket`.
- **Collections:** `competitions`, `clubs`, `players`, `fixtures`, `_humanControlledClubs`, `_humanLineups`, `_managers`, `_calendar`, `competitionManager`, `transferMarket`, `careerState`, `clubOrgState`.

### 2.2 Exact `advanceDay()` Execution Order (`L896-1102`)
1. **Calendar & Daily Recovery (`WorldCalendar.advanceDay`, `calendar/world-calendar.ts:42-96`):**
   - Advances `_currentDate` by +24h and recomputes `_currentSeason` (`July 1` boundary).
   - For every injured player (`activeInjury || isInjured`), calls `InjuryEngine.advanceDay(player, 1)`.
   - Filters recovering players (`condition < 100 || cumulativeFatigue > 0 || matchSharpness != null || activeInjury || isInjured`) and runs `RecoveryEngine.simulateDayRecovery(recovering, 1)`.
   - Queries `FixtureScheduler.getFixturesForDay(allFixtures, _currentDate)` (excluding `POSTPONED`/`CANCELLED`) and computes `isTransferWindowOpen`, `isTransferDeadlineDay`, `isInternationalBreak`.
2. **Transfer Market Daily Tick (`TransferMarket.processDay`, `transfer/transfer-market.ts:203-252`):**
   - `LoanEngine.processLoanReturns` → `ContractEngine.processContractExpiries` → `FinancialEngine.processDueInstallments` → `ScoutingEngine.processDay`.
   - If `isWindowOpen`: `stepActiveNegotiations` → `runAiRecruitmentCycle` → `runAiContractRenewals` (on day `-01`).
3. **Matchday Fixture Simulation (`L1020-1094`):**
   - For each `SCHEDULED` fixture on `_currentDate`:
     - Prepares home/away lineups (`_humanLineups` for human clubs, `AIManager.prepareMatchSelection` for AI, or default `4-3-3`; pads `<11` players with synthetic players).
     - Computes `fixtureSeed = (_seed + i * 1013 + fixture.round * 37) >>> 0`.
     - Runs `CompetitionManager.simulateFixtureWithLineups(...)` → `MatchSimulator.simulate(...)` → `recordMatchResult(...)`.
     - Post-match hooks: `DisciplinaryEngine.serveSuspensionsForFixture` (for non-participating players), `DisciplinaryEngine.recordMatchDisciplinaryEvents`, `InjuryEngine.generateMatchInjury`, `recordCompletedMatchForCareer`, and `OrganizationFinanceEngine.processMatchdayGateReceipts`.
4. **Manager Career Daily Tick (`processCareerDailyTick`, `L706-890`):**
   - Weekly manager payroll (`ManagerContractEngine.processWeeklyPayroll`); handles contract expiry → `UNEMPLOYED` + AI caretaker.
   - Monthly (`-01`) `BoardEngine.evaluate(..., 'MONTHLY')` → inbox warning, dismissal if `shouldDismiss`, or `createRenewalOfferIfEligible`.
   - `JobMarketEngine.processMonthlyAIJobMarket` (offer expiry daily; AI sackings/vacancies monthly).
5. **Club Organization Daily Tick (`processClubOrgDailyTick`, `L550-704`):**
   - Resolves `ABANDONED` knockout fixtures via `KnockoutResolutionEngine.resolveAbandonedFixture`.
   - Initializes human clubs via `ClubOrgHydrator.ensureClubInitialized`.
   - Per initialized club: `InfrastructureEngine.processProjectCompletions` → `TrainingEngine.processClubDailyTraining` → weekly (`weekBucket`) `OrganizationFinanceEngine.processWeeklyStaffAndDebt` + `YouthAcademyEngine.processWeeklyAcademyTick` → seasonal `processSeasonTicketSales` + `YouthAcademyEngine.runAnnualYouthIntake` → monthly (`-01`) `processMonthlyRevenues`, `processMonthlyMaintenance`, and (AI only) `InfrastructureEngine.processMonthlyAIClubOperations`.

### 2.3 Exact `advanceSeason()` Execution Order (`L1131-1277`)
1. Loops `await advanceDay()` while `currentDate <= schedule.leagueConclusionDate` (May 25).
2. Identifies Tier-1 champion (`standings[0].clubId`).
3. Executes `PromotionRelegationManager.executeTransition(season, table1, table2, clubs)` for each Tier-1/Tier-2 pair.
4. Increments season (`YYYY/YYYY+1`) and generates next season's double round-robin fixtures (`RoundRobinGenerator.generateDoubleRoundRobin`).
5. Updates human manager career history (`CareerHistoryTracker.recordSeasonOutcome`), increments `experienceYears` & `age`, runs `BoardEngine.evaluate(..., 'SEASONAL')`, and regenerates `objectives`.
6. Advances off-season days (guard `< 60`) until `currentSeason !== season` (July 1 rollover).

---

## 3. Deterministic PRNG & State Normalization

- **PRNG (`packages/engine/src/simulation/prng.ts:5-70`):** Mulberry32 (`0x6d2b79f5`, `Math.imul`, `>>> 0 / 4294967296`). Supports `getState()`, `DeterministicPRNG.fromState(state)`, `next()`, `nextInt(min, max)`, `chance(p)`, `between(min, max)`, and `shuffle(array)`.
- **State Normalization (`packages/engine/src/world/state-normalizer.ts:133-469`):** `WorldStateNormalizer.normalizePlayer` clamps `condition` `[0,100]`, `cumulativeFatigue` `[0,100]`, preserves `null` `matchSharpness`, quarantines malformed injuries/suspensions (`isQuarantined: true`), and implements competition-aware `isPlayerSuspendedInCompetition(player, targetCompetitionId?)` (fail-closed if `targetCompetitionId` omitted when suspensions exist).

---

# 09. Matchday, Interactive Match & Post-Match Processing

## 1. Pre-Match Validation & Opponent Intelligence (`packages/engine/src/matchday/`)

- **`PreMatchValidator.validate(input)` (`pre-match-validator.ts:25-501`):** Enforces 20 validation rules: `FIXTURE_EXISTS`, `FIXTURE_CAREER_WORLD`, `FIXTURE_INVOLVES_MANAGED_CLUB`, `FIXTURE_STATUS_SCHEDULED`, `FIXTURE_NOT_INACTIVE`, `EXACTLY_11_STARTERS`, `EXACTLY_ONE_GOALKEEPER`, `NO_DUPLICATE_PLAYERS`, `PLAYERS_BELONG_TO_CLUB`, `NO_INJURED_OR_SUSPENDED`, `NO_UNREGISTERED_PLAYERS`, `PLAYERS_ELIGIBLE`, `VALID_SUBSTITUTE_COUNT`, `CAPTAIN_IN_STARTERS`, `VICE_CAPTAIN_IN_STARTERS`, `FORMATION_SUPPORTED` (`4-3-3`, `4-2-3-1`, `3-5-2`, `4-4-2`, `5-3-2`, `3-4-3`), `TACTICAL_INSTRUCTIONS_VALID`, `PREPARATION_CAREER_ISOLATION`, `CONCURRENCY_VERSION_CHECK`, and `RECOVERY_CONSTRAINTS_SATISFIED` (`<48h` severe fail).
- **`OpponentIntelGenerator.generateBriefing(...)` (`opponent-intel-generator.ts:8-134`):** Fog-of-War gated tactical scouting: `15%` (`E`), `>=30` (`D` + key threats), `>=40` (formation + strengths/weaknesses), `>=50` (`C` + philosophy/pressing/line), `>=70` (`B`), `>=80` (exact OVR), `>=85` (`A`).

---

## 2. Batch Match Simulation vs. Interactive Matchday (`packages/engine/src/match/`)

### 2.1 Shared Match Kernel (`match-kernel.ts:49-724`)
Both `MatchSimulationEngine` (Instant Result) and `InteractiveMatchSession` (Live Match) share `simulateMatchMinute`, `decayPlayerCondition`, `executePlayerSubstitution`, `checkHalftimeManagerSubstitutions`, `computePossessionSplit`, `distributePlayerPasses`, and `calculateEffectiveSectorRating` (which includes `manPowerFactor = clamp(0.60, 1.0, totalOutfield / 10)`).
- **Note:** `match-kernel.ts` uses a `0.003` straight red card probability (vs `0.002` in `simulation/match-engine.ts`) and `0.14` default AI sub chance in minutes `60..82`.

### 2.2 `MatchSimulationEngine` (`match-simulation-engine.ts:33-606`)
`VERSION = '1.0.0-matchsim'`. Runs 1st half + stoppage (`1..3` min), halftime subs, 2nd half + stoppage (`>5 events -> 5`, `>2 -> 4`, else `2..3`), optional Extra Time (`91..105`, `106..120`, `+1` sub), `PenaltyShootoutEngine`, `distributePlayerPasses`, and `PlayerPerformanceEngine` (ratings `5.0..10.0` from base `6.6` + MotM).

### 2.3 `InteractiveMatchSession` (`interactive-match-session.ts:159-1162`) & `MatchPhaseEngine`
- **Phases (`MatchPhaseEngine`, `match-phase-engine.ts:10-58`):** `PRE_MATCH` → `FIRST_HALF` → `HALF_TIME` → `SECOND_HALF` → (`COMPLETED` | `FULL_TIME_PENDING_EXTRA_TIME` → `EXTRA_TIME_FIRST_HALF` → `EXTRA_TIME_HALF_TIME` → `EXTRA_TIME_SECOND_HALF` → (`COMPLETED` | `PENALTY_SHOOTOUT` → `COMPLETED`)). Any non-`COMPLETED` phase can transition to `ABANDONED` (e.g., IFAB Law 3 when `< 7` active players remain).
- **Commands:** `create`, `advanceMinutes(1..30)`, `skipToHalfTime`, `continueFromBreak`, `applyTacticalChange`, `applyGroupedSubstitutions` (enforces `subsRemaining`, `maxWindows`, no re-entry, GK integrity), `completeToFullTime`, `serialize`/`deserialize`.
- **AI Adaptation:** Evaluates AI tactical adjustments at `30'`, `45'`, `60'`, and `75'`.

---

## 3. Authoritative Post-Match Processing (`PostMatchProcessingService`)

**File:** `apps/web/src/server/services/post-match-processing.service.ts` (`L64-598`)  
**Repository:** `packages/db/src/repository.ts` (`acquirePostMatchLock`, `startPostMatchProcessing`, `renewPostMatchLease`, `commitPostMatchProcessing`, `failPostMatchProcessing`)

1. **Idempotency & Precheck:** Verifies `match_simulations` is `COMPLETED`.
2. **Fenced Lease Acquisition:** `acquirePostMatchLock` issues a UUID `lock_token`, increments `fencing_version` and `attempt_count`, and sets `lease_expires_at` (`30s` default) using SQLite's clock (`julianday('now')`). Expired `ACQUIRED`/`PROCESSING` leases are reclaimed.
3. **Transition to `PROCESSING`:** `startPostMatchProcessing` enforces `lock_token`, `fencing_version`, `status = 'ACQUIRED'`, and active lease.
4. **4 Default Pipeline Steps:**
   - `RecoveryEngine`: Match condition decay, fatigue accumulation, and sharpness gain.
   - `PlayerProgressionEngine`: `applyMatchProgression` (XP → attribute growth within `potentialRating`).
   - `InjuryEngine`: Generates match injuries from `INJURY` events.
   - `DisciplinaryEngine`: Serves suspensions for non-participating club players and records yellow/red card bans.
   - Calls `world.recordCompletedMatchForCareer(...)`.
5. **Atomic Commit:** `commitPostMatchProcessing` runs a single SQLite `$transaction` updating `save_games` (CAS `expectedVersion`) and marking `post_match_processing` `COMPLETED` (clearing `lock_token` and `lease_expires_at`) only if `lock_token`, `fencing_version`, `status = 'PROCESSING'`, and SQLite clock lease all match — otherwise throwing `StaleFencingTokenError` and rolling back.

---

# 10. Competitions & World Calendar (`packages/engine`)

## 1. World Calendar & Scheduling (`packages/engine/src/calendar/`)

- **`WorldCalendar` (`world-calendar.ts:8-161`):** Default start date `2024-08-16`. Manages `advanceDay(allFixtures, allPlayers)`, `advanceToNextMatchday(allFixtures, allPlayers, maxDaysLimit=60)`, `serializeState()`, and `loadState()`.
- **`SeasonCalendar` (`season-calendar.ts:10-299`):**
  - Season rollover boundary: **July 1** (`month >= 6` → `Y/Y+1`).
  - Default schedule (`buildDefaultSchedule`): `seasonStartDate` July 1, `seasonEndDate` June 30, `leagueKickoffDate` Aug 16, `leagueConclusionDate` May 25.
  - Transfer windows: Summer **Jul 1 – Sep 1**, Winter **Jan 1 – Feb 1** (deadline day = final 24h).
  - FIFA international breaks: Sep 2–10, Oct 7–15, Nov 11–19, Mar 17–25.
  - `findNextAvailableSlot` enforces `MIN_REST_MS = 48h` and `!isInternationalBreak`.
- **`FixtureScheduler` (`fixture-scheduler.ts:26-400`):** Enforces `AUTHORIZED_SCHEDULING_ROLES` (`LEAGUE_OFFICIAL`, `COMPETITION_GOVERNANCE_BOARD`, `COMPETITION_SCHEDULING_COMMITTEE`, `UEFA_MATCH_DELEGATE`, `POLICE_SAFETY_ADVISORY`, `REGULATORY_COMMISSION`) and maintains a SHA-256 hash chain (`GENESIS_HASH = '0'.repeat(64)`) across postponements and reschedules.

---

## 2. Competition Engine (`packages/engine/src/competition/`)

### 2.1 Pre-Registered Competition Configs (`competition-config.ts:85-468`)
| Code | Teams | Matchdays | Fixtures | Tiebreakers | Continental / Relegation Slots | Bench / Subs |
| :--- | :---: | :---: | :---: | :--- | :--- | :---: |
| `GB1` | 20 | 38 | 380 | GD → GS → H2H | CL `[1..4]`, EL `[5]`, ECL `[6]`, Rel `[18..20]` | 9 / 5 |
| `ES1` | 20 | 38 | 380 | H2H → GD → GS | — | 12 / 5 |
| `IT1` | 20 | 38 | 380 | H2H → GD → GS | — | 15 / 5 |
| `L1` | 18 | 34 | 306 | GD → GS → H2H | RelPO `[16]`, Rel `[17,18]` | 9 / 5 |
| `FR1` | 18 | 34 | 306 | GD → GS → H2H | CL `[1..3]`, EL `[4]`, ECL `[5]`, RelPO `[16]`, Rel `[17,18]` | 9 / 5 |
| `CL` | 36 | 17 | 189 | `MULTI_STAGE` | Yellow thresholds `3,5,7,9`; direct red `1` | 12 / 5 |

### 2.2 Core Competition Modules
- **`CompetitionManager` (`competition-manager.ts:14-179`):** Owns `LeagueTable` and `CupEngine` instances, `recordMatchResult`, and `simulateFixtureWithLineups` (respects `isVerified` historical scores).
- **`RoundRobinGenerator` (`round-robin-generator.ts:17-186`):** Double round-robin circle method with weekend slots, `<60h` midweek conflict checks, and `PairedClubConstraint` (+24h Sunday stagger).
- **`LeagueTable` (`league-table.ts:11-289`):** Processes matches, computes `HEAD_TO_HEAD` (H2H pts → H2H GD → H2H GS), `GOAL_DIFFERENCE`, `GOALS_SCORED`, `WINS`, and tracks last 5 `form` results.
- **`CupEngine` (`cup-engine.ts:5-211`):** `generateRoundDraw`, `processTieResult` (single-leg ET `30%` goal chance + penalties; two-legged aggregate + penalties, `awayGoalsRule = false`).
- **`PromotionRelegationManager` (`promotion-relegation.ts:5-49`):** Swaps `min(relegationSlots, promotionSlots)` clubs' `competitionId` between Tier-1 and Tier-2 leagues.
- **`EuropeanQualificationResolver` (`european-qualification.ts:94-606`):** Resolves `OFFICIAL_2023_2024_UEFA_COEFFICIENTS` EPS spots (IT `21.000`, DE `19.357`), UEFA Annex A.3.1/A.3.2 titleholder rebalancing, and domestic cup cascades for `GB1`, `ES1`, `IT1`, `L1`, `FR1`.
- **`KnockoutResolutionEngine` (`knockout-resolution.ts:4-120`):** Resolves `ABANDONED` knockout fixtures via 1st-time `REPLAY` (+7 days) or repeated-abandonment `ADMINISTRATIVE_DECISION`.
- **`DisciplinaryEngine` (`disciplinary-engine.ts:50-403`):** Domestic yellow thresholds `5→1, 10→2, 15→3`, direct red `3` (`1` if DOGSO), 2nd yellow `1`; continental `3,5,7,9→1`, direct red `1`. Decrements 1 applicable ban per missed fixture.
- **`FixtureValidator` (`fixture-validator.ts:39-275`):** Validates club refs, self-fixtures, duplicate pairings, round collisions, H/A balance, date bounds, and fixture counts.

---

# 11. AI Manager System (`packages/engine/src/manager/`)

## 1. Architecture & Components

- **`AIManager` (`ai-manager.ts:17-210`):** Orchestrates `prepareMatchSelection(players, context, congestion)` (`RotationEngine` → `FormationSelector` → `TacticalEngine` → `SquadSelector`), `makeSubstitutionDecision`, and `evaluateInMatchAdaptation` (trailing `>=60'`, protecting 1-goal lead `>=75'`, countering high defensive line / `VERY_ATTACKING` at `45'`/`60'`, fatigue `<62%`).
- **`ManagerProfileFactory` (`manager-profile.ts:4-267`):** Provides 6 tactical presets (`Gegenpress`, `TikiTaka`, `DirectCounter`, `ParkTheBus`, `WingPlay`, `Balanced`) plus `generateProfileForClub`.
- **`FormationSelector` (`formation-selector.ts:6-140`):** Evaluates `['4-3-3', '4-2-3-1', '3-5-2', '4-4-2', '5-3-2']` starting from base score `50`, applying manager preference (`+(25 - idx*5)`), squad depth checks (e.g., `-40` if `<3` CBs for 3-back), average slot suitability (`* 20`), and opponent/home-away modifiers.
- **`SquadSelector` (`squad-selector.ts:11-399`):** Defines slot templates for 6 formations (`4-3-3`, `4-2-3-1`, `3-5-2`, `4-4-2`, `5-3-2`, `3-4-3`), computes `getPositionSuitability` (`1.0` primary, `0.85` secondary, `0.05` GK↔outfield, cluster affinities `0.60–0.95`, fallback `0.35`), and scores slots via `baseOvr * suitability * conditionFactor * tacticalSynergy + youthBonus`. Picks 1 GK + 10 outfield + up to 7 bench.
- **`RotationEngine` (`rotation-engine.ts:15-101`):** Caps rested players at `maxRestedAllowed = 4`. Rests outfield players with `<75%` condition, key players ahead of big matches (`<=4d`, rep `>=82`, low priority), or under congestion (`SEVERE`: `cond <= 86`; `MODERATE`: `cond <= 82 + round(rotTendency * 4)`).
- **`SubstitutionEngine` (`substitution-engine.ts:6-182`):** Evaluates substitutions in priority order: (A) Red card `<4` defenders → sub attacker for defender; (B) Condition `<68%` → `findBestBenchReplacement`; (C) `minute < timingStartMinute` → skip; (D) Trailing `>=60'`; (E) Leading `>=70'`; (F) `minute >= 72` & `cond < 76`.
- **`TacticalEngine` (`tactical-engine.ts:14-159`):** `decideTactics` and `adaptTacticsInMatch`.
- **`ManagerEvaluation` (`manager-evaluation.ts:18-131`):** `validateSelection` and `evaluateTacticalAlignment`.

---

# 12. Transfers, Contracts, Registration & Scouting (`packages/engine`)

## 1. Transfer Market Orchestration (`packages/engine/src/transfer/transfer-market.ts`)
`TransferMarket.processDay(currentDate, currentSeason, isWindowOpen, isDeadline)` runs daily in `FootballWorld.advanceDay()`:
1. `LoanEngine.processLoanReturns`
2. `ContractEngine.processContractExpiries`
3. `FinancialEngine.processDueInstallments`
4. `ScoutingEngine.processDay`
5. If `isWindowOpen`: `stepActiveNegotiations` → `runAiRecruitmentCycle` (every 5 days + final week + deadline day; `25` clubs, `60` on deadline) → `runAiContractRenewals` (monthly `-01`, `+15%` wage, 3y).

## 2. Valuation & Negotiation (`player-valuation.ts`, `negotiation-engine.ts`)
- **Valuation (`PlayerValuationEngine`):**
  - `ovrBase = 50000 * (ovr / 50)^4.8`
  - `potFactor = 1 + max(0, pot - ovr) * 0.035`
  - `ageFactor`: `<=20: 1.25`, `<=23: 1.20`, `<=28: 1.10`, `<=31: 0.90`, `<=33: 0.60`, `>33: 0.35`, unknown: `1.0`
  - `contractFactor`: `<=0y: 0.40`, `1y: 0.70`, `2y: 0.95`, `3y: 1.10`, `4+y: 1.20`, free agent: `0.30`
  - `repFactor = 0.70 + (sellingRep / 100) * 0.45`; `formFactor`: `-15%` injured, `-10%` `injuryProneness > 75`
  - `askingPrice`: `KEY_PLAYER: 1.45`, `FIRST_TEAM: 1.30`, `BACKUP: 1.05`, default `1.20` (`0.80` if expiring), capped by `releaseClauseEur`.
  - `calculatePlayerAge` returns `null` if DOB is missing or `"UNKNOWN"` (never fabricates).
- **Negotiation (`NegotiationEngine`):** `OFFER_SUBMITTED` → `PENDING_RESPONSE` (human seller) | `TERMS_AGREED` (`>=90%` asking or loan `wagePct>=70`/`fee>500k`) | `COUNTER_OFFER` (`65-89%` round `<3`, or `50-64%` round `<2`) | `REJECTED` (`<50%` or max rounds) → `COMPLETED` / `CANCELLED`.
- **Atomic Execution (`TransferExecutionEngine`):** Snapshots player, finances, ledger, and contract and rolls back all mutations on any error.

## 3. Contracts & Loans (`contract-engine.ts`, `loan-engine.ts`)
- **Baseline Contracts:** 1–4y, `weeklyWage = max(500, round((ovr / 50)^4 * 1500))`, ~10% release clause (`wage * 52 * 6`).
- **Contract Proposals:** `wageRatio < 0.70` → reject; `< 0.95` → counter; `ovr >= 80 && clubRep < 65 && wageRatio < 1.4` → reject.
- **Loans:** `createLoan`, `recallLoan`, `processLoanReturns` (reverts `player.clubId = parentClubId` at `endTime`).

## 4. Registration & Eligibility (`registration-engine.ts`)
- Enforces competition rules for `GB1`, `ES1`, `IT1`, `L1`, `FR1`, `CL`, `EL` (e.g., `maxSquadSize: 25` [30 `L1`], `minHomegrownPlayers: 8` [4 `ES1`], `foreignPlayerLimit: 3` `ES1`/`IT1` or `4` `FR1`, `minClubTrained: 4` `IT1`/`CL`/`EL`).
- **U21 Cutoff:** `(startYear - 21)-01-01`. Unknown DOBs require `AGE_VERIFICATION_REQUIRED` unless overridden by an HMAC-SHA256 signed `AgeVerificationOverrideRecord` (`FBM_OVERRIDE_HMAC_SECRET`, `timingSafeEqual`).
- **Homegrown Classification:** `36+` months between ages 15–21 (`CLUB_TRAINED`, `ASSOCIATION_TRAINED`, `NONE`, `UNVERIFIED`).

## 5. Scouting & Fog of War (`scouting-engine.ts`, `fog-of-war.ts`)
- Clubs start with `2–4` scouts (`rep>=80: 4`, `>=65: 3`, else `2`).
- **Fog of War (`FogOfWarEngine.maskPlayerProfile`):** For external players with `knowledgeLevel < 100`, `overallRating = null`, `potentialRating = null`, `exactAttributes = undefined`. Uncertainty spreads scale with `factor = (100 - knowledge) / 100`: `attrSpread = max(1, round(8 * factor))`, `ovrSpread = max(1, round(5 * factor))`, `potSpread = max(2, round(7 * factor))`. Pros/cons unlock at `>=40`, recommendation at `>=50`, personality traits at `>=80`.
- **Daily Progress:** Player assignment advances `round(100 / durationDays) + round(judgingAbility / 25)` per day; region assignments discover players every 3 days (`+25%` up to `80%`).

---

# 13. Player Development, Condition, Injuries & Discipline

## 1. Positional OVR Rating (`packages/engine/src/rating/ovr-calculator.ts`)
`calculateOvr(attributes, position)` computes a weighted sum of position-specific attributes (`POSITIONAL_WEIGHTS`), rounded and clamped to `[1, 100]`.

## 2. Player Progression (`packages/engine/src/progression/progression-engine.ts`)
- **Configuration:** `baseMatchXp = 25`, `xpPerAttributePoint = 100`, `minAttributeValue = 1`, `maxAttributeValue = 99`.
- **Age Multipliers:** `<=18: 1.8`, `<=21: 1.5`, `<=23: 1.25`, `<=25: 1.0`, `<=27: 0.65`, `<=29: 0.45`, `<=31: 0.15`, `<=33: 0.05`, `34+: 0.0`.
- **Potential Headroom Multiplier (`pot - ovr`):** `<=0: 0`, `<=2: 0.15`, `<=5: 0.4`, `<=8: 0.7`, `<=12: 0.9`, `>12: 1.0`.
- **Performance Multiplier:** `(min(1, mins/90)) * ratingFactor` (`<5.5: 0.4`, `5.5-6.5: 0.7..1.0`, `6.5-7.5: 1.0..1.35`, `7.5-8.5: 1.35..1.80`, `>=8.5: 1.80..2.30`).
- **Attribute Growth:** `applyMatchProgression` & `applyTrainingXp` accumulate `progressionXp`; each `100 XP` increments 1 weighted positional attribute (`2.5x` weight for `preferredAttrs`), reverting if `calculateOvr > potentialRating`.
- **Annual Aging (`age >= 30`):** Physical decline (`pace`, `acceleration`, `agility`, `stamina`, `jumpingReach`) with `effectiveDeclineChance = max(0.15, min(0.90, 0.35 + (age-30)*0.12) - min(0.85, NF/110))` (`-1`, or `-2` at `age>=34` with `40%` chance), plus `35%` chance of `+1` mental (`anticipation`/`composure`/`decisions`).

## 3. Condition, Fatigue, Recovery & Sharpness (`packages/engine/src/calendar/recovery-engine.ts`)
- **Condition Ceiling:** `clamp(60, 100, 100 - round(cumulativeFatigue * 0.4))`, further capped by `InjuryEngine.getConditionCeiling(player)`.
- **Daily Recovery (`simulateDayRecovery`):** Fatigue dissipates `clamp(3, 12, 6 + (naturalFitness - 50) * 0.08)`/day; Condition recovers `clamp(10, 25, 18 + (naturalFitness - 50) * 0.12)`/day up to ceiling; Sharpness decays `-1.0`/day down to `35` (preserving `null`).
- **Match Fatigue Accumulation:** `14.0 * (min(120, mins)/90) * congestionMult (<48h:1.50, <72h:1.25) * ageMult (<=23:0.90, <=28:1.0, <=32:1.25, >32:1.50) * clamp(0.65, 1.35, 1.0 - ((NF-50)*0.005 + (stamina-50)*0.003))`, clamped `[1, 35]`.
- **Match Sharpness Gain:** `clamp(1, 20, round(15 * (min(120, mins)/90)))`.

## 4. Injury Engine (`packages/engine/src/injury/`)
- **Catalog (`injury-catalog.ts:3-96`):** 9 injury types (`HAMSTRING_STRAIN`, `CALF_STRAIN`, `GROIN_STRAIN`, `THIGH_STRAIN`, `ANKLE_SPRAIN`, `KNEE_LIGAMENT_SPRAIN`, `DEAD_LEG`, `CONCUSSION`, `FOOT_FRACTURE`) with `MINOR`/`MODERATE`/`SEVERE` day ranges, `lightTrainingRatio` (`0.15–0.30`), and `conditionCap` (`TREATMENT: 50–60`, `LIGHT_TRAINING: 75–85`).
- **Lifecycle (`injury-engine.ts:11-384`):** `generateMatchInjury` (55% muscle, 30% joint, 15% other; caps `player.condition <= 45`) and `advanceDay` (transitions `TREATMENT → LIGHT_TRAINING` when `newDays <= ceil(totalDays * lightTrainingRatio) && totalDays >= 7`, clears at `0`).

## 5. Disciplinary Engine (`packages/engine/src/competition/disciplinary-engine.ts`)
- Domestic yellow thresholds: `5→1`, `10→2`, `15→3` match bans; direct red `3` (`1` if DOGSO); 2nd yellow `1`.
- Continental yellow thresholds: `3, 5, 7, 9 → 1`; direct red `1`.
- `serveSuspensionsForFixture` decrements 1 applicable ban per missed fixture; `PostMatchProcessingService` executes `serveSuspensionsForFixture` before `recordMatchDisciplinaryEvents` to prevent same-match ban consumption.

---

# 14. Manager Career System (`packages/engine/src/career/`)

## 1. Employment State Machine
- **States:** `EMPLOYED`, `UNEMPLOYED`, `RETIRED`.
- **Transitions:**
  - `EMPLOYED → UNEMPLOYED`: Dismissal by `BoardEngine` (`shouldDismiss`), contract expiry (`curDate >= activeContract.endDate`), or resignation (`FootballWorld.resignHumanManager()`). Spawns an AI caretaker manager at the vacated club.
  - `UNEMPLOYED → EMPLOYED`: Accepting a job offer (`JobMarketService.respondToOffer` → `FootballWorld.switchHumanClub()`). Preserves the exact same `FootballWorld` universe.
  - `EMPLOYED | UNEMPLOYED → RETIRED`: `FootballWorld.retireHumanManager()`. Terminal state.
- **Atomic Persistence:** All employment mutations commit through `CareerService.commitEmploymentMutation()` → `SqliteWorldRepository.commitCareerEmploymentMutationTx()`, rejecting if any `match_sessions` (`IN_PROGRESS`), `match_simulations` (`IN_PROGRESS`), or uncompleted `post_match_processing` exists.

## 2. Board Governance & Confidence (`board-engine.ts`)
- **Default Category Weights:** `LEAGUE: 0.35`, `RECENT_FORM: 0.15`, `FINANCIAL: 0.20`, `CUP_CONTINENTAL: 0.15`, `YOUTH_SQUAD: 0.10`, `STRATEGIC: 0.05` (normalized across active categories).
- **Confidence Thresholds:** `SECURE >= 65`, `UNDER_REVIEW >= 45`, `UNDER_PRESSURE >= 30`, `AT_RISK >= 15`. Below `15` triggers dismissal if `matchesManagedInStint >= 8 && evaluations.length >= 2`.
- **Smoothing:** `clamp(-maxStep, +maxStep, round((target - cur) * 0.45))` where `maxStep = 12` (monthly) or `18` (seasonal).
- **Contract Renewals:** `createRenewalOfferIfEligible` triggers when `weeksRemaining <= 26 && confidence >= 55` (`+15%` wage if `confidence >= 75`, else `+5%`, 2y, `4x` weekly wage signing bonus).

## 3. Manager Contracts & Job Market (`manager-contract-engine.ts`, `job-market-engine.ts`)
- **Salary Formula:** `clamp(1500, 250000, round((max(30, clubRep)/40)^3 * 3500 * (0.85 + mgrRep/250) / 100) * 100)`.
- **Severance:** `min(26, weeksRemaining * 0.5) * weeklyWage` (unpaid shortfalls recorded in `outstandingObligations`).
- **AI Job Market:** Monthly AI sackings occur if `played >= 10 && rankIdx - expectedIdx >= 6` (`-18` confidence, sacked `< 20`). Open vacancies auto-fill after 28 days if not filled by human. Job offers support up to 2 counter-offer rounds.

## 4. Career History, Inbox & Legacy Hydration
- **`CareerHistoryTracker` (`career-history-tracker.ts`):** Tracks stints, idempotently records matches (`recordedMatchIds`), and applies bounded season-end reputation deltas (`+6` champion, `+4` promotion, `-5` relegation; clamped `[-8, +8]` in `[10, 99]`).
- **`InboxEngine` (`inbox-engine.ts`):** Idempotent message insertion via `eventKey`, capped at `200` messages.
- **`hydrateLegacyCareerState` (`legacy-hydrator.ts`):** Lazily hydrates `careerState` for legacy 219 saves on load.

---

# 15. Financial Engine (`transfer/financial-engine.ts` & `club/organization-finance-engine.ts`)

## 1. Core Transfer & Club Finances (`FinancialEngine`)
- **Initial Club Budgets:** `balance = rep^2 * 1500`, `transferBudget = balance * 0.45`, `wageBudget = max(committed * 1.1, rep * 3000)`.
- **Transfer Accounting:** Seller reinvests `80%` of permanent fees (`70%` of loan fees) into `transferBudgetEur`.
- **Installments & Prize Money:** `scheduleInstallments` / `processDueInstallments`; `awardPrizeMoney` allocates `40%` to `transferBudgetEur`.
- **Relegation Impact:** `-35%` `weeklyWageBudgetEur`, `-60%` `transferBudgetEur`.
- **Solvency Check:** `balance < -10,000,000 EUR` → `INSOLVENT`.

## 2. Organizational Finance Engine (`OrganizationFinanceEngine`)
- **Matchday Attendance & Gate Receipts (`calculateMatchdayAttendance`, `processMatchdayGateReceipts`):**
  - Ticket price elasticity centered around `€40`, `90%` season-ticket holder show-up, `5%` away allocation, `2%` complimentary tickets.
  - Gate receipts are processed only for `COMPLETED` fixtures and are idempotent per fixture.
- **Periodic Flows:**
  - **Weekly (`processWeeklyStaffAndDebt`):** Deducts staff payroll and debt service per `weekBucket`.
  - **Seasonal (`processSeasonTicketSales`):** Season-idempotent season ticket revenue separated from matchday gate receipts.
  - **Monthly (`processMonthlyRevenues`, `processMonthlyMaintenance`):** Sponsorship (`rep^2 * 2200 * tierMult`), broadcasting (`rep^2 * 3600 * tierMult`), and maintenance (`capacity * 2.5 + facilityScore * 350`).
- **Forecasting & Policy (`generateCashFlowForecast`, `assessFinancialPolicy`):** Pure 30-day and 90-day cash-flow projections; flags `BUDGET_FREEZE` when wage-to-revenue ratio exceeds `0.95` (recommended max `0.75`).

---

# 16. Staff, Training & Youth Academy (`packages/engine/src/club/`)

## 1. Backroom Staff (`staff-engine.ts:34-323`)
- **Roles & Reuse:** Supports 8 backroom roles (coaching, fitness, medical, youth, performance analysis, plus scouts reused from `ScoutingEngine`), bounded by `getRoleCapacity()`.
- **Operations:** `hireStaff` (requires `offeredWeeklyWageEur >= 85%` asking and `>= 4` weeks cash), `renewStaffContract`, `releaseStaff` (`50%` severance capped at 26 weeks).
- **Gameplay Modifiers (`computeStaffEffects`):** Non-stacking best-in-role bonuses: `0–20%` training & tactical familiarity, `0–15%` recovery/injury/youth development, and `0–100` `matchPrepInsight`.

## 2. Training System (`training-engine.ts:32-245`)
- **Daily Execution (`processClubDailyTraining`):**
  - Automatically overrides matchday sessions to `REST`/`LIGHT` and day-before sessions to `PHYSICAL`/`INTENSE` → `MATCH_PREP`/`LIGHT`.
  - Updates `tacticalFamiliarity`, `condition`, `cumulativeFatigue`, and `matchSharpness`.
  - Feeds `PlayerProgressionEngine.applyTrainingXp(player, baseDailyXp * playerIntensityMult * facilityMult * staffMult)`.

## 3. Youth Academy (`youth-academy-engine.ts:22-386`)
- **Annual Intake (`runAnnualYouthIntake`):** Generates 4 deterministic prospects per season (ages `15–17`, `baseOvr 38–62`, `potential <= 92`).
- **Weekly Tick (`processWeeklyAcademyTick`):** Ages out prospects at `19+`, grants `14 * facilityMult * coachMult` weekly XP, and increments `weeksTrainedAtClub`.
- **Home-Grown Eligibility (`isClubTrainedEligible`):** `weeksTrainedAtClub >= 156` (3 years).
- **First-Team Promotion (`promoteAcademyPlayer`):** Transfers prospect into senior squad preserving exact `player.id`, attributes, and training history without duplication.

---

# 17. Infrastructure & Stadium Operations (`packages/engine/src/club/infrastructure-engine.ts`)

## 1. Facility Ratings & Costs
- **Hydration (`ClubOrgHydrator.ensureClubInitialized`):** Initializes baseline facility ratings (`rep * 0.78..0.90`) and stadium capacity (`max(2500, rep * 450)` if not overridden by DB stadium).
- **Cost Formulas:**
  - Facility upgrade: `round((currentLevel * 28000 + 250000) * (delta / 5))`.
  - Stadium expansion: `requestedSeats * 1800`.

## 2. Construction Projects & Board Requests (`submitBoardRequest`)
- **Validation Guards:** Rejects if `outstandingObligations` pending `> 0`, `boardConfidence < 40`, or cash reserve floor would be breached.
- **Durations & Penalties:**
  - Facility upgrades take **45 days** (`processProjectCompletions`).
  - Stadium expansions take **90 days** and apply a temporary construction capacity penalty of `min(12% of baseCapacity, 50% of requestedSeats)`.
- **Effective Capacity (`getEffectiveStadiumCapacity`):** `baseCapacity + completedExpansions - activeConstructionPenalty`.
- **AI Club Operations (`processMonthlyAIClubOperations`):** AI clubs autonomously evaluate and initiate facility/stadium upgrades on the 1st of each month (`-01`).

---

# 18. Database Architecture

## 1. Overview & Storage Topology

FBM_GAME uses **SQLite** as its sole persistence engine, accessed through **Prisma Client (`@prisma/client` `^6.4.1`)** in `packages/db` (`SqliteWorldRepository`) and Node's built-in `node:sqlite` (`DatabaseSync`) in `packages/db/src/test-db.ts` for fast isolated test database seeding.

### Database Files in `data/`

| File | Role | Mutability | Notes |
| :--- | :--- | :--- | :--- |
| `data/fbm_core.db` | Protected baseline core & reference database | **READ-ONLY / PROTECTED** | Contains 7 competitions, 119 clubs, 119 stadiums, 5,067 players/attributes/positions, 1,354 source fixtures, and 219 historical `save_games`. SHA-256: `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` (1,349,169,152 bytes). |
| `data/fbm_demo.db` | Live playable demonstration database | Writable (WAL) | Active runtime DB for the V1.0 demo career (`Mikel Demo - Arsenal FC`). |
| `data/fbm_enriched_v1.db` | Candidate enriched database | Candidate artifact | Produced by `apps/pipeline/enrich_candidate_v1.mjs`. |
| `data/fbm_test.db` & `data/fbm_test_*.db` | Isolated automated test databases | Writable (ephemeral) | Created by `prepareTestDatabase()` in `packages/db/src/test-db.ts` copying schema + 7 static reference tables from `fbm_core.db` without copying the 1.35 GB `save_games` table. |

## 2. Schema Architecture: Prisma Models vs. Raw SQL Runtime Tables

A critical architectural detail of FBM_GAME is that **Prisma schema (`packages/db/prisma/schema.prisma`) does NOT declare all runtime tables**:

- **8 tables in `schema.prisma`:** `Competition`, `Stadium`, `Club`, `Player`, `PlayerPosition`, `PlayerAttributes`, `Fixture`, and `PostMatchProcessing` (`@@map("post_match_processing")`).
- **5 runtime tables managed via raw SQL DDL in `SqliteWorldRepository` (`packages/db/src/repository.ts`):**
  1. `save_games` (`ensureSaveGameTable()`) — stores serialized `FootballWorld` JSON snapshots with optimistic concurrency `version`.
  2. `match_preparations` (`ensureMatchPreparationTable()`) — stores pre-match tactical/lineup preparation records per `(career_id, fixture_id)`.
  3. `match_simulations` (`ensureMatchSimulationTable()`) — stores authoritative batch/finalized match results, deterministic seeds, input fingerprints, and simulation locks (`IN_PROGRESS` / `COMPLETED` / `ABANDONED`).
  4. `match_sessions` (`ensureMatchSessionTable()`) — stores interactive live matchday session state (`IN_PROGRESS` / `COMPLETED` / `ABANDONED`), phase, minute, and CAS `version`.
  5. `match_session_requests` (`ensureMatchSessionTable()`) — stores idempotency keys `(career_id, fixture_id, request_id)` and `payload_hash` + `response_json` for interactive match commands.

Additionally, `ensurePostMatchProcessingTable()` in `repository.ts` runs `CREATE TABLE IF NOT EXISTS post_match_processing ...` so runtime databases created without `prisma db push` still have the table and indexes.

## 3. Entity Relationship Diagram

```mermaid
erDiagram
    Competition ||--o{ Club : "has"
    Competition ||--o{ Fixture : "schedules"
    Stadium ||--o{ Club : "hosts"
    Club ||--o{ Player : "employs"
    Club ||--o{ Fixture : "homeClub"
    Club ||--o{ Fixture : "awayClub"
    Player ||--|| PlayerAttributes : "has"
    Player ||--o{ PlayerPosition : "plays"

    save_games {
        TEXT id PK
        TEXT name
        TEXT season
        TEXT current_date
        TEXT payload_json
        INTEGER version
        DATETIME updated_at
        DATETIME created_at
    }

    match_preparations {
        TEXT id PK
        TEXT career_id
        TEXT fixture_id
        TEXT club_id
        TEXT opponent_club_id
        TEXT formation_id
        TEXT status
        TEXT payload_json
        INTEGER version
    }

    match_simulations {
        TEXT career_id PK
        TEXT fixture_id PK
        TEXT id
        TEXT status
        INTEGER seed
        TEXT input_fingerprint
        INTEGER home_score
        INTEGER away_score
        TEXT payload_json
    }

    match_sessions {
        TEXT career_id PK
        TEXT fixture_id PK
        TEXT status
        TEXT phase
        INTEGER minute
        INTEGER version
        INTEGER base_world_version
        TEXT payload_json
    }

    match_session_requests {
        TEXT career_id PK
        TEXT fixture_id PK
        TEXT request_id PK
        TEXT payload_hash
        TEXT response_json
    }

    post_match_processing {
        TEXT id PK
        TEXT career_id
        TEXT fixture_id
        TEXT status
        TEXT lock_token
        INTEGER fencing_version
        INTEGER attempt_count
        DATETIME lease_expires_at
        TEXT payload_json
    }
```

## 4. Runtime Pragmas & Core Database Protection

In `SqliteWorldRepository.ensureRuntimePragmas()` (`packages/db/src/repository.ts:281-299`):
- Always sets `PRAGMA busy_timeout = 5000;` and `PRAGMA foreign_keys = ON;`.
- Checks if `DATABASE_URL` resolves to `fbm_core.db`; if **not** the protected core DB, sets `PRAGMA journal_mode = WAL;` and `PRAGMA synchronous = NORMAL;`.
- In `packages/db/src/security.ts`, `assertDatabaseAccessAllowed()` enforces **Fail Closed** (`DATABASE_URL` must be set in test environments) and **Core Database Protection** (throws immediately if any automated test attempts to connect to `fbm_core.db`).

---

# 19. Complete Database Data Dictionary

This data dictionary documents every column across all **13 SQLite tables** in FBM_GAME (7 static/reference Prisma tables + 6 runtime/lifecycle tables).

## 1. Static & Reference Tables (Prisma Schema)

### 1.1 `Competition` (7 rows in `fbm_core.db`)
| Column | SQLite Type | Nullable | Default | Key / Constraint | Meaning & Usage |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | NO | — | `PK` | Unique competition identifier (e.g., `"comp_eng_pl"`). |
| `name` | `TEXT` | NO | — | — | Full competition name (e.g., `"Premier League"`). |
| `code` | `TEXT` | NO | — | — | Short competition code (e.g., `"PL"`, `"BL1"`). |
| `country` | `TEXT` | NO | — | — | Country or confederation name. |
| `confederation` | `TEXT` | NO | `'UEFA'` | — | Governing confederation. |
| `tier` | `INTEGER` | NO | `1` | — | League pyramid tier (`1` = top flight). |
| `reputation` | `INTEGER` | NO | `50` | — | Competition reputation (`1-100`). |
| `format` | `TEXT` | NO | `'LEAGUE'` | — | `LEAGUE`, `KNOCKOUT`, or `GROUP_KNOCKOUT`. |
| `teamsCount` | `INTEGER` | NO | `20` | — | Number of participating clubs. |
| `relegationSlots` | `INTEGER` | NO | `3` | — | Automatic relegation positions. |
| `promotionSlots` | `INTEGER` | NO | `3` | — | Promotion positions. |
| `continentalSlots` | `INTEGER` | NO | `4` | — | Continental qualification positions. |
| `active` | `BOOLEAN` | NO | `false` | — | Staged activation flag. |
| `provenanceJson` | `TEXT` | YES | `NULL` | — | Source dataset provenance & license JSON. |

### 1.2 `Stadium` (119 rows in `fbm_core.db`)
| Column | SQLite Type | Nullable | Default | Key | Meaning & Usage |
| :--- | :--- | :---: | :--- | :---: | :--- |
| `id` | `TEXT` | NO | — | `PK` | Unique stadium identifier. |
| `name` | `TEXT` | NO | — | — | Stadium name. |
| `capacity` | `INTEGER` | NO | `25000` | — | Base seating capacity. |
| `city` | `TEXT` | NO | — | — | Host city (note: known source data gaps exist). |
| `country` | `TEXT` | NO | — | — | Host country. |
| `latitude` | `REAL` | YES | `NULL` | — | Geographic latitude (`NULL` for all 119 rows in `fbm_core.db`). |
| `longitude` | `REAL` | YES | `NULL` | — | Geographic longitude (`NULL` for all 119 rows in `fbm_core.db`). |

### 1.3 `Club` (119 rows in `fbm_core.db`)
| Column | SQLite Type | Nullable | Default | Key / FK | Meaning & Usage |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | NO | — | `PK` | Unique club identifier. |
| `name` | `TEXT` | NO | — | — | Official club name. |
| `shortName` | `TEXT` | NO | — | — | 3-letter code (e.g., `"ARS"`, `"MCI"`). |
| `competitionId` | `TEXT` | NO | — | `FK -> Competition(id)` | Domestic league competition ID. |
| `stadiumId` | `TEXT` | YES | `NULL` | `FK -> Stadium(id)` | Home stadium ID. |
| `reputation` | `INTEGER` | NO | `50` | — | Club reputation (`1-100`). |
| `primaryColor` | `TEXT` | NO | `'#FFFFFF'` | — | Primary kit hex color. |
| `secondaryColor` | `TEXT` | NO | `'#000000'` | — | Secondary kit hex color. |
| `balanceEur` | `INTEGER` (`BigInt`) | NO | `10000000` | — | Initial club cash balance in EUR. |
| `transferBudgetEur` | `INTEGER` (`BigInt`) | NO | `5000000` | — | Initial transfer budget in EUR. |
| `weeklyWageBudgetEur` | `INTEGER` (`BigInt`) | NO | `100000` | — | Initial weekly wage budget in EUR. |
| `trainingFacilities` | `INTEGER` | NO | `50` | — | Initial training facility rating (`1-100`). |
| `youthFacilities` | `INTEGER` | NO | `50` | — | Initial youth facility rating (`1-100`). |
| `dataQuality` | `REAL` | NO | `1.0` | — | Data completeness score (`0.0-1.0`). |
| `provenanceJson` | `TEXT` | YES | `NULL` | — | Source provenance metadata JSON. |

### 1.4 `Player` (5,067 rows in `fbm_core.db`)
| Column | SQLite Type | Nullable | Default | Key / FK | Meaning & Usage |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | NO | — | `PK` | Unique player identifier. |
| `firstName` | `TEXT` | NO | — | — | Player given name. |
| `lastName` | `TEXT` | NO | — | — | Player family name. |
| `commonName` | `TEXT` | NO | — | — | Display name. |
| `birthDate` | `TEXT` | NO | — | — | ISO `YYYY-MM-DD` (3 rows have `"UNKNOWN"` in `fbm_core.db`). |
| `nationality` | `TEXT` | NO | — | — | Primary nationality (ISO-3). |
| `secondNationality` | `TEXT` | YES | `NULL` | — | Optional secondary nationality. |
| `heightCm` | `INTEGER` | NO | `180` | — | Height in cm. |
| `weightKg` | `INTEGER` | NO | `75` | — | Weight in kg. |
| `preferredFoot` | `TEXT` | NO | `'RIGHT'` | — | `LEFT`, `RIGHT`, or `BOTH`. |
| `clubId` | `TEXT` | YES | `NULL` | `FK -> Club(id)` | Current club ID (`NULL` = free agent). |
| `squadNumber` | `INTEGER` | YES | `NULL` | — | Shirt number. |
| `marketValueEur` | `INTEGER` (`BigInt`) | NO | `0` | — | Source/estimated market value in EUR. |
| `wageWeeklyEur` | `INTEGER` (`BigInt`) | NO | `500` | — | Initial weekly wage in EUR. |
| `overallRating` | `INTEGER` | NO | `60` | — | Synthesized 1–100 OVR. |
| `potentialRating` | `INTEGER` | NO | `70` | — | Synthesized 1–100 POT. |
| `dataQuality` | `REAL` | NO | `1.0` | — | Data quality score (`0.0-1.0`). |
| `isSynthetic` | `BOOLEAN` | NO | `false` | — | Whether player was synthetically generated. |
| `provenanceJson` | `TEXT` | YES | `NULL` | — | Field-level provenance JSON. |

### 1.5 `PlayerPosition` (5,067 rows in `fbm_core.db`)
| Column | SQLite Type | Nullable | Default | Key / FK | Meaning |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `INTEGER` | NO | `autoincrement` | `PK` | Surrogate row ID. |
| `playerId` | `TEXT` | NO | — | `FK -> Player(id) ON DELETE CASCADE` | Owning player ID. |
| `position` | `TEXT` | NO | — | — | Position code (`GK`, `CB`, `LB`, `RB`, `LWB`, `RWB`, `DM`, `CM`, `LM`, `RM`, `CAM`, `LW`, `RW`, `ST`, `CF`). |
| `proficiency` | `INTEGER` | NO | `100` | — | Position proficiency (`1-100`). |
| `isPrimary` | `BOOLEAN` | NO | `false` | — | Primary natural position flag. |

### 1.6 `PlayerAttributes` (5,067 rows in `fbm_core.db`)
All 48 attribute columns are `INTEGER NOT NULL` (`1-100` scale, default `50` except GK attributes default `10` and `controversy` default `20`), keyed by `playerId` (`PK`, `FK -> Player(id) ON DELETE CASCADE`):
- **Technical (16):** `ballControl`, `crossing`, `curve`, `dribbling`, `finishing`, `freeKickAccuracy`, `headingAccuracy`, `longPassing`, `longShots`, `marking`, `penalties`, `shortPassing`, `shotPower`, `slidingTackle`, `standingTackle`, `volleys`.
- **Mental (14):** `aggression`, `anticipation`, `composure`, `concentration`, `decisions`, `determination`, `flair`, `leadership`, `offTheBall`, `positioning`, `teamwork`, `vision`, `workRateAttacking`, `workRateDefending`.
- **Physical (8):** `acceleration`, `agility`, `balance`, `jumpingReach`, `naturalFitness`, `pace`, `stamina`, `strength`.
- **Goalkeeping (6):** `gkDiving`, `gkHandling`, `gkKicking`, `gkPositioning`, `gkReflexes`, `gkOneOnOnes`.
- **Hidden Simulation Traits (6):** `injuryProneness`, `consistency`, `bigMatchTemperament`, `controversy`, `ambition`, `loyalty`.

### 1.7 `Fixture` (1,354 rows in `fbm_core.db`)
| Column | SQLite Type | Nullable | Default | Key / FK | Meaning |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | NO | — | `PK` | Unique fixture ID. |
| `competitionId` | `TEXT` | NO | — | `FK -> Competition(id)` | Competition ID. |
| `season` | `TEXT` | NO | — | — | Season label (e.g., `"2024/2025"`). |
| `round` | `INTEGER` | NO | — | — | Matchday / round number. |
| `homeClubId` | `TEXT` | NO | — | `FK -> Club(id)` | Home club ID. |
| `awayClubId` | `TEXT` | NO | — | `FK -> Club(id)` | Away club ID. |
| `scheduledDate` | `TEXT` | NO | — | — | ISO date string. |
| `status` | `TEXT` | NO | `'SCHEDULED'` | — | `SCHEDULED`, `PLAYING`, `COMPLETED`, `POSTPONED`. |
| `homeScore` | `INTEGER` | YES | `NULL` | — | Final home score. |
| `awayScore` | `INTEGER` | YES | `NULL` | — | Final away score. |
| `isVerified` | `BOOLEAN` | NO | `true` | — | Source verification flag. |
| `matchEventsJson` | `TEXT` | YES | `NULL` | — | Serialized match events JSON. |

---

## 2. Runtime & Lifecycle Tables

### 2.1 `save_games` (219 rows in `fbm_core.db`)
| Column | Type | Nullable | Default | Key | Meaning |
| :--- | :--- | :---: | :--- | :---: | :--- |
| `id` | `TEXT` | NO | — | `PK` | Career save ID (`career_<ts>_<rand>`). |
| `name` | `TEXT` | NO | — | — | Career display name. |
| `season` | `TEXT` | NO | — | — | Active season string. |
| `current_date` | `TEXT` | NO | — | — | Current simulation date (`YYYY-MM-DD`). |
| `payload_json` | `TEXT` | NO | — | — | Complete `SerializedWorldState` JSON snapshot. |
| `version` | `INTEGER` | YES | `1` | — | Optimistic concurrency CAS version. |
| `updated_at` | `DATETIME` | YES | `CURRENT_TIMESTAMP` | — | Last write timestamp. |
| `created_at` | `DATETIME` | YES | `CURRENT_TIMESTAMP` | — | Creation timestamp. |

### 2.2 `match_preparations`
| Column | Type | Nullable | Default | Key / Index | Meaning |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | NO | — | `PK` | Preparation record ID. |
| `career_id` | `TEXT` | NO | — | `idx_match_prep_career_fixture` | Owning career ID. |
| `fixture_id` | `TEXT` | NO | — | `idx_match_prep_career_fixture` | Target fixture ID. |
| `club_id` | `TEXT` | NO | — | — | User-controlled club ID. |
| `opponent_club_id` | `TEXT` | NO | — | — | Opponent club ID. |
| `formation_id` | `TEXT` | NO | — | — | Selected formation ID. |
| `status` | `TEXT` | NO | — | — | Preparation status (`DRAFT`, `READY`, etc.). |
| `payload_json` | `TEXT` | NO | — | — | Lineup, bench, and tactical settings JSON. |
| `version` | `INTEGER` | YES | `1` | — | Optimistic concurrency version. |
| `created_at` | `DATETIME` | YES | `CURRENT_TIMESTAMP` | — | Creation timestamp. |
| `updated_at` | `DATETIME` | YES | `CURRENT_TIMESTAMP` | — | Update timestamp. |

### 2.3 `match_simulations`
Composite `PK (career_id, fixture_id)` and unique index `idx_match_sim_career_fixture`.
Columns: `id` (`TEXT`), `career_id` (`TEXT`), `fixture_id` (`TEXT`), `home_club_id` (`TEXT`), `away_club_id` (`TEXT`), `seed` (`INTEGER`), `engine_version` (`TEXT`), `input_fingerprint` (`TEXT`), `status` (`TEXT`: `IN_PROGRESS`/`COMPLETED`/`ABANDONED`), `home_score` (`INTEGER`), `away_score` (`INTEGER`), `regular_time_home_score` (`INTEGER`), `regular_time_away_score` (`INTEGER`), `extra_time_played` (`INTEGER` 0/1), `extra_time_home_score` (`INTEGER` nullable), `extra_time_away_score` (`INTEGER` nullable), `penalty_shootout_played` (`INTEGER` 0/1), `penalty_home_score` (`INTEGER` nullable), `penalty_away_score` (`INTEGER` nullable), `winner_club_id` (`TEXT` nullable), `payload_json` (`TEXT`), `created_at` (`DATETIME`), `completed_at` (`DATETIME` nullable).

### 2.4 `match_sessions`
Composite `PK (career_id, fixture_id)` and index `idx_match_sessions_career_status (career_id, status)`.
Columns: `career_id` (`TEXT`), `fixture_id` (`TEXT`), `status` (`TEXT`: `IN_PROGRESS`/`COMPLETED`/`ABANDONED`), `phase` (`TEXT`), `minute` (`INTEGER`), `payload_json` (`TEXT`), `version` (`INTEGER`), `schema_version` (`INTEGER`), `engine_version` (`TEXT`), `base_world_version` (`INTEGER`), `created_at` (`DATETIME`), `updated_at` (`DATETIME`), `completed_at` (`DATETIME` nullable).

### 2.5 `match_session_requests`
Composite `PK (career_id, fixture_id, request_id)` for interactive command idempotency.
Columns: `career_id` (`TEXT`), `fixture_id` (`TEXT`), `request_id` (`TEXT`), `payload_hash` (`TEXT`), `response_json` (`TEXT`), `created_at` (`DATETIME`).

### 2.6 `post_match_processing`
`PK (id)`, unique index `idx_post_match_career_fixture (career_id, fixture_id)`, index `idx_post_match_lease (status, lease_expires_at)`.
Columns: `id` (`TEXT`), `career_id` (`TEXT`), `fixture_id` (`TEXT`), `status` (`TEXT`: `PENDING`/`ACQUIRED`/`PROCESSING`/`COMPLETED`/`FAILED`), `lock_token` (`TEXT` nullable), `fencing_version` (`INTEGER` default `1`), `attempt_count` (`INTEGER` default `0`), `started_at` (`DATETIME` nullable), `lease_expires_at` (`DATETIME` nullable), `completed_at` (`DATETIME` nullable), `last_error` (`TEXT` nullable), `payload_json` (`TEXT` default `'{}'`), `created_at` (`DATETIME`), `updated_at` (`DATETIME`).

---

# 20. Career Snapshot Structure (`save_games.payload_json`)

**Owner:** `FootballWorld.serializeWorld()` / `FootballWorld.loadWorld()` (`packages/engine/src/world/football-world.ts`)  
**Storage:** `save_games.payload_json` (`TEXT NOT NULL` in SQLite)

## 1. Root `SerializedWorldState` Properties

| Property | Type | Owner / Writer | Purpose |
| :--- | :--- | :--- | :--- |
| `schemaVersion` | `number` | `FootballWorld` | Snapshot format version for backward-compatible hydration. |
| `seed` | `number` | `FootballWorld` | Initial PRNG seed (`1337` by default). |
| `prngState` | `number` | `DeterministicPRNG.getState()` | Current Mulberry32 internal state for deterministic resume. |
| `calendar` | `object` | `WorldCalendar.serializeState()` | `currentDate`, `currentSeason`, `seasonSchedule`. |
| `competitions` | `Competition[]` | `FootballWorld` | Competition definitions, rules, and tiebreakers. |
| `clubs` | `Club[]` | `FootballWorld` | Club metadata, budgets, reputations, facility ratings. |
| `players` | `Player[]` | `FootballWorld` | All ~5,067+ players with attributes, condition, fatigue, sharpness, XP, injuries, suspensions. |
| `fixtures` | `Fixture[]` | `FootballWorld` | All scheduled and completed fixtures (including `matchEventsJson`). |
| `humanControlledClubs` | `string[]` | `FootballWorld` | Array of human-controlled `clubId`s. |
| `humanLineups` | `Record<string, TeamLineup>` | `FootballWorld` | Saved human starting XI, subs, captain, formation, tactical instructions. |
| `managers` | `Record<string, SerializedManager>` | `AIManager` | AI & human manager profiles and tactical preferences. |
| `competitionTables` | `Record<string, LeagueTableState>` | `CompetitionManager` | Standings rows, points, GD, form arrays. |
| `transferMarket` | `SerializedTransferMarket` | `TransferMarket` | Active/completed offers, contracts, loans, finances, ledger, scouting, registrations. |
| `careerState` | `CareerState \| undefined` | `LegacyCareerHydrator` / `FootballWorld` | Phase 7: `humanManager`, `activeContract`, `contractHistory`, `boardState`, `vacancies`, `applications`, `offers`, `inbox`, `careerHistory`, `achievements`. |
| `clubOrgState` | `ClubOrgState \| undefined` | `ClubOrgHydrator` / `FootballWorld` | Phase 8: `infrastructureByClub`, `stadiumOpsByClub`, `staffByClub`, `trainingByClub`, `academyByClub`, `orgFinancesByClub`, `boardRequestsByClub`, `processedEvents`. |
| `metadata` | `CareerMetadata` | `CareerService` | `saveId`, `managerName`, `nationality`, `tacticalPhilosophy`, `clubId`, `createdAt`, `updatedAt`. |

## 2. Snapshot Growth & Operational Consequences
Per `docs/PERFORMANCE_REPORT.md`, an initial career snapshot is **~8.18 MB** (`8,577,149` bytes) and grows to **~60.4 MB** (`63,350,033` bytes) after 3 full simulated seasons (primarily due to accumulated `fixtures`, `matchEventsJson`, financial ledger transactions, and inbox/career history). This is why `CareerService.listCareers()` uses SQLite `json_extract(payload_json, ...)` instead of deserializing every save row.

---

# 21. Database Repository Reference (`packages/db`)

**Primary File:** `packages/db/src/repository.ts` (2,155 lines)  
**Security File:** `packages/db/src/security.ts` (139 lines)  
**Test DB Helper:** `packages/db/src/test-db.ts` (229 lines)

## 1. Custom Error Classes (`packages/db/src/repository.ts`)

| Class | Lines | Meaning |
| :--- | :---: | :--- |
| `StaleFencingTokenError` | L11-L16 | Thrown when `lock_token`, `fencing_version`, active status, or SQLite clock lease check fails during post-match processing. |
| `ConcurrencyConflictError` | L18-L23 | Thrown on CAS `version` mismatch (`save_games`, `match_sessions`), active session/simulation mutual exclusion, or pending post-match blocks. |
| `SaveNotFoundError` | L25-L30 | Thrown when a referenced `saveId` or `match_session` does not exist in SQLite. |

## 2. `SqliteWorldRepository` Method Reference

### 2.1 Initialization & Static Reference Loaders
- `constructor(prismaClient?: PrismaClient)` (`L145-L159`): Calls `assertDatabaseAccessAllowed(process.env.DATABASE_URL)`, canonicalizes `DATABASE_URL` via `resolveDatabaseFilePath()`, verifies test DB existence in test mode, and instantiates `PrismaClient`.
- `get client()` (`L161-L163`): Exposes underlying `PrismaClient`.
- `loadCompetitions(onlyActive?: boolean)` (`L168-L172`): `prisma.competition.findMany(...)`.
- `loadClubs(competitionIds?: string[])` (`L177-L181`): `prisma.club.findMany(...)`.
- `loadPlayers(clubIds?: string[])` (`L186-L194`): `prisma.player.findMany({ include: { attributes: true, positions: true } })`.
- `loadFixtures(season?: string, competitionIds?: string[])` (`L199-L209`): `prisma.fixture.findMany(...)` ordered by `scheduledDate ASC`.
- `loadWorldData(season?: string, competitionIds?: string[])` (`L214-L231`): Orchestrates loading competitions, clubs, players, and fixtures into `LoadedWorldData`.
- `updateFixture(fixture)` (`L236-L252`) & `saveNewFixtures(fixtures)` (`L257-L274`): Prisma updates/inserts on `Fixture`.
- `ensureRuntimePragmas()` (`L281-L299`): Idempotently sets `busy_timeout=5000`, `foreign_keys=ON`, and (if not `fbm_core.db`) `journal_mode=WAL`, `synchronous=NORMAL`.

### 2.2 Career Snapshot Persistence (`save_games`)
- `ensureSaveGameTable()` (`L304-L328`): Creates `save_games` if absent and ensures `version` column exists.
- `insertNewCareerWorld(params, tx?)` (`L334-L350`): `INSERT INTO save_games ... VALUES (..., 1, ...)` (rejects duplicate IDs).
- `saveWorldSnapshotInTx(tx, params)` (`L356-L394`): CAS `UPDATE save_games SET ..., version = coalesce(version, 1) + 1 WHERE id = ? AND coalesce(version, 1) = ?`. If `0` rows updated, distinguishes `SaveNotFoundError` vs. `ConcurrencyConflictError`.
- `saveWorldSnapshot(id, name, season, currentDate, payloadJson, expectedVersion)` (`L399-L416`): Non-transactional wrapper around `saveWorldSnapshotInTx`.
- `commitCareerEmploymentMutationTx(params)` (`L423-L476`): Single SQLite `$transaction` that checks for `IN_PROGRESS` `match_sessions`, `IN_PROGRESS` `match_simulations`, and uncompleted `post_match_processing` before calling `saveWorldSnapshotInTx`.
- `loadWorldSnapshotWithMeta(id)` (`L481-L489`) & `loadWorldSnapshot(id)` (`L494-L497`): Loads `payload_json` and `version`.
- `deleteSaveGame(id)` (`L1152-L1158`): Deletes a save row by ID.

### 2.3 Match Preparation (`match_preparations`)
- `ensureMatchPreparationTable()` (`L502-L523`): Creates table + `idx_match_prep_career_fixture`.
- `saveMatchPreparation(prep, expectedVersion?)` (`L528-L599`): CAS update if `expectedVersion` provided, otherwise `INSERT ... ON CONFLICT(id) DO UPDATE`.
- `loadMatchPreparation(careerId, fixtureId)` (`L604-L655`): Loads single preparation record.
- `restoreMatchPreparation(prep)` (`L660-L687`): Rollback helper restoring exact previous preparation state.
- `deleteMatchPreparation(careerId, fixtureId)` (`L692-L699`) & `deleteMatchPreparations(careerId)` (`L1141-L1147`).

### 2.4 Match Simulations (`match_simulations`)
- `ensureMatchSimulationTable()` (`L704-L737`): Creates table + `idx_match_sim_career_fixture`.
- `loadMatchSimulation(careerId, fixtureId)` (`L742-L790`): Loads `MatchSimulationRecord`.
- `acquireSimulationLock(params)` (`L796-L889`): Transactional lock acquisition. Rejects with `ConcurrencyConflictError` if an `IN_PROGRESS` or `ABANDONED` interactive `match_sessions` exists. Reclaims expired `IN_PROGRESS` simulation locks older than `lockTimeoutMs` (default `30000` ms).
- `releaseSimulationLock(careerId, fixtureId)` (`L894-L901`): Deletes `IN_PROGRESS` lock on failure/cancellation.
- `saveMatchSimulationAndWorldSnapshot(simulationRecord, worldSnapshotParams)` (`L907-L1031`): Single SQLite `$transaction` persisting `match_simulations` (`ON CONFLICT DO UPDATE`) and `save_games` (via `saveWorldSnapshotInTx` or `insertNewCareerWorld`).
- `saveMatchSimulation(record)` (`L1036-L1112`), `deleteMatchSimulation(careerId, fixtureId)` (`L1117-L1124`), `deleteMatchSimulations(careerId)` (`L1129-L1135`).

### 2.5 Post-Match Processing (`post_match_processing`)
- `ensurePostMatchProcessingTable()` (`L1163-L1192`): Creates table + `idx_post_match_career_fixture` + `idx_post_match_lease`.
- `loadPostMatchProcessing(careerId, fixtureId)` (`L1197-L1233`): Loads `PostMatchProcessingRecord`.
- `acquirePostMatchLock(params)` (`L1240-L1352`): Acquires or reclaims lease using SQLite authoritative clock (`julianday(lease_expires_at) <= julianday('now')`), incrementing `fencing_version` and `attempt_count` and issuing fresh UUID `lock_token`.
- `startPostMatchProcessing(params)` (`L1359-L1391`): Transitions `ACQUIRED -> PROCESSING` verifying `lock_token`, `fencing_version`, and active lease.
- `renewPostMatchLease(params)` (`L1401-L1439`): Extends `lease_expires_at` without changing `fencing_version`.
- `commitPostMatchProcessing(params)` (`L1448-L1546`): Single `$transaction` persisting `worldSnapshotParams` (if provided) and marking `post_match_processing` `COMPLETED` while clearing `lock_token` and `lease_expires_at`, enforcing `lock_token`, `fencing_version`, `status = 'PROCESSING'`, and `julianday(lease_expires_at) > julianday(strftime(..., 'now'))`.
- `failPostMatchProcessing(params)` (`L1554-L1591`) & `releasePostMatchLock(params)` (`L1599-L1633`): Marks `FAILED` or resets to `PENDING` with fencing validation.
- `deletePostMatchProcessing(careerId, fixtureId?)` (`L1638-L1652`) & `findPendingPostMatchFixture(careerId)` (`L1658-L1676`).

### 2.6 Interactive Match Sessions (`match_sessions` & `match_session_requests`)
- `ensureMatchSessionTable()` (`L1681-L1715`): Creates both tables and `idx_match_sessions_career_status`.
- `loadSessionRequest(...)` (`L1717-L1737`) & `saveSessionRequest(...)` (`L1739-L1757`): Idempotency store.
- `loadMatchSession(careerId, fixtureId)` (`L1780-L1795`) & `findActiveMatchSession(careerId)` (`L1800-L1811`).
- `createMatchSessionIfAbsent(params)` (`L1817-L1907`): Transactional creation verifying `save_games.version === baseWorldVersion` and ensuring no `match_simulations` row exists.
- `updateMatchSessionCAS(params)` (`L1912-L1949`): CAS `UPDATE` on `IN_PROGRESS` session.
- `finalizeInteractiveMatchTx(params)` (`L1959-L2122`): Single `$transaction` atomically updating `save_games` (CAS), `match_simulations` (`COMPLETED`/`ABANDONED`), and `match_sessions` (`COMPLETED`/`ABANDONED`).
- `deleteMatchSessions(careerId, fixtureId?)` (`L2127-L2150`) & `disconnect()` (`L2152-L2154`).

---

# 22. Data Pipeline & Provenance (`apps/pipeline/` & `data/`)

## 1. ETL Pipeline Architecture (`apps/pipeline/main.py`)

```mermaid
flowchart LR
    TM["Transfermarkt Datasets (CC0 1.0)"] --> DL1["TransfermarktDownloader"]
    OF["OpenFootball football.json (CC0 1.0)"] --> DL2["OpenFootballDownloader"]
    WD["Wikidata Cache (CC0 1.0)"] --> ENR["enrich_candidate_v1.mjs"]
    DL1 --> NORM["NormalizationEngine"]
    NORM --> SYN["RatingSynthesizer (1-100)"]
    DL2 --> FNORM["FixtureNormalizer"]
    SYN & FNORM --> EXP["SQLiteExporter"]
    EXP --> DB[("data/fbm_core.db")]
    DB --> VAL["DataQualityValidator"]
    DB --> ENR --> EDB[("data/fbm_enriched_v1.db")]
```

## 2. Pipeline Modules (`apps/pipeline/`)
- **`config.py`:** Defines `ACTIVE_COMPETITIONS` (`GB1`, `ES1`, `IT1`, `L1`, `FR1`, `CL`, `EL`), `DB_TIERS` (`small`, `medium`, `large`), `TM_BASE_URL`, and `SQLITE_DB_PATH` (`data/fbm_core.db`).
- **`registry.py` (`ProvenanceRegistry`):** Computes SHA-256 hashes and exports `data/LICENSE_PROVENANCE.json` for `transfermarkt-datasets`, `openfootball`, and `wikidata`.
- **`downloaders/transfermarkt.py` (`TransfermarktDownloader`):** Downloads and decompresses `.csv.gz` tables (`competitions`, `clubs`, `players`, `appearances`, `transfers`, `player_valuations`).
- **`downloaders/openfootball.py` (`OpenFootballDownloader`):** Downloads `2024-25/*.1.json` fixtures for `GB1`, `ES1`, `L1`, `IT1`, `FR1`.
- **`normalizers/ingest_core.py` (`NormalizationEngine`):** Maps 13 Transfermarkt positions (`POSITION_MAP`), filters `last_season >= 2023`, derives club budgets (`balance = 15%`, `transferBudget = 8%`, `weeklyWageBudget = 0.35%`), and computes `wageWeeklyEur = max(500, int(base_ovr**2.7 * 0.45 + market_val * 0.00006))`.
- **`normalizers/fixture_normalizer.py` (`FixtureNormalizer`):** Maps OpenFootball club names via `NAME_ALIASES` into `fix_{comp}_{round}_{idx}` (`2024/2025`, `isVerified = True`).
- **`synthesizers/rating_engine.py` (`RatingSynthesizer`):** Synthesizes `overallRating` (`[40, 100]`), `potentialRating` (`[base_ovr, 100]`), and all 50 `PlayerAttributes` (`[1, 100]`).
- **`exporters/sqlite_exporter.py` (`SQLiteExporter`):** Creates the 7 static tables + 7 indexes and bulk-inserts normalized DataFrames.
- **`validators/data_validator.py` (`DataQualityValidator`):** Verifies `PRAGMA foreign_key_check`, `[1, 100]` attribute/OVR/POT bounds, `POT >= OVR`, squad sizes (`15–45`), top-10 club avg OVR (`>= 82`), and fixture count (`>= 1000`).
- **`normalizers/mod_manager.py` (`DataPackManager`):** Imports/exports community roster JSON packs (`data/sample_datapack.json`) tagged `community_datapack`.
- **`enrich_candidate_v1.mjs`:** Non-destructively copies `data/fbm_core.db` → `data/fbm_enriched_v1.db` (SHA-256 `DE99FEC772C0B0E4C8670E84EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73E`), filling `849` zero-value players via `PlayerValuationEngine` (100% coverage), `2` Wikidata DOBs (99.98%, preserving `849390` Max Wendt as `UNKNOWN`), `110/119` stadium cities (92.44%), and `113/119` stadium coordinates (94.96%).

## 3. Data Completeness Baseline (`data/fbm_core.db`)
- **Counts:** `7` competitions, `119` clubs, `119` stadiums, `5,067` players, `5,067` position records, `5,067` attribute records, `1,354` source fixtures, `219` `save_games`.
- **Known Baseline Gaps:** `119` stadiums have `NULL` `latitude`/`longitude`; `3` players have `birthDate = "UNKNOWN"`; `849` players have `marketValueEur = 0`; `weightKg` defaults to `75`.

---

# 23. Complete Function, Method & Constructor Reference

**Total Discovered Functions / Methods / Constructors:** 963  
**Extraction Method:** TypeScript Compiler API AST + Python `ast` module

> [!NOTE]
> Every project-owned exported function, internal function, class constructor, public method, private method, and React component/handler is cataloged below with exact source file, line range, visibility, async status, parameters, and return type. For detailed narrative walkthroughs of core engine, service, and repository methods, see the subsystem documents ([06_BACKEND_IMPLEMENTATION.md](06_BACKEND_IMPLEMENTATION.md), [08_SIMULATION_ENGINE.md](08_SIMULATION_ENGINE.md)–[17_INFRASTRUCTURE_AND_STADIUM.md](17_INFRASTRUCTURE_AND_STADIUM.md), and [21_DATABASE_REPOSITORY_REFERENCE.md](21_DATABASE_REPOSITORY_REFERENCE.md)).

## 1. Summary by Module

| Module Group | Symbol Count |
| :--- | ---: |
| `db-src` | 65 |
| `engine-src` | 435 |
| `engine-tests` | 40 |
| `pipeline` | 33 |
| `web-api` | 74 |
| `web-components` | 39 |
| `web-config` | 6 |
| `web-pages` | 83 |
| `web-server` | 107 |
| `web-tests` | 81 |

## 2. Complete Symbol Catalog

### Module: `db-src` (65 symbols)

#### `packages/db/src/repository.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `StaleFencingTokenError.constructor` | constructor | L12-L15 | public | no | `constructor(message: string)` |
| `ConcurrencyConflictError.constructor` | constructor | L19-L22 | public | no | `constructor(message: string)` |
| `SaveNotFoundError.constructor` | constructor | L26-L29 | public | no | `constructor(message: string)` |
| `formatDbTimestamp` | function | L131-L139 | internal | no | `formatDbTimestamp(val: any): string \| null` |
| `SqliteWorldRepository.constructor` | constructor | L145-L159 | public | no | `constructor(prismaClient?: PrismaClient)` |
| `SqliteWorldRepository.loadCompetitions` | method | L168-L172 | public | yes | `async loadCompetitions(onlyActive: boolean = false)` |
| `SqliteWorldRepository.loadClubs` | method | L177-L181 | public | yes | `async loadClubs(competitionIds?: string[])` |
| `SqliteWorldRepository.loadPlayers` | method | L186-L194 | public | yes | `async loadPlayers(clubIds?: string[])` |
| `SqliteWorldRepository.loadFixtures` | method | L199-L209 | public | yes | `async loadFixtures(season: string = '2024/2025', competitionIds?: string[])` |
| `SqliteWorldRepository.loadWorldData` | method | L214-L231 | public | yes | `async loadWorldData(season: string = '2024/2025', competitionIds?: string[]): Promise<LoadedWorldData>` |
| `SqliteWorldRepository.updateFixture` | method | L236-L252 | public | yes | `async updateFixture(fixture: {     id: string;     homeScore?: number \| null;     awayScore?: number \| null;     status: string;     match` |
| `SqliteWorldRepository.saveNewFixtures` | method | L257-L274 | public | yes | `async saveNewFixtures(fixtures: Array<{       id: string;       competitionId: string;       season: string;       round: number;       home` |
| `SqliteWorldRepository.ensureRuntimePragmas` | method | L281-L299 | public | yes | `async ensureRuntimePragmas(): Promise<void>` |
| `SqliteWorldRepository.ensureSaveGameTable` | method | L304-L328 | public | yes | `async ensureSaveGameTable(): Promise<void>` |
| `SqliteWorldRepository.insertNewCareerWorld` | method | L334-L350 | public | yes | `async insertNewCareerWorld(params: InsertNewCareerWorldParams, tx?: Prisma.TransactionClient): Promise<{ version: number }>` |
| `SqliteWorldRepository.saveWorldSnapshotInTx` | method | L356-L394 | public | yes | `async saveWorldSnapshotInTx(tx: Prisma.TransactionClient, params: SaveWorldSnapshotInTxParams): Promise<{ version: number }>` |
| `SqliteWorldRepository.saveWorldSnapshot` | method | L399-L416 | public | yes | `async saveWorldSnapshot(id: string, name: string, season: string, currentDate: string, payloadJson: string, expectedVersion: number): Promis` |
| `SqliteWorldRepository.commitCareerEmploymentMutationTx` | method | L423-L476 | public | yes | `async commitCareerEmploymentMutationTx(params: {     saveId: string;     name: string;     season: string;     currentDate: string;     payl` |
| `SqliteWorldRepository.loadWorldSnapshotWithMeta` | method | L481-L489 | public | yes | `async loadWorldSnapshotWithMeta(id: string): Promise<{ payload_json: string; version: number } \| null>` |
| `SqliteWorldRepository.loadWorldSnapshot` | method | L494-L497 | public | yes | `async loadWorldSnapshot(id: string): Promise<string \| null>` |
| `SqliteWorldRepository.ensureMatchPreparationTable` | method | L502-L523 | public | yes | `async ensureMatchPreparationTable(): Promise<void>` |
| `SqliteWorldRepository.saveMatchPreparation` | method | L528-L599 | public | yes | `async saveMatchPreparation(prep: {       id: string;       careerId: string;       fixtureId: string;       clubId: string;       opponentCl` |
| `SqliteWorldRepository.loadMatchPreparation` | method | L604-L655 | public | yes | `async loadMatchPreparation(careerId: string, fixtureId: string): Promise<{     id: string;     career_id: string;     fixture_id: string;   ` |
| `SqliteWorldRepository.restoreMatchPreparation` | method | L660-L687 | public | yes | `async restoreMatchPreparation(prep: {     id: string;     careerId: string;     fixtureId: string;     clubId: string;     opponentClubId: s` |
| `SqliteWorldRepository.deleteMatchPreparation` | method | L692-L699 | public | yes | `async deleteMatchPreparation(careerId: string, fixtureId: string): Promise<void>` |
| `SqliteWorldRepository.ensureMatchSimulationTable` | method | L704-L737 | public | yes | `async ensureMatchSimulationTable(): Promise<void>` |
| `SqliteWorldRepository.loadMatchSimulation` | method | L742-L790 | public | yes | `async loadMatchSimulation(careerId: string, fixtureId: string): Promise<MatchSimulationRecord \| null>` |
| `SqliteWorldRepository.acquireSimulationLock` | method | L796-L889 | public | yes | `async acquireSimulationLock(params: {     id: string;     careerId: string;     fixtureId: string;     homeClubId: string;     awayClubId: s` |
| `SqliteWorldRepository.releaseSimulationLock` | method | L894-L901 | public | yes | `async releaseSimulationLock(careerId: string, fixtureId: string): Promise<void>` |
| `SqliteWorldRepository.saveMatchSimulationAndWorldSnapshot` | method | L907-L1031 | public | yes | `async saveMatchSimulationAndWorldSnapshot(simulationRecord: {       id: string;       careerId: string;       fixtureId: string;       homeC` |
| `SqliteWorldRepository.saveMatchSimulation` | method | L1036-L1112 | public | yes | `async saveMatchSimulation(record: {     id: string;     careerId: string;     fixtureId: string;     homeClubId: string;     awayClubId: str` |
| `SqliteWorldRepository.deleteMatchSimulation` | method | L1117-L1124 | public | yes | `async deleteMatchSimulation(careerId: string, fixtureId: string): Promise<void>` |
| `SqliteWorldRepository.deleteMatchSimulations` | method | L1129-L1135 | public | yes | `async deleteMatchSimulations(careerId: string): Promise<void>` |
| `SqliteWorldRepository.deleteMatchPreparations` | method | L1141-L1147 | public | yes | `async deleteMatchPreparations(careerId: string): Promise<void>` |
| `SqliteWorldRepository.deleteSaveGame` | method | L1152-L1158 | public | yes | `async deleteSaveGame(id: string): Promise<void>` |
| `SqliteWorldRepository.ensurePostMatchProcessingTable` | method | L1163-L1192 | public | yes | `async ensurePostMatchProcessingTable(): Promise<void>` |
| `SqliteWorldRepository.loadPostMatchProcessing` | method | L1197-L1233 | public | yes | `async loadPostMatchProcessing(careerId: string, fixtureId: string): Promise<PostMatchProcessingRecord \| null>` |
| `SqliteWorldRepository.acquirePostMatchLock` | method | L1240-L1352 | public | yes | `async acquirePostMatchLock(params: {     careerId: string;     fixtureId: string;     lockTimeoutMs?: number;   }): Promise<PostMatchLockAcq` |
| `SqliteWorldRepository.startPostMatchProcessing` | method | L1359-L1391 | public | yes | `async startPostMatchProcessing(params: {     careerId: string;     fixtureId: string;     lockToken: string;     fencingVersion: number;   }` |
| `SqliteWorldRepository.renewPostMatchLease` | method | L1401-L1439 | public | yes | `async renewPostMatchLease(params: {     careerId: string;     fixtureId: string;     lockToken: string;     fencingVersion: number;     exte` |
| `SqliteWorldRepository.commitPostMatchProcessing` | method | L1448-L1546 | public | yes | `async commitPostMatchProcessing(params: {     careerId: string;     fixtureId: string;     lockToken: string;     fencingVersion: number;   ` |
| `SqliteWorldRepository.failPostMatchProcessing` | method | L1554-L1591 | public | yes | `async failPostMatchProcessing(params: {     careerId: string;     fixtureId: string;     lockToken: string;     fencingVersion: number;     ` |
| `SqliteWorldRepository.releasePostMatchLock` | method | L1599-L1633 | public | yes | `async releasePostMatchLock(params: {     careerId: string;     fixtureId: string;     lockToken: string;     fencingVersion: number;   }): P` |
| `SqliteWorldRepository.deletePostMatchProcessing` | method | L1638-L1652 | public | yes | `async deletePostMatchProcessing(careerId: string, fixtureId?: string): Promise<void>` |
| `SqliteWorldRepository.findPendingPostMatchFixture` | method | L1658-L1676 | public | yes | `async findPendingPostMatchFixture(careerId: string): Promise<string \| null>` |
| `SqliteWorldRepository.ensureMatchSessionTable` | method | L1681-L1715 | public | yes | `async ensureMatchSessionTable(): Promise<void>` |
| `SqliteWorldRepository.loadSessionRequest` | method | L1717-L1737 | public | yes | `async loadSessionRequest(careerId: string, fixtureId: string, requestId: string): Promise<{ payloadHash: string; responseJson: string } \| n` |
| `SqliteWorldRepository.saveSessionRequest` | method | L1739-L1757 | public | yes | `async saveSessionRequest(careerId: string, fixtureId: string, requestId: string, payloadHash: string, responseJson: string): Promise<void>` |
| `SqliteWorldRepository.mapMatchSessionRow` | method | L1759-L1775 | private | no | `mapMatchSessionRow(row: any): MatchSessionRecord` |
| `SqliteWorldRepository.loadMatchSession` | method | L1780-L1795 | public | yes | `async loadMatchSession(careerId: string, fixtureId: string): Promise<MatchSessionRecord \| null>` |
| `SqliteWorldRepository.findActiveMatchSession` | method | L1800-L1811 | public | yes | `async findActiveMatchSession(careerId: string): Promise<string \| null>` |
| `SqliteWorldRepository.createMatchSessionIfAbsent` | method | L1817-L1907 | public | yes | `async createMatchSessionIfAbsent(params: {     careerId: string;     fixtureId: string;     phase: string;     minute: number;     payloadJs` |
| `SqliteWorldRepository.updateMatchSessionCAS` | method | L1912-L1949 | public | yes | `async updateMatchSessionCAS(params: {     careerId: string;     fixtureId: string;     expectedVersion: number;     phase: string;     minut` |
| `SqliteWorldRepository.finalizeInteractiveMatchTx` | method | L1959-L2122 | public | yes | `async finalizeInteractiveMatchTx(params: {     careerId: string;     fixtureId: string;     expectedSessionVersion: number;     sessionPhase` |
| `SqliteWorldRepository.deleteMatchSessions` | method | L2127-L2150 | public | yes | `async deleteMatchSessions(careerId: string, fixtureId?: string): Promise<void>` |
| `SqliteWorldRepository.disconnect` | method | L2152-L2154 | public | yes | `async disconnect(): Promise<void>` |

#### `packages/db/src/security.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `findRepoRoot` | function | L7-L24 | exported | no | `findRepoRoot(): string` |
| `resolveDatabaseFilePath` | function | L29-L63 | exported | no | `resolveDatabaseFilePath(dbUrlOrPath?: string \| null): string \| null` |
| `isCoreDatabase` | function | L68-L93 | exported | no | `isCoreDatabase(dbUrlOrPath?: string \| null): boolean` |
| `isTestEnvironment` | function | L98-L116 | exported | no | `isTestEnvironment(): boolean` |
| `assertDatabaseAccessAllowed` | function | L124-L139 | exported | no | `assertDatabaseAccessAllowed(dbUrlOrPath?: string \| null, context: string = 'unknown'): void` |

#### `packages/db/src/test-db.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `getDatabaseSyncConstructor` | function | L19-L27 | internal | no | `getDatabaseSyncConstructor(): any` |
| `prepareTestDatabase` | function | L37-L174 | exported | no | `prepareTestDatabase(options: { workerId?: string; forceRebuild?: boolean } = {}): string` |
| `resetTestDatabaseState` | function | L179-L203 | exported | no | `resetTestDatabaseState(testDbUrlOrPath?: string): void` |
| `cleanupTestDatabase` | function | L209-L228 | exported | no | `cleanupTestDatabase(workerId?: string): void` |

### Module: `engine-src` (435 symbols)

#### `packages/engine/src/calendar/fixture-scheduler.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `isAuthorizedSchedulingAuthority` | function | L17-L24 | exported | no | `isAuthorizedSchedulingAuthority(authority: string): boolean` |
| `FixtureScheduler.isHistorical` | method | L31-L33 | public | no | `isHistorical(fixture: Fixture): boolean` |
| `FixtureScheduler.validateReason` | method | L38-L45 | public | no | `validateReason(reason: string): string` |
| `FixtureScheduler.validateAuthority` | method | L50-L62 | public | no | `validateAuthority(authority: string): string` |
| `FixtureScheduler.computeHistoryEntryHash` | method | L67-L80 | public | no | `computeHistoryEntryHash(sequenceNumber: number, previousHash: string, timestamp: string, previousStatus: string, newStatus: string, date: st` |
| `FixtureScheduler.verifyHistoryIntegrity` | method | L86-L160 | public | no | `verifyHistoryIntegrity(fixture: Fixture): { valid: boolean; errors: string[] }` |
| `FixtureScheduler.postponeFixture` | method | L166-L221 | public | no | `postponeFixture(fixture: Fixture, reason: string, authority: string = 'Competition Governance Board', timestamp?: string): Fixture` |
| `FixtureScheduler.rescheduleFixture` | method | L227-L303 | public | no | `rescheduleFixture(fixture: Fixture, calendar: SeasonCalendar, allFixtures: Fixture[], fromDate: Date, preferredSlotType?: SlotType, authorit` |
| `FixtureScheduler.rescheduleFixtureToDate` | method | L309-L359 | public | no | `rescheduleFixtureToDate(fixture: Fixture, targetDate: Date \| string, reason?: string, authority: string = 'Competition Scheduling Committee` |
| `FixtureScheduler.toDateKey` | method | L364-L370 | public | no | `toDateKey(date: Date \| string): string` |
| `FixtureScheduler.getFixturesForDay` | method | L375-L381 | public | no | `getFixturesForDay(fixtures: Fixture[], targetDate: Date): Fixture[]` |
| `FixtureScheduler.getFixturesInRange` | method | L386-L399 | public | no | `getFixturesInRange(fixtures: Fixture[], startDate: Date, endDate: Date): Fixture[]` |

#### `packages/engine/src/calendar/recovery-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `RecoveryEngine.getConditionCeiling` | method | L15-L19 | public | no | `getConditionCeiling(cumulativeFatigue: number): number` |
| `RecoveryEngine.simulateDayRecovery` | method | L25-L93 | public | no | `simulateDayRecovery(players: SimPlayer[], days: number = 1): PlayerRecoveryResult[]` |
| `RecoveryEngine.calculateMatchConditionDecay` | method | L98-L124 | public | no | `calculateMatchConditionDecay(player: SimPlayer, minutesPlayed: number, tacticalOptions?: MatchConditionDecayOptions): number` |
| `RecoveryEngine.calculateMatchFatigueAccumulation` | method | L130-L191 | public | no | `calculateMatchFatigueAccumulation(player: SimPlayer, minutesPlayed: number, fixtureDate?: Date \| string, clubFixtures?: Fixture[]): number` |
| `RecoveryEngine.calculateMatchSharpnessGain` | method | L197-L204 | public | no | `calculateMatchSharpnessGain(_player: SimPlayer, minutesPlayed: number): number` |
| `RecoveryEngine.getRestHours` | method | L209-L212 | public | no | `getRestHours(earlier: Date, later: Date): number` |
| `RecoveryEngine.checkCongestion` | method | L217-L275 | public | no | `checkCongestion(clubId: string, targetDate: Date, fixtures: Fixture[]): CongestionCheckResult` |

#### `packages/engine/src/calendar/season-calendar.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `SeasonCalendar.constructor` | constructor | L13-L16 | public | no | `constructor()` |
| `SeasonCalendar.registerSeasonSchedule` | method | L21-L23 | public | no | `registerSeasonSchedule(schedule: SeasonSchedule): void` |
| `SeasonCalendar.getSeasonSchedule` | method | L28-L39 | public | no | `getSeasonSchedule(season: string): SeasonSchedule` |
| `SeasonCalendar.isTransferWindowOpen` | method | L44-L52 | public | no | `isTransferWindowOpen(date: Date, season?: string): boolean` |
| `SeasonCalendar.getActiveTransferWindow` | method | L57-L67 | public | no | `getActiveTransferWindow(date: Date, season?: string): TransferWindow \| null` |
| `SeasonCalendar.isDeadlineDay` | method | L72-L78 | public | no | `isDeadlineDay(date: Date, season?: string): boolean` |
| `SeasonCalendar.isInternationalBreak` | method | L83-L91 | public | no | `isInternationalBreak(date: Date, season?: string): boolean` |
| `SeasonCalendar.getActiveInternationalBreak` | method | L96-L106 | public | no | `getActiveInternationalBreak(date: Date, season?: string): InternationalBreak \| null` |
| `SeasonCalendar.getSeasonForDate` | method | L111-L120 | public | no | `getSeasonForDate(date: Date): string` |
| `SeasonCalendar.getMatchSlotsForSeason` | method | L125-L170 | public | no | `getMatchSlotsForSeason(season: string): MatchSlot[]` |
| `SeasonCalendar.findNextAvailableSlot` | method | L179-L230 | public | no | `findNextAvailableSlot(clubAId: string, clubBId: string, fromDate: Date, fixtures: Fixture[], preferredSlotType?: SlotType): Date \| null` |
| `SeasonCalendar.getScheduleForDate` | method | L232-L235 | private | no | `getScheduleForDate(date: Date): SeasonSchedule` |
| `SeasonCalendar.buildDefaultSchedule` | method | L240-L298 | private | no | `buildDefaultSchedule(season: string, startYear: number): SeasonSchedule` |

#### `packages/engine/src/calendar/world-calendar.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `WorldCalendar.constructor` | constructor | L13-L25 | public | no | `constructor(initialDate?: Date, initialSeason?: string, seasonCalendar?: SeasonCalendar)` |
| `WorldCalendar.advanceDay` | method | L42-L96 | public | no | `advanceDay(allFixtures: Fixture[] = [], allPlayers: SimPlayer[] = []): DayAdvanceResult` |
| `WorldCalendar.advanceToNextMatchday` | method | L101-L135 | public | no | `advanceToNextMatchday(allFixtures: Fixture[], allPlayers: SimPlayer[] = [], maxDaysLimit: number = 60): { daysAdvanced: number; result: DayA` |
| `WorldCalendar.getFixturesForToday` | method | L140-L142 | public | no | `getFixturesForToday(allFixtures: Fixture[]): Fixture[]` |
| `WorldCalendar.serializeState` | method | L147-L152 | public | no | `serializeState(): WorldCalendarState` |
| `WorldCalendar.loadState` | method | L157-L160 | public | no | `loadState(state: WorldCalendarState): void` |

#### `packages/engine/src/career/board-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `BoardEngine.getJobSecurityForConfidence` | method | L30-L35 | public | no | `getJobSecurityForConfidence(confidence: number): JobSecurityStatus` |
| `BoardEngine.generateObjectives` | method | L40-L139 | public | no | `generateObjectives(params: {     stintId: string;     club: SimClub;     season: string;     leagueStandings: StandingEntry[];     competiti` |
| `BoardEngine.createInitialBoardState` | method | L141-L160 | public | no | `createInitialBoardState(params: {     stintId: string;     club: SimClub;     season: string;     leagueStandings: StandingEntry[];     comp` |
| `BoardEngine.evaluate` | method | L166-L304 | public | no | `evaluate(params: {     boardState: BoardState;     evaluationId: string;     date: string;     type: 'MONTHLY' \| 'SEASONAL';     standings:` |
| `BoardEngine.createRenewalOfferIfEligible` | method | L306-L336 | public | no | `createRenewalOfferIfEligible(params: {     boardState: BoardState;     contractId: string;     currentDate: string;     contractEndDate: str` |

#### `packages/engine/src/career/career-history-tracker.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `CareerHistoryTracker.openStint` | method | L8-L38 | public | no | `openStint(params: {     stintId: string;     managerId: string;     clubId: string;     clubName: string;     competitionId: string;     sta` |
| `CareerHistoryTracker.closeActiveStint` | method | L40-L51 | public | no | `closeActiveStint(history: CareerHistoryEntry[], stintId: string, endDate: string, exitReason: ExitReason): CareerHistoryEntry \| null` |
| `CareerHistoryTracker.recordMatchForActiveStint` | method | L57-L88 | public | no | `recordMatchForActiveStint(params: {     history: CareerHistoryEntry[];     activeStintId: string \| null;     fixtureId: string;     managed` |
| `CareerHistoryTracker.recordSeasonOutcome` | method | L93-L188 | public | no | `recordSeasonOutcome(params: {     history: CareerHistoryEntry[];     achievements: CareerAchievement[];     activeStintId: string \| null;  ` |
| `CareerHistoryTracker.applyBoundedReputationChange` | method | L190-L193 | public | no | `applyBoundedReputationChange(currentRep: number, delta: number): number` |

#### `packages/engine/src/career/inbox-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `InboxEngine.addMessage` | method | L8-L46 | public | no | `addMessage(inbox: CareerInboxMessage[], processedEventKeys: string[], params: {       eventKey: string;       category: InboxMessageCategory` |
| `InboxEngine.markRead` | method | L48-L53 | public | no | `markRead(inbox: CareerInboxMessage[], messageId: string): boolean` |
| `InboxEngine.markAllRead` | method | L55-L64 | public | no | `markAllRead(inbox: CareerInboxMessage[]): number` |

#### `packages/engine/src/career/job-market-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `JobMarketEngine.initializeAIEmployments` | method | L17-L44 | public | no | `initializeAIEmployments(params: {     clubs: SimClub[];     managers: Map<string, AIManager>;     humanClubId: string \| null;     startDate` |
| `JobMarketEngine.createReplacementAIManager` | method | L50-L77 | public | no | `createReplacementAIManager(params: {     club: SimClub;     date: string;     seedSuffix: string;     isCaretaker?: boolean;   }): { aiManag` |
| `JobMarketEngine.openVacancy` | method | L79-L109 | public | no | `openVacancy(params: {     vacancies: ManagerJobVacancy[];     club: SimClub;     competitionName: string;     reason: ManagerJobVacancy['rea` |
| `JobMarketEngine.processMonthlyAIJobMarket` | method | L115-L214 | public | no | `processMonthlyAIJobMarket(params: {     monthKey: string;     currentDate: string;     clubs: SimClub[];     competitions: SimCompetition[];` |
| `JobMarketEngine.computeSuitability` | method | L216-L220 | public | no | `computeSuitability(manager: HumanManagerIdentity, vacancy: ManagerJobVacancy): number` |
| `JobMarketEngine.submitApplication` | method | L222-L293 | public | no | `submitApplication(params: {     manager: HumanManagerIdentity;     vacancy: ManagerJobVacancy;     applications: JobApplication[];     offer` |
| `JobMarketEngine.negotiateOffer` | method | L295-L347 | public | no | `negotiateOffer(params: {     offer: ManagerJobOffer;     vacancy: ManagerJobVacancy;     application: JobApplication;     requestedWeeklyWag` |

#### `packages/engine/src/career/legacy-hydrator.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `hydrateLegacyCareerState` | function | L16-L149 | exported | no | `hydrateLegacyCareerState(params: {   saveId?: string;   managerName: string;   managerNationality: string;   tacticalPhilosophy: TacticalPhi` |

#### `packages/engine/src/career/manager-contract-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ManagerContractEngine.addYearsToIsoDate` | method | L9-L13 | public | no | `addYearsToIsoDate(isoDate: string, years: number): string` |
| `ManagerContractEngine.weeksRemaining` | method | L15-L20 | public | no | `weeksRemaining(currentDate: string, endDate: string): number` |
| `ManagerContractEngine.estimateWeeklySalary` | method | L25-L29 | public | no | `estimateWeeklySalary(clubReputation: number, managerReputation: number): number` |
| `ManagerContractEngine.createContract` | method | L31-L59 | public | no | `createContract(params: {     id: string;     managerId: string;     clubId: string;     startDate: string;     durationYears: number;     we` |
| `ManagerContractEngine.paySigningBonus` | method | L64-L91 | public | no | `paySigningBonus(contract: ManagerContract, date: string, financialEngine: FinancialEngine, processedEventKeys: string[]): number` |
| `ManagerContractEngine.processWeeklyPayroll` | method | L97-L133 | public | no | `processWeeklyPayroll(contract: ManagerContract \| null, currentDate: string, financialEngine: FinancialEngine, processedPayrollWeeks: string` |
| `ManagerContractEngine.calculateDismissalSeverance` | method | L138-L143 | public | no | `calculateDismissalSeverance(contract: ManagerContract, currentDate: string): number` |
| `ManagerContractEngine.terminateContract` | method | L150-L212 | public | no | `terminateContract(contract: ManagerContract, date: string, reason: ExitReason, financialEngine: FinancialEngine, processedEventKeys: string[` |

#### `packages/engine/src/club/club-org-hydrator.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ClubOrgHydrator.createEmptyState` | method | L16-L40 | public | no | `createEmptyState(seed: number): SerializedClubOrgState` |
| `ClubOrgHydrator.ensureClubInitialized` | method | L46-L150 | public | no | `ensureClubInitialized(params: {     orgState: SerializedClubOrgState;     club: SimClub;     competition?: SimCompetition;     seed: number;` |

#### `packages/engine/src/club/infrastructure-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `InfrastructureEngine.getEffectiveStadiumCapacity` | method | L19-L26 | public | no | `getEffectiveStadiumCapacity(stadiumOps: StadiumOperationsState): number` |
| `InfrastructureEngine.getFacilityLevel` | method | L28-L45 | public | no | `getFacilityLevel(infra: ClubInfrastructureState, type: FacilityType): number` |
| `InfrastructureEngine.setFacilityLevel` | method | L47-L71 | public | no | `setFacilityLevel(infra: ClubInfrastructureState, type: FacilityType, level: number): void` |
| `InfrastructureEngine.estimateFacilityUpgradeCost` | method | L73-L77 | public | no | `estimateFacilityUpgradeCost(currentLevel: number, levels: number = 5): number` |
| `InfrastructureEngine.estimateStadiumExpansionCost` | method | L79-L81 | public | no | `estimateStadiumExpansionCost(seats: number): number` |
| `InfrastructureEngine.submitBoardRequest` | method | L83-L365 | public | no | `submitBoardRequest(params: {     club: SimClub;     type: BoardRequestType;     facilityType?: FacilityType;     requestedAmountEur?: number` |
| `InfrastructureEngine.processProjectCompletions` | method | L370-L434 | public | no | `processProjectCompletions(params: {     clubId: string;     currentDate: string;     infra: ClubInfrastructureState;     stadiumOps: Stadium` |
| `InfrastructureEngine.processMonthlyAIClubOperations` | method | L440-L517 | public | no | `processMonthlyAIClubOperations(params: {     club: SimClub;     currentDate: string;     infra: ClubInfrastructureState;     stadiumOps: Sta` |
| `reject` | arrow-function | L123-L138 | internal | no | `reject(reason: string): BoardRequest` |

#### `packages/engine/src/club/organization-finance-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `OrganizationFinanceEngine.calculateMatchdayAttendance` | method | L21-L120 | public | no | `calculateMatchdayAttendance(params: {     fixtureId: string;     homeClub: SimClub;     awayClub?: SimClub;     competition?: SimCompetition` |
| `OrganizationFinanceEngine.processSeasonTicketSales` | method | L125-L155 | public | no | `processSeasonTicketSales(clubId: string, season: string, date: string, stadiumOps: StadiumOperationsState, financialEngine: FinancialEngine,` |
| `OrganizationFinanceEngine.processMatchdayGateReceipts` | method | L160-L199 | public | no | `processMatchdayGateReceipts(fixture: Fixture, homeClub: SimClub, awayClub: SimClub \| undefined, competition: SimCompetition \| undefined, s` |
| `OrganizationFinanceEngine.processMonthlyRevenues` | method | L204-L247 | public | no | `processMonthlyRevenues(clubId: string, monthKey: string, date: string, profile: ClubFinancialProfile, financialEngine: FinancialEngine, idem` |
| `OrganizationFinanceEngine.processMonthlyMaintenance` | method | L252-L296 | public | no | `processMonthlyMaintenance(clubId: string, monthKey: string, date: string, infra: ClubInfrastructureState, stadiumOps: StadiumOperationsState` |
| `OrganizationFinanceEngine.processWeeklyStaffAndDebt` | method | L302-L352 | public | no | `processWeeklyStaffAndDebt(clubId: string, weekBucketKey: string, date: string, staffList: ClubStaffMember[], profile: ClubFinancialProfile, ` |
| `OrganizationFinanceEngine.generateCashFlowForecast` | method | L357-L467 | public | no | `generateCashFlowForecast(params: {     club: SimClub;     horizonDays: number;     financialEngine: FinancialEngine;     profile: ClubFinanc` |
| `OrganizationFinanceEngine.assessFinancialPolicy` | method | L473-L537 | public | no | `assessFinancialPolicy(params: {     club: SimClub;     competitionId: string;     season: string;     financialEngine: FinancialEngine;     ` |

#### `packages/engine/src/club/staff-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `StaffEngine.getRoleCapacity` | method | L35-L48 | public | no | `getRoleCapacity(role: ClubStaffRole, infra?: ClubInfrastructureState): number` |
| `StaffEngine.generateStaffMember` | method | L50-L114 | public | no | `generateStaffMember(params: {     id: string;     clubId: string \| null;     role: ClubStaffRole;     reputation: number;     seed: number;` |
| `StaffEngine.generateFreeAgentPool` | method | L116-L136 | public | no | `generateFreeAgentPool(seed: number, countPerRole: number = 3): ClubStaffMember[]` |
| `StaffEngine.hireStaff` | method | L138-L209 | public | no | `hireStaff(params: {     clubId: string;     candidateId: string;     offeredWeeklyWageEur: number;     contractYears: number;     currentDat` |
| `StaffEngine.renewStaffContract` | method | L211-L235 | public | no | `renewStaffContract(params: {     clubId: string;     staffId: string;     newWeeklyWageEur: number;     additionalYears: number;     current` |
| `StaffEngine.releaseStaff` | method | L237-L280 | public | no | `releaseStaff(params: {     clubId: string;     staffId: string;     currentDate: string;     clubStaff: ClubStaffMember[];     freeAgents: C` |
| `StaffEngine.computeStaffEffects` | method | L285-L322 | public | no | `computeStaffEffects(staffList: ClubStaffMember[], infra?: ClubInfrastructureState): StaffEffectSummary` |
| `bestAvg` | arrow-function | L290-L295 | internal | no | `bestAvg(roles: ClubStaffRole[], attr: keyof ClubStaffAttributes): number` |
| `scale20` | arrow-function | L305-L305 | internal | no | `scale20(val: number)` |
| `scale15` | arrow-function | L306-L306 | internal | no | `scale15(val: number)` |

#### `packages/engine/src/club/training-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `TrainingEngine.createDefaultTrainingState` | method | L33-L50 | public | no | `createDefaultTrainingState(clubId: string): ClubTrainingState` |
| `TrainingEngine.getEffectiveSessionForDate` | method | L52-L90 | public | no | `getEffectiveSessionForDate(state: ClubTrainingState, dateStr: string, clubFixtures: Fixture[]): { session: TrainingSessionType; intensity: T` |
| `TrainingEngine.processClubDailyTraining` | method | L96-L244 | public | no | `processClubDailyTraining(params: {     state: ClubTrainingState;     players: SimPlayer[];     clubFixtures: Fixture[];     dateStr: string;` |

#### `packages/engine/src/club/youth-academy-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `YouthAcademyEngine.createEmptyAcademyState` | method | L23-L29 | public | no | `createEmptyAcademyState(clubId: string): ClubAcademyState` |
| `YouthAcademyEngine.runAnnualYouthIntake` | method | L35-L190 | public | no | `runAnnualYouthIntake(params: {     academy: ClubAcademyState;     club: SimClub;     season: string;     dateStr: string;     infra: ClubInf` |
| `YouthAcademyEngine.processWeeklyAcademyTick` | method | L195-L275 | public | no | `processWeeklyAcademyTick(params: {     academy: ClubAcademyState;     season: string;     dateStr: string;     infra: ClubInfrastructureStat` |
| `YouthAcademyEngine.isClubTrainedEligible` | method | L281-L286 | public | no | `isClubTrainedEligible(yp: AcademyPlayer, clubId: string): boolean` |
| `YouthAcademyEngine.promoteAcademyPlayer` | method | L293-L356 | public | no | `promoteAcademyPlayer(params: {     academy: ClubAcademyState;     playerId: string;     dateStr: string;     existingPlayers: SimPlayer[];  ` |
| `YouthAcademyEngine.releaseAcademyPlayer` | method | L358-L374 | public | no | `releaseAcademyPlayer(params: {     academy: ClubAcademyState;     playerId: string;     dateStr: string;   }): { success: boolean; reason?: ` |
| `YouthAcademyEngine.calculateAge` | method | L376-L385 | private | no | `calculateAge(dob: string, refDate: string): number` |
| `jitter` | arrow-function | L90-L90 | internal | no | `jitter()` |

#### `packages/engine/src/competition/competition-config.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `CompetitionConfigRegistry.registerConfig` | method | L452-L455 | public | no | `registerConfig(config: CompetitionSeasonConfig): void` |
| `CompetitionConfigRegistry.getConfig` | method | L457-L459 | public | no | `getConfig(competitionId: string, season: string = '2024/2025'): CompetitionSeasonConfig \| undefined` |
| `CompetitionConfigRegistry.getAllConfigsForSeason` | method | L461-L463 | public | no | `getAllConfigsForSeason(season: string = '2024/2025'): CompetitionSeasonConfig[]` |
| `CompetitionConfigRegistry.hasConfig` | method | L465-L467 | public | no | `hasConfig(competitionId: string, season: string = '2024/2025'): boolean` |

#### `packages/engine/src/competition/competition-manager.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `CompetitionManager.constructor` | constructor | L21-L50 | public | no | `constructor(competitions: SimCompetition[], clubs: SimClub[], players: SimPlayer[] = [])` |
| `CompetitionManager.registerCup` | method | L52-L54 | public | no | `registerCup(competitionId: string, cupEngine: CupEngine): void` |
| `CompetitionManager.getCupEngine` | method | L56-L58 | public | no | `getCupEngine(competitionId: string): CupEngine \| undefined` |
| `CompetitionManager.registerPlayer` | method | L60-L66 | public | no | `registerPlayer(clubId: string, player: SimPlayer): void` |
| `CompetitionManager.getPlayersForClub` | method | L68-L70 | public | no | `getPlayersForClub(clubId: string): SimPlayer[]` |
| `CompetitionManager.getCompetition` | method | L72-L74 | public | no | `getCompetition(competitionId: string): SimCompetition \| undefined` |
| `CompetitionManager.getLeagueTable` | method | L76-L78 | public | no | `getLeagueTable(competitionId: string): LeagueTable \| undefined` |
| `CompetitionManager.getStandings` | method | L80-L83 | public | no | `getStandings(competitionId: string): StandingEntry[]` |
| `CompetitionManager.recordMatchResult` | method | L89-L102 | public | no | `recordMatchResult(fixture: Fixture, homeScore: number, awayScore: number): void` |
| `CompetitionManager.simulateFixtureWithLineups` | method | L107-L129 | public | no | `simulateFixtureWithLineups(fixture: Fixture, homeLineup: TeamLineup, awayLineup: TeamLineup, seed: number, options?: MatchSimulationOptions)` |
| `CompetitionManager.simulateFixture` | method | L135-L178 | public | no | `simulateFixture(fixture: Fixture, homePlayers: SimPlayer[], awayPlayers: SimPlayer[], seed: number): MatchResult \| null` |

#### `packages/engine/src/competition/cup-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `CupEngine.constructor` | constructor | L11-L26 | public | no | `constructor(competitionId: string, season: string, rules?: Partial<CupRules>)` |
| `CupEngine.generateRoundDraw` | method | L31-L101 | public | no | `generateRoundDraw(round: CupRound, participatingClubIds: string[], prng: DeterministicPRNG, kickoffDate: Date): { ties: CupTie[]; fixtures: ` |
| `CupEngine.processTieResult` | method | L106-L189 | public | no | `processTieResult(tieId: string, fixtureId: string, homeScore: number, awayScore: number, prng: DeterministicPRNG): { tie: CupTie; isDecided:` |
| `CupEngine.getRoundNumber` | method | L191-L206 | public | no | `getRoundNumber(round: CupRound): number` |
| `CupEngine.getTies` | method | L208-L210 | public | no | `getTies(): CupTie[]` |

#### `packages/engine/src/competition/disciplinary-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `DisciplinaryEngine.getDisciplinaryRegulations` | method | L54-L68 | public | no | `getDisciplinaryRegulations(competitionId: string, season: string = '2024/2025'): DisciplinaryRegulations` |
| `DisciplinaryEngine.recordMatchDisciplinaryEvents` | method | L74-L249 | public | no | `recordMatchDisciplinaryEvents(players: SimPlayer[], fixture: Fixture, events: DisciplinaryInputEvent[], options?: RecordDisciplinaryOptions)` |
| `DisciplinaryEngine.serveSuspensionsForFixture` | method | L256-L360 | public | no | `serveSuspensionsForFixture(fixture: Fixture, participatingPlayerIds: Set<string>, clubPlayers: SimPlayer[]): DisciplinaryServedResult[]` |
| `DisciplinaryEngine.isPlayerSuspendedForFixture` | method | L365-L374 | public | no | `isPlayerSuspendedForFixture(player: SimPlayer, fixtureOrCompId: Fixture \| string): CompetitionSuspensionCheckResult` |
| `DisciplinaryEngine.syncPlayerProjection` | method | L379-L402 | private | no | `syncPlayerProjection(player: SimPlayer): void` |

#### `packages/engine/src/competition/european-qualification.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `EuropeanQualificationResolver.getAssociationCodeForCompetition` | method | L95-L110 | public | no | `getAssociationCodeForCompetition(competitionId: string): string \| undefined` |
| `EuropeanQualificationResolver.resolveEuropeanPerformanceSpots` | method | L112-L118 | public | no | `resolveEuropeanPerformanceSpots(rankings: AssociationCoefficientRecord[]): string[]` |
| `EuropeanQualificationResolver.resolveTitleholderRebalancing` | method | L120-L191 | public | no | `resolveTitleholderRebalancing(context: DynamicQualificationContext): TitleholderRebalancingResult` |
| `EuropeanQualificationResolver.resolve` | method | L193-L605 | public | no | `resolve(context: DynamicQualificationContext): SeasonQualificationResolution` |
| `applyTitleholders` | arrow-function | L220-L248 | internal | no | `applyTitleholders()` |

#### `packages/engine/src/competition/fixture-validator.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `FixtureValidator.validateSchedule` | method | L43-L274 | public | no | `validateSchedule(fixtures: Fixture[], config: CompetitionSeasonConfig, validClubIds?: string[]): FixtureValidationReport` |

#### `packages/engine/src/competition/knockout-resolution.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `KnockoutResolutionEngine.resolveAbandonedFixture` | method | L12-L119 | public | no | `resolveAbandonedFixture(params: {     fixture: Fixture;     allFixtures: Fixture[];     existingResolutions: AbandonedKnockoutResolution[]; ` |

#### `packages/engine/src/competition/league-table.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `LeagueTable.constructor` | constructor | L17-L56 | public | no | `constructor(competitionId: string, clubs: SimClub[], rules?: Partial<LeagueRules>)` |
| `LeagueTable.processMatch` | method | L61-L120 | public | no | `processMatch(homeClubId: string, awayClubId: string, homeScore: number, awayScore: number): void` |
| `LeagueTable.processFixtures` | method | L125-L131 | public | no | `processFixtures(fixtures: { status?: string; played?: boolean; homeClubId: string; awayClubId: string; homeScore?: number \| null; awayScore` |
| `LeagueTable.recalculatePositions` | method | L136-L197 | public | no | `recalculatePositions(): void` |
| `LeagueTable.compareHeadToHead` | method | L203-L262 | private | no | `compareHeadToHead(clubAId: string, clubBId: string): number` |
| `LeagueTable.addForm` | method | L264-L269 | private | no | `addForm(entry: StandingEntry, result: 'W' \| 'D' \| 'L'): void` |
| `LeagueTable.getStandings` | method | L274-L276 | public | no | `getStandings(): StandingEntry[]` |
| `LeagueTable.getEntry` | method | L278-L280 | public | no | `getEntry(clubId: string): StandingEntry \| undefined` |
| `LeagueTable.getCompetitionId` | method | L282-L284 | public | no | `getCompetitionId(): string` |
| `LeagueTable.getRules` | method | L286-L288 | public | no | `getRules(): LeagueRules` |

#### `packages/engine/src/competition/promotion-relegation.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `PromotionRelegationManager.executeTransition` | method | L9-L48 | public | no | `executeTransition(season: string, higherLeagueTable: LeagueTable, lowerLeagueTable: LeagueTable, allClubs: SimClub[]): PromotionRelegationTr` |

#### `packages/engine/src/competition/round-robin-generator.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `RoundRobinGenerator.generateDoubleRoundRobin` | method | L24-L185 | public | no | `generateDoubleRoundRobin(competitionId: string, season: string, clubIds: string[], calendar: SeasonCalendar, options?: RoundRobinGenerationO` |

#### `packages/engine/src/injury/injury-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `InjuryEngine.generateMatchInjury` | method | L16-L130 | public | no | `generateMatchInjury(player: SimPlayer, options: GenerateInjuryOptions = {}): GranularActiveInjury` |
| `InjuryEngine.advanceDay` | method | L137-L323 | public | no | `advanceDay(player: SimPlayer, days: number = 1): InjuryHealingAdvanceResult` |
| `InjuryEngine.getConditionCeiling` | method | L331-L351 | public | no | `getConditionCeiling(player: SimPlayer): number` |
| `InjuryEngine.calculateRecurrenceRiskFactor` | method | L358-L383 | public | no | `calculateRecurrenceRiskFactor(player: SimPlayer): number` |

#### `packages/engine/src/manager/ai-manager.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `AIManager.constructor` | constructor | L21-L23 | public | no | `constructor(profile: ManagerProfile)` |
| `AIManager.logDecision` | method | L41-L43 | public | no | `logDecision(decision: string): void` |
| `AIManager.prepareMatchSelection` | method | L49-L104 | public | no | `prepareMatchSelection(squad: SimPlayer[], context?: TacticalDecisionContext, congestion?: CongestionCheckResult): { lineup: TeamLineup; sele` |
| `AIManager.makeSubstitutionDecision` | method | L109-L115 | public | no | `makeSubstitutionDecision(snapshot: MatchStateSnapshot): SubstitutionDecision` |
| `AIManager.evaluateInMatchAdaptation` | method | L120-L196 | public | no | `evaluateInMatchAdaptation(snapshot: MatchStateSnapshot, opponentTactics?: TacticalSetup): { tacticalAdjustment?: Partial<TacticalSetup>; rea` |
| `AIManager.serialize` | method | L198-L203 | public | no | `serialize(): SerializedManagerData` |
| `AIManager.deserialize` | method | L205-L209 | public | no | `deserialize(data: SerializedManagerData): AIManager` |

#### `packages/engine/src/manager/formation-selector.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `FormationSelector.selectOptimalFormation` | method | L12-L139 | public | no | `selectOptimalFormation(squad: SimPlayer[], profile: ManagerProfile, context?: TacticalDecisionContext): { formation: Formation; score: numbe` |

#### `packages/engine/src/manager/manager-evaluation.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ManagerEvaluation.validateSelection` | method | L22-L115 | public | no | `validateSelection(lineup: TeamLineup): SelectionValidationReport` |
| `ManagerEvaluation.evaluateTacticalAlignment` | method | L120-L130 | public | no | `evaluateTacticalAlignment(lineup: TeamLineup, profile: ManagerProfile): number` |

#### `packages/engine/src/manager/manager-profile.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ManagerProfileFactory.createGegenpressProfile` | method | L5-L36 | public | no | `createGegenpressProfile(id: string, name: string, clubId: string, overrides?: Partial<ManagerProfile>): ManagerProfile` |
| `ManagerProfileFactory.createTikiTakaProfile` | method | L38-L69 | public | no | `createTikiTakaProfile(id: string, name: string, clubId: string, overrides?: Partial<ManagerProfile>): ManagerProfile` |
| `ManagerProfileFactory.createDirectCounterProfile` | method | L71-L102 | public | no | `createDirectCounterProfile(id: string, name: string, clubId: string, overrides?: Partial<ManagerProfile>): ManagerProfile` |
| `ManagerProfileFactory.createParkTheBusProfile` | method | L104-L135 | public | no | `createParkTheBusProfile(id: string, name: string, clubId: string, overrides?: Partial<ManagerProfile>): ManagerProfile` |
| `ManagerProfileFactory.createWingPlayProfile` | method | L137-L168 | public | no | `createWingPlayProfile(id: string, name: string, clubId: string, overrides?: Partial<ManagerProfile>): ManagerProfile` |
| `ManagerProfileFactory.createBalancedProfile` | method | L170-L201 | public | no | `createBalancedProfile(id: string, name: string, clubId: string, overrides?: Partial<ManagerProfile>): ManagerProfile` |
| `ManagerProfileFactory.generateProfileForClub` | method | L206-L266 | public | no | `generateProfileForClub(clubId: string, clubName: string, reputation: number, seed: number): ManagerProfile` |

#### `packages/engine/src/manager/rotation-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `RotationEngine.evaluateSquadRotation` | method | L19-L100 | public | no | `evaluateSquadRotation(squad: SimPlayer[], profile: ManagerProfile, congestion?: CongestionCheckResult, context?: TacticalDecisionContext): {` |

#### `packages/engine/src/manager/squad-selector.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `SquadSelector.getFormationSlots` | method | L15-L102 | public | no | `getFormationSlots(formation: Formation): RequiredSlot[]` |
| `SquadSelector.getPositionSuitability` | method | L107-L173 | public | no | `getPositionSuitability(player: SimPlayer, targetPos: Position): number` |
| `SquadSelector.calculatePlayerSlotScore` | method | L178-L257 | public | no | `calculatePlayerSlotScore(player: SimPlayer, targetSlot: RequiredSlot, profile: ManagerProfile): number` |
| `SquadSelector.selectSquad` | method | L263-L398 | public | no | `selectSquad(squad: SimPlayer[], formation: Formation, profile: ManagerProfile, restedPlayerIds: string[] = [], targetCompetitionId?: string)` |

#### `packages/engine/src/manager/substitution-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `SubstitutionEngine.evaluateSubstitution` | method | L10-L158 | public | no | `evaluateSubstitution(snapshot: MatchStateSnapshot, profile: ManagerProfile): SubstitutionDecision` |
| `SubstitutionEngine.findBestBenchReplacement` | method | L160-L181 | private | no | `findBestBenchReplacement(bench: SimPlayer[], playerOut: SimPlayer): SimPlayer \| undefined` |

#### `packages/engine/src/manager/tactical-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `TacticalEngine.decideTactics` | method | L19-L84 | public | no | `decideTactics(profile: ManagerProfile, formation: Formation, context?: TacticalDecisionContext): TacticalSetup` |
| `TacticalEngine.adaptTacticsInMatch` | method | L89-L150 | public | no | `adaptTacticsInMatch(currentTactics: TacticalSetup, scoreDiff: number, minute: number, profile: ManagerProfile, hasRedCard: boolean = false):` |
| `TacticalEngine.stepMentality` | method | L152-L158 | private | no | `stepMentality(current: Mentality, delta: number): Mentality` |

#### `packages/engine/src/match/interactive-match-session.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `InteractiveMatchSession.constructor` | constructor | L209-L258 | private | no | `constructor(data: SerializedInteractiveMatchSession)` |
| `InteractiveMatchSession.create` | method | L260-L393 | public | no | `create(home: TeamLineup, away: TeamLineup, config: MatchSimulationConfig): InteractiveMatchSession` |
| `InteractiveMatchSession.addEvent` | method | L408-L446 | private | no | `addEvent(minute: number, second: number, type: MatchEventType, teamId: string, teamName: string, options?: {       addedMinute?: number;    ` |
| `InteractiveMatchSession.applyTacticalChange` | method | L448-L482 | public | no | `applyTacticalChange(clubId: string, adjustment: Partial<TacticalSetup>): void` |
| `InteractiveMatchSession.applyGroupedSubstitutions` | method | L484-L586 | public | no | `applyGroupedSubstitutions(clubId: string, substitutions: GroupedSubstitutionItem[]): { appliedCount: number }` |
| `InteractiveMatchSession.continueFromBreak` | method | L588-L632 | public | no | `continueFromBreak(): void` |
| `InteractiveMatchSession.advanceMinutes` | method | L634-L662 | public | no | `advanceMinutes(count: number, aiCallbacks?: AIInMatchCallbacks): {     newEvents: DetailedMatchEvent[];     snapshot: InteractiveMatchSnapsh` |
| `InteractiveMatchSession.skipToHalfTime` | method | L664-L681 | public | no | `skipToHalfTime(aiCallbacks?: AIInMatchCallbacks): {     newEvents: DetailedMatchEvent[];     snapshot: InteractiveMatchSnapshot;   }` |
| `InteractiveMatchSession.completeToFullTime` | method | L683-L698 | public | no | `completeToFullTime(aiCallbacks?: AIInMatchCallbacks): DetailedMatchResult` |
| `InteractiveMatchSession.advanceSingleTick` | method | L700-L830 | private | no | `advanceSingleTick(aiCallbacks?: AIInMatchCallbacks): void` |
| `InteractiveMatchSession.runMinuteAndAI` | method | L832-L906 | private | no | `runMinuteAndAI(minute: number, addedMinute: number \| undefined, isExtraTime: boolean, aiCallbacks?: AIInMatchCallbacks): void` |
| `InteractiveMatchSession.runDeterministicAIAdaptation` | method | L908-L931 | private | no | `runDeterministicAIAdaptation(boundaryMinute: number, aiCallbacks?: AIInMatchCallbacks): void` |
| `InteractiveMatchSession.buildManagerSnapshot` | method | L933-L949 | private | no | `buildManagerSnapshot(isHome: boolean, minute: number): MatchStateSnapshot` |
| `InteractiveMatchSession.finalizeMatchCompletion` | method | L951-L976 | private | no | `finalizeMatchCompletion(): void` |
| `InteractiveMatchSession.toDetailedMatchResult` | method | L978-L1047 | public | no | `toDetailedMatchResult(): DetailedMatchResult` |
| `InteractiveMatchSession.getSnapshot` | method | L1049-L1097 | public | no | `getSnapshot(): InteractiveMatchSnapshot` |
| `InteractiveMatchSession.serialize` | method | L1099-L1152 | public | no | `serialize(): SerializedInteractiveMatchSession` |
| `InteractiveMatchSession.deserialize` | method | L1154-L1161 | public | no | `deserialize(data: SerializedInteractiveMatchSession): InteractiveMatchSession` |
| `initPlayer` | arrow-function | L281-L314 | internal | no | `initPlayer(player: SimPlayer, clubId: string, isStarter: boolean): InMatchPlayer` |
| `noopSub` | arrow-function | L838-L838 | internal | no | `noopSub()` |

#### `packages/engine/src/match/match-intelligence.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `MatchIntelligenceEngine.analyze` | method | L39-L177 | public | no | `analyze(snapshot: InteractiveMatchSnapshot, humanClubId: string): MatchIntelligenceReport` |

#### `packages/engine/src/match/match-kernel.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `simulateMatchMinute` | function | L49-L412 | exported | no | `simulateMatchMinute(minute: number, addedMinute: number \| undefined, home: TeamLineup, away: TeamLineup, homeTactics: TacticalSetup, awayTa` |
| `decayPlayerCondition` | function | L414-L424 | exported | no | `decayPlayerCondition(players: InMatchPlayer[], tactics: TacticalSetup): void` |
| `executePlayerSubstitution` | function | L426-L473 | exported | no | `executePlayerSubstitution(activePlayers: InMatchPlayer[], bench: InMatchPlayer[], playerOutId: string, playerInId: string, minute: number, a` |
| `checkHalftimeManagerSubstitutions` | function | L475-L580 | exported | no | `checkHalftimeManagerSubstitutions(home: TeamLineup, away: TeamLineup, homeTactics: TacticalSetup, awayTactics: TacticalSetup, homeActive: In` |
| `computePossessionSplit` | function | L582-L601 | exported | no | `computePossessionSplit(homeActive: InMatchPlayer[], awayActive: InMatchPlayer[], homeTactics: TacticalSetup, awayTactics: TacticalSetup): { ` |
| `distributePlayerPasses` | function | L603-L643 | exported | no | `distributePlayerPasses(activePlayers: InMatchPlayer[], completed: number, attempted: number, trackers: Map<string, PerformanceTracker>, prng` |
| `calculateEffectiveSectorRating` | function | L645-L659 | exported | no | `calculateEffectiveSectorRating(players: InMatchPlayer[], positions: string[]): number` |
| `getMentalityAttackMod` | function | L661-L670 | exported | no | `getMentalityAttackMod(mentality: string): number` |
| `getMentalityDefMod` | function | L672-L681 | exported | no | `getMentalityDefMod(mentality: string): number` |
| `getMentalityShotBonus` | function | L683-L692 | exported | no | `getMentalityShotBonus(mentality: string): number` |
| `pickAttacker` | function | L694-L700 | exported | no | `pickAttacker(players: InMatchPlayer[], prng: DeterministicPRNG): InMatchPlayer` |
| `pickCreator` | function | L702-L706 | exported | no | `pickCreator(players: InMatchPlayer[], excludeId: string, prng: DeterministicPRNG): InMatchPlayer \| undefined` |
| `pickAggressor` | function | L708-L714 | exported | no | `pickAggressor(players: InMatchPlayer[], prng: DeterministicPRNG): InMatchPlayer` |
| `generateSimpleHash` | function | L716-L724 | exported | no | `generateSimpleHash(str: string): string` |

#### `packages/engine/src/match/match-phase-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `InvalidPhaseTransitionError.constructor` | constructor | L4-L7 | public | no | `constructor(public readonly currentPhase: MatchPhase, public readonly attemptedPhase: MatchPhase)` |
| `MatchPhaseEngine.constructor` | constructor | L13-L15 | public | no | `constructor(initialPhase: MatchPhase = 'PRE_MATCH')` |
| `MatchPhaseEngine.canTransitionTo` | method | L21-L50 | public | no | `canTransitionTo(target: MatchPhase): boolean` |
| `MatchPhaseEngine.transitionTo` | method | L52-L57 | public | no | `transitionTo(target: MatchPhase): void` |

#### `packages/engine/src/match/match-simulation-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `MatchSimulationEngine.simulate` | method | L40-L605 | public | no | `simulate(home: TeamLineup, away: TeamLineup, config: MatchSimulationConfig): DetailedMatchResult` |
| `addEvent` | arrow-function | L85-L123 | internal | no | `addEvent(minute: number, second: number, type: MatchEventType, teamId: string, teamName: string, options?: {         addedMinute?: number;  ` |
| `initTracker` | arrow-function | L128-L163 | internal | no | `initTracker(player: SimPlayer, clubId: string, isStarter: boolean): InMatchPlayer` |

#### `packages/engine/src/match/penalty-shootout.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `PenaltyShootoutEngine.simulate` | method | L17-L184 | public | no | `simulate(home: TeamLineup, away: TeamLineup, prng: DeterministicPRNG): PenaltyShootoutResult` |
| `PenaltyShootoutEngine.evaluatePenalty` | method | L186-L206 | private | no | `evaluatePenalty(shooter: SimPlayer, gk: SimPlayer, prng: DeterministicPRNG): boolean` |

#### `packages/engine/src/match/player-performance-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `PlayerPerformanceEngine.calculatePerformances` | method | L34-L139 | public | no | `calculatePerformances(trackers: Map<string, PerformanceTracker>, _events: DetailedMatchEvent[], totalMinutes: number, homeScore: number, awa` |
| `PlayerPerformanceEngine.determineManOfTheMatch` | method | L141-L182 | public | no | `determineManOfTheMatch(performances: PlayerMatchPerformance[], homeClubId: string, homeClubName: string, _awayClubId: string, awayClubName: ` |

#### `packages/engine/src/matchday/opponent-intel-generator.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `OpponentIntelGenerator.generateBriefing` | method | L14-L133 | public | no | `generateBriefing(opponentClub: SimClub, opponentManager: AIManager \| undefined, opponentPlayers: SimPlayer[], scoutingKnowledge: ScoutingKn` |

#### `packages/engine/src/matchday/pre-match-validator.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `PreMatchValidator.validate` | method | L39-L462 | public | no | `validate(input: PreMatchValidationInput): PreMatchValidationResult` |
| `PreMatchValidator.validateTacticalSetup` | method | L464-L485 | private | no | `validateTacticalSetup(tactics: TacticalSetup \| undefined): { valid: boolean; errors: string[] }` |
| `PreMatchValidator.recordPass` | method | L487-L489 | private | no | `recordPass(checks: ValidationCheckItem[], id: string, message: string): void` |
| `PreMatchValidator.recordFail` | method | L491-L500 | private | no | `recordFail(checks: ValidationCheckItem[], errors: string[], id: string, message: string, targetId?: string): void` |

#### `packages/engine/src/progression/progression-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `PlayerProgressionEngine.getAgePhase` | method | L34-L40 | public | no | `getAgePhase(age: number): AgeDevelopmentPhase` |
| `PlayerProgressionEngine.calculateAgeMultiplier` | method | L46-L56 | public | no | `calculateAgeMultiplier(age: number): number` |
| `PlayerProgressionEngine.calculatePotentialHeadroomMultiplier` | method | L63-L71 | public | no | `calculatePotentialHeadroomMultiplier(currentOvr: number, potential: number): number` |
| `PlayerProgressionEngine.calculatePerformanceMultiplier` | method | L76-L97 | public | no | `calculatePerformanceMultiplier(minutesPlayed: number, rating: number): number` |
| `PlayerProgressionEngine.resolvePlayerAge` | method | L102-L111 | public | no | `resolvePlayerAge(player: SimPlayer, referenceDate: string = '2024-07-01'): number` |
| `PlayerProgressionEngine.calculateMatchXp` | method | L116-L131 | public | no | `calculateMatchXp(minutesPlayed: number, rating: number, age: number, currentOvr: number, potential: number): number` |
| `PlayerProgressionEngine.applyMatchProgression` | method | L137-L239 | public | no | `applyMatchProgression(player: SimPlayer, performance: PlayerMatchPerformance, options: MatchProgressionOptions = {}): PlayerProgressionResul` |
| `PlayerProgressionEngine.applyAnnualAging` | method | L246-L331 | public | no | `applyAnnualAging(player: SimPlayer, referenceDate: string = '2024-07-01', seed: number = 42): PlayerProgressionResult` |
| `PlayerProgressionEngine.applyTrainingXp` | method | L338-L426 | public | no | `applyTrainingXp(player: SimPlayer, rawTrainingXp: number, referenceDate: string = '2024-07-01', seed: number = 42, preferredAttrs?: Array<ke` |
| `PlayerProgressionEngine.selectTargetAttributeForProgression` | method | L431-L467 | private | no | `selectTargetAttributeForProgression(position: Position, attributes: PlayerAttributes, prng: DeterministicPRNG, preferredAttrs?: Array<keyof ` |

#### `packages/engine/src/rating/ovr-calculator.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `calculateOvr` | function | L163-L179 | exported | no | `calculateOvr(attributes: PlayerAttributes, position: Position): number` |

#### `packages/engine/src/scouting/fog-of-war.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `calculateAge` | function | L4-L23 | internal | no | `calculateAge(birthDate: string \| null \| undefined, referenceDate: string = '2024-09-02'): number \| null` |
| `FogOfWarEngine.maskPlayerProfile` | method | L36-L174 | public | no | `maskPlayerProfile(player: SimPlayer, knowledge: ScoutingKnowledge \| undefined, isOwnClub: boolean, clubName: string = 'Unknown Club', estim` |
| `FogOfWarEngine.derivePros` | method | L176-L186 | private | no | `derivePros(player: SimPlayer): string[]` |
| `FogOfWarEngine.deriveCons` | method | L188-L196 | private | no | `deriveCons(player: SimPlayer): string[]` |
| `FogOfWarEngine.deriveRecommendation` | method | L198-L203 | private | no | `deriveRecommendation(player: SimPlayer): 'SIGN' \| 'CONSIDER' \| 'MONITOR' \| 'AVOID'` |

#### `packages/engine/src/scouting/scouting-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ScoutingEngine.constructor` | constructor | L20-L45 | public | no | `constructor(clubs: SimClub[] = [], serialized?: SerializedScoutingState, seed: number = 42)` |
| `ScoutingEngine.generateInitialScouts` | method | L50-L91 | private | no | `generateInitialScouts(clubs: SimClub[], seed: number): void` |
| `ScoutingEngine.getScoutsForClub` | method | L93-L99 | public | no | `getScoutsForClub(clubId: string): Scout[]` |
| `ScoutingEngine.getScout` | method | L101-L104 | public | no | `getScout(scoutId: string): Scout \| undefined` |
| `ScoutingEngine.getAssignmentsForClub` | method | L106-L112 | public | no | `getAssignmentsForClub(clubId: string): ScoutingAssignment[]` |
| `ScoutingEngine.getKnowledge` | method | L114-L117 | public | no | `getKnowledge(clubId: string, playerId: string): ScoutingKnowledge \| undefined` |
| `ScoutingEngine.setKnowledge` | method | L119-L121 | public | no | `setKnowledge(knowledge: ScoutingKnowledge): void` |
| `ScoutingEngine.assignScoutToPlayer` | method | L126-L171 | public | no | `assignScoutToPlayer(scoutId: string, playerId: string, currentDate: string = '2024-07-01', durationDays: number = 7): ScoutingAssignment` |
| `ScoutingEngine.assignScoutToRegion` | method | L176-L208 | public | no | `assignScoutToRegion(scoutId: string, competitionId: string, targetPosition?: Position, durationDays: number = 21, currentDate: string = '202` |
| `ScoutingEngine.cancelAssignment` | method | L210-L220 | public | no | `cancelAssignment(assignmentId: string): boolean` |
| `ScoutingEngine.getShortlist` | method | L226-L228 | public | no | `getShortlist(clubId: string): ShortlistEntry[]` |
| `ScoutingEngine.addToShortlist` | method | L230-L263 | public | no | `addToShortlist(clubId: string, playerId: string, priority: ShortlistPriority = 'MEDIUM', notes?: string, currentDate: string = '2024-07-01')` |
| `ScoutingEngine.removeFromShortlist` | method | L265-L273 | public | no | `removeFromShortlist(clubId: string, playerId: string): boolean` |
| `ScoutingEngine.isPlayerOnShortlist` | method | L275-L278 | public | no | `isPlayerOnShortlist(clubId: string, playerId: string): boolean` |
| `ScoutingEngine.processDay` | method | L287-L385 | public | no | `processDay(currentDate: string, allPlayers: SimPlayer[] = []): {     completedAssignments: ScoutingAssignment[];     newReports: ScoutingKno` |
| `ScoutingEngine.serialize` | method | L387-L399 | public | no | `serialize(): SerializedScoutingState` |

#### `packages/engine/src/simulation/match-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `MatchSimulator.simulate` | method | L24-L187 | public | no | `simulate(home: TeamLineup, away: TeamLineup, seed: number, options?: MatchSimulationOptions): MatchResult` |
| `MatchSimulator.simulateMinute` | method | L189-L506 | private | no | `simulateMinute(minute: number, home: TeamLineup, away: TeamLineup, homeTactics: TacticalSetup, awayTactics: TacticalSetup, homePlayers: Matc` |
| `MatchSimulator.decayCondition` | method | L508-L518 | private | no | `decayCondition(players: MatchPlayer[], tactics: TacticalSetup): void` |
| `MatchSimulator.applyManagerSubstitution` | method | L520-L552 | private | no | `applyManagerSubstitution(starters: MatchPlayer[], bench: MatchPlayer[], playerOutId: string, playerInId: string, minute: number, clubId: str` |
| `MatchSimulator.executeSubstitution` | method | L554-L591 | private | no | `executeSubstitution(starters: MatchPlayer[], bench: MatchPlayer[], minute: number, clubId: string, events: MatchEvent[], prng: Deterministic` |
| `MatchSimulator.calculateEffectiveSectorRating` | method | L593-L606 | private | no | `calculateEffectiveSectorRating(players: MatchPlayer[], positions: string[]): number` |
| `MatchSimulator.getMentalityAttackMod` | method | L608-L617 | private | no | `getMentalityAttackMod(mentality: string): number` |
| `MatchSimulator.getMentalityDefMod` | method | L619-L628 | private | no | `getMentalityDefMod(mentality: string): number` |
| `MatchSimulator.getMentalityShotBonus` | method | L630-L639 | private | no | `getMentalityShotBonus(mentality: string): number` |
| `MatchSimulator.pickAttacker` | method | L641-L647 | private | no | `pickAttacker(players: SimPlayer[], prng: DeterministicPRNG): SimPlayer` |
| `MatchSimulator.pickCreator` | method | L649-L653 | private | no | `pickCreator(players: SimPlayer[], excludeId: string, prng: DeterministicPRNG): SimPlayer \| undefined` |
| `MatchSimulator.pickAggressor` | method | L655-L661 | private | no | `pickAggressor(players: MatchPlayer[], prng: DeterministicPRNG): MatchPlayer` |

#### `packages/engine/src/simulation/prng.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `DeterministicPRNG.constructor` | constructor | L8-L10 | public | no | `constructor(seed: number)` |
| `DeterministicPRNG.getState` | method | L15-L17 | public | no | `getState(): number` |
| `DeterministicPRNG.fromState` | method | L22-L26 | public | no | `fromState(state: number): DeterministicPRNG` |
| `DeterministicPRNG.next` | method | L31-L36 | public | no | `next(): number` |
| `DeterministicPRNG.nextInt` | method | L41-L43 | public | no | `nextInt(min: number, max: number): number` |
| `DeterministicPRNG.chance` | method | L48-L50 | public | no | `chance(probability: number): boolean` |
| `DeterministicPRNG.between` | method | L55-L57 | public | no | `between(min: number, max: number): number` |
| `DeterministicPRNG.shuffle` | method | L62-L69 | public | no | `shuffle(array: T[]): T[]` |

#### `packages/engine/src/transfer/contract-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ContractEngine.constructor` | constructor | L13-L30 | public | no | `constructor(players?: SimPlayer[], initialDate: string = '2024-07-01', serialized?: { contracts: PlayerContract[] })` |
| `ContractEngine.initializeBaselineContracts` | method | L35-L86 | private | no | `initializeBaselineContracts(players: SimPlayer[], initialDate: string): void` |
| `ContractEngine.hashString` | method | L88-L95 | private | no | `hashString(str: string): number` |
| `ContractEngine.getActiveContract` | method | L97-L99 | public | no | `getActiveContract(playerId: string): PlayerContract \| undefined` |
| `ContractEngine.getAllActiveContracts` | method | L101-L103 | public | no | `getAllActiveContracts(): PlayerContract[]` |
| `ContractEngine.getContractsForClub` | method | L105-L109 | public | no | `getContractsForClub(clubId: string): PlayerContract[]` |
| `ContractEngine.getExpiringContracts` | method | L114-L120 | public | no | `getExpiringContracts(cutoffDate: string, clubId?: string): PlayerContract[]` |
| `ContractEngine.createContract` | method | L126-L169 | public | no | `createContract(data: {       playerId: string;       clubId: string;       startDate: string;       endDate: string;       weeklyWageEur: nu` |
| `ContractEngine.renewContract` | method | L174-L210 | public | no | `renewContract(playerId: string, weeklyWageEur: number, durationYears: number, squadRole: SquadRole, currentDate: string, bonuses?: {       r` |
| `ContractEngine.terminateContract` | method | L215-L222 | public | no | `terminateContract(playerId: string): void` |
| `ContractEngine.processContractExpiries` | method | L228-L252 | public | no | `processContractExpiries(currentDate: string, players: SimPlayer[]): { expiredContracts: PlayerContract[]; newFreeAgents: string[] }` |
| `ContractEngine.evaluateContractProposal` | method | L257-L312 | public | no | `evaluateContractProposal(player: SimPlayer, proposal: ContractProposal, clubReputation: number, wageExpectationEur: number): { accepted: boo` |
| `ContractEngine.serialize` | method | L314-L318 | public | no | `serialize(): { contracts: PlayerContract[] }` |

#### `packages/engine/src/transfer/financial-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `FinancialEngine.constructor` | constructor | L16-L38 | public | no | `constructor(clubs?: SimClub[], players?: SimPlayer[], serialized?: {       finances: ClubFinances[];       transactions: FinancialTransactio` |
| `FinancialEngine.initializeClubFinances` | method | L44-L81 | private | no | `initializeClubFinances(clubs: SimClub[], players: SimPlayer[]): void` |
| `FinancialEngine.estimateWeeklyWage` | method | L86-L91 | public | no | `estimateWeeklyWage(ovr: number, clubReputation: number = 70): number` |
| `FinancialEngine.getFinances` | method | L93-L95 | public | no | `getFinances(clubId: string): ClubFinances \| undefined` |
| `FinancialEngine.getAllFinances` | method | L97-L99 | public | no | `getAllFinances(): ClubFinances[]` |
| `FinancialEngine.getTransactions` | method | L101-L108 | public | no | `getTransactions(clubId?: string): FinancialTransaction[]` |
| `FinancialEngine.canAffordTransferFee` | method | L113-L144 | public | no | `canAffordTransferFee(clubId: string, feeEur: number, agentFeeEur: number = 0, signingBonusEur: number = 0): { canAfford: boolean; reason?: s` |
| `FinancialEngine.canAffordWage` | method | L149-L176 | public | no | `canAffordWage(clubId: string, weeklyWageEur: number, existingWageEur: number = 0): { canAfford: boolean; remainingWageBudget: number; reason` |
| `FinancialEngine.recordTransaction` | method | L181-L208 | public | no | `recordTransaction(entry: {       date: string;       clubId: string;       type: TransactionType;       amountEur: number;       counterpart` |
| `FinancialEngine.applyCashTransaction` | method | L214-L236 | public | no | `applyCashTransaction(clubId: string, type: TransactionType, amountEur: number, date: string, description: string, referenceId?: string): Fin` |
| `FinancialEngine.rollbackTransactions` | method | L242-L246 | public | no | `rollbackTransactions(referenceId: string): number` |
| `FinancialEngine.executeTransferFinancials` | method | L253-L329 | public | no | `executeTransferFinancials(buyerClubId: string, sellerClubId: string, feeEur: number, agentFeeEur: number = 0, signingBonusEur: number = 0, d` |
| `FinancialEngine.executeLoanFinancials` | method | L334-L383 | public | no | `executeLoanFinancials(borrowerClubId: string, parentClubId: string, loanFeeEur: number, weeklyWageEur: number, wageContributionPct: number, ` |
| `FinancialEngine.terminateLoanFinancials` | method | L388-L407 | public | no | `terminateLoanFinancials(borrowerClubId: string, parentClubId: string, weeklyWageEur: number, wageContributionPct: number): void` |
| `FinancialEngine.updateWageCommitment` | method | L412-L417 | public | no | `updateWageCommitment(clubId: string, wageDeltaEur: number): void` |
| `FinancialEngine.scheduleInstallments` | method | L422-L459 | public | no | `scheduleInstallments(data: {     transferId: string;     buyerClubId: string;     sellerClubId: string;     totalDeferredFeeEur: number;    ` |
| `FinancialEngine.processDueInstallments` | method | L464-L518 | public | no | `processDueInstallments(currentDate: string): {     paid: ScheduledInstallment[];     defaulted: ScheduledInstallment[];   }` |
| `FinancialEngine.getInstallments` | method | L520-L527 | public | no | `getInstallments(clubId?: string): ScheduledInstallment[]` |
| `FinancialEngine.awardPrizeMoney` | method | L532-L551 | public | no | `awardPrizeMoney(clubId: string, amountEur: number, reason: string, currentDate: string): void` |
| `FinancialEngine.applyRelegationFinancialImpact` | method | L556-L571 | public | no | `applyRelegationFinancialImpact(clubId: string, currentDate: string): void` |
| `FinancialEngine.checkFinancialSustainability` | method | L576-L602 | public | no | `checkFinancialSustainability(clubId: string): {     isSolvent: boolean;     debtRatio: number;     status: 'HEALTHY' \| 'STABLE' \| 'DEBT_CO` |
| `FinancialEngine.serialize` | method | L604-L614 | public | no | `serialize(): {     finances: ClubFinances[];     transactions: FinancialTransaction[];     installments: ScheduledInstallment[];   }` |

#### `packages/engine/src/transfer/loan-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `LoanEngine.constructor` | constructor | L11-L21 | public | no | `constructor(serialized?: { activeLoans: LoanRecord[] })` |
| `LoanEngine.getLoan` | method | L23-L25 | public | no | `getLoan(loanId: string): LoanRecord \| undefined` |
| `LoanEngine.getActiveLoanForPlayer` | method | L27-L30 | public | no | `getActiveLoanForPlayer(playerId: string): LoanRecord \| undefined` |
| `LoanEngine.getAllActiveLoans` | method | L32-L34 | public | no | `getAllActiveLoans(): LoanRecord[]` |
| `LoanEngine.getLoansForClub` | method | L36-L46 | public | no | `getLoansForClub(clubId: string): { loanedOut: LoanRecord[]; loanedIn: LoanRecord[] }` |
| `LoanEngine.createLoan` | method | L52-L112 | public | no | `createLoan(data: {       playerId: string;       parentClubId: string;       borrowingClubId: string;       startDate: string;       endDate` |
| `LoanEngine.recallLoan` | method | L117-L150 | public | no | `recallLoan(loanId: string, player: SimPlayer, financialEngine?: FinancialEngine, contractEngine?: ContractEngine): LoanRecord` |
| `LoanEngine.processLoanReturns` | method | L155-L199 | public | no | `processLoanReturns(currentDate: string, players: SimPlayer[], financialEngine?: FinancialEngine, contractEngine?: ContractEngine): { complet` |
| `LoanEngine.serialize` | method | L201-L205 | public | no | `serialize(): { activeLoans: LoanRecord[] }` |

#### `packages/engine/src/transfer/negotiation-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `NegotiationEngine.constructor` | constructor | L19-L33 | public | no | `constructor(serialized?: {     activeOffers: TransferOffer[];     activeContractProposals: ContractProposal[];   })` |
| `NegotiationEngine.getOffer` | method | L35-L37 | public | no | `getOffer(offerId: string): TransferOffer \| undefined` |
| `NegotiationEngine.getAllActiveOffers` | method | L39-L41 | public | no | `getAllActiveOffers(): TransferOffer[]` |
| `NegotiationEngine.getOffersForClub` | method | L43-L51 | public | no | `getOffersForClub(clubId: string): { buying: TransferOffer[]; selling: TransferOffer[] }` |
| `NegotiationEngine.getContractProposal` | method | L53-L55 | public | no | `getContractProposal(proposalId: string): ContractProposal \| undefined` |
| `NegotiationEngine.getAllContractProposals` | method | L57-L59 | public | no | `getAllContractProposals(): ContractProposal[]` |
| `NegotiationEngine.submitTransferOffer` | method | L64-L106 | public | no | `submitTransferOffer(data: {       playerId: string;       buyingClubId: string;       sellingClubId: string;       type: TransferType;      ` |
| `NegotiationEngine.evaluateOfferBySellingClub` | method | L112-L220 | public | no | `evaluateOfferBySellingClub(offerId: string, player: SimPlayer, contract: PlayerContract \| undefined, sellingClubReputation: number, buyingC` |
| `NegotiationEngine.respondAsSeller` | method | L225-L259 | public | no | `respondAsSeller(offerId: string, action: 'ACCEPT' \| 'REJECT' \| 'COUNTER', counterFeeEur?: number, currentDate: string = '2024-07-01'): { s` |
| `NegotiationEngine.respondToCounterOffer` | method | L265-L307 | public | no | `respondToCounterOffer(offerId: string, accepted: boolean, newFeeEur?: number, isHumanBuyingClub: boolean = false, currentDate: string = '202` |
| `NegotiationEngine.submitContractProposal` | method | L312-L346 | public | no | `submitContractProposal(data: {       playerId: string;       clubId: string;       weeklyWageEur: number;       durationYears: number;      ` |
| `NegotiationEngine.evaluateContractProposal` | method | L351-L386 | public | no | `evaluateContractProposal(proposalId: string, player: SimPlayer, clubReputation: number, wageExpectationsEur: number, contractEngine: Contrac` |
| `NegotiationEngine.serialize` | method | L388-L398 | public | no | `serialize(): {     activeOffers: TransferOffer[];     activeContractProposals: ContractProposal[];   }` |

#### `packages/engine/src/transfer/player-valuation.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `PlayerValuationEngine.calculateValuation` | method | L13-L137 | public | no | `calculateValuation(player: SimPlayer, sellingClubReputation: number = 70, contract?: PlayerContract, buyingClubReputation: number = 70, refe` |
| `PlayerValuationEngine.calculatePlayerAge` | method | L145-L191 | public | no | `calculatePlayerAge(player: SimPlayer, referenceDate: string = '2024-07-01'): number \| null` |
| `PlayerValuationEngine.roundValuation` | method | L193-L198 | private | no | `roundValuation(val: number): number` |

#### `packages/engine/src/transfer/recruitment-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `RecruitmentEngine.analyzeSquadGaps` | method | L35-L136 | public | no | `analyzeSquadGaps(squad: SimPlayer[], managerProfile?: ManagerProfile, contractEngine?: ContractEngine, referenceDate: string = '2024-07-01')` |
| `RecruitmentEngine.calculateTacticalSuitability` | method | L141-L185 | public | no | `calculateTacticalSuitability(player: SimPlayer, profile?: ManagerProfile): number` |
| `RecruitmentEngine.evaluateTargets` | method | L191-L296 | public | no | `evaluateTargets(clubId: string, squadGaps: SquadGap[], availablePlayers: SimPlayer[], managerProfile: ManagerProfile \| undefined, clubFinan` |

#### `packages/engine/src/transfer/registration-engine.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `RegistrationEngine.getServerHmacSecret` | method | L17-L32 | public | no | `getServerHmacSecret(): string` |
| `RegistrationEngine.constructor` | constructor | L38-L60 | public | no | `constructor(serialized?: {     registrations: SquadRegistration[];     customRules?: CompetitionRegistrationRules[];   })` |
| `RegistrationEngine.computeOverrideSignature` | method | L66-L84 | public | no | `computeOverrideSignature(override: Omit<AgeVerificationOverrideRecord, 'signatureHash'>, secretKey?: string): string` |
| `RegistrationEngine.verifyOverrideSignature` | method | L90-L105 | public | no | `verifyOverrideSignature(override: AgeVerificationOverrideRecord, secretKey?: string): boolean` |
| `RegistrationEngine.hasAgeVerificationOverride` | method | L107-L111 | public | no | `hasAgeVerificationOverride(competitionId: string, season: string, playerId: string): boolean` |
| `RegistrationEngine.addAgeVerificationOverride` | method | L116-L175 | public | no | `addAgeVerificationOverride(override: AgeVerificationOverrideRecord): AgeVerificationOverrideRecord` |
| `RegistrationEngine.getAgeVerificationOverride` | method | L177-L179 | public | no | `getAgeVerificationOverride(competitionId: string, season: string, playerId: string): AgeVerificationOverrideRecord \| undefined` |
| `RegistrationEngine.initializeDefaultRules` | method | L181-L297 | private | no | `initializeDefaultRules(): void` |
| `RegistrationEngine.registerRules` | method | L299-L301 | public | no | `registerRules(rules: CompetitionRegistrationRules): void` |
| `RegistrationEngine.getRules` | method | L303-L314 | public | no | `getRules(competitionId: string): CompetitionRegistrationRules` |
| `RegistrationEngine.isNonEuNational` | method | L319-L332 | public | no | `isNonEuNational(player: SimPlayer): boolean` |
| `RegistrationEngine.classifyHomegrown` | method | L348-L426 | public | no | `classifyHomegrown(player: SimPlayer, competitionCountry: string = 'England', clubId?: string): HomegrownClassification` |
| `RegistrationEngine.isHomegrown` | method | L431-L436 | public | no | `isHomegrown(player: SimPlayer, competitionCountry: string = 'England', clubId?: string): boolean` |
| `RegistrationEngine.getSeasonStartYear` | method | L442-L456 | public | no | `getSeasonStartYear(season: string, referenceDate: string = '2024-09-02'): number` |
| `RegistrationEngine.getU21CutoffDate` | method | L471-L475 | public | no | `getU21CutoffDate(season: string, referenceDate: string = '2024-09-02'): string` |
| `RegistrationEngine.evaluateU21Exemption` | method | L486-L557 | public | no | `evaluateU21Exemption(player: SimPlayer, season: string, rules: CompetitionRegistrationRules, referenceDate: string = '2024-09-02'): {     is` |
| `RegistrationEngine.registerSquad` | method | L562-L697 | public | no | `registerSquad(competitionId: string, season: string, clubId: string, playerIds: string[], allPlayers: SimPlayer[], referenceDate: string = '` |
| `RegistrationEngine.validateSquadRegistration` | method | L702-L719 | public | no | `validateSquadRegistration(competitionId: string, season: string, clubId: string, selectedPlayers: SimPlayer[], allPlayers: SimPlayer[], refe` |
| `RegistrationEngine.autoRegisterSquad` | method | L724-L823 | public | no | `autoRegisterSquad(competitionId: string, season: string, clubId: string, squad: SimPlayer[], referenceDate: string = '2024-09-02'): SquadReg` |
| `RegistrationEngine.isPlayerEligible` | method | L833-L883 | public | no | `isPlayerEligible(competitionId: string, season: string, clubId: string, player: SimPlayer, referenceDate: string = '2024-09-02'): {     elig` |
| `RegistrationEngine.getRegistration` | method | L885-L887 | public | no | `getRegistration(competitionId: string, season: string, clubId: string): SquadRegistration \| undefined` |
| `RegistrationEngine.serialize` | method | L889-L893 | public | no | `serialize(): { registrations: SquadRegistration[] }` |

#### `packages/engine/src/transfer/transfer-execution.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `TransferExecutionEngine.constructor` | constructor | L13-L18 | public | no | `constructor(serialized?: { completedTransfers: TransferRecord[] })` |
| `TransferExecutionEngine.getHistory` | method | L20-L27 | public | no | `getHistory(clubId?: string): TransferRecord[]` |
| `TransferExecutionEngine.recordTransfer` | method | L29-L31 | public | no | `recordTransfer(record: TransferRecord): void` |
| `TransferExecutionEngine.executePermanentTransfer` | method | L38-L156 | public | no | `executePermanentTransfer(data: {       player: SimPlayer;       fromClub: SimClub;       toClub: SimClub;       feeEur: number;       weekly` |
| `TransferExecutionEngine.executeFreeAgentTransfer` | method | L161-L244 | public | no | `executeFreeAgentTransfer(data: {       player: SimPlayer;       toClub: SimClub;       weeklyWageEur: number;       durationYears: number;  ` |
| `TransferExecutionEngine.serialize` | method | L246-L250 | public | no | `serialize(): { completedTransfers: TransferRecord[] }` |

#### `packages/engine/src/transfer/transfer-market.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `TransferMarket.constructor` | constructor | L50-L121 | public | no | `constructor(clubs: SimClub[], players: SimPlayer[], managers?: Map<string, AIManager>, humanClubs?: Set<string>, seed: number = 42, serializ` |
| `TransferMarket.rebuildPlayerIndexes` | method | L155-L182 | public | no | `rebuildPlayerIndexes(): void` |
| `TransferMarket.setHumanControlled` | method | L184-L190 | public | no | `setHumanControlled(clubId: string, isHuman: boolean): void` |
| `TransferMarket.isHumanControlled` | method | L192-L194 | public | no | `isHumanControlled(clubId: string): boolean` |
| `TransferMarket.registerManager` | method | L196-L198 | public | no | `registerManager(clubId: string, manager: AIManager): void` |
| `TransferMarket.processDay` | method | L203-L252 | public | no | `processDay(currentDate: Date, season: string, isWindowOpen: boolean, isDeadlineDay: boolean): TransferMarketDayReport` |
| `TransferMarket.stepActiveNegotiations` | method | L257-L350 | private | no | `stepActiveNegotiations(currentDate: string, season: string): TransferRecord[]` |
| `TransferMarket.initiatePlayerContractStage` | method | L355-L392 | private | no | `initiatePlayerContractStage(_offer: TransferOffer, player: SimPlayer, buyingClub: SimClub, currentDate: string): void` |
| `TransferMarket.finalizeAgreedTransfer` | method | L397-L418 | public | no | `finalizeAgreedTransfer(offerId: string, currentDate: string, season: string, customTerms?: { wage?: number; contractYears?: number; squadRol` |
| `TransferMarket.finalizeTransfer` | method | L420-L567 | private | no | `finalizeTransfer(offer: TransferOffer, player: SimPlayer, buyingClub: SimClub, sellingClub: SimClub, currentDate: string, season: string, cu` |
| `TransferMarket.runAiRecruitmentCycle` | method | L572-L726 | private | no | `runAiRecruitmentCycle(currentDate: string, season: string, isDeadlineDay: boolean): number` |
| `TransferMarket.runAiContractRenewals` | method | L732-L762 | private | no | `runAiContractRenewals(currentDate: string): void` |
| `TransferMarket.hashString` | method | L764-L771 | private | no | `hashString(str: string): number` |
| `TransferMarket.serialize` | method | L773-L786 | public | no | `serialize(): SerializedTransferMarketState` |
| `valWeeklyWage` | function | L789-L791 | internal | no | `valWeeklyWage(p: SimPlayer): number` |

#### `packages/engine/src/world/football-world.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `FootballWorld.constructor` | constructor | L67-L144 | public | no | `constructor(competitions: SimCompetition[], clubs: SimClub[], players: SimPlayer[], fixtures: Fixture[] = [], options: FootballWorldOptions ` |
| `FootballWorld.registerManager` | method | L174-L179 | public | no | `registerManager(manager: AIManager): void` |
| `FootballWorld.getManager` | method | L181-L183 | public | no | `getManager(clubId: string): AIManager \| undefined` |
| `FootballWorld.setHumanControlled` | method | L185-L194 | public | no | `setHumanControlled(clubId: string, isHuman: boolean): void` |
| `FootballWorld.isHumanControlled` | method | L196-L198 | public | no | `isHumanControlled(clubId: string): boolean` |
| `FootballWorld.setHumanLineup` | method | L200-L202 | public | no | `setHumanLineup(clubId: string, lineup: TeamLineup): void` |
| `FootballWorld.getHumanLineup` | method | L204-L206 | public | no | `getHumanLineup(clubId: string): TeamLineup \| undefined` |
| `FootballWorld.setCareerState` | method | L212-L214 | public | no | `setCareerState(state: SerializedCareerManagementState): void` |
| `FootballWorld.getOrHydrateCareerState` | method | L216-L239 | public | no | `getOrHydrateCareerState(params: {     managerName: string;     managerNationality: string;     tacticalPhilosophy: any;     clubId: string \` |
| `FootballWorld.recordCompletedMatchForCareer` | method | L244-L258 | public | no | `recordCompletedMatchForCareer(fixtureId: string, homeClubId: string, awayClubId: string, homeScore: number, awayScore: number): void` |
| `FootballWorld.switchHumanClub` | method | L264-L388 | public | no | `switchHumanClub(newClubId: string, offer: ManagerJobOffer): void` |
| `FootballWorld.resignHumanManager` | method | L390-L456 | public | no | `resignHumanManager(): void` |
| `FootballWorld.retireHumanManager` | method | L458-L516 | public | no | `retireHumanManager(): void` |
| `FootballWorld.ensureClubOrgState` | method | L522-L527 | public | no | `ensureClubOrgState(): SerializedClubOrgState` |
| `FootballWorld.ensureClubOrgInitialized` | method | L529-L548 | public | no | `ensureClubOrgInitialized(clubId: string, stadiumCapacity?: number): SerializedClubOrgState` |
| `FootballWorld.processClubOrgDailyTick` | method | L550-L704 | private | no | `processClubOrgDailyTick(): void` |
| `FootballWorld.processCareerDailyTick` | method | L706-L890 | private | no | `processCareerDailyTick(): void` |
| `FootballWorld.advanceDay` | method | L896-L1102 | public | yes | `async advanceDay(): Promise<DayAdvanceResult>` |
| `FootballWorld.advanceToNextMatchday` | method | L1107-L1125 | public | yes | `async advanceToNextMatchday(maxDaysAhead: number = 60): Promise<{     daysAdvanced: number;     result: DayAdvanceResult;   }>` |
| `FootballWorld.advanceSeason` | method | L1131-L1277 | public | yes | `async advanceSeason(): Promise<{     season: string;     championClubId: string;     transitions: PromotionRelegationTransition[];   }>` |
| `FootballWorld.getStandings` | method | L1279-L1281 | public | no | `getStandings(competitionId: string): StandingEntry[]` |
| `FootballWorld.serializeWorld` | method | L1286-L1317 | public | no | `serializeWorld(): SerializedWorldState` |
| `FootballWorld.saveWorld` | method | L1322-L1329 | public | yes | `async saveWorld(adapter?: IWorldStorageAdapter): Promise<void>` |
| `FootballWorld.loadWorld` | method | L1334-L1408 | public | yes | `async loadWorld(adapter?: IWorldStorageAdapter): Promise<void>` |
| `FootballWorld.getOrGenerateLineup` | method | L1410-L1507 | private | no | `getOrGenerateLineup(clubId: string): SimPlayer[]` |

#### `packages/engine/src/world/state-normalizer.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `isRecord` | function | L24-L26 | internal | no | `isRecord(val: unknown): val is Record<string, unknown>` |
| `isIsoDateString` | function | L32-L46 | exported | no | `isIsoDateString(val: unknown): val is string` |
| `isValidGranularInjury` | function | L48-L63 | exported | no | `isValidGranularInjury(val: unknown): val is GranularActiveInjury` |
| `isValidLegacyInjury` | function | L65-L86 | exported | no | `isValidLegacyInjury(val: unknown): val is LegacyUnclassifiedInjury` |
| `isValidGranularSuspension` | function | L88-L107 | exported | no | `isValidGranularSuspension(val: unknown): val is GranularActiveSuspension` |
| `isValidLegacySuspension` | function | L109-L131 | exported | no | `isValidLegacySuspension(val: unknown): val is LegacyUnclassifiedSuspension` |
| `WorldStateNormalizer.normalizePlayer` | method | L138-L339 | public | no | `normalizePlayer(rawPlayer: unknown): SimPlayer` |
| `isPlayerSuspendedInCompetition` | function | L358-L425 | exported | no | `isPlayerSuspendedInCompetition(player: SimPlayer, targetCompetitionId?: string): CompetitionSuspensionCheckResult` |
| `isPlayerAvailableForSelection` | function | L431-L469 | exported | no | `isPlayerAvailableForSelection(player: SimPlayer, targetCompetitionId?: string): PlayerSelectionAvailabilityResult` |

#### `packages/engine/src/world/storage-adapter.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `InMemoryStorageAdapter.save` | method | L9-L12 | public | yes | `async save(state: SerializedWorldState): Promise<void>` |
| `InMemoryStorageAdapter.load` | method | L14-L17 | public | yes | `async load(): Promise<SerializedWorldState \| null>` |
| `DelegatedStorageAdapter.constructor` | constructor | L28-L34 | public | no | `constructor(saveFn: (serializedJson: string) => Promise<void>, loadFn: () => Promise<string \| null>)` |
| `DelegatedStorageAdapter.save` | method | L36-L39 | public | yes | `async save(state: SerializedWorldState): Promise<void>` |
| `DelegatedStorageAdapter.load` | method | L41-L45 | public | yes | `async load(): Promise<SerializedWorldState \| null>` |
| `SqliteStorageAdapter.constructor` | constructor | L77-L80 | public | no | `constructor(repo: ISqliteWorldRepository, saveId: string = 'default_save')` |
| `SqliteStorageAdapter.getCurrentVersion` | method | L82-L84 | public | no | `getCurrentVersion(): number \| null` |
| `SqliteStorageAdapter.create` | method | L89-L103 | public | yes | `async create(state: SerializedWorldState, name: string = 'FootballWorld Save'): Promise<{ version: number }>` |
| `SqliteStorageAdapter.save` | method | L109-L180 | public | yes | `async save(state: SerializedWorldState, expectedVersion?: number): Promise<void>` |
| `SqliteStorageAdapter.load` | method | L185-L203 | public | yes | `async load(): Promise<SerializedWorldState \| null>` |

### Module: `engine-tests` (40 symbols)

#### `packages/engine/test/age-integrity.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createTestPlayer` | function | L13-L70 | internal | no | `createTestPlayer(overrides: Partial<SimPlayer> = {}): SimPlayer` |

#### `packages/engine/test/benchmark.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createMockClub` | function | L18-L28 | internal | no | `createMockClub(id: string, name: string, competitionId: string, rep: number = 80): SimClub` |
| `createMockCompetitions` | function | L30-L88 | internal | no | `createMockCompetitions(): { premierLeague: SimCompetition; championship: SimCompetition }` |
| `getClubs` | arrow-function | L417-L422 | internal | no | `getClubs()` |

#### `packages/engine/test/benchmark.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createAttributes` | function | L4-L18 | internal | no | `createAttributes(base: number): PlayerAttributes` |
| `createLineup` | function | L20-L53 | internal | no | `createLineup(clubId: string, name: string, ovr: number): TeamLineup` |
| `runBenchmark` | function | L55-L112 | internal | no | `runBenchmark(n = 500)` |

#### `packages/engine/test/competition-foundation.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createDummyClubIds` | function | L12-L18 | internal | no | `createDummyClubIds(count: number, prefix: string = 'club'): string[]` |

#### `packages/engine/test/competition-lifecycle-edge-cases.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createMockStandings` | function | L13-L25 | internal | no | `createMockStandings(count: number, prefix: string = 'club'): LeagueStandingRecord[]` |

#### `packages/engine/test/competition.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createMockClub` | function | L14-L22 | internal | no | `createMockClub(id: string, name: string, competitionId: string): SimClub` |

#### `packages/engine/test/condition-recovery-fatigue.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createMockPlayer` | function | L12-L41 | internal | no | `createMockPlayer(id: string, condition: number = 100, cumulativeFatigue: number = 0, matchSharpness: number \| null = 80, naturalFitness: nu` |

#### `packages/engine/test/disciplinary-engine.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createMockPlayer` | function | L19-L78 | internal | no | `createMockPlayer(id: string, clubId: string = '11', name: string = 'Test Player'): SimPlayer` |
| `createMockFixture` | function | L80-L98 | internal | no | `createMockFixture(id: string = 'FIX_01', competitionId: string = 'GB1', scheduledDate: string = '2024-08-17T15:00:00.000Z'): Fixture` |

#### `packages/engine/test/injury-lifecycle.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createMockPlayer` | function | L12-L88 | internal | no | `createMockPlayer(id: string, pos: any = 'ST', ovr: number = 78, age: number = 25, proneness: number = 20, naturalFitness: number = 70): SimP` |

#### `packages/engine/test/interactive-match.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `makePlayer` | function | L12-L56 | internal | no | `makePlayer(id: string, name: string, position: any, rating: number = 76): SimPlayer` |
| `makeLineup` | function | L58-L77 | internal | no | `makeLineup(clubId: string, clubName: string): TeamLineup` |
| `normalizeResult` | arrow-function | L122-L122 | internal | no | `normalizeResult(r: any)` |

#### `packages/engine/test/manager-hardening.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createSyntheticSquad` | function | L613-L705 | internal | no | `createSyntheticSquad(clubId: string, baseOvr: number = 80): SimPlayer[]` |

#### `packages/engine/test/manager.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createMockAttributes` | function | L34-L87 | internal | no | `createMockAttributes(base: number = 75): PlayerAttributes` |
| `createMockSquad` | function | L89-L138 | internal | no | `createMockSquad(clubId: string, baseOvr: number = 80): SimPlayer[]` |
| `createTestClub` | function | L140-L150 | internal | no | `createTestClub(id: string, name: string, competitionId: string = 'GB1', reputation: number = 80): SimClub` |
| `homeSubDecider` | arrow-function | L478-L486 | internal | no | `homeSubDecider(snapshot: MatchStateSnapshot)` |

#### `packages/engine/test/match-simulation.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createMockPlayer` | function | L13-L63 | internal | no | `createMockPlayer(id: string, name: string, position: any, rating: number = 75): SimPlayer` |
| `createMockLineup` | function | L65-L89 | internal | no | `createMockLineup(clubId: string, clubName: string, avgRating: number = 78): TeamLineup` |

#### `packages/engine/test/phase-7-career-management.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `makeClubsAndComps` | function | L16-L82 | internal | no | `makeClubsAndComps()` |

#### `packages/engine/test/phase-8-club-infrastructure.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `makeTestAttributes` | function | L19-L35 | internal | no | `makeTestAttributes(base = 65)` |
| `createTestWorld` | function | L37-L103 | internal | no | `createTestWorld(seed = 2025): FootballWorld` |

#### `packages/engine/test/player-progression.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createTestAttributes` | function | L14-L68 | internal | no | `createTestAttributes(overrides: Partial<PlayerAttributes> = {}): PlayerAttributes` |
| `createTestPlayer` | function | L70-L93 | internal | no | `createTestPlayer(id: string, position: Position = 'ST', age: number = 19, potential: number = 88, attrOverrides: Partial<PlayerAttributes> =` |
| `createPerformance` | function | L95-L127 | internal | no | `createPerformance(playerId: string, minutesPlayed: number = 90, rating: number = 7.5): PlayerMatchPerformance` |

#### `packages/engine/test/scouting.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createDummyPlayer` | function | L14-L39 | internal | no | `createDummyPlayer(id: string, name: string, clubId?: string): SimPlayer` |
| `createDummyClubs` | function | L41-L65 | internal | no | `createDummyClubs(): SimClub[]` |

#### `packages/engine/test/simulation.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createMockAttributes` | function | L6-L59 | internal | no | `createMockAttributes(base: number = 80): PlayerAttributes` |
| `createMockLineup` | function | L61-L94 | internal | no | `createMockLineup(clubId: string, name: string, baseOvr: number): TeamLineup` |

#### `packages/engine/test/transfer-validation.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createMockAttrs` | function | L32-L85 | internal | no | `createMockAttrs(base: number = 75): PlayerAttributes` |
| `createMockClub` | function | L87-L108 | internal | no | `createMockClub(id: string, name: string, comp: string = 'GB1', rep: number = 75, balance: number = 50_000_000, transferBudget: number = 20_0` |
| `createMockPlayer` | function | L110-L137 | internal | no | `createMockPlayer(id: string, clubId: string \| undefined, pos: Position = 'CM', ovr: number = 75, pot: number = 78, age: number = 24, wage: ` |

#### `packages/engine/test/transfer.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createMockAttrs` | function | L37-L90 | internal | no | `createMockAttrs(base: number = 75): PlayerAttributes` |
| `createMockPlayer` | function | L92-L122 | internal | no | `createMockPlayer(id: string, clubId: string \| undefined, pos: Position, ovr: number, pot: number, age: number = 24, wage: number = 25000, n` |
| `createMockClub` | function | L124-L145 | internal | no | `createMockClub(id: string, name: string, compId: string = 'GB1', rep: number = 75, balance: number = 50_000_000, transferBudget: number = 25` |

### Module: `pipeline` (33 symbols)

#### `apps/pipeline/downloaders/openfootball.py`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `OpenFootballDownloader.__init__` | method | L23-L25 | public | no | `def __init__(self, output_dir)` |
| `OpenFootballDownloader.download_competition_fixtures` | method | L27-L50 | public | no | `def download_competition_fixtures(self, comp_id, force)` |
| `OpenFootballDownloader.download_all_active` | method | L52-L60 | public | no | `def download_all_active(self, comp_ids)` |

#### `apps/pipeline/downloaders/transfermarkt.py`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `TransfermarktDownloader.__init__` | method | L15-L16 | public | no | `def __init__(self, output_dir)` |
| `TransfermarktDownloader.download_file` | method | L18-L56 | public | no | `def download_file(self, file_key, force)` |
| `TransfermarktDownloader.download_required_tables` | method | L58-L64 | public | no | `def download_required_tables(self, keys, force)` |

#### `apps/pipeline/enrich_candidate_v1.mjs`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `norm` | function | L12-L22 | internal | no | `norm(s)` |
| `countryMatches` | function | L33-L40 | internal | no | `countryMatches(dbCountry, wdCountry)` |

#### `apps/pipeline/exporters/sqlite_exporter.py`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `SQLiteExporter.__init__` | method | L179-L181 | public | no | `def __init__(self, db_path)` |
| `SQLiteExporter.export` | method | L183-L227 | public | no | `def export(self, df_competitions, df_stadiums, df_clubs, df_players, df_attributes, df_positions, df_fixtures)` |

#### `apps/pipeline/main.py`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `run_pipeline` | function | L21-L107 | exported | no | `def run_pipeline(scope, force_download)` |

#### `apps/pipeline/normalizers/fixture_normalizer.py`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `FixtureNormalizer.__init__` | method | L124-L125 | public | no | `def __init__(self, raw_of_dir)` |
| `FixtureNormalizer.normalize_fixtures` | method | L127-L205 | public | no | `def normalize_fixtures(self, df_clubs)` |

#### `apps/pipeline/normalizers/ingest_core.py`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `NormalizationEngine.__init__` | method | L51-L54 | public | no | `def __init__(self, raw_dir, processed_dir)` |
| `NormalizationEngine.normalize_competitions` | method | L56-L102 | public | no | `def normalize_competitions(self, df_raw)` |
| `NormalizationEngine.normalize_clubs_and_stadiums` | method | L104-L175 | public | no | `def normalize_clubs_and_stadiums(self, df_clubs_raw, active_comp_ids)` |
| `NormalizationEngine.normalize_players_and_attributes` | method | L177-L331 | public | no | `def normalize_players_and_attributes(self, df_players_raw, df_appearances_raw, active_club_ids)` |

#### `apps/pipeline/normalizers/mod_manager.py`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `DataPackManager.__init__` | method | L22-L23 | public | no | `def __init__(self, db_path)` |
| `DataPackManager.export_club_datapack` | method | L25-L66 | public | no | `def export_club_datapack(self, club_id, output_path)` |
| `DataPackManager.import_datapack` | method | L68-L115 | public | no | `def import_datapack(self, pack_path)` |

#### `apps/pipeline/registry.py`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ProvenanceRegistry.compute_sha256` | method | L59-L65 | public | no | `def compute_sha256(file_path)` |
| `ProvenanceRegistry.create_record` | method | L68-L97 | public | no | `def create_record(source_key, file_path, records_count, data_quality_score, extra_metadata)` |
| `ProvenanceRegistry.export_manifest` | method | L100-L110 | public | no | `def export_manifest(provenance_records)` |

#### `apps/pipeline/synthesizers/rating_engine.py`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `RatingSynthesizer.calculate_base_ovr` | method | L86-L141 | public | no | `def calculate_base_ovr(market_value_eur, comp_id, minutes_played, goals, assists, appearances, position, age)` |
| `RatingSynthesizer.calculate_potential` | method | L144-L159 | public | no | `def calculate_potential(base_ovr, age, is_elite_prospect)` |
| `RatingSynthesizer.synthesize_attributes` | method | L162-L260 | public | no | `def synthesize_attributes(cls, base_ovr, position, goals, assists, yellow_cards, red_cards, seed)` |

#### `apps/pipeline/tests/test_pipeline.py`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `test_provenance_sources_registered` | function | L14-L22 | exported | no | `def test_provenance_sources_registered()` |
| `test_rating_synthesizer_ovr_bounds` | function | L25-L56 | exported | no | `def test_rating_synthesizer_ovr_bounds()` |
| `test_attribute_synthesis_bounds_and_roles` | function | L59-L91 | exported | no | `def test_attribute_synthesis_bounds_and_roles()` |
| `test_sqlite_database_quality_and_fk_integrity` | function | L94-L107 | exported | no | `def test_sqlite_database_quality_and_fk_integrity()` |
| `test_datapack_import_export` | function | L110-L122 | exported | no | `def test_datapack_import_export(tmp_path)` |

#### `apps/pipeline/validators/data_validator.py`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `DataQualityValidator.__init__` | method | L14-L15 | public | no | `def __init__(self, db_path)` |
| `DataQualityValidator.run_full_validation` | method | L17-L130 | public | no | `def run_full_validation(self)` |

### Module: `web-api` (74 symbols)

#### `apps/web/src/app/api/careers/[saveId]/_phase7Error.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `handlePhase7ApiError` | function | L4-L38 | exported | no | `handlePhase7ApiError(error: any, fallbackMessage: string)` |

#### `apps/web/src/app/api/careers/[saveId]/academy/promote/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L5-L21 | exported | yes | `async POST(req: Request, { params }: { params: Promise<{ saveId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/academy/release/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L5-L20 | exported | yes | `async POST(req: Request, { params }: { params: Promise<{ saveId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/academy/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L5-L16 | exported | yes | `async GET(_req: Request, { params }: { params: Promise<{ saveId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/advance-day/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L6-L45 | exported | yes | `async POST(request: NextRequest, { params }: { params: { saveId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/board/contract/respond/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L5-L25 | exported | yes | `async POST(req: Request, { params }: { params: Promise<{ saveId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/board/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L5-L16 | exported | yes | `async GET(_req: Request, { params }: { params: Promise<{ saveId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/dashboard/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L6-L22 | exported | yes | `async GET(_request: NextRequest, { params }: { params: { saveId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/finances/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L5-L16 | exported | yes | `async GET(_req: Request, { params }: { params: Promise<{ saveId: string }> })` |
| `POST` | function | L18-L33 | exported | yes | `async POST(req: Request, { params }: { params: Promise<{ saveId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/inbox/[messageId]/read/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L5-L17 | exported | yes | `async POST(req: Request, { params }: { params: Promise<{ saveId: string; messageId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/inbox/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L5-L16 | exported | yes | `async GET(_req: Request, { params }: { params: Promise<{ saveId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/infrastructure/request/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L5-L24 | exported | yes | `async POST(req: Request, { params }: { params: Promise<{ saveId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/infrastructure/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L5-L16 | exported | yes | `async GET(_req: Request, { params }: { params: Promise<{ saveId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/jobs/[vacancyId]/apply/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L5-L17 | exported | yes | `async POST(req: Request, { params }: { params: Promise<{ saveId: string; vacancyId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/jobs/offers/[offerId]/respond/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L5-L26 | exported | yes | `async POST(req: Request, { params }: { params: Promise<{ saveId: string; offerId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/jobs/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L5-L16 | exported | yes | `async GET(_req: Request, { params }: { params: Promise<{ saveId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/lineup/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `PUT` | function | L5-L40 | exported | yes | `async PUT(request: Request, { params }: { params: { saveId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/manager/resign/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L5-L17 | exported | yes | `async POST(req: Request, { params }: { params: Promise<{ saveId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/manager/retire/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L5-L17 | exported | yes | `async POST(req: Request, { params }: { params: Promise<{ saveId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/manager/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L5-L16 | exported | yes | `async GET(_req: Request, { params }: { params: Promise<{ saveId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/matchday/[fixtureId]/availability/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L4-L21 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matchday/[fixtureId]/opponent-report/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L4-L21 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matchday/[fixtureId]/preparation/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L4-L21 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |
| `PUT` | function | L23-L51 | exported | yes | `async PUT(request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matchday/[fixtureId]/ready/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L4-L30 | exported | yes | `async POST(request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matchday/[fixtureId]/validate/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L4-L21 | exported | yes | `async POST(_request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matchday/next/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L4-L18 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/events/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L4-L22 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/post-match/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L4-L64 | exported | yes | `async POST(request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |
| `PATCH` | function | L66-L99 | exported | yes | `async PATCH(request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |
| `GET` | function | L101-L122 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/report/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L4-L22 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L4-L23 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/session/_error.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `handleSessionError` | function | L4-L72 | exported | yes | `async handleSessionError(error: any, saveId: string, fixtureId: string)` |

#### `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/session/advance/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L12-L37 | exported | yes | `async POST(request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/session/complete/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L11-L35 | exported | yes | `async POST(request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/session/continue/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L11-L35 | exported | yes | `async POST(request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/session/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L7-L17 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |
| `POST` | function | L19-L29 | exported | yes | `async POST(_request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/session/skip-halftime/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L11-L35 | exported | yes | `async POST(request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/session/substitute/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L20-L45 | exported | yes | `async POST(request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/session/tactics/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `PATCH` | function | L23-L48 | exported | yes | `async PATCH(request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/simulate/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L4-L38 | exported | yes | `async POST(_request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/simulation-status/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L4-L31 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/statistics/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L4-L22 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string; fixtureId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/players/[playerId]/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L6-L33 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string; playerId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L6-L27 | exported | yes | `async GET(_request: NextRequest, { params }: { params: { saveId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/scouting/assign/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L4-L34 | exported | yes | `async POST(request: Request, { params }: { params: { saveId: string } })` |
| `DELETE` | function | L36-L60 | exported | yes | `async DELETE(request: Request, { params }: { params: { saveId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/scouting/network/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L4-L18 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/scouting/players/[playerId]/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L4-L18 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string; playerId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/scouting/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L4-L49 | exported | yes | `async GET(request: Request, { params }: { params: { saveId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/scouting/shortlist/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L4-L18 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string } })` |
| `POST` | function | L20-L41 | exported | yes | `async POST(request: Request, { params }: { params: { saveId: string } })` |
| `DELETE` | function | L43-L64 | exported | yes | `async DELETE(request: Request, { params }: { params: { saveId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/squad/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L4-L18 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/staff/[staffId]/release/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L5-L19 | exported | yes | `async POST(req: Request, { params }: { params: Promise<{ saveId: string; staffId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/staff/[staffId]/renew/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L5-L21 | exported | yes | `async POST(req: Request, { params }: { params: Promise<{ saveId: string; staffId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/staff/hire/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L5-L22 | exported | yes | `async POST(req: Request, { params }: { params: Promise<{ saveId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/staff/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L5-L16 | exported | yes | `async GET(_req: Request, { params }: { params: Promise<{ saveId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/tactics/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L5-L19 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string } })` |
| `PUT` | function | L21-L49 | exported | yes | `async PUT(request: Request, { params }: { params: { saveId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/training/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L5-L16 | exported | yes | `async GET(_req: Request, { params }: { params: Promise<{ saveId: string }> })` |
| `POST` | function | L18-L34 | exported | yes | `async POST(req: Request, { params }: { params: Promise<{ saveId: string }> })` |

#### `apps/web/src/app/api/careers/[saveId]/transfers/contracts/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L4-L43 | exported | yes | `async POST(request: Request, { params }: { params: { saveId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/transfers/finalize/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L4-L25 | exported | yes | `async POST(request: Request, { params }: { params: { saveId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/transfers/offers/[offerId]/respond/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L4-L44 | exported | yes | `async POST(request: Request, { params }: { params: { saveId: string; offerId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/transfers/offers/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `POST` | function | L4-L49 | exported | yes | `async POST(request: Request, { params }: { params: { saveId: string } })` |

#### `apps/web/src/app/api/careers/[saveId]/transfers/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L4-L18 | exported | yes | `async GET(_request: Request, { params }: { params: { saveId: string } })` |

#### `apps/web/src/app/api/careers/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L7-L17 | exported | yes | `async GET()` |
| `POST` | function | L19-L39 | exported | yes | `async POST(request: NextRequest)` |

#### `apps/web/src/app/api/clubs/[clubId]/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L6-L31 | exported | yes | `async GET(_request: NextRequest, { params }: { params: { clubId: string } })` |

#### `apps/web/src/app/api/clubs/route.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GET` | function | L7-L36 | exported | yes | `async GET(request: NextRequest)` |

### Module: `web-components` (39 symbols)

#### `apps/web/src/components/club/ClubBrowser.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ClubBrowser` | function | L16-L375 | exported | no | `ClubBrowser({   selectedClub,   onSelectClub,   onBack,   onNext, }: ClubBrowserProps)` |
| `fetchClubs` | arrow-function | L40-L67 | internal | no | `fetchClubs()` |
| `handleSearchSubmit` | arrow-function | L73-L77 | internal | no | `handleSearchSubmit(e: React.FormEvent)` |

#### `apps/web/src/components/club/ClubDetailModal.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ClubDetailModal` | function | L15-L235 | exported | no | `ClubDetailModal({ clubId, onClose, onSelectClub }: ClubDetailModalProps)` |

#### `apps/web/src/components/dashboard/ActivityFeed.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ActivityFeed` | function | L16-L97 | exported | no | `ActivityFeed({ activities }: ActivityFeedProps)` |
| `getIcon` | arrow-function | L33-L44 | internal | no | `getIcon(type: string)` |

#### `apps/web/src/components/dashboard/FinancesWidget.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `FinancesWidget` | function | L14-L95 | exported | no | `FinancesWidget({ finances }: FinancesWidgetProps)` |

#### `apps/web/src/components/dashboard/Header.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `DashboardHeader` | function | L30-L120 | exported | no | `DashboardHeader({   club,   manager,   leaguePosition,   totalTeams,   isAdvancing,   onAdvanceDay, }: HeaderProps)` |

#### `apps/web/src/components/dashboard/NextMatchCard.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `NextMatchCard` | function | L33-L195 | exported | no | `NextMatchCard({ nextFixture, userClub, saveId }: NextMatchCardProps)` |

#### `apps/web/src/components/dashboard/SquadConditionWidget.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `SquadConditionWidget` | function | L28-L147 | exported | no | `SquadConditionWidget({ squadCondition }: SquadConditionWidgetProps)` |

#### `apps/web/src/components/dashboard/StandingsWidget.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `StandingsWidget` | function | L10-L137 | exported | no | `StandingsWidget({ standings, competitionName }: StandingsWidgetProps)` |

#### `apps/web/src/components/layout/Navbar.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `Navbar` | function | L44-L399 | exported | no | `Navbar({ manager, club, calendar, saveId }: NavbarProps)` |

#### `apps/web/src/components/manager/ManagerForm.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ManagerForm` | function | L16-L156 | exported | no | `ManagerForm({   name,   nationality,   philosophy,   errors,   onChange,   onNext, }: ManagerFormProps)` |
| `handleSubmit` | arrow-function | L24-L27 | internal | no | `handleSubmit(e: React.FormEvent)` |

#### `apps/web/src/components/matchday/AssistantManagerPanel.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `AssistantManagerPanel` | function | L37-L118 | exported | no | `AssistantManagerPanel({   intelligence,   isSubmitting,   onApplyTactics,   onApplySubstitutions, }: AssistantManagerPanelProps)` |

#### `apps/web/src/components/matchday/MatchHeader.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `MatchHeader` | function | L50-L235 | exported | no | `MatchHeader({   saveId,   fixture,   managedClub,   opponent,   preparationStatus, }: MatchHeaderProps)` |
| `getStatusBadge` | arrow-function | L57-L89 | internal | no | `getStatusBadge()` |

#### `apps/web/src/components/matchday/MatchPitchView.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `getFormationCoords` | function | L34-L58 | internal | no | `getFormationCoords(formation: string, count: number, isHome: boolean): Array<{ x: number; y: number }>` |
| `MatchPitchView` | function | L60-L193 | exported | no | `MatchPitchView({   homeClubName,   awayClubName,   homeFormation,   awayFormation,   homePlayers,   awayPlayers,   homePossessionPct,   last` |

#### `apps/web/src/components/matchday/MatchdayTacticsAndLineup.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `MatchdayTacticsAndLineup` | function | L126-L596 | exported | no | `MatchdayTacticsAndLineup({   preparation,   squadPlayers,   isSaving,   onSave, }: MatchdayTacticsAndLineupProps)` |
| `handleSwapStarter` | arrow-function | L155-L180 | internal | no | `handleSwapStarter(slotId: string, newPlayerId: string)` |
| `handleToggleBench` | arrow-function | L182-L189 | internal | no | `handleToggleBench(playerId: string)` |
| `handleRoleChange` | arrow-function | L191-L195 | internal | no | `handleRoleChange(slotId: string, role: string)` |
| `handleSave` | arrow-function | L197-L214 | internal | no | `handleSave()` |

#### `apps/web/src/components/matchday/OpponentIntelligenceCard.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `OpponentIntelligenceCard` | function | L11-L209 | exported | no | `OpponentIntelligenceCard({ briefing }: OpponentIntelligenceCardProps)` |
| `getGradeBadge` | arrow-function | L20-L33 | internal | no | `getGradeBadge(grade: string)` |
| `getDangerBadge` | arrow-function | L35-L44 | internal | no | `getDangerBadge(danger: string)` |

#### `apps/web/src/components/matchday/PreMatchValidationPanel.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `PreMatchValidationPanel` | function | L30-L224 | exported | no | `PreMatchValidationPanel({   validation,   preparationStatus,   isValidating,   isMarkingReady,   onValidate,   onMarkReady,   saveId,   fixt` |

#### `apps/web/src/components/matchday/SquadAvailabilityAudit.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `SquadAvailabilityAudit` | function | L29-L203 | exported | no | `SquadAvailabilityAudit({   summary,   players,   onSelectPlayer, }: SquadAvailabilityAuditProps)` |

#### `apps/web/src/components/matchday/TacticalControlsDrawer.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `TacticalControlsDrawer` | function | L48-L279 | exported | no | `TacticalControlsDrawer({   tactics,   activePlayers,   benchPlayers,   subsUsed,   maxSubs,   windowsUsed,   maxWindows,   isPausedAtBreak, ` |
| `handleQueueSub` | arrow-function | L76-L82 | internal | no | `handleQueueSub()` |
| `handleCommitSubs` | arrow-function | L84-L88 | internal | yes | `async handleCommitSubs()` |

#### `apps/web/src/components/shared/ClubBadge.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ClubBadge` | function | L12-L41 | exported | no | `ClubBadge({   name,   shortName,   primaryColor = '#1e293b',   secondaryColor = '#f8fafc',   size = 'md',   className = '', }: ClubBadgeProp` |

#### `apps/web/src/components/shared/FormBadge.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `FormBadge` | function | L9-L26 | exported | no | `FormBadge({ result, score, opponent }: FormBadgeProps)` |

#### `apps/web/src/components/shared/RatingBadge.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `RatingBadge` | function | L10-L22 | exported | no | `RatingBadge({ rating, label, size = 'md' }: RatingBadgeProps)` |

#### `apps/web/src/components/squad/PlayerProfileModal.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `PlayerProfileModal` | function | L14-L386 | exported | no | `PlayerProfileModal({ player, onClose }: PlayerProfileModalProps)` |
| `renderAttributeBar` | arrow-function | L19-L50 | internal | no | `renderAttributeBar(name: string, value: number)` |

#### `apps/web/src/components/tactics/PitchBoard.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `PitchBoard` | function | L103-L210 | exported | no | `PitchBoard({   formation,   starters,   captainId,   selectedPlayerId,   onSelectSlot,   onRoleChange, }: PitchBoardProps)` |

#### `apps/web/src/components/tactics/TacticalInstructionsPanel.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `TacticalInstructionsPanel` | function | L22-L205 | exported | no | `TacticalInstructionsPanel({ tactics, onChange }: TacticalInstructionsPanelProps)` |

### Module: `web-config` (6 symbols)

#### `apps/web/src/lib/formatting.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `formatCurrency` | function | L1-L15 | exported | no | `formatCurrency(amount: number \| bigint \| undefined \| null): string` |
| `formatNumber` | function | L19-L22 | exported | no | `formatNumber(val: number \| bigint \| undefined \| null): string` |
| `formatDate` | function | L24-L33 | exported | no | `formatDate(dateString: string \| Date \| undefined \| null): string` |
| `formatDateTime` | function | L35-L47 | exported | no | `formatDateTime(dateString: string \| Date \| undefined \| null): string` |
| `getConditionColor` | function | L49-L54 | exported | no | `getConditionColor(condition: number): string` |
| `getRatingColor` | function | L56-L61 | exported | no | `getRatingColor(rating: number): string` |

### Module: `web-pages` (83 symbols)

#### `apps/web/src/app/career/[saveId]/academy/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `AcademyPage` | function | L8-L193 | exported | no | `AcademyPage()` |
| `load` | arrow-function | L18-L31 | internal | yes | `async load()` |
| `handlePromote` | arrow-function | L37-L56 | internal | yes | `async handlePromote(player: any)` |
| `handleRelease` | arrow-function | L58-L77 | internal | yes | `async handleRelease(player: any)` |

#### `apps/web/src/app/career/[saveId]/board/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `BoardRoomPage` | function | L8-L253 | exported | no | `BoardRoomPage()` |
| `load` | arrow-function | L21-L38 | internal | yes | `async load()` |
| `handleRenewal` | arrow-function | L44-L68 | internal | yes | `async handleRenewal(action: 'ACCEPT' \| 'REJECT' \| 'COUNTER')` |
| `handleResign` | arrow-function | L70-L86 | internal | yes | `async handleResign()` |

#### `apps/web/src/app/career/[saveId]/dashboard/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `CareerDashboardPage` | function | L15-L316 | exported | no | `CareerDashboardPage()` |
| `fetchDashboardData` | arrow-function | L26-L40 | internal | yes | `async fetchDashboardData()` |
| `handleAdvanceDay` | arrow-function | L48-L79 | internal | yes | `async handleAdvanceDay()` |

#### `apps/web/src/app/career/[saveId]/finances/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `FinancesPage` | function | L8-L270 | exported | no | `FinancesPage()` |
| `load` | arrow-function | L19-L35 | internal | yes | `async load()` |
| `handleUpdateTicketPrice` | arrow-function | L41-L64 | internal | yes | `async handleUpdateTicketPrice(e: React.FormEvent)` |

#### `apps/web/src/app/career/[saveId]/inbox/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `CareerInboxPage` | function | L8-L126 | exported | no | `CareerInboxPage()` |
| `load` | arrow-function | L17-L26 | internal | yes | `async load()` |
| `markRead` | arrow-function | L32-L44 | internal | yes | `async markRead(messageId: string)` |

#### `apps/web/src/app/career/[saveId]/infrastructure/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `InfrastructurePage` | function | L8-L233 | exported | no | `InfrastructurePage()` |
| `load` | arrow-function | L18-L31 | internal | yes | `async load()` |
| `submitRequest` | arrow-function | L37-L56 | internal | yes | `async submitRequest(payload: any)` |

#### `apps/web/src/app/career/[saveId]/jobs/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `JobCentrePage` | function | L8-L241 | exported | no | `JobCentrePage()` |
| `load` | arrow-function | L21-L42 | internal | yes | `async load()` |
| `handleApply` | arrow-function | L48-L67 | internal | yes | `async handleApply(vacancyId: string)` |
| `handleOfferResponse` | arrow-function | L69-L97 | internal | yes | `async handleOfferResponse(offerId: string, action: 'ACCEPT' \| 'REJECT' \| 'COUNTER')` |

#### `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/live/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `MatchLiveSimulationPage` | function | L109-L1253 | exported | no | `MatchLiveSimulationPage()` |
| `executePostMatchProcessing` | arrow-function | L145-L162 | internal | yes | `async executePostMatchProcessing()` |
| `init` | function | L166-L238 | internal | yes | `async init()` |
| `handleSessionResponse` | arrow-function | L245-L266 | internal | yes | `async handleSessionResponse(json: any)` |
| `callSessionEndpoint` | arrow-function | L268-L297 | internal | yes | `async callSessionEndpoint(endpoint: string, method: 'POST' \| 'PATCH', body?: any)` |
| `handleStartLiveMatch` | arrow-function | L353-L374 | internal | yes | `async handleStartLiveMatch()` |
| `handleStartSimulation` | arrow-function | L377-L406 | internal | yes | `async handleStartSimulation()` |
| `handleBeforeUnload` | arrow-function | L413-L416 | internal | no | `handleBeforeUnload(e: BeforeUnloadEvent)` |

#### `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `MatchdayPreparationPage` | function | L31-L379 | exported | no | `MatchdayPreparationPage()` |
| `loadData` | arrow-function | L50-L80 | internal | yes | `async loadData()` |
| `handleSavePreparation` | arrow-function | L88-L113 | internal | yes | `async handleSavePreparation(updatedFields: any)` |
| `handleValidate` | arrow-function | L115-L138 | internal | yes | `async handleValidate()` |
| `handleMarkReady` | arrow-function | L140-L163 | internal | yes | `async handleMarkReady()` |

#### `apps/web/src/app/career/[saveId]/profile/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ManagerProfilePage` | function | L8-L162 | exported | no | `ManagerProfilePage()` |
| `load` | arrow-function | L17-L30 | internal | yes | `async load()` |
| `handleRetire` | arrow-function | L36-L53 | internal | yes | `async handleRetire()` |

#### `apps/web/src/app/career/[saveId]/scouting/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ScoutingPage` | function | L28-L1157 | exported | no | `ScoutingPage()` |
| `fetchMetadata` | arrow-function | L80-L94 | internal | yes | `async fetchMetadata()` |
| `handleToggleShortlist` | arrow-function | L171-L192 | internal | yes | `async handleToggleShortlist(player: MaskedPlayerProfile, isCurrentlyShortlisted: boolean)` |
| `handleOpenDetail` | arrow-function | L195-L208 | internal | yes | `async handleOpenDetail(playerId: string)` |
| `handleAssignScout` | arrow-function | L211-L234 | internal | yes | `async handleAssignScout()` |
| `handleCancelAssignment` | arrow-function | L237-L247 | internal | yes | `async handleCancelAssignment(assignmentId: string)` |
| `handleSubmitOffer` | arrow-function | L250-L275 | internal | yes | `async handleSubmitOffer()` |

#### `apps/web/src/app/career/[saveId]/squad/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `SquadPage` | function | L26-L517 | exported | no | `SquadPage()` |
| `fetchSquad` | arrow-function | L46-L61 | internal | yes | `async fetchSquad()` |
| `handleInspectPlayer` | arrow-function | L69-L81 | internal | yes | `async handleInspectPlayer(playerId: string)` |

#### `apps/web/src/app/career/[saveId]/staff/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `StaffPage` | function | L8-L253 | exported | no | `StaffPage()` |
| `load` | arrow-function | L18-L31 | internal | yes | `async load()` |
| `handleHire` | arrow-function | L37-L61 | internal | yes | `async handleHire(candidate: any)` |
| `handleRelease` | arrow-function | L63-L82 | internal | yes | `async handleRelease(staffMember: any)` |
| `handleRenew` | arrow-function | L84-L107 | internal | yes | `async handleRenew(staffMember: any)` |

#### `apps/web/src/app/career/[saveId]/tactics/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `TacticsPage` | function | L31-L645 | exported | no | `TacticsPage()` |
| `fetchTactics` | arrow-function | L58-L79 | internal | yes | `async fetchTactics()` |
| `handleFormationChange` | arrow-function | L88-L123 | internal | yes | `async handleFormationChange(formation: Formation)` |
| `handleTacticsChange` | arrow-function | L126-L133 | internal | no | `handleTacticsChange(updated: Partial<TacticalSetup>)` |
| `handleRoleChange` | arrow-function | L136-L144 | internal | no | `handleRoleChange(playerId: string, role: string)` |
| `handleSelectSlot` | arrow-function | L147-L157 | internal | no | `handleSelectSlot(starter: StartingPlayerSlotDto)` |
| `handleSelectSubstitute` | arrow-function | L159-L167 | internal | no | `handleSelectSubstitute(sub: SquadPlayerDto, idx: number)` |
| `handleSelectSquadPlayer` | arrow-function | L169-L198 | internal | no | `handleSelectSquadPlayer(player: SquadPlayerDto)` |
| `executeSwap` | arrow-function | L200-L297 | internal | no | `executeSwap(targetPlayer: StartingPlayerSlotDto \| SquadPlayerDto)` |
| `handleSaveLineup` | arrow-function | L300-L354 | internal | yes | `async handleSaveLineup()` |
| `handleAutoPick` | arrow-function | L357-L369 | internal | yes | `async handleAutoPick()` |

#### `apps/web/src/app/career/[saveId]/training/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `TrainingPage` | function | L12-L236 | exported | no | `TrainingPage()` |
| `load` | arrow-function | L23-L39 | internal | yes | `async load()` |
| `handleSaveSchedule` | arrow-function | L45-L64 | internal | yes | `async handleSaveSchedule()` |
| `handleUpdatePlayerFocus` | arrow-function | L66-L88 | internal | yes | `async handleUpdatePlayerFocus(playerId: string, focus: string, intensity: string)` |

#### `apps/web/src/app/career/[saveId]/transfers/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `TransfersPage` | function | L26-L947 | exported | no | `TransfersPage()` |
| `handleOfferResponse` | arrow-function | L80-L102 | internal | yes | `async handleOfferResponse(offer: EnrichedTransferOfferDto, action: 'ACCEPT' \| 'REJECT')` |
| `handleCounterSubmit` | arrow-function | L105-L131 | internal | yes | `async handleCounterSubmit()` |
| `handleContractSubmit` | arrow-function | L134-L161 | internal | yes | `async handleContractSubmit()` |
| `handleFinalizeTransfer` | arrow-function | L164-L185 | internal | yes | `async handleFinalizeTransfer(offerId: string)` |

#### `apps/web/src/app/career/new/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `NewCareerPage` | function | L13-L351 | exported | no | `NewCareerPage()` |
| `handleManagerFormChange` | arrow-function | L31-L43 | internal | no | `handleManagerFormChange(field: string, value: string)` |
| `validateManagerStep` | arrow-function | L45-L66 | internal | no | `validateManagerStep()` |
| `handleNextToClub` | arrow-function | L68-L72 | internal | no | `handleNextToClub()` |
| `handleNextToConfirmation` | arrow-function | L74-L77 | internal | no | `handleNextToConfirmation()` |
| `handleInitializeCareer` | arrow-function | L79-L108 | internal | yes | `async handleInitializeCareer()` |

#### `apps/web/src/app/layout.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `RootLayout` | function | L9-L21 | exported | no | `RootLayout({   children, }: {   children: React.ReactNode; })` |

#### `apps/web/src/app/page.tsx`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `HomePage` | function | L21-L207 | exported | no | `HomePage()` |

### Module: `web-server` (107 symbols)

#### `apps/web/src/server/engine/world-loader.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `WorldDataLoader.loadPristineWorldData` | method | L23-L222 | public | yes | `async loadPristineWorldData(): Promise<LoadedEngineData>` |
| `WorldDataLoader.createFreshWorld` | method | L227-L266 | public | yes | `async createFreshWorld(seed: number = 1337): Promise<FootballWorld>` |

#### `apps/web/src/server/services/academy.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `AcademyService.getAcademyOverview` | method | L5-L64 | public | yes | `async getAcademyOverview(saveId: string)` |
| `AcademyService.promotePlayer` | method | L66-L109 | public | yes | `async promotePlayer(saveId: string, params: { playerId: string; weeklyWageEur?: number; expectedVersion?: number })` |
| `AcademyService.releasePlayer` | method | L111-L151 | public | yes | `async releasePlayer(saveId: string, params: { playerId: string; expectedVersion?: number })` |

#### `apps/web/src/server/services/board.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `BoardService.getBoardState` | method | L5-L26 | public | yes | `async getBoardState(saveId: string)` |
| `BoardService.respondToRenewalOffer` | method | L28-L115 | public | yes | `async respondToRenewalOffer(saveId: string, action: 'ACCEPT' \| 'REJECT' \| 'COUNTER', params?: { requestedWeeklyWageEur?: number; requested` |

#### `apps/web/src/server/services/career.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `safeJsonStringify` | function | L51-L55 | internal | no | `safeJsonStringify(obj: any): string` |
| `CareerService.requireClubId` | method | L64-L69 | public | no | `requireClubId(metadata: CareerMetadata): string` |
| `CareerService.assertNoActiveMatchOrPostMatch` | method | L75-L116 | public | yes | `async assertNoActiveMatchOrPostMatch(saveId: string): Promise<void>` |
| `CareerService.createCareer` | method | L121-L250 | public | yes | `async createCareer(dto: CreateCareerDto): Promise<CareerInitResult>` |
| `CareerService.loadCareerWorld` | method | L255-L298 | public | yes | `async loadCareerWorld(saveId: string): Promise<{ world: FootballWorld; metadata: CareerMetadata; version: number }>` |
| `CareerService.saveCareerWorld` | method | L303-L394 | public | yes | `async saveCareerWorld(saveId: string, world: FootballWorld, metadata: CareerMetadata, expectedVersion?: number, options?: { requireNoActiveM` |
| `CareerService.commitEmploymentMutation` | method | L400-L445 | public | yes | `async commitEmploymentMutation(saveId: string, world: FootballWorld, metadata: CareerMetadata, expectedVersion: number): Promise<{ version: ` |
| `CareerService.advanceCareerDay` | method | L450-L537 | public | yes | `async advanceCareerDay(saveId: string, expectedVersion?: number): Promise<{     success: boolean;     currentDate: string;     currentSeason` |
| `CareerService.listCareers` | method | L542-L595 | public | yes | `async listCareers(): Promise<CareerSaveSummary[]>` |
| `releaseLock` | arrow-function | L315-L315 | internal | no | `releaseLock()` |
| `releaseLock` | arrow-function | L410-L410 | internal | no | `releaseLock()` |
| `releaseLock` | arrow-function | L465-L465 | internal | no | `releaseLock()` |

#### `apps/web/src/server/services/club.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ClubService.listClubs` | method | L78-L203 | public | yes | `async listClubs(query: ClubQueryDto): Promise<ClubListResult>` |
| `ClubService.getClubDetails` | method | L205-L288 | public | yes | `async getClubDetails(clubId: string): Promise<ClubDetailResult \| null>` |

#### `apps/web/src/server/services/dashboard.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `DashboardService.getDashboardData` | method | L102-L375 | public | yes | `async getDashboardData(saveId: string): Promise<DashboardData>` |
| `DashboardService.calculateRecentForm` | method | L377-L403 | private | no | `calculateRecentForm(fixtures: any[], targetClubId: string, allClubs: any[]): Array<{ result: 'W' \| 'D' \| 'L'; score: string; opponentShort` |

#### `apps/web/src/server/services/finances.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `FinancesService.getVerifiedStadiumCapacity` | method | L6-L12 | private | yes | `async getVerifiedStadiumCapacity(clubId: string): Promise<number \| undefined>` |
| `FinancesService.getFinancesOverview` | method | L14-L116 | public | yes | `async getFinancesOverview(saveId: string)` |
| `FinancesService.updateTicketPricing` | method | L118-L140 | public | yes | `async updateTicketPricing(saveId: string, params: { ticketPriceEur: number; expectedVersion?: number })` |

#### `apps/web/src/server/services/inbox.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `InboxService.getInbox` | method | L5-L18 | public | yes | `async getInbox(saveId: string)` |
| `InboxService.markRead` | method | L20-L44 | public | yes | `async markRead(saveId: string, messageId: string, expectedVersion?: number)` |

#### `apps/web/src/server/services/infrastructure.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `InfrastructureService.getVerifiedStadiumInfo` | method | L7-L13 | private | yes | `async getVerifiedStadiumInfo(clubId: string)` |
| `InfrastructureService.getInfrastructureOverview` | method | L15-L66 | public | yes | `async getInfrastructureOverview(saveId: string)` |
| `InfrastructureService.submitBoardRequest` | method | L68-L129 | public | yes | `async submitBoardRequest(saveId: string, params: {       type: BoardRequestType;       facilityType?: FacilityType;       requestedAmountEur` |

#### `apps/web/src/server/services/interactive-match.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `safeJsonStringify` | function | L39-L43 | internal | no | `safeJsonStringify(obj: any): string` |
| `hashRequestPayload` | function | L45-L50 | internal | no | `hashRequestPayload(op: string, payload: unknown): string` |
| `checkIdempotentRequest` | function | L52-L69 | internal | yes | `async checkIdempotentRequest(saveId: string, fixtureId: string, requestId: string \| undefined, op: string, payload: unknown): Promise<Inter` |
| `persistIdempotentResponse` | function | L71-L88 | internal | yes | `async persistIdempotentResponse(saveId: string, fixtureId: string, requestId: string \| undefined, op: string, payload: unknown, response: I` |
| `InteractiveMatchService.inspectSession` | method | L94-L150 | public | yes | `async inspectSession(saveId: string, fixtureId: string): Promise<InteractiveSessionResponse>` |
| `InteractiveMatchService.startOrResumeSession` | method | L155-L345 | public | yes | `async startOrResumeSession(saveId: string, fixtureId: string): Promise<InteractiveSessionResponse>` |
| `InteractiveMatchService.loadForCommand` | method | L347-L362 | private | yes | `async loadForCommand(saveId: string, fixtureId: string)` |
| `InteractiveMatchService.buildAICallbacks` | method | L364-L379 | private | no | `buildAICallbacks(world: any, managedClubId: string, homeClubId: string, awayClubId: string): AIInMatchCallbacks` |
| `InteractiveMatchService.finalizeCompletedSession` | method | L381-L481 | private | yes | `async finalizeCompletedSession(saveId: string, fixtureId: string, session: InteractiveMatchSession, expectedSessionVersion: number, baseWorl` |
| `InteractiveMatchService.persistSessionStep` | method | L483-L519 | private | yes | `async persistSessionStep(saveId: string, fixtureId: string, session: InteractiveMatchSession, expectedVersion: number, baseWorldVersion: num` |
| `InteractiveMatchService.advanceSession` | method | L521-L553 | public | yes | `async advanceSession(saveId: string, fixtureId: string, minutes: number, expectedVersion: number, requestId?: string): Promise<InteractiveSe` |
| `InteractiveMatchService.continueFromBreak` | method | L555-L586 | public | yes | `async continueFromBreak(saveId: string, fixtureId: string, expectedVersion: number, requestId?: string): Promise<InteractiveSessionResponse>` |
| `InteractiveMatchService.skipToHalfTime` | method | L588-L619 | public | yes | `async skipToHalfTime(saveId: string, fixtureId: string, expectedVersion: number, requestId?: string): Promise<InteractiveSessionResponse>` |
| `InteractiveMatchService.applyTactics` | method | L621-L653 | public | yes | `async applyTactics(saveId: string, fixtureId: string, adjustment: Partial<TacticalSetup>, expectedVersion: number, requestId?: string): Prom` |
| `InteractiveMatchService.applySubstitutions` | method | L655-L687 | public | yes | `async applySubstitutions(saveId: string, fixtureId: string, substitutions: GroupedSubstitutionItem[], expectedVersion: number, requestId?: s` |
| `InteractiveMatchService.completeMatch` | method | L689-L720 | public | yes | `async completeMatch(saveId: string, fixtureId: string, expectedVersion: number, requestId?: string): Promise<InteractiveSessionResponse>` |
| `buildAILineup` | arrow-function | L244-L282 | internal | no | `buildAILineup(clubId: string, clubName: string, players: SimPlayer[], isHome: boolean, opponentClubId: string, opponentReputation: number): ` |

#### `apps/web/src/server/services/job-market.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `JobMarketService.getJobMarketState` | method | L5-L22 | public | yes | `async getJobMarketState(saveId: string)` |
| `JobMarketService.applyToVacancy` | method | L24-L52 | public | yes | `async applyToVacancy(saveId: string, vacancyId: string, expectedVersion?: number)` |
| `JobMarketService.respondToOffer` | method | L54-L136 | public | yes | `async respondToOffer(saveId: string, offerId: string, action: 'ACCEPT' \| 'REJECT' \| 'COUNTER', params?: {       requestedWeeklyWageEur?: n` |

#### `apps/web/src/server/services/manager-career.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ManagerCareerService.getManagerProfile` | method | L4-L30 | public | yes | `async getManagerProfile(saveId: string)` |
| `ManagerCareerService.resign` | method | L32-L46 | public | yes | `async resign(saveId: string, expectedVersion?: number)` |
| `ManagerCareerService.retire` | method | L48-L62 | public | yes | `async retire(saveId: string, expectedVersion?: number)` |

#### `apps/web/src/server/services/match-simulation.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `MatchSimulationService.simulateMatch` | method | L68-L382 | public | yes | `async simulateMatch(saveId: string, fixtureId: string, options?: {       lockTimeoutMs?: number;     }): Promise<DetailedMatchResult>` |
| `MatchSimulationService.getMatchSimulation` | method | L387-L394 | public | yes | `async getMatchSimulation(saveId: string, fixtureId: string): Promise<DetailedMatchResult \| null>` |
| `MatchSimulationService.getMatchEvents` | method | L399-L408 | public | yes | `async getMatchEvents(saveId: string, fixtureId: string): Promise<DetailedMatchEvent[]>` |
| `MatchSimulationService.getMatchStatistics` | method | L413-L425 | public | yes | `async getMatchStatistics(saveId: string, fixtureId: string): Promise<{ stats: any; playerPerformances: PlayerMatchPerformance[] }>` |
| `MatchSimulationService.getMatchReport` | method | L430-L475 | public | yes | `async getMatchReport(saveId: string, fixtureId: string): Promise<FullMatchReport>` |
| `buildAILineup` | arrow-function | L202-L240 | internal | no | `buildAILineup(clubId: string, clubName: string, players: SimPlayer[], isHome: boolean, opponentClubId: string, opponentReputation: number): ` |

#### `apps/web/src/server/services/matchday.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `MatchdayService.getNextFixtureContext` | method | L122-L243 | public | yes | `async getNextFixtureContext(saveId: string): Promise<NextMatchdayResponse>` |
| `MatchdayService.getSquadAvailability` | method | L248-L380 | public | yes | `async getSquadAvailability(saveId: string, fixtureId: string): Promise<SquadAvailabilityResponse>` |
| `MatchdayService.getOpponentReport` | method | L385-L420 | public | yes | `async getOpponentReport(saveId: string, fixtureId: string)` |
| `MatchdayService.getPreparation` | method | L425-L466 | public | yes | `async getPreparation(saveId: string, fixtureId: string): Promise<MatchPreparation>` |
| `MatchdayService.savePreparation` | method | L471-L641 | public | yes | `async savePreparation(saveId: string, fixtureId: string, dto: SavePreparationDto): Promise<MatchPreparation>` |
| `MatchdayService.validatePreparation` | method | L646-L679 | public | yes | `async validatePreparation(saveId: string, fixtureId: string): Promise<PreMatchValidationResult>` |
| `MatchdayService.markPreparationReady` | method | L685-L787 | public | yes | `async markPreparationReady(saveId: string, fixtureId: string, expectedVersion?: number): Promise<MatchPreparation>` |
| `MatchdayService.initializeDraftPreparation` | method | L792-L873 | private | yes | `async initializeDraftPreparation(saveId: string, fixture: Fixture, world: any, clubId: string): Promise<MatchPreparation>` |
| `MatchdayService.calculateRecentForm` | method | L875-L902 | private | no | `calculateRecentForm(fixtures: Fixture[], clubId: string, allClubs: SimClub[]): Array<{ result: 'W' \| 'D' \| 'L'; score: string; opponentSho` |
| `MatchdayService.getSector` | method | L904-L909 | private | no | `getSector(pos: Position): 'GK' \| 'DEF' \| 'MID' \| 'ATT'` |

#### `apps/web/src/server/services/post-match-processing.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `safeJsonStringify` | function | L25-L29 | internal | no | `safeJsonStringify(obj: any): string` |
| `PostMatchProcessingService.registerStep` | method | L69-L71 | public | no | `registerStep(step: PostMatchPipelineStep): void` |
| `PostMatchProcessingService.clearSteps` | method | L76-L78 | public | no | `clearSteps(): void` |
| `PostMatchProcessingService.createConditionFatigueSharpnessStep` | method | L83-L185 | public | no | `createConditionFatigueSharpnessStep(): PostMatchPipelineStep` |
| `PostMatchProcessingService.createProgressionStep` | method | L190-L231 | public | no | `createProgressionStep(): PostMatchPipelineStep` |
| `PostMatchProcessingService.createInjuryStep` | method | L237-L301 | public | no | `createInjuryStep(): PostMatchPipelineStep` |
| `PostMatchProcessingService.createDisciplinaryStep` | method | L308-L368 | public | no | `createDisciplinaryStep(): PostMatchPipelineStep` |
| `PostMatchProcessingService.getDefaultSteps` | method | L373-L380 | public | no | `getDefaultSteps(): PostMatchPipelineStep[]` |
| `PostMatchProcessingService.processPostMatch` | method | L385-L569 | public | yes | `async processPostMatch(careerId: string, fixtureId: string, options?: {       lockTimeoutMs?: number;       customSteps?: PostMatchPipelineS` |
| `PostMatchProcessingService.renewLease` | method | L574-L588 | public | yes | `async renewLease(careerId: string, fixtureId: string, lockToken: string, fencingVersion: number, extendMs: number = 30000): Promise<PostMatc` |
| `PostMatchProcessingService.getProcessingStatus` | method | L593-L598 | public | yes | `async getProcessingStatus(careerId: string, fixtureId: string): Promise<PostMatchProcessingRecord \| null>` |

#### `apps/web/src/server/services/scouting.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `calculatePlayerAge` | function | L58-L77 | exported | no | `calculatePlayerAge(birthDate: string \| undefined \| null, referenceDate: string = '2024-09-02'): number \| null` |
| `ScoutingService.searchPlayers` | method | L85-L236 | public | yes | `async searchPlayers(saveId: string, filters: ScoutingSearchFilters = {}): Promise<ScoutingSearchResult>` |
| `ScoutingService.getPlayerProfile` | method | L241-L276 | public | yes | `async getPlayerProfile(saveId: string, playerId: string): Promise<MaskedPlayerProfile & { isShortlisted: boolean; activeAssignment?: Scoutin` |
| `ScoutingService.getScoutNetwork` | method | L281-L330 | public | yes | `async getScoutNetwork(saveId: string): Promise<ScoutNetworkDto>` |
| `ScoutingService.assignScoutToPlayer` | method | L335-L360 | public | yes | `async assignScoutToPlayer(saveId: string, scoutId: string, targetPlayerId: string, durationDays: number = 14): Promise<ScoutingAssignment>` |
| `ScoutingService.cancelAssignment` | method | L365-L379 | public | yes | `async cancelAssignment(saveId: string, assignmentId: string): Promise<boolean>` |
| `ScoutingService.getShortlist` | method | L384-L425 | public | yes | `async getShortlist(saveId: string): Promise<ShortlistPlayerDto[]>` |
| `ScoutingService.addToShortlist` | method | L430-L455 | public | yes | `async addToShortlist(saveId: string, playerId: string, priority: ShortlistPriority = 'MEDIUM', notes?: string): Promise<ShortlistEntry>` |
| `ScoutingService.removeFromShortlist` | method | L460-L467 | public | yes | `async removeFromShortlist(saveId: string, playerId: string): Promise<boolean>` |

#### `apps/web/src/server/services/squad.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `SquadService.getSquadOverview` | method | L134-L328 | public | yes | `async getSquadOverview(saveId: string): Promise<SquadOverviewDto>` |
| `SquadService.getPlayerProfile` | method | L333-L565 | public | yes | `async getPlayerProfile(saveId: string, playerId: string): Promise<PlayerProfileDto>` |

#### `apps/web/src/server/services/staff.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `StaffService.getStaffOverview` | method | L6-L50 | public | yes | `async getStaffOverview(saveId: string)` |
| `StaffService.hireStaff` | method | L52-L98 | public | yes | `async hireStaff(saveId: string, params: {       candidateId: string;       offeredWeeklyWageEur: number;       contractYears: number;       ` |
| `StaffService.releaseStaff` | method | L100-L133 | public | yes | `async releaseStaff(saveId: string, staffId: string, params?: { expectedVersion?: number })` |
| `StaffService.renewStaff` | method | L135-L174 | public | yes | `async renewStaff(saveId: string, staffId: string, params: { newWeeklyWageEur: number; additionalYears: number; expectedVersion?: number })` |

#### `apps/web/src/server/services/tactics.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `TacticsService.getTactics` | method | L53-L162 | public | yes | `async getTactics(saveId: string): Promise<TacticsStateDto>` |
| `TacticsService.updateTactics` | method | L167-L237 | public | yes | `async updateTactics(saveId: string, dto: UpdateTacticsDto): Promise<TacticsStateDto>` |
| `TacticsService.updateLineup` | method | L243-L405 | public | yes | `async updateLineup(saveId: string, dto: UpdateLineupDto): Promise<TacticsStateDto>` |

#### `apps/web/src/server/services/training.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `TrainingService.getTrainingOverview` | method | L10-L65 | public | yes | `async getTrainingOverview(saveId: string)` |
| `TrainingService.updateTraining` | method | L67-L122 | public | yes | `async updateTraining(saveId: string, params: {       schedule?: WeeklyTrainingSchedule;       playerPlan?: { playerId: string; focus: Indivi` |

#### `apps/web/src/server/services/transfer.service.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `TransferService.getTransferHub` | method | L76-L184 | public | yes | `async getTransferHub(saveId: string): Promise<TransferHubDto>` |
| `TransferService.submitTransferOffer` | method | L189-L274 | public | yes | `async submitTransferOffer(saveId: string, dto: SubmitTransferOfferDto): Promise<{ offer: TransferOffer; status: NegotiationStatus; counterFe` |
| `TransferService.respondToIncomingOffer` | method | L279-L335 | public | yes | `async respondToIncomingOffer(saveId: string, offerId: string, action: 'ACCEPT' \| 'REJECT' \| 'COUNTER', counterFeeEur?: number): Promise<{ ` |
| `TransferService.respondToOutgoingCounter` | method | L340-L416 | public | yes | `async respondToOutgoingCounter(saveId: string, offerId: string, action: 'ACCEPT' \| 'REJECT' \| 'COUNTER', newFeeEur?: number): Promise<{ of` |
| `TransferService.submitContractProposal` | method | L421-L482 | public | yes | `async submitContractProposal(saveId: string, dto: SubmitContractProposalDto): Promise<{ proposal: ContractProposal; status: NegotiationStatu` |
| `TransferService.finalizeTransfer` | method | L487-L526 | public | yes | `async finalizeTransfer(saveId: string, offerId: string): Promise<TransferRecord>` |

### Module: `web-tests` (81 symbols)

#### `apps/web/test/capture_real_madrid.js`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `sleep` | arrow-function | L6-L6 | internal | no | `sleep(ms)` |
| `run` | function | L8-L66 | internal | yes | `async run()` |

#### `apps/web/test/capture_scouting_transfers.js`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `sleep` | arrow-function | L8-L8 | internal | no | `sleep(ms)` |
| `saveScreenshot` | function | L10-L16 | internal | yes | `async saveScreenshot(page, filename)` |
| `run` | function | L18-L202 | internal | yes | `async run()` |

#### `apps/web/test/capture_screenshots.js`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `sleep` | arrow-function | L7-L7 | internal | no | `sleep(ms)` |
| `run` | function | L9-L134 | internal | yes | `async run()` |

#### `apps/web/test/capture_squad_tactics.js`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `sleep` | arrow-function | L8-L8 | internal | no | `sleep(ms)` |
| `saveScreenshot` | function | L10-L20 | internal | yes | `async saveScreenshot(page, filename, clip = null)` |
| `run` | function | L22-L121 | internal | yes | `async run()` |

#### `apps/web/test/phase-5-5-1-2-final-signoff.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `makeFixture` | arrow-function | L540-L540 | internal | no | `makeFixture()` |

#### `apps/web/test/phase-5-5-2-matchday.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createMockPlayer` | function | L25-L96 | internal | no | `createMockPlayer(id: string, clubId: string, name: string, pos: any, ovr: number = 75, condition: number = 100): SimPlayer` |

#### `apps/web/test/phase-5-5-3-1-audit.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createMockPlayer` | function | L27-L100 | internal | no | `createMockPlayer(id: string, clubId: string, name: string, pos: any, ovr: number = 78, condition: number = 100): SimPlayer` |
| `buildMockTeam` | function | L102-L127 | internal | no | `buildMockTeam(clubId: string, clubName: string, prefix: string, ovr: number = 78): TeamLineup` |
| `buildMockWorld` | function | L129-L230 | internal | no | `buildMockWorld(humanClubId: string = 'club_arsenal', aiClubId: string = 'club_chelsea', seed: number = 42): FootballWorld` |
| `ensureSquadRegistered` | function | L232-L250 | internal | yes | `async ensureSquadRegistered(saveId: string, fixtureId: string)` |

#### `apps/web/test/phase-5-5-3-match-simulation.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createMockPlayer` | function | L30-L103 | internal | no | `createMockPlayer(id: string, clubId: string, name: string, pos: any, ovr: number = 78, condition: number = 100): SimPlayer` |
| `createMockWorldWithTwoClubs` | function | L105-L206 | internal | no | `createMockWorldWithTwoClubs(humanClubId: string = 'ARS', aiClubId: string = 'CHE', seed: number = 42): FootballWorld` |
| `ensureSquadRegistered` | function | L208-L235 | internal | yes | `async ensureSquadRegistered(saveId: string, fixtureId: string)` |

#### `apps/web/test/phase-6-browser-e2e.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `findBrowserExecutable` | function | L14-L21 | internal | no | `findBrowserExecutable(): string \| null` |
| `waitForText` | function | L23-L42 | internal | yes | `async waitForText(page: Awaited<ReturnType<Awaited<ReturnType<typeof puppeteer.launch>>['newPage']>>, needle: string, timeoutMs: number, get` |
| `waitForServer` | function | L44-L59 | internal | yes | `async waitForServer(url: string, timeoutMs: number = 45000, getLogs?: () => string): Promise<void>` |
| `diag` | arrow-function | L182-L182 | internal | no | `diag()` |

#### `apps/web/test/phase-6-closure-verification.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `setupReadyCareer` | function | L19-L60 | internal | yes | `async setupReadyCareer()` |

#### `apps/web/test/phase-6-interactive-matchday.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `prepareReadyMatch` | function | L14-L37 | internal | yes | `async prepareReadyMatch(saveId: string, clubId: string, fixtureId: string)` |

#### `apps/web/test/phase-7-browser-e2e.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `findBrowserExecutable` | function | L14-L21 | internal | no | `findBrowserExecutable(): string \| null` |
| `waitForServer` | function | L23-L35 | internal | yes | `async waitForServer(url: string, timeoutMs: number = 45000, getLogs?: () => string): Promise<void>` |
| `waitForText` | function | L37-L47 | internal | yes | `async waitForText(page: Awaited<ReturnType<Awaited<ReturnType<typeof puppeteer.launch>>['newPage']>>, needle: string, timeoutMs: number): Pr` |

#### `apps/web/test/phase-8-browser-e2e.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `findBrowserExecutable` | function | L13-L20 | internal | no | `findBrowserExecutable(): string \| null` |
| `waitForServer` | function | L22-L34 | internal | yes | `async waitForServer(url: string, timeoutMs: number = 45000): Promise<void>` |
| `waitForText` | function | L36-L46 | internal | yes | `async waitForText(page: Awaited<ReturnType<Awaited<ReturnType<typeof puppeteer.launch>>['newPage']>>, needle: string, timeoutMs: number = 15` |

#### `apps/web/test/run_browser_closure.mjs`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `sleep` | arrow-function | L12-L12 | internal | no | `sleep(ms)` |
| `apiJson` | function | L14-L23 | internal | yes | `async apiJson(url, opts = {})` |
| `prepareValidLineup` | function | L25-L65 | internal | yes | `async prepareValidLineup(saveId, fixtureId)` |
| `main` | function | L67-L276 | internal | yes | `async main()` |

#### `apps/web/test/stage-1-db-isolation.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `getCoreDbHashAndCount` | function | L24-L35 | internal | no | `getCoreDbHashAndCount(): { hash: string; saveCount: number }` |

#### `apps/web/test/stage-2-post-match-processing.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `getCoreDbDiagnostics` | function | L32-L51 | internal | no | `getCoreDbDiagnostics()` |
| `createMockPlayer` | function | L53-L125 | internal | no | `createMockPlayer(id: string, clubId: string, name: string, pos: any, ovr: number = 78): SimPlayer` |
| `buildMockSquad` | function | L127-L148 | internal | no | `buildMockSquad(clubId: string, prefix: string): SimPlayer[]` |
| `createTestCareerWorld` | function | L150-L231 | internal | no | `createTestCareerWorld(humanClubId: string = '11', aiClubId: string = '12', fixtureId: string = 'STAGE2_FIX_01', seed: number = 4242): Footba` |
| `createMockMetadata` | function | L233-L242 | internal | no | `createMockMetadata(managerName: string, clubId: string = '11')` |
| `ensureSquadRegistered` | function | L244-L271 | internal | yes | `async ensureSquadRegistered(saveId: string, fixtureId: string)` |
| `prepareAndSimulateFixture` | function | L273-L278 | internal | yes | `async prepareAndSimulateFixture(saveId: string, fixtureId: string)` |
| `failingStep` | arrow-function | L650-L652 | internal | yes | `async failingStep()` |

#### `apps/web/test/stage-3-1-transaction-save-compatibility.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `getCoreDbDiagnostics` | function | L48-L67 | internal | no | `getCoreDbDiagnostics()` |
| `createBasePlayer` | function | L69-L92 | internal | no | `createBasePlayer(id: string, clubId: string, name: string, pos: any = 'CM'): SimPlayer` |

#### `apps/web/test/stage-3-3-post-match-pipeline-integration.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `getCoreDbDiagnostics` | function | L33-L52 | internal | no | `getCoreDbDiagnostics()` |
| `createMockPlayer` | function | L54-L130 | internal | no | `createMockPlayer(id: string, clubId: string, name: string, pos: any, ovr: number = 78, age: number = 24): SimPlayer` |
| `buildMockSquad` | function | L132-L153 | internal | no | `buildMockSquad(clubId: string, prefix: string): SimPlayer[]` |
| `createTestCareerWorld` | function | L155-L237 | internal | no | `createTestCareerWorld(humanClubId: string = '11', aiClubId: string = '12', fixtureId: string = 'STAGE3_FIX_01', scheduledDate: string = '202` |
| `createMockMetadata` | function | L239-L248 | internal | no | `createMockMetadata(managerName: string, clubId: string = '11')` |
| `ensureSquadRegistered` | function | L250-L277 | internal | yes | `async ensureSquadRegistered(saveId: string, fixtureId: string)` |
| `prepareAndSimulateFixture` | function | L279-L284 | internal | yes | `async prepareAndSimulateFixture(saveId: string, fixtureId: string)` |

#### `apps/web/test/stage-3-4-injury-pipeline-integration.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `getCoreDbDiagnostics` | function | L35-L54 | internal | no | `getCoreDbDiagnostics()` |
| `createMockPlayer` | function | L56-L132 | internal | no | `createMockPlayer(id: string, clubId: string, name: string, pos: any, ovr: number = 78, age: number = 24): SimPlayer` |
| `buildMockSquad` | function | L134-L155 | internal | no | `buildMockSquad(clubId: string, prefix: string): SimPlayer[]` |
| `createTestCareerWorld` | function | L157-L239 | internal | no | `createTestCareerWorld(humanClubId: string = '11', aiClubId: string = '12', fixtureId: string = 'STAGE3_4_FIX_01', scheduledDate: string = '2` |
| `createMockMetadata` | function | L241-L250 | internal | no | `createMockMetadata(managerName: string, clubId: string = '11')` |
| `ensureSquadRegistered` | function | L252-L279 | internal | yes | `async ensureSquadRegistered(saveId: string, fixtureId: string)` |
| `prepareAndSimulateFixture` | function | L281-L286 | internal | yes | `async prepareAndSimulateFixture(saveId: string, fixtureId: string)` |

#### `apps/web/test/stage-3-5-disciplinary-pipeline-integration.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `getCoreDbDiagnostics` | function | L37-L56 | internal | no | `getCoreDbDiagnostics()` |
| `createMockPlayer` | function | L58-L135 | internal | no | `createMockPlayer(id: string, clubId: string, name: string, pos: any, ovr: number = 78, age: number = 24): SimPlayer` |
| `buildMockSquad` | function | L137-L159 | internal | no | `buildMockSquad(clubId: string, prefix: string): SimPlayer[]` |
| `createTestCareerWorld` | function | L161-L259 | internal | no | `createTestCareerWorld(humanClubId: string = '11', aiClubId: string = '12', fixtureId: string = 'STAGE3_5_FIX_01', scheduledDate: string = '2` |
| `createMockMetadata` | function | L261-L270 | internal | no | `createMockMetadata(managerName: string, clubId: string = '11')` |
| `ensureSquadRegistered` | function | L272-L295 | internal | yes | `async ensureSquadRegistered(saveId: string, fixtureId: string)` |
| `prepareAndSimulateFixture` | function | L297-L302 | internal | yes | `async prepareAndSimulateFixture(saveId: string, fixtureId: string)` |

#### `apps/web/test/stage-3-6-3-snapshot-lock-ordering.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `getCoreDbDiagnostics` | function | L45-L64 | internal | no | `getCoreDbDiagnostics()` |
| `createMockPlayer` | function | L66-L146 | internal | no | `createMockPlayer(id: string, clubId: string, name: string, pos: any, ovr: number = 78, age: number = 24): SimPlayer` |
| `buildMockSquad` | function | L148-L170 | internal | no | `buildMockSquad(clubId: string, prefix: string): SimPlayer[]` |
| `createTestCareerWorld` | function | L172-L269 | internal | no | `createTestCareerWorld(humanClubId: string = '11', aiClubId: string = '12', fixtureId: string = 'STAGE3_6_3_FIX_01', scheduledDate: string = ` |
| `createMockMetadata` | function | L271-L280 | internal | no | `createMockMetadata(managerName: string, clubId: string = '11')` |
| `ensureSquadRegistered` | function | L282-L305 | internal | yes | `async ensureSquadRegistered(saveId: string, fixtureId: string)` |

#### `apps/web/test/stage-3-6-simulation-purity.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `getCoreDbDiagnostics` | function | L35-L54 | internal | no | `getCoreDbDiagnostics()` |
| `createMockPlayer` | function | L56-L136 | internal | no | `createMockPlayer(id: string, clubId: string, name: string, pos: any, ovr: number = 78, age: number = 24): SimPlayer` |
| `buildMockSquad` | function | L138-L160 | internal | no | `buildMockSquad(clubId: string, prefix: string): SimPlayer[]` |
| `createTestCareerWorld` | function | L162-L259 | internal | no | `createTestCareerWorld(humanClubId: string = '11', aiClubId: string = '12', fixtureId: string = 'STAGE3_6_FIX_01', scheduledDate: string = '2` |
| `createMockMetadata` | function | L261-L270 | internal | no | `createMockMetadata(managerName: string, clubId: string = '11')` |
| `ensureSquadRegistered` | function | L272-L295 | internal | yes | `async ensureSquadRegistered(saveId: string, fixtureId: string)` |

#### `apps/web/test/stage-5-career-gameplay-e2e.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `getCoreDbDiagnostics` | function | L26-L45 | internal | no | `getCoreDbDiagnostics()` |

#### `apps/web/test/tactics-match-simulation.test.ts`

| Symbol | Kind | Lines | Visibility | Async | Signature |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `createStarters` | arrow-function | L43-L63 | internal | no | `createStarters(prefix: string = '')` |

---

# 24. Complete Class, Interface & Type Reference

This document catalogs every class, interface, type alias, and enum discovered across the FBM_GAME codebase via AST inspection.

## 1. Classes

| Class Name | File Path | Lines | Exported | Properties | Methods |
| :--- | :--- | :---: | :---: | ---: | ---: |
| `OpenFootballDownloader` | `apps/pipeline/downloaders/openfootball.py` | L20-L60 | yes | 0 | 3 |
| `TransfermarktDownloader` | `apps/pipeline/downloaders/transfermarkt.py` | L12-L64 | yes | 0 | 3 |
| `SQLiteExporter` | `apps/pipeline/exporters/sqlite_exporter.py` | L176-L227 | yes | 0 | 2 |
| `FixtureNormalizer` | `apps/pipeline/normalizers/fixture_normalizer.py` | L121-L205 | yes | 0 | 2 |
| `NormalizationEngine` | `apps/pipeline/normalizers/ingest_core.py` | L48-L331 | yes | 0 | 4 |
| `DataPackManager` | `apps/pipeline/normalizers/mod_manager.py` | L19-L115 | yes | 0 | 3 |
| `ProvenanceRegistry` | `apps/pipeline/registry.py` | L55-L110 | yes | 0 | 3 |
| `RatingSynthesizer` | `apps/pipeline/synthesizers/rating_engine.py` | L82-L260 | yes | 0 | 3 |
| `DataQualityValidator` | `apps/pipeline/validators/data_validator.py` | L11-L130 | yes | 0 | 2 |
| `WorldDataLoader` | `apps/web/src/server/engine/world-loader.ts` | L19-L267 | yes | 0 | 2 |
| `AcademyService` | `apps/web/src/server/services/academy.service.ts` | L4-L152 | yes | 0 | 3 |
| `BoardService` | `apps/web/src/server/services/board.service.ts` | L4-L116 | yes | 0 | 2 |
| `CareerService` | `apps/web/src/server/services/career.service.ts` | L60-L596 | yes | 0 | 8 |
| `ClubService` | `apps/web/src/server/services/club.service.ts` | L77-L289 | yes | 0 | 2 |
| `DashboardService` | `apps/web/src/server/services/dashboard.service.ts` | L101-L404 | yes | 0 | 2 |
| `FinancesService` | `apps/web/src/server/services/finances.service.ts` | L5-L141 | yes | 0 | 3 |
| `InboxService` | `apps/web/src/server/services/inbox.service.ts` | L4-L45 | yes | 0 | 2 |
| `InfrastructureService` | `apps/web/src/server/services/infrastructure.service.ts` | L6-L130 | yes | 0 | 3 |
| `InteractiveMatchService` | `apps/web/src/server/services/interactive-match.service.ts` | L90-L721 | yes | 0 | 12 |
| `JobMarketService` | `apps/web/src/server/services/job-market.service.ts` | L4-L137 | yes | 0 | 3 |
| `ManagerCareerService` | `apps/web/src/server/services/manager-career.service.ts` | L3-L63 | yes | 0 | 3 |
| `MatchSimulationService` | `apps/web/src/server/services/match-simulation.service.ts` | L62-L476 | yes | 0 | 5 |
| `MatchdayService` | `apps/web/src/server/services/matchday.service.ts` | L118-L910 | yes | 0 | 10 |
| `PostMatchProcessingService` | `apps/web/src/server/services/post-match-processing.service.ts` | L63-L599 | yes | 1 | 10 |
| `ScoutingService` | `apps/web/src/server/services/scouting.service.ts` | L79-L468 | yes | 0 | 8 |
| `SquadService` | `apps/web/src/server/services/squad.service.ts` | L130-L566 | yes | 0 | 2 |
| `StaffService` | `apps/web/src/server/services/staff.service.ts` | L5-L175 | yes | 0 | 4 |
| `TacticsService` | `apps/web/src/server/services/tactics.service.ts` | L49-L406 | yes | 0 | 3 |
| `TrainingService` | `apps/web/src/server/services/training.service.ts` | L9-L123 | yes | 0 | 2 |
| `TransferService` | `apps/web/src/server/services/transfer.service.ts` | L72-L527 | yes | 0 | 6 |
| `StaleFencingTokenError` | `packages/db/src/repository.ts` | L11-L16 | yes | 0 | 1 |
| `ConcurrencyConflictError` | `packages/db/src/repository.ts` | L18-L23 | yes | 0 | 1 |
| `SaveNotFoundError` | `packages/db/src/repository.ts` | L25-L30 | yes | 0 | 1 |
| `SqliteWorldRepository` | `packages/db/src/repository.ts` | L141-L2155 | yes | 2 | 52 |
| `FixtureScheduler` | `packages/engine/src/calendar/fixture-scheduler.ts` | L26-L400 | yes | 0 | 11 |
| `RecoveryEngine` | `packages/engine/src/calendar/recovery-engine.ts` | L9-L276 | yes | 0 | 7 |
| `SeasonCalendar` | `packages/engine/src/calendar/season-calendar.ts` | L10-L299 | yes | 1 | 13 |
| `WorldCalendar` | `packages/engine/src/calendar/world-calendar.ts` | L8-L161 | yes | 3 | 6 |
| `BoardEngine` | `packages/engine/src/career/board-engine.ts` | L29-L337 | yes | 0 | 5 |
| `CareerHistoryTracker` | `packages/engine/src/career/career-history-tracker.ts` | L7-L194 | yes | 0 | 5 |
| `InboxEngine` | `packages/engine/src/career/inbox-engine.ts` | L3-L65 | yes | 0 | 3 |
| `JobMarketEngine` | `packages/engine/src/career/job-market-engine.ts` | L13-L348 | yes | 0 | 7 |
| `ManagerContractEngine` | `packages/engine/src/career/manager-contract-engine.ts` | L8-L213 | yes | 0 | 8 |
| `ClubOrgHydrator` | `packages/engine/src/club/club-org-hydrator.ts` | L15-L151 | yes | 0 | 2 |
| `InfrastructureEngine` | `packages/engine/src/club/infrastructure-engine.ts` | L18-L518 | yes | 0 | 8 |
| `OrganizationFinanceEngine` | `packages/engine/src/club/organization-finance-engine.ts` | L16-L538 | yes | 0 | 8 |
| `StaffEngine` | `packages/engine/src/club/staff-engine.ts` | L34-L323 | yes | 0 | 7 |
| `TrainingEngine` | `packages/engine/src/club/training-engine.ts` | L32-L245 | yes | 0 | 3 |
| `YouthAcademyEngine` | `packages/engine/src/club/youth-academy-engine.ts` | L22-L386 | yes | 0 | 7 |
| `CompetitionConfigRegistry` | `packages/engine/src/competition/competition-config.ts` | L85-L468 | yes | 1 | 4 |
| `CompetitionManager` | `packages/engine/src/competition/competition-manager.ts` | L14-L179 | yes | 5 | 11 |
| `CupEngine` | `packages/engine/src/competition/cup-engine.ts` | L5-L211 | yes | 4 | 5 |
| `DisciplinaryEngine` | `packages/engine/src/competition/disciplinary-engine.ts` | L50-L403 | yes | 0 | 5 |
| `EuropeanQualificationResolver` | `packages/engine/src/competition/european-qualification.ts` | L94-L606 | yes | 0 | 4 |
| `FixtureValidator` | `packages/engine/src/competition/fixture-validator.ts` | L39-L275 | yes | 0 | 1 |
| `KnockoutResolutionEngine` | `packages/engine/src/competition/knockout-resolution.ts` | L4-L120 | yes | 0 | 1 |
| `LeagueTable` | `packages/engine/src/competition/league-table.ts` | L11-L289 | yes | 4 | 10 |
| `PromotionRelegationManager` | `packages/engine/src/competition/promotion-relegation.ts` | L5-L49 | yes | 0 | 1 |
| `RoundRobinGenerator` | `packages/engine/src/competition/round-robin-generator.ts` | L17-L186 | yes | 0 | 1 |
| `InjuryEngine` | `packages/engine/src/injury/injury-engine.ts` | L11-L384 | yes | 0 | 4 |
| `AIManager` | `packages/engine/src/manager/ai-manager.ts` | L17-L210 | yes | 2 | 7 |
| `FormationSelector` | `packages/engine/src/manager/formation-selector.ts` | L6-L140 | yes | 1 | 1 |
| `ManagerEvaluation` | `packages/engine/src/manager/manager-evaluation.ts` | L18-L131 | yes | 0 | 2 |
| `ManagerProfileFactory` | `packages/engine/src/manager/manager-profile.ts` | L4-L267 | yes | 0 | 7 |
| `RotationEngine` | `packages/engine/src/manager/rotation-engine.ts` | L15-L101 | yes | 0 | 1 |
| `SquadSelector` | `packages/engine/src/manager/squad-selector.ts` | L11-L399 | yes | 0 | 4 |
| `SubstitutionEngine` | `packages/engine/src/manager/substitution-engine.ts` | L6-L182 | yes | 0 | 2 |
| `TacticalEngine` | `packages/engine/src/manager/tactical-engine.ts` | L14-L159 | yes | 0 | 3 |
| `InteractiveMatchSession` | `packages/engine/src/match/interactive-match-session.ts` | L159-L1162 | yes | 48 | 18 |
| `MatchIntelligenceEngine` | `packages/engine/src/match/match-intelligence.ts` | L34-L178 | yes | 0 | 1 |
| `InvalidPhaseTransitionError` | `packages/engine/src/match/match-phase-engine.ts` | L3-L8 | yes | 0 | 1 |
| `MatchPhaseEngine` | `packages/engine/src/match/match-phase-engine.ts` | L10-L58 | yes | 1 | 3 |
| `MatchSimulationEngine` | `packages/engine/src/match/match-simulation-engine.ts` | L33-L606 | yes | 1 | 1 |
| `PenaltyShootoutEngine` | `packages/engine/src/match/penalty-shootout.ts` | L12-L207 | yes | 0 | 2 |
| `PlayerPerformanceEngine` | `packages/engine/src/match/player-performance-engine.ts` | L30-L183 | yes | 0 | 2 |
| `OpponentIntelGenerator` | `packages/engine/src/matchday/opponent-intel-generator.ts` | L8-L134 | yes | 0 | 1 |
| `PreMatchValidator` | `packages/engine/src/matchday/pre-match-validator.ts` | L25-L501 | yes | 1 | 4 |
| `PlayerProgressionEngine` | `packages/engine/src/progression/progression-engine.ts` | L28-L468 | yes | 1 | 10 |
| `FogOfWarEngine` | `packages/engine/src/scouting/fog-of-war.ts` | L25-L204 | yes | 0 | 4 |
| `ScoutingEngine` | `packages/engine/src/scouting/scouting-engine.ts` | L12-L400 | yes | 6 | 16 |
| `MatchSimulator` | `packages/engine/src/simulation/match-engine.ts` | L14-L662 | yes | 0 | 12 |
| `DeterministicPRNG` | `packages/engine/src/simulation/prng.ts` | L5-L70 | yes | 1 | 8 |
| `ContractEngine` | `packages/engine/src/transfer/contract-engine.ts` | L8-L319 | yes | 3 | 13 |
| `FinancialEngine` | `packages/engine/src/transfer/financial-engine.ts` | L9-L615 | yes | 5 | 22 |
| `LoanEngine` | `packages/engine/src/transfer/loan-engine.ts` | L6-L206 | yes | 3 | 9 |
| `NegotiationEngine` | `packages/engine/src/transfer/negotiation-engine.ts` | L13-L399 | yes | 4 | 13 |
| `PlayerValuationEngine` | `packages/engine/src/transfer/player-valuation.ts` | L7-L199 | yes | 0 | 3 |
| `RecruitmentEngine` | `packages/engine/src/transfer/recruitment-engine.ts` | L12-L297 | yes | 1 | 3 |
| `RegistrationEngine` | `packages/engine/src/transfer/registration-engine.ts` | L12-L894 | yes | 3 | 22 |
| `TransferExecutionEngine` | `packages/engine/src/transfer/transfer-execution.ts` | L9-L251 | yes | 2 | 6 |
| `TransferMarket` | `packages/engine/src/transfer/transfer-market.ts` | L30-L787 | yes | 16 | 14 |
| `FootballWorld` | `packages/engine/src/world/football-world.ts` | L47-L1508 | yes | 16 | 25 |
| `WorldStateNormalizer` | `packages/engine/src/world/state-normalizer.ts` | L133-L340 | yes | 0 | 1 |
| `InMemoryStorageAdapter` | `packages/engine/src/world/storage-adapter.ts` | L6-L18 | yes | 1 | 2 |
| `DelegatedStorageAdapter` | `packages/engine/src/world/storage-adapter.ts` | L24-L46 | yes | 2 | 3 |
| `SqliteStorageAdapter` | `packages/engine/src/world/storage-adapter.ts` | L72-L204 | yes | 3 | 5 |

## 2. Interfaces

| Interface Name | File Path | Lines | Exported |
| :--- | :--- | :---: | :---: |
| `MatchEventItem` | `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/live/page.tsx` | L26-L44 | no |
| `PlayerPerf` | `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/live/page.tsx` | L46-L66 | no |
| `FullMatchData` | `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/live/page.tsx` | L68-L107 | no |
| `CareerSave` | `apps/web/src/app/page.tsx` | L10-L19 | no |
| `ClubBrowserProps` | `apps/web/src/components/club/ClubBrowser.tsx` | L9-L14 | no |
| `ClubDetailModalProps` | `apps/web/src/components/club/ClubDetailModal.tsx` | L9-L13 | no |
| `ActivityFeedProps` | `apps/web/src/components/dashboard/ActivityFeed.tsx` | L5-L14 | no |
| `FinancesWidgetProps` | `apps/web/src/components/dashboard/FinancesWidget.tsx` | L5-L12 | no |
| `HeaderProps` | `apps/web/src/components/dashboard/Header.tsx` | L7-L28 | no |
| `NextMatchCardProps` | `apps/web/src/components/dashboard/NextMatchCard.tsx` | L8-L31 | no |
| `SquadConditionWidgetProps` | `apps/web/src/components/dashboard/SquadConditionWidget.tsx` | L5-L26 | no |
| `StandingsWidgetProps` | `apps/web/src/components/dashboard/StandingsWidget.tsx` | L5-L8 | no |
| `NavbarProps` | `apps/web/src/components/layout/Navbar.tsx` | L19-L42 | no |
| `ManagerFormProps` | `apps/web/src/components/manager/ManagerForm.tsx` | L7-L14 | no |
| `IntelligenceReport` | `apps/web/src/components/matchday/AssistantManagerPanel.tsx` | L6-L28 | no |
| `AssistantManagerPanelProps` | `apps/web/src/components/matchday/AssistantManagerPanel.tsx` | L30-L35 | no |
| `PitchCoordinates` | `apps/web/src/components/matchday/MatchdayTacticsAndLineup.tsx` | L25-L27 | no |
| `MatchdayTacticsAndLineupProps` | `apps/web/src/components/matchday/MatchdayTacticsAndLineup.tsx` | L110-L124 | no |
| `MatchHeaderProps` | `apps/web/src/components/matchday/MatchHeader.tsx` | L20-L48 | no |
| `PitchPlayer` | `apps/web/src/components/matchday/MatchPitchView.tsx` | L6-L15 | no |
| `MatchPitchViewProps` | `apps/web/src/components/matchday/MatchPitchView.tsx` | L17-L32 | no |
| `OpponentIntelligenceCardProps` | `apps/web/src/components/matchday/OpponentIntelligenceCard.tsx` | L7-L9 | no |
| `PreMatchValidationPanelProps` | `apps/web/src/components/matchday/PreMatchValidationPanel.tsx` | L19-L28 | no |
| `SquadAvailabilityAuditProps` | `apps/web/src/components/matchday/SquadAvailabilityAudit.tsx` | L16-L27 | no |
| `PlayerLite` | `apps/web/src/components/matchday/TacticalControlsDrawer.tsx` | L6-L15 | no |
| `TacticalSetup` | `apps/web/src/components/matchday/TacticalControlsDrawer.tsx` | L17-L25 | no |
| `TacticalControlsDrawerProps` | `apps/web/src/components/matchday/TacticalControlsDrawer.tsx` | L27-L39 | no |
| `ClubBadgeProps` | `apps/web/src/components/shared/ClubBadge.tsx` | L3-L10 | no |
| `FormBadgeProps` | `apps/web/src/components/shared/FormBadge.tsx` | L3-L7 | no |
| `RatingBadgeProps` | `apps/web/src/components/shared/RatingBadge.tsx` | L4-L8 | no |
| `PlayerProfileModalProps` | `apps/web/src/components/squad/PlayerProfileModal.tsx` | L9-L12 | no |
| `PitchCoordinates` | `apps/web/src/components/tactics/PitchBoard.tsx` | L9-L11 | no |
| `PitchBoardProps` | `apps/web/src/components/tactics/PitchBoard.tsx` | L94-L101 | no |
| `TacticalInstructionsPanelProps` | `apps/web/src/components/tactics/TacticalInstructionsPanel.tsx` | L17-L20 | no |
| `LoadedEngineData` | `apps/web/src/server/engine/world-loader.ts` | L12-L17 | yes |
| `CareerMetadata` | `apps/web/src/server/services/career.service.ts` | L14-L22 | yes |
| `CareerSaveSummary` | `apps/web/src/server/services/career.service.ts` | L24-L33 | yes |
| `CareerInitResult` | `apps/web/src/server/services/career.service.ts` | L35-L49 | yes |
| `ClubSummary` | `apps/web/src/server/services/club.service.ts` | L4-L20 | yes |
| `ClubListResult` | `apps/web/src/server/services/club.service.ts` | L22-L30 | yes |
| `ClubDetailResult` | `apps/web/src/server/services/club.service.ts` | L32-L75 | yes |
| `DashboardData` | `apps/web/src/server/services/dashboard.service.ts` | L6-L99 | yes |
| `InteractiveSessionResponse` | `apps/web/src/server/services/interactive-match.service.ts` | L27-L37 | yes |
| `FullMatchReport` | `apps/web/src/server/services/match-simulation.service.ts` | L21-L60 | yes |
| `NextMatchdayResponse` | `apps/web/src/server/services/matchday.service.ts` | L25-L62 | yes |
| `PlayerAvailabilityDto` | `apps/web/src/server/services/matchday.service.ts` | L64-L84 | yes |
| `SquadAvailabilityResponse` | `apps/web/src/server/services/matchday.service.ts` | L86-L99 | yes |
| `SavePreparationDto` | `apps/web/src/server/services/matchday.service.ts` | L101-L116 | yes |
| `PostMatchStageData` | `apps/web/src/server/services/post-match-processing.service.ts` | L31-L39 | yes |
| `PostMatchPipelineContext` | `apps/web/src/server/services/post-match-processing.service.ts` | L41-L52 | yes |
| `PostMatchExecutionResult` | `apps/web/src/server/services/post-match-processing.service.ts` | L56-L61 | yes |
| `ScoutingSearchFilters` | `apps/web/src/server/services/scouting.service.ts` | L14-L28 | yes |
| `ShortlistPlayerDto` | `apps/web/src/server/services/scouting.service.ts` | L30-L36 | yes |
| `ScoutingSearchResult` | `apps/web/src/server/services/scouting.service.ts` | L38-L44 | yes |
| `ScoutNetworkDto` | `apps/web/src/server/services/scouting.service.ts` | L46-L56 | yes |
| `SquadPlayerDto` | `apps/web/src/server/services/squad.service.ts` | L5-L30 | yes |
| `SquadOverviewDto` | `apps/web/src/server/services/squad.service.ts` | L32-L64 | yes |
| `PlayerProfileDto` | `apps/web/src/server/services/squad.service.ts` | L66-L128 | yes |
| `StartingPlayerSlotDto` | `apps/web/src/server/services/tactics.service.ts` | L25-L30 | yes |
| `TacticsStateDto` | `apps/web/src/server/services/tactics.service.ts` | L32-L47 | yes |
| `ClubFinancesSummaryDto` | `apps/web/src/server/services/transfer.service.ts` | L12-L22 | yes |
| `EnrichedTransferOfferDto` | `apps/web/src/server/services/transfer.service.ts` | L24-L30 | yes |
| `EnrichedContractProposalDto` | `apps/web/src/server/services/transfer.service.ts` | L32-L36 | yes |
| `TransferHubDto` | `apps/web/src/server/services/transfer.service.ts` | L38-L49 | yes |
| `SubmitTransferOfferDto` | `apps/web/src/server/services/transfer.service.ts` | L51-L61 | yes |
| `SubmitContractProposalDto` | `apps/web/src/server/services/transfer.service.ts` | L63-L70 | yes |
| `SaveWorldSnapshotInTxParams` | `packages/db/src/repository.ts` | L34-L41 | yes |
| `InsertNewCareerWorldParams` | `packages/db/src/repository.ts` | L43-L49 | yes |
| `PostMatchProcessingRecord` | `packages/db/src/repository.ts` | L51-L66 | yes |
| `MatchSessionRecord` | `packages/db/src/repository.ts` | L82-L96 | yes |
| `MatchSimulationRecord` | `packages/db/src/repository.ts` | L98-L122 | yes |
| `LoadedWorldData` | `packages/db/src/repository.ts` | L124-L129 | yes |
| `TransferWindow` | `packages/engine/src/calendar/types.ts` | L5-L10 | yes |
| `InternationalBreak` | `packages/engine/src/calendar/types.ts` | L12-L16 | yes |
| `SeasonSchedule` | `packages/engine/src/calendar/types.ts` | L18-L30 | yes |
| `MatchSlot` | `packages/engine/src/calendar/types.ts` | L34-L39 | yes |
| `MatchConditionDecayOptions` | `packages/engine/src/calendar/types.ts` | L41-L44 | yes |
| `PlayerRecoveryResult` | `packages/engine/src/calendar/types.ts` | L46-L59 | yes |
| `DayAdvanceResult` | `packages/engine/src/calendar/types.ts` | L61-L72 | yes |
| `CongestionCheckResult` | `packages/engine/src/calendar/types.ts` | L74-L79 | yes |
| `RescheduleResult` | `packages/engine/src/calendar/types.ts` | L81-L88 | yes |
| `WorldCalendarState` | `packages/engine/src/calendar/types.ts` | L90-L93 | yes |
| `HumanManagerIdentity` | `packages/engine/src/career/career-types.ts` | L34-L50 | yes |
| `ManagerContract` | `packages/engine/src/career/career-types.ts` | L54-L71 | yes |
| `BoardObjective` | `packages/engine/src/career/career-types.ts` | L73-L87 | yes |
| `BoardEvaluationWeights` | `packages/engine/src/career/career-types.ts` | L89-L96 | yes |
| `BoardEvaluationRecord` | `packages/engine/src/career/career-types.ts` | L98-L111 | yes |
| `BoardRenewalOffer` | `packages/engine/src/career/career-types.ts` | L113-L126 | yes |
| `BoardState` | `packages/engine/src/career/career-types.ts` | L128-L138 | yes |
| `AIManagerEmployment` | `packages/engine/src/career/career-types.ts` | L140-L153 | yes |
| `ManagerJobVacancy` | `packages/engine/src/career/career-types.ts` | L171-L186 | yes |
| `JobApplication` | `packages/engine/src/career/career-types.ts` | L188-L199 | yes |
| `ManagerJobOffer` | `packages/engine/src/career/career-types.ts` | L201-L218 | yes |
| `CareerHistoryEntry` | `packages/engine/src/career/career-types.ts` | L220-L240 | yes |
| `CareerAchievement` | `packages/engine/src/career/career-types.ts` | L242-L251 | yes |
| `CareerInboxMessage` | `packages/engine/src/career/career-types.ts` | L270-L281 | yes |
| `FinancialObligationRecord` | `packages/engine/src/career/career-types.ts` | L283-L290 | yes |
| `SerializedCareerManagementState` | `packages/engine/src/career/career-types.ts` | L292-L311 | yes |
| `ClubStaffAttributes` | `packages/engine/src/club/club-org-types.ts` | L14-L23 | yes |
| `ClubStaffMember` | `packages/engine/src/club/club-org-types.ts` | L25-L40 | yes |
| `StaffEffectSummary` | `packages/engine/src/club/club-org-types.ts` | L42-L52 | yes |
| `WeeklyTrainingSchedule` | `packages/engine/src/club/club-org-types.ts` | L73-L82 | yes |
| `PlayerTrainingPlan` | `packages/engine/src/club/club-org-types.ts` | L84-L89 | yes |
| `ClubTrainingState` | `packages/engine/src/club/club-org-types.ts` | L91-L97 | yes |
| `AcademyTrainingHistoryEntry` | `packages/engine/src/club/club-org-types.ts` | L99-L105 | yes |
| `AcademyPlayer` | `packages/engine/src/club/club-org-types.ts` | L107-L130 | yes |
| `ClubAcademyState` | `packages/engine/src/club/club-org-types.ts` | L132-L136 | yes |
| `FacilityUpgradeProject` | `packages/engine/src/club/club-org-types.ts` | L147-L161 | yes |
| `ClubInfrastructureState` | `packages/engine/src/club/club-org-types.ts` | L163-L176 | yes |
| `StadiumOperationsState` | `packages/engine/src/club/club-org-types.ts` | L178-L188 | yes |
| `SeasonTicketAttendanceBreakdown` | `packages/engine/src/club/club-org-types.ts` | L190-L201 | yes |
| `BoardRequest` | `packages/engine/src/club/club-org-types.ts` | L212-L224 | yes |
| `CashFlowForecast` | `packages/engine/src/club/club-org-types.ts` | L233-L244 | yes |
| `FinancialPolicyAssessment` | `packages/engine/src/club/club-org-types.ts` | L246-L260 | yes |
| `ClubFinancialProfile` | `packages/engine/src/club/club-org-types.ts` | L262-L271 | yes |
| `AbandonedKnockoutResolution` | `packages/engine/src/club/club-org-types.ts` | L273-L284 | yes |
| `OrgEventIdempotencyLedger` | `packages/engine/src/club/club-org-types.ts` | L286-L297 | yes |
| `SerializedClubOrgState` | `packages/engine/src/club/club-org-types.ts` | L299-L311 | yes |
| `QualificationSlot` | `packages/engine/src/competition/competition-config.ts` | L19-L23 | yes |
| `KnockoutStageConfig` | `packages/engine/src/competition/competition-config.ts` | L25-L33 | yes |
| `RegulatorySourceCitation` | `packages/engine/src/competition/competition-config.ts` | L35-L50 | yes |
| `CompetitionSeasonConfig` | `packages/engine/src/competition/competition-config.ts` | L52-L83 | yes |
| `DisciplinaryInputEvent` | `packages/engine/src/competition/disciplinary-engine.ts` | L19-L25 | yes |
| `YellowCardThresholdRule` | `packages/engine/src/competition/disciplinary-types.ts` | L7-L10 | yes |
| `DisciplinaryRegulations` | `packages/engine/src/competition/disciplinary-types.ts` | L12-L20 | yes |
| `DisciplinaryRecordResult` | `packages/engine/src/competition/disciplinary-types.ts` | L22-L31 | yes |
| `DisciplinaryServedResult` | `packages/engine/src/competition/disciplinary-types.ts` | L33-L40 | yes |
| `DisciplinaryProcessResult` | `packages/engine/src/competition/disciplinary-types.ts` | L42-L46 | yes |
| `RecordDisciplinaryOptions` | `packages/engine/src/competition/disciplinary-types.ts` | L48-L52 | yes |
| `LeagueStandingRecord` | `packages/engine/src/competition/european-qualification.ts` | L3-L9 | yes |
| `EuropeanQualificationEntry` | `packages/engine/src/competition/european-qualification.ts` | L11-L23 | yes |
| `RelegationEntry` | `packages/engine/src/competition/european-qualification.ts` | L25-L30 | yes |
| `AssociationCoefficientRecord` | `packages/engine/src/competition/european-qualification.ts` | L32-L38 | yes |
| `TitleholderRebalancingResult` | `packages/engine/src/competition/european-qualification.ts` | L40-L48 | yes |
| `SeasonQualificationResolution` | `packages/engine/src/competition/european-qualification.ts` | L58-L66 | yes |
| `DynamicQualificationContext` | `packages/engine/src/competition/european-qualification.ts` | L68-L80 | yes |
| `FixtureValidationIssue` | `packages/engine/src/competition/fixture-validator.ts` | L4-L10 | yes |
| `FixtureValidationReport` | `packages/engine/src/competition/fixture-validator.ts` | L12-L37 | yes |
| `H2HRecord` | `packages/engine/src/competition/league-table.ts` | L4-L9 | no |
| `PairedClubConstraint` | `packages/engine/src/competition/round-robin-generator.ts` | L5-L9 | yes |
| `RoundRobinGenerationOptions` | `packages/engine/src/competition/round-robin-generator.ts` | L11-L15 | yes |
| `LeagueRules` | `packages/engine/src/competition/types.ts` | L3-L15 | yes |
| `CupTie` | `packages/engine/src/competition/types.ts` | L25-L43 | yes |
| `CupRules` | `packages/engine/src/competition/types.ts` | L45-L51 | yes |
| `PromotionRelegationTransition` | `packages/engine/src/competition/types.ts` | L53-L59 | yes |
| `InjuryTypeDefinition` | `packages/engine/src/injury/types.ts` | L15-L27 | yes |
| `GenerateInjuryOptions` | `packages/engine/src/injury/types.ts` | L29-L37 | yes |
| `InjuryHealingAdvanceResult` | `packages/engine/src/injury/types.ts` | L39-L48 | yes |
| `SelectionValidationReport` | `packages/engine/src/manager/manager-evaluation.ts` | L4-L16 | yes |
| `ManagerProfile` | `packages/engine/src/manager/manager-types.ts` | L30-L53 | yes |
| `TacticalDecisionContext` | `packages/engine/src/manager/manager-types.ts` | L55-L67 | yes |
| `SquadSelectionResult` | `packages/engine/src/manager/manager-types.ts` | L69-L77 | yes |
| `MatchStateSnapshot` | `packages/engine/src/manager/manager-types.ts` | L79-L93 | yes |
| `SubstitutionDecision` | `packages/engine/src/manager/manager-types.ts` | L95-L101 | yes |
| `SerializedManagerData` | `packages/engine/src/manager/manager-types.ts` | L103-L107 | yes |
| `PlayerRotationAssessment` | `packages/engine/src/manager/rotation-engine.ts` | L7-L13 | yes |
| `RequiredSlot` | `packages/engine/src/manager/squad-selector.ts` | L5-L9 | yes |
| `GroupedSubstitutionItem` | `packages/engine/src/match/interactive-match-session.ts` | L37-L42 | yes |
| `TacticalLogEntry` | `packages/engine/src/match/interactive-match-session.ts` | L44-L49 | yes |
| `InteractiveMatchSnapshot` | `packages/engine/src/match/interactive-match-session.ts` | L51-L97 | yes |
| `SerializedInteractiveMatchSession` | `packages/engine/src/match/interactive-match-session.ts` | L99-L150 | yes |
| `AIInMatchCallbacks` | `packages/engine/src/match/interactive-match-session.ts` | L152-L157 | yes |
| `MatchIntelligenceWarning` | `packages/engine/src/match/match-intelligence.ts` | L4-L11 | yes |
| `MatchIntelligenceRecommendation` | `packages/engine/src/match/match-intelligence.ts` | L13-L25 | yes |
| `MatchIntelligenceReport` | `packages/engine/src/match/match-intelligence.ts` | L27-L32 | yes |
| `MatchSimulationConfig` | `packages/engine/src/match/match-kernel.ts` | L24-L35 | yes |
| `MinuteSubstitutionState` | `packages/engine/src/match/match-kernel.ts` | L37-L47 | yes |
| `DetailedMatchEvent` | `packages/engine/src/match/match-types.ts` | L49-L67 | yes |
| `MatchPenaltyAttempt` | `packages/engine/src/match/match-types.ts` | L69-L81 | yes |
| `PlayerMatchPerformance` | `packages/engine/src/match/match-types.ts` | L83-L111 | yes |
| `ManOfTheMatch` | `packages/engine/src/match/match-types.ts` | L113-L120 | yes |
| `DetailedMatchResult` | `packages/engine/src/match/match-types.ts` | L122-L154 | yes |
| `MatchCompetitionRules` | `packages/engine/src/match/match-types.ts` | L156-L168 | yes |
| `PenaltyShootoutResult` | `packages/engine/src/match/penalty-shootout.ts` | L5-L10 | yes |
| `PerformanceTracker` | `packages/engine/src/match/player-performance-engine.ts` | L4-L28 | yes |
| `MatchdayStarterSlot` | `packages/engine/src/matchday/matchday-types.ts` | L11-L20 | yes |
| `PlayerInstruction` | `packages/engine/src/matchday/matchday-types.ts` | L22-L29 | yes |
| `OppositionInstruction` | `packages/engine/src/matchday/matchday-types.ts` | L31-L36 | yes |
| `KeyOpponentPlayerBrief` | `packages/engine/src/matchday/matchday-types.ts` | L38-L45 | yes |
| `OpponentBriefing` | `packages/engine/src/matchday/matchday-types.ts` | L47-L62 | yes |
| `AvailabilitySnapshot` | `packages/engine/src/matchday/matchday-types.ts` | L64-L71 | yes |
| `ValidationCheckItem` | `packages/engine/src/matchday/matchday-types.ts` | L73-L79 | yes |
| `PreMatchValidationResult` | `packages/engine/src/matchday/matchday-types.ts` | L81-L88 | yes |
| `MatchPreparation` | `packages/engine/src/matchday/matchday-types.ts` | L90-L111 | yes |
| `MatchPreparationContext` | `packages/engine/src/matchday/matchday-types.ts` | L113-L122 | yes |
| `PreMatchValidationInput` | `packages/engine/src/matchday/pre-match-validator.ts` | L16-L23 | yes |
| `AttributeProgressionDelta` | `packages/engine/src/progression/types.ts` | L5-L10 | yes |
| `PlayerProgressionResult` | `packages/engine/src/progression/types.ts` | L12-L24 | yes |
| `MatchProgressionOptions` | `packages/engine/src/progression/types.ts` | L26-L31 | yes |
| `ProgressionConfig` | `packages/engine/src/progression/types.ts` | L33-L39 | yes |
| `Scout` | `packages/engine/src/scouting/scouting-types.ts` | L8-L20 | yes |
| `ScoutingAssignment` | `packages/engine/src/scouting/scouting-types.ts` | L22-L35 | yes |
| `ScoutingKnowledge` | `packages/engine/src/scouting/scouting-types.ts` | L37-L46 | yes |
| `ShortlistEntry` | `packages/engine/src/scouting/scouting-types.ts` | L48-L55 | yes |
| `SerializedScoutingState` | `packages/engine/src/scouting/scouting-types.ts` | L57-L62 | yes |
| `AttributeRange` | `packages/engine/src/scouting/scouting-types.ts` | L64-L67 | yes |
| `MaskedPlayerProfile` | `packages/engine/src/scouting/scouting-types.ts` | L74-L119 | yes |
| `MatchSimulationOptions` | `packages/engine/src/simulation/match-engine.ts` | L7-L12 | yes |
| `TransferMarketDayReport` | `packages/engine/src/transfer/transfer-market.ts` | L20-L28 | yes |
| `PlayerContract` | `packages/engine/src/transfer/transfer-types.ts` | L39-L55 | yes |
| `ClubFinances` | `packages/engine/src/transfer/transfer-types.ts` | L57-L67 | yes |
| `FinancialTransaction` | `packages/engine/src/transfer/transfer-types.ts` | L69-L80 | yes |
| `TransferOffer` | `packages/engine/src/transfer/transfer-types.ts` | L82-L104 | yes |
| `ContractProposal` | `packages/engine/src/transfer/transfer-types.ts` | L106-L122 | yes |
| `TransferRecord` | `packages/engine/src/transfer/transfer-types.ts` | L124-L146 | yes |
| `LoanRecord` | `packages/engine/src/transfer/transfer-types.ts` | L148-L162 | yes |
| `ValuationBreakdown` | `packages/engine/src/transfer/transfer-types.ts` | L164-L180 | yes |
| `SquadGap` | `packages/engine/src/transfer/transfer-types.ts` | L182-L188 | yes |
| `PlayerTrainingPeriod` | `packages/engine/src/transfer/transfer-types.ts` | L192-L204 | yes |
| `ScheduledInstallment` | `packages/engine/src/transfer/transfer-types.ts` | L206-L214 | yes |
| `RecruitmentTarget` | `packages/engine/src/transfer/transfer-types.ts` | L222-L235 | yes |
| `CompetitionRegistrationRules` | `packages/engine/src/transfer/transfer-types.ts` | L237-L250 | yes |
| `OverrideAuditEntry` | `packages/engine/src/transfer/transfer-types.ts` | L252-L257 | yes |
| `AgeVerificationOverrideRecord` | `packages/engine/src/transfer/transfer-types.ts` | L259-L275 | yes |
| `SquadRegistration` | `packages/engine/src/transfer/transfer-types.ts` | L277-L290 | yes |
| `SerializedTransferMarketState` | `packages/engine/src/transfer/transfer-types.ts` | L292-L303 | yes |
| `PlayerAttributes` | `packages/engine/src/types/index.ts` | L18-L78 | yes |
| `GranularActiveInjury` | `packages/engine/src/types/index.ts` | L80-L92 | yes |
| `LegacyUnclassifiedInjury` | `packages/engine/src/types/index.ts` | L94-L106 | yes |
| `QuarantinedInjuryRecord` | `packages/engine/src/types/index.ts` | L108-L117 | yes |
| `GranularActiveSuspension` | `packages/engine/src/types/index.ts` | L126-L137 | yes |
| `LegacyUnclassifiedSuspension` | `packages/engine/src/types/index.ts` | L139-L149 | yes |
| `QuarantinedSuspensionRecord` | `packages/engine/src/types/index.ts` | L151-L161 | yes |
| `SimPlayer` | `packages/engine/src/types/index.ts` | L168-L199 | yes |
| `TacticalSetup` | `packages/engine/src/types/index.ts` | L201-L212 | yes |
| `TeamLineup` | `packages/engine/src/types/index.ts` | L214-L222 | yes |
| `MatchEvent` | `packages/engine/src/types/index.ts` | L224-L235 | yes |
| `MatchStats` | `packages/engine/src/types/index.ts` | L237-L256 | yes |
| `MatchResult` | `packages/engine/src/types/index.ts` | L258-L264 | yes |
| `FixtureStatusHistoryEntry` | `packages/engine/src/types/index.ts` | L278-L288 | yes |
| `Fixture` | `packages/engine/src/types/index.ts` | L290-L318 | yes |
| `SimClub` | `packages/engine/src/types/index.ts` | L320-L333 | yes |
| `CompetitionRules` | `packages/engine/src/types/index.ts` | L338-L350 | yes |
| `SimCompetition` | `packages/engine/src/types/index.ts` | L352-L367 | yes |
| `StandingEntry` | `packages/engine/src/types/index.ts` | L369-L383 | yes |
| `CompetitionSuspensionCheckResult` | `packages/engine/src/world/state-normalizer.ts` | L12-L16 | yes |
| `PlayerSelectionAvailabilityResult` | `packages/engine/src/world/state-normalizer.ts` | L18-L22 | yes |
| `ISqliteWorldRepository` | `packages/engine/src/world/storage-adapter.ts` | L48-L66 | yes |
| `SerializedWorldState` | `packages/engine/src/world/types.ts` | L17-L34 | yes |
| `IWorldStorageAdapter` | `packages/engine/src/world/types.ts` | L36-L39 | yes |
| `FootballWorldOptions` | `packages/engine/src/world/types.ts` | L41-L48 | yes |

## 3. Type Aliases

| Type Name | File Path | Lines | Exported |
| :--- | :--- | :---: | :---: |
| `RealNationality` | `apps/web/src/lib/constants.ts` | L40-L40 | yes |
| `TacticalPhilosophyId` | `apps/web/src/lib/constants.ts` | L80-L80 | yes |
| `SupportedFormation` | `apps/web/src/lib/constants.ts` | L91-L91 | yes |
| `CreateCareerDto` | `apps/web/src/lib/validation.ts` | L23-L23 | yes |
| `ClubQueryDto` | `apps/web/src/lib/validation.ts` | L35-L35 | yes |
| `UpdateTacticsDto` | `apps/web/src/lib/validation.ts` | L60-L60 | yes |
| `UpdateLineupDto` | `apps/web/src/lib/validation.ts` | L72-L72 | yes |
| `PostMatchPipelineStep` | `apps/web/src/server/services/post-match-processing.service.ts` | L54-L54 | yes |
| `PrismaTransactionClient` | `packages/db/src/repository.ts` | L32-L32 | yes |
| `PostMatchLockAcquireResult` | `packages/db/src/repository.ts` | L68-L80 | yes |
| `TransferWindowType` | `packages/engine/src/calendar/types.ts` | L3-L3 | yes |
| `SlotType` | `packages/engine/src/calendar/types.ts` | L32-L32 | yes |
| `EmploymentStatus` | `packages/engine/src/career/career-types.ts` | L4-L4 | yes |
| `JobSecurityStatus` | `packages/engine/src/career/career-types.ts` | L6-L6 | yes |
| `ExitReason` | `packages/engine/src/career/career-types.ts` | L8-L14 | yes |
| `ObjectiveCategory` | `packages/engine/src/career/career-types.ts` | L16-L22 | yes |
| `ObjectivePriority` | `packages/engine/src/career/career-types.ts` | L24-L24 | yes |
| `ObjectiveStatus` | `packages/engine/src/career/career-types.ts` | L26-L32 | yes |
| `ManagerContractStatus` | `packages/engine/src/career/career-types.ts` | L52-L52 | yes |
| `JobVacancyStatus` | `packages/engine/src/career/career-types.ts` | L155-L155 | yes |
| `JobApplicationStatus` | `packages/engine/src/career/career-types.ts` | L157-L167 | yes |
| `JobOfferStatus` | `packages/engine/src/career/career-types.ts` | L169-L169 | yes |
| `InboxMessageCategory` | `packages/engine/src/career/career-types.ts` | L253-L268 | yes |
| `ClubStaffRole` | `packages/engine/src/club/club-org-types.ts` | L4-L12 | yes |
| `TrainingSessionType` | `packages/engine/src/club/club-org-types.ts` | L54-L61 | yes |
| `TrainingIntensity` | `packages/engine/src/club/club-org-types.ts` | L63-L63 | yes |
| `IndividualFocusCategory` | `packages/engine/src/club/club-org-types.ts` | L65-L71 | yes |
| `FacilityType` | `packages/engine/src/club/club-org-types.ts` | L138-L145 | yes |
| `BoardRequestType` | `packages/engine/src/club/club-org-types.ts` | L203-L208 | yes |
| `BoardRequestStatus` | `packages/engine/src/club/club-org-types.ts` | L210-L210 | yes |
| `FinancialRiskLevel` | `packages/engine/src/club/club-org-types.ts` | L226-L231 | yes |
| `CompetitionFormatType` | `packages/engine/src/competition/competition-config.ts` | L4-L9 | yes |
| `QualificationTarget` | `packages/engine/src/competition/competition-config.ts` | L11-L17 | yes |
| `SuspensionScope` | `packages/engine/src/competition/disciplinary-types.ts` | L5-L5 | yes |
| `CupRound` | `packages/engine/src/competition/types.ts` | L17-L23 | yes |
| `InjuryBodyPart` | `packages/engine/src/injury/types.ts` | L3-L11 | yes |
| `InjurySeverity` | `packages/engine/src/injury/types.ts` | L13-L13 | yes |
| `Formation` | `packages/engine/src/manager/manager-types.ts` | L3-L3 | yes |
| `Mentality` | `packages/engine/src/manager/manager-types.ts` | L5-L5 | yes |
| `Tempo` | `packages/engine/src/manager/manager-types.ts` | L7-L7 | yes |
| `PressingIntensity` | `packages/engine/src/manager/manager-types.ts` | L9-L9 | yes |
| `DefensiveLine` | `packages/engine/src/manager/manager-types.ts` | L11-L11 | yes |
| `Width` | `packages/engine/src/manager/manager-types.ts` | L13-L13 | yes |
| `PassingStyle` | `packages/engine/src/manager/manager-types.ts` | L15-L15 | yes |
| `BuildUp` | `packages/engine/src/manager/manager-types.ts` | L17-L17 | yes |
| `DefensiveTransition` | `packages/engine/src/manager/manager-types.ts` | L19-L19 | yes |
| `TacticalPhilosophy` | `packages/engine/src/manager/manager-types.ts` | L21-L28 | yes |
| `PlayerImportance` | `packages/engine/src/manager/rotation-engine.ts` | L5-L5 | yes |
| `InMatchPlayer` | `packages/engine/src/match/match-kernel.ts` | L16-L22 | yes |
| `MatchPhase` | `packages/engine/src/match/match-types.ts` | L3-L14 | yes |
| `MatchEventType` | `packages/engine/src/match/match-types.ts` | L16-L47 | yes |
| `PreparationStatus` | `packages/engine/src/matchday/matchday-types.ts` | L9-L9 | yes |
| `AgeDevelopmentPhase` | `packages/engine/src/progression/types.ts` | L3-L3 | yes |
| `AttributeWeights` | `packages/engine/src/rating/ovr-calculator.ts` | L3-L3 | no |
| `ScoutingAssignmentType` | `packages/engine/src/scouting/scouting-types.ts` | L3-L3 | yes |
| `ScoutingAssignmentStatus` | `packages/engine/src/scouting/scouting-types.ts` | L4-L4 | yes |
| `ScoutRecommendation` | `packages/engine/src/scouting/scouting-types.ts` | L5-L5 | yes |
| `ShortlistPriority` | `packages/engine/src/scouting/scouting-types.ts` | L6-L6 | yes |
| `MatchPlayer` | `packages/engine/src/simulation/match-engine.ts` | L5-L5 | yes |
| `DataSource` | `packages/engine/src/transfer/transfer-types.ts` | L4-L4 | yes |
| `SquadRole` | `packages/engine/src/transfer/transfer-types.ts` | L6-L11 | yes |
| `ContractStatus` | `packages/engine/src/transfer/transfer-types.ts` | L13-L13 | yes |
| `TransferType` | `packages/engine/src/transfer/transfer-types.ts` | L15-L15 | yes |
| `NegotiationStatus` | `packages/engine/src/transfer/transfer-types.ts` | L17-L24 | yes |
| `TransactionType` | `packages/engine/src/transfer/transfer-types.ts` | L26-L35 | yes |
| `RecruitmentPriority` | `packages/engine/src/transfer/transfer-types.ts` | L37-L37 | yes |
| `HomegrownClassification` | `packages/engine/src/transfer/transfer-types.ts` | L190-L190 | yes |
| `RegistrationEligibilityStatus` | `packages/engine/src/transfer/transfer-types.ts` | L216-L220 | yes |
| `Position` | `packages/engine/src/types/index.ts` | L1-L16 | yes |
| `ActiveInjuryState` | `packages/engine/src/types/index.ts` | L119-L122 | yes |
| `SuspensionScopeType` | `packages/engine/src/types/index.ts` | L124-L124 | yes |
| `ActiveSuspensionState` | `packages/engine/src/types/index.ts` | L163-L166 | yes |
| `FixtureStatus` | `packages/engine/src/types/index.ts` | L267-L274 | yes |
| `ScheduleProvenance` | `packages/engine/src/types/index.ts` | L276-L276 | yes |
| `CompetitionFormat` | `packages/engine/src/types/index.ts` | L335-L335 | yes |
| `TieBreakerRule` | `packages/engine/src/types/index.ts` | L336-L336 | yes |

---

# 25. Complete Algorithms & Mathematical Formulas Reference

Every formula below is extracted directly from `@fbm/engine` source code.

## 1. Positional OVR (`rating/ovr-calculator.ts:5-179`)
$$\text{OVR} = \text{clamp}_{1}^{100}\left(\text{round}\left(\sum_{k} w_{p,k} \cdot a_k\right)\right)$$
- **Example (`ST`):** `finishing: 0.22`, `offTheBall: 0.16`, `composure: 0.14`, `shotPower: 0.12`, `acceleration: 0.10`, `headingAccuracy: 0.09`, `pace: 0.09`, `dribbling: 0.08`.
- **Example (`GK`):** `gkReflexes: 0.25`, `gkDiving: 0.20`, `gkPositioning: 0.20`, `gkHandling: 0.15`, `gkOneOnOnes: 0.10`, `anticipation: 0.05`, `composure: 0.05`.

## 2. Deterministic PRNG (`simulation/prng.ts:5-70`)
Mulberry32 (`t = state += 0x6d2b79f5`, `t = imul(t ^ (t >>> 15), t | 1)`, `t ^= t + imul(t ^ (t >>> 7), t | 61)`, output `((t ^ (t >>> 14)) >>> 0) / 4294967296`).
- **Per-Fixture Seed (`world/football-world.ts`):** `fixtureSeed = (_seed + fixtureIdx * 1013 + fixture.round * 37) >>> 0`.

## 3. Match Simulation (`simulation/match-engine.ts` & `match/match-kernel.ts`)
- **Minute Condition Decay:** $\Delta c = \frac{0.28}{\max(0.5, \text{stamina}/100)} \cdot m_{\text{tempo}} \cdot m_{\text{press}}$, floored at `45`.
- **Possession Ratio:** $\text{mid}_H = \text{sector}(\text{CM,DM,LM,RM}) \cdot 1.10 \cdot m_{\text{line}}$, $\text{ratio} = \frac{\text{mid}_H}{\text{mid}_H + \text{mid}_A}$.
- **Shot Probability:** $P(\text{shot}) = \text{clamp}_{0.20}^{0.85}\left(0.54 + \frac{\text{att} - \text{def}}{100} \cdot 0.80 + b_{\text{mentality}}\right)$.
- **Expected Goals (xG):** $\text{shotQ} = \frac{0.45\text{FIN} + 0.30\text{COM} + 0.25\text{POW}}{100} \cdot \max(0.75, \frac{\text{cond}}{100})$; $\text{xG} = \text{clamp}_{0.04}^{0.65}\left((0.145 + \delta_{\text{line}}) \cdot \frac{\text{shotQ}}{\max(0.5, \text{def}/100)} \cdot (1.2 U + 0.4)\right)$.
- **Goal Probability (on target):** $P(\text{goal}) = \text{clamp}_{0.18}^{0.65}\left(0.36 \cdot \frac{\text{shotQ}}{\max(0.4, \text{gkQ})}\right)$.
- **Penalty Shootout (`match/penalty-shootout.ts`):** $P(\text{score}) = \text{clamp}_{0.55}^{0.92}\left(0.76 + \frac{\text{shooterR} - \text{gkR}}{100} \cdot 0.15\right)$.

## 4. Condition, Fatigue & Sharpness (`calendar/recovery-engine.ts`)
- **Condition Ceiling:** $\text{clamp}_{60}^{100}(100 - \text{round}(0.4 \cdot \text{fatigue}))$.
- **Daily Fatigue Dissipation:** $\text{clamp}_{3}^{12}(6 + (\text{NF} - 50) \cdot 0.08)$.
- **Daily Condition Recovery:** $\text{clamp}_{10}^{25}(18 + (\text{NF} - 50) \cdot 0.12)$, capped at ceiling.
- **Match Fatigue Accumulation:** $\text{clamp}_{1}^{35}\left(14 \cdot \frac{\min(120, \text{mins})}{90} \cdot m_{\text{congestion}} \cdot m_{\text{age}} \cdot m_{\text{fitness}}\right)$.

## 5. Player Progression (`progression/progression-engine.ts`)
- **Match XP:** `25 * ageMult * headroomMult * perfMult`; `100 XP` = `+1` weighted positional attribute (if resulting `OVR <= potentialRating`).
- **Annual Decline (`age >= 30`):** $P(\text{decline}) = \max(0.15, \min(0.90, 0.35 + (\text{age}-30)\cdot 0.12) - \min(0.85, \text{NF}/110))$.

## 6. Player Valuation & Wages (`transfer/player-valuation.ts`)
- **Base Market Value:** $V = 50000 \cdot \left(\frac{\text{OVR}}{50}\right)^{4.8} \cdot (1 + \max(0, \text{POT}-\text{OVR}) \cdot 0.035) \cdot f_{\text{age}} \cdot f_{\text{contract}} \cdot f_{\text{rep}} \cdot f_{\text{form}}$.
- **Wage Expectation:** $\text{clamp}_{500}^{650000}\left(\max\left(\left(\frac{\text{OVR}}{50}\right)^{4.2} \cdot 1250 \cdot \left(0.8 + \frac{\text{rep}}{250}\right), 1.15 \cdot w_{\text{cur}}\right)\right)$.

## 7. Board Confidence, Manager Salary & Infrastructure
- **Board Step (`career/board-engine.ts`):** $\Delta = \text{clamp}_{-\text{maxStep}}^{+\text{maxStep}}(\text{round}((\text{target} - \text{cur}) \cdot 0.45))$, `maxStep = 12` (monthly) or `18` (seasonal).
- **Manager Salary (`career/manager-contract-engine.ts`):** $\text{clamp}_{1500}^{250000}\left(\text{round}\left(\frac{(\max(30,\text{clubRep})/40)^3 \cdot 3500 \cdot (0.85 + \text{mgrRep}/250)}{100}\right) \cdot 100\right)$.
- **Facility Upgrade Cost (`club/infrastructure-engine.ts`):** $\text{round}((\text{cur} \cdot 28000 + 250000) \cdot (\Delta / 5))$.
- **Stadium Expansion Cost:** $\text{seats} \cdot 1800$.

---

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

---

# 27. State Machines Reference

## 1. Interactive Match Phase (`MatchPhaseEngine`)

```mermaid
stateDiagram-v2
    [*] --> PRE_MATCH
    PRE_MATCH --> FIRST_HALF
    FIRST_HALF --> HALF_TIME
    HALF_TIME --> SECOND_HALF
    SECOND_HALF --> COMPLETED
    SECOND_HALF --> FULL_TIME_PENDING_EXTRA_TIME
    FULL_TIME_PENDING_EXTRA_TIME --> EXTRA_TIME_FIRST_HALF
    EXTRA_TIME_FIRST_HALF --> EXTRA_TIME_HALF_TIME
    EXTRA_TIME_HALF_TIME --> EXTRA_TIME_SECOND_HALF
    EXTRA_TIME_SECOND_HALF --> COMPLETED
    EXTRA_TIME_SECOND_HALF --> PENALTY_SHOOTOUT
    PENALTY_SHOOTOUT --> COMPLETED
    FIRST_HALF --> ABANDONED: "< 7 active players"
    SECOND_HALF --> ABANDONED: "< 7 active players"
```
Invalid transitions throw `InvalidPhaseTransitionError`.

## 2. Post-Match Processing (`post_match_processing`)

```mermaid
stateDiagram-v2
    [*] --> ACQUIRED: "acquirePostMatchLock()"
    ACQUIRED --> PROCESSING: "startPostMatchProcessing()"
    PROCESSING --> COMPLETED: "commitPostMatchProcessing() [TX]"
    ACQUIRED --> FAILED: "failPostMatchProcessing()"
    PROCESSING --> FAILED: "failPostMatchProcessing()"
    FAILED --> ACQUIRED: "acquirePostMatchLock() [reclaim]"
    ACQUIRED --> ACQUIRED: "lease expired -> reclaim (fencing_version+1)"
    PROCESSING --> ACQUIRED: "lease expired -> reclaim (fencing_version+1)"
```

## 3. Transfer Negotiation (`NegotiationEngine`)

```mermaid
stateDiagram-v2
    [*] --> OFFER_SUBMITTED
    OFFER_SUBMITTED --> PENDING_RESPONSE: "Human seller"
    OFFER_SUBMITTED --> TERMS_AGREED: ">=90% asking or free agent"
    OFFER_SUBMITTED --> COUNTER_OFFER: "50-89% asking"
    OFFER_SUBMITTED --> REJECTED: "<50% asking"
    PENDING_RESPONSE --> TERMS_AGREED
    PENDING_RESPONSE --> COUNTER_OFFER
    PENDING_RESPONSE --> REJECTED
    COUNTER_OFFER --> TERMS_AGREED
    COUNTER_OFFER --> REJECTED
    TERMS_AGREED --> COMPLETED: "finalizeTransfer()"
```

## 4. Manager Employment (`careerState.humanManager`)

```mermaid
stateDiagram-v2
    [*] --> EMPLOYED: "createCareer()"
    EMPLOYED --> UNEMPLOYED: "Resign / Dismissed / Contract Expired"
    UNEMPLOYED --> EMPLOYED: "Accept Job Offer (switchHumanClub)"
    EMPLOYED --> RETIRED: "retireHumanManager()"
    UNEMPLOYED --> RETIRED: "retireHumanManager()"
```

---

# 28. Security, Concurrency & Integrity Architecture

## 1. Security Boundary & Unsupported Public Hosting
- **Local Single-User Trust Boundary:** FBM_GAME has **no user authentication, no session cookies, and no RBAC**. Any caller reaching `http://127.0.0.1:3000` can read/mutate any `saveId`. Public internet hosting and multi-tenant isolation are **unsupported**.
- **SQL Injection Protection:** All Prisma queries and `$queryRawUnsafe` / `$executeRawUnsafe` calls use positional `?` parameter bindings (no string interpolation of user input).
- **Registration Override Signing (`RegistrationEngine`):** `AgeVerificationOverrideRecord` uses HMAC-SHA256 (`FBM_OVERRIDE_HMAC_SECRET`, minimum 16 chars in production) with `crypto.timingSafeEqual`.
- **Core Database Protection (`packages/db/src/security.ts`):** `assertDatabaseAccessAllowed()` fails closed in test environments if `DATABASE_URL` is missing or resolves to `fbm_core.db`.

## 2. Concurrency Architecture

| Mechanism | Scope | Implementation |
| :--- | :--- | :--- |
| **SQLite WAL & Busy Timeout** | Writable runtime DBs | `ensureRuntimePragmas()` sets `busy_timeout=5000`, `foreign_keys=ON`, `journal_mode=WAL`, `synchronous=NORMAL` (skipped on `fbm_core.db`). |
| **In-Process Mutex** | `CareerService` per `saveId` | `saveLocks` Map serializes concurrent saves/advances in the same Node process. |
| **Optimistic Concurrency (CAS)** | `save_games`, `match_preparations`, `match_sessions` | `UPDATE ... SET version = version + 1 WHERE ... AND version = ?` → `0` rows throws `ConcurrencyConflictError` (`409`). |
| **Leased Fencing Tokens** | `post_match_processing` | `lock_token` (UUID) + `fencing_version` + SQLite `julianday(lease_expires_at) > julianday('now')`. |
| **Command Idempotency** | `match_session_requests` | `(career_id, fixture_id, request_id)` + SHA-256 `payload_hash` replays identical responses and rejects mismatched payloads (`409`). |
| **Atomic Employment & Finalization TX** | `commitCareerEmploymentMutationTx`, `finalizeInteractiveMatchTx` | Single SQLite `$transaction` verifying no active match/simulation/pending post-match before committing `save_games`. |

> [!IMPORTANT]
> **Atomic vs. Preflight Checks:** `commitCareerEmploymentMutationTx` and `finalizeInteractiveMatchTx` enforce mutual exclusion **inside** a single SQLite `$transaction`. By contrast, `MatchdayService.savePreparation` and `MatchSimulationService.simulateMatch` perform two separate writes with compensating `try/catch` rollbacks rather than a single transaction.

---

# 29. Error Handling Reference

## 1. Repository & Domain Error Classes
- `StaleFencingTokenError` (`packages/db/src/repository.ts:11`): Lease expired or superseded (`409`).
- `ConcurrencyConflictError` (`packages/db/src/repository.ts:18`): CAS version mismatch or active match/post-match mutual exclusion (`409`).
- `SaveNotFoundError` (`packages/db/src/repository.ts:25`): Missing `save_games` or `match_sessions` row (`404`).
- `InvalidPhaseTransitionError` (`packages/engine/src/match/match-phase-engine.ts`): Invalid match phase command (`400`).

## 2. HTTP Status Mapping Summary
- **`400 Bad Request`:** `ZodError`, `SyntaxError` (malformed JSON), `DomainValidation`, `ManagerUnemployed`, `PreMatchPreparationNotReady`, `InvalidLineupState`, `InvalidSubstitution`, `GoalkeeperRequired`.
- **`403 Forbidden`:** `UnauthorizedFixture`, `UnauthorizedClub`, `UnauthorizedAccess`.
- **`404 Not Found`:** `SaveNotFoundError`, `FixtureNotFound`, `MatchSessionNotFound`, `SimulationNotFound`, `VacancyNotFound`, `OfferNotFound`.
- **`409 Conflict`:** `ConcurrencyConflictError`, `StaleFencingTokenError`, `SessionVersionConflict`, `DuplicateRequestIdPayloadMismatch`, `ActiveMatchSessionPending`, `BatchSimulationInProgress`, `PostMatchProcessingPending`.
- **`500 Internal Server Error`:** Unhandled exceptions or `SimulationPersistenceFailure`.

---

# 30. Performance Architecture

## 1. Implemented Optimizations
1. **`CareerService.listCareers()` (`json_extract`):** Queries `save_games` metadata directly in SQLite using `json_extract(payload_json, ...)` instead of deserializing 8–60 MB `FootballWorld` snapshots for every save row.
2. **Optimized World Hydration (`loadCareerWorld`):** Instantiates `new FootballWorld([], [], [], [])` and calls `world.loadWorld(snapshot)` instead of building a pristine world from `WorldDataLoader` before overwriting it.
3. **Database Indexes:** Composite primary keys and targeted indexes (`idx_match_prep_career_fixture`, `idx_match_sim_career_fixture`, `idx_post_match_career_fixture`, `idx_post_match_lease`, `idx_match_sessions_career_status`).
4. **Test DB Isolation (`prepareTestDatabase`):** Copies only schema + 7 static reference tables from `fbm_core.db`, avoiding copying the 1.35 GB `save_games` table.

## 2. Measured Benchmarks (`docs/PERFORMANCE_REPORT.md`)
**Environment:** Intel i5-1135G7 / 8 GB RAM / Windows 11 against `data/fbm_test.db`:
- **Career Creation:** `1,754–2,344 ms`
- **Cold World Load:** `425 ms` (target `<= 5,000 ms`)
- **Warm World Load (p50 / p95):** `384 ms` / `408 ms`
- **Dashboard Navigation (p50 / p95):** `388 ms` / `422 ms` (target `<= 2,000 ms`)
- **Day Advance (p50 / p95):** `1,012 ms` / `1,059 ms` (target `<= 3,000 ms`)
- **1st-Season Full Sim (119 clubs):** `18,720 ms` (target `<= 30,000 ms`)
- **RSS Peak:** `419 MB` (5-day loop), `594–785 MB` (3-season run)

## 3. Scalability Limitations
- **3-Season Snapshot Growth:** Initial save snapshot is **8.18 MB** (`8,577,149` bytes) and grows to **60.4 MB** (`63,350,033` bytes) after 3 full seasons due to accumulated `fixtures`, `matchEventsJson`, financial ledgers, and career history. Multi-decade careers without snapshot pruning will increase JSON parse/stringify latency and memory footprint.

---

# 31. Testing & Requirement-to-Test Traceability

## 1. Test Infrastructure Summary
- **`@fbm/engine` (`packages/engine/test/`):** 21 `.test.ts` files (`204` test cases total; `package.json` `test` script executes 18 suites / `160` tests via `node --test --experimental-strip-types`).
- **`@fbm/web` (`apps/web/test/`):** 33 `.test.ts` files (`255` top-level tests / `262` TAP entries in full regression) + 5 Puppeteer browser E2E scripts (`run_browser_closure.mjs`, etc.). DB-backed suites use `prepareTestDatabase()` from `@fbm/db/testing` and `--test-concurrency=1` to avoid port `3000` collisions.
- **`apps/pipeline/tests/`:** `test_pipeline.py` (5 `pytest` tests).

## 2. Historical Verification Baselines (From Project Reports)
- **Historical Full Regression:** `417/417` across 47 suites.
- **Post-Demo Targeted Regression:** `15/15`.
- **Latest Backend Targeted Regression:** `81/81` across 9 suites.
- **Final V1.0 Consolidated Regression (`FBM_GAME_V1_FINAL_RELEASE_ACCEPTANCE_REPORT.md`):** `422/422` PASS (`160/160` `@fbm/engine` across 18 suites + `262/262` `@fbm/web` across 42 suites, exit code `0`) + `run_browser_closure.mjs` PASS (`0` console errors, `0` 404s).
*(Note: No test suites were re-executed during this read-only documentation task.)*

## 3. Feature-to-Test Traceability Matrix

| Feature Area | Source Modules | Test Suites |
| :--- | :--- | :--- |
| Core Engine, PRNG, OVR | `world/`, `simulation/`, `rating/` | `simulation.test.ts`, `benchmark.test.ts`, `database-integration.test.ts` |
| Calendar & Competitions | `calendar/`, `competition/` | `calendar.test.ts`, `competition.test.ts`, `competition-foundation.test.ts`, `competition-lifecycle-edge-cases.test.ts`, `disciplinary-engine.test.ts` |
| AI Managers & Tactics | `manager/`, `tactics.service.ts` | `manager.test.ts`, `manager-hardening.test.ts`, `squad-tactics.test.ts`, `tactics-match-simulation.test.ts` |
| Transfers, Contracts & Scouting | `transfer/`, `scouting/` | `transfer.test.ts`, `transfer-validation.test.ts`, `age-integrity.test.ts`, `scouting.test.ts`, `scouting-transfers.test.ts`, `phase-5-4-*.test.ts` |
| Matchday, Live Session & Post-Match | `match/`, `matchday/`, `interactive-match.service.ts`, `post-match-processing.service.ts` | `match-simulation.test.ts`, `interactive-match.test.ts`, `phase-5-5-*.test.ts`, `phase-6-*.test.ts`, `stage-2-*.test.ts`, `stage-3-*.test.ts`, `stage-5-*.test.ts` |
| Player Progression, Recovery & Injury | `progression/`, `injury/`, `recovery-engine.ts` | `player-progression.test.ts`, `condition-recovery-fatigue.test.ts`, `injury-lifecycle.test.ts` |
| Manager Career (Phase 7) | `career/`, `board/jobs/manager/inbox.service.ts` | `phase-7-career-management.test.ts`, `phase-7-career-integration.test.ts`, `phase-7-browser-e2e.test.ts` |
| Club Infrastructure & Finances (Phase 8) | `club/`, `finances/staff/training/academy/infrastructure.service.ts` | `phase-8-club-infrastructure.test.ts`, `phase-8-club-integration.test.ts`, `phase-8-browser-e2e.test.ts`, `backend-closure-verification.test.ts` |
| DB Isolation & Legacy Saves | `packages/db/src/*` | `stage-1-db-isolation.test.ts`, `stage-3-1-*.test.ts`, `smoke.test.ts` |
| Data Pipeline | `apps/pipeline/*.py` | `apps/pipeline/tests/test_pipeline.py` |

---

# 32. Configuration Reference

## 1. Environment Variables

| Variable | Required | Default / Example | Used By | Purpose |
| :--- | :---: | :--- | :--- | :--- |
| `DATABASE_URL` | Yes (in test) | `file:C:/Projects/FBM_GAME/data/fbm_core.db` | `packages/db`, `apps/web` | SQLite file path for Prisma & `SqliteWorldRepository`. |
| `FBM_OVERRIDE_HMAC_SECRET` | Yes (prod) | `>= 16` chars string | `RegistrationEngine` | HMAC-SHA256 signing key for `AgeVerificationOverrideRecord`. |
| `NODE_ENV` | Optional | `development` / `production` / `test` | `client.ts`, `security.ts`, `registration-engine.ts` | Controls Prisma logging, singleton caching, and test detection. |
| `FBM_TEST_MODE` | Test only | `"1"` | `packages/db/src/security.ts` | Forces test-mode core DB protection (`assertDatabaseAccessAllowed`). |
| `FBM_TEST_RUNNER` | Test only | `"1"` | `packages/db/src/security.ts` | Alternate test-runner detection flag. |
| `TEST_WORKER_ID` | Test only | Worker ID string | `packages/db/src/test-db.ts` | Isolates per-worker `fbm_test_<id>.db` files. |
| `NODE_TEST_CONTEXT` | Auto (Node) | Set by `node --test` | `packages/db/src/test-db.ts` | Triggers `p<pid>` isolated test DB suffix. |

## 2. Package Scripts

| Package | Script | Command | Purpose |
| :--- | :--- | :--- | :--- |
| Root | `build` | `pnpm --filter "@fbm/*" run build` | Builds `@fbm/db`, `@fbm/engine`, and `@fbm/web`. |
| Root | `test` | `pnpm --filter "@fbm/*" run test` | Runs workspace test suites. |
| Root | `pipeline` | `python apps/pipeline/main.py` | Runs Python ETL pipeline. |
| `@fbm/db` | `build` | `tsc` | Compiles `packages/db/src` → `dist/`. |
| `@fbm/db` | `prisma:generate` | `prisma generate` | Generates `@prisma/client` from `schema.prisma`. |
| `@fbm/engine` | `build` | `tsc` | Compiles `packages/engine/src` → `dist/`. |
| `@fbm/engine` | `test` | `node --test --experimental-strip-types ...` | Runs 18 core engine test suites (160 tests). |
| `@fbm/web` | `dev` / `build` / `start` | `next dev` / `next build` / `next start` | Runs Next.js 14 dev/prod server. |
| `@fbm/web` | `test` | `node --env-file=.env.test --test --experimental-strip-types test/**/*.test.ts` | Runs web backend & integration tests. |

---

# 33. Installation, Setup & Runtime Lifecycle (Windows PowerShell)

## 1. Prerequisites
- **Node.js:** `v22.14+` (required for `--experimental-strip-types` and `node:sqlite`)
- **pnpm:** `v9+`
- **Python:** `3.11+` (optional, only for running `apps/pipeline` or `pytest`)

## 2. Installation & Build Order
```powershell
pnpm install
pnpm --filter @fbm/db run prisma:generate
pnpm --filter @fbm/db run build
pnpm --filter @fbm/engine run build
pnpm --filter @fbm/web run build
```

## 3. Database & Environment Setup
Do **not** point runtime gameplay directly at `data/fbm_core.db` if you wish to keep it pristine. Copy `data/fbm_core.db` to `data/fbm_runtime.db` (or use `data/fbm_demo.db`) and configure `apps/web/.env`:
```env
DATABASE_URL="file:C:/Projects/FBM_GAME/data/fbm_runtime.db"
FBM_OVERRIDE_HMAC_SECRET="replace_with_32_char_random_secret"
```

## 4. Starting & Accessing the Application
```powershell
pnpm --filter @fbm/web run start -p 3000
# Open http://127.0.0.1:3000
```

## 5. Runtime Startup Lifecycle
1. Next.js initializes `apps/web/src/server/db/client.ts` on first API route invocation.
2. `SqliteWorldRepository` runs `assertDatabaseAccessAllowed()`, normalizes `DATABASE_URL`, and caches `prisma` + `worldRepository` singletons.
3. On first DB write/load, `ensureRuntimePragmas()` applies `busy_timeout=5000`, `foreign_keys=ON`, `journal_mode=WAL`, and `synchronous=NORMAL` (unless `fbm_core.db`).
4. `ensureSaveGameTable()` / `ensureMatchSessionTable()` / `ensurePostMatchProcessingTable()` idempotently ensure runtime tables exist.
5. `CareerService.loadCareerWorld(saveId)` loads `save_games.payload_json` and hydrates `FootballWorld` via `world.loadWorld(snapshot)`.

---

# 34. Development History (Phases 1–8)

1. **Phase 1 — Core Engine Foundation:** Implemented `FootballWorld`, `DeterministicPRNG` (Mulberry32), `MatchSimulator`, and `calculateOvr` (`POSITIONAL_WEIGHTS`).
2. **Phase 2 — World Calendar & Competition Engine:** Implemented `WorldCalendar`, `SeasonCalendar`, `FixtureScheduler` (SHA-256 history chain), `RoundRobinGenerator`, `LeagueTable`, `CupEngine`, `PromotionRelegationManager`, `EuropeanQualificationResolver`, and `DisciplinaryEngine`.
3. **Phase 3 — AI Managers & Tactical Intelligence:** Implemented `AIManager`, `FormationSelector`, `SquadSelector`, `RotationEngine`, `SubstitutionEngine`, `TacticalEngine`, and `ManagerProfileFactory`.
4. **Phase 4 — Transfers, Contracts, Registration & Scouting:** Implemented `TransferMarket`, `NegotiationEngine`, `ContractEngine`, `LoanEngine`, `PlayerValuationEngine`, `RecruitmentEngine`, `RegistrationEngine` (HMAC overrides), `FinancialEngine`, `ScoutingEngine`, and `FogOfWarEngine`.
5. **Phase 5 — Career Gameplay & Application Integration:** Built Next.js 14 `apps/web` client, `SqliteWorldRepository`, `MatchdayService`, `MatchSimulationService`, and `PostMatchProcessingService` (Stage 1–5 hardening, fenced leases, 219-save compatibility).
6. **Phase 6 — Advanced Matchday Experience:** Implemented `InteractiveMatchSession`, `MatchKernel`, `MatchPhaseEngine`, `MatchIntelligenceEngine`, `match_sessions`, and `match_session_requests` idempotency.
7. **Phase 7 — Complete Career Management:** Implemented `BoardEngine`, `JobMarketEngine`, `ManagerContractEngine`, `CareerHistoryTracker`, `InboxEngine`, `LegacyCareerHydrator`, and atomic `commitCareerEmploymentMutationTx`.
8. **Phase 8 — Club Infrastructure, Financial Management & Release Readiness:** Implemented `OrganizationFinanceEngine`, `StaffEngine`, `TrainingEngine`, `YouthAcademyEngine`, `InfrastructureEngine`, `KnockoutResolutionEngine`, 5 new UI pages, and 11 new API routes.
9. **Post-Phase-8 Backend Audit & Live Demo Closure:** Fixed `DEMO-001`..`DEMO-006`, added `ensureRuntimePragmas()`, `WorldDataLoader` `ES1` league normalization, `listCareers()` `json_extract` optimization, and `requireNoActiveMatch: true` atomic guards on Phase 8 mutations.

---

# 35. Architectural Decision Register

| Decision | Choice | Rationale (Source-Verified or Inferred) |
| :--- | :--- | :--- |
| **TypeScript Monorepo (`pnpm`)** | `@fbm/engine`, `@fbm/db`, `@fbm/web` | Isolates deterministic simulation logic from Next.js/Prisma I/O (*architectural inference* + `README.md`). |
| **SQLite + Prisma + Raw SQL** | SQLite with `WAL` mode | Zero-config embedded local database; raw SQL used for `save_games`, `match_sessions`, and `julianday()` lease checks where Prisma lacks native SQLite clock/CAS primitives. |
| **Snapshot Persistence (`save_games.payload_json`)** | Full `FootballWorld` JSON blob | Enables isolated per-career universes without mutating shared static `Club`/`Player`/`Fixture` reference tables. |
| **Deterministic PRNG (Mulberry32)** | Seeded per-world & per-fixture | Ensures reproducible match outcomes, regression testing, and save/reload consistency. |
| **Fenced Leases (`post_match_processing`)** | UUID `lock_token` + `fencing_version` + SQLite clock | Prevents split-brain or duplicate post-match XP/fatigue/disciplinary mutations across concurrent workers. |
| **CAS Optimistic Concurrency** | `version` column on `save_games`, `match_sessions`, `match_preparations` | Prevents lost updates from stale browser tabs or double-clicks (`409 Conflict`). |
| **Protected `fbm_core.db`** | `assertDatabaseAccessAllowed()` + `ensureRuntimePragmas()` skip | Preserves the 1.35 GB baseline dataset and 219 historical saves from accidental test or runtime corruption. |
| **Field-Level Provenance** | `data/LICENSE_PROVENANCE.json` | Separates CC0 1.0 factual data from synthesized 1–100 ratings and simulation-initialized finances. |

---

# 36. Known Limitations, Confirmed Defects & Technical Debt

## 1. Architectural & Scope Limitations
- **Local Single-User Only:** No authentication, session management, or multi-tenant isolation; public hosting and multiplayer are unsupported.
- **Snapshot Growth:** `save_games.payload_json` grows from `8.18 MB` to `60.4 MB` over 3 seasons (`docs/PERFORMANCE_REPORT.md`).
- **Baseline Data Gaps (`data/fbm_core.db`):** `119` stadiums have `NULL` `latitude`/`longitude`, `3` players have `birthDate = "UNKNOWN"`, and `849` players have `marketValueEur = 0` (addressed in candidate `data/fbm_enriched_v1.db`, not yet promoted to `fbm_core.db`).
- **Dual-DB Comment Drift:** `schema.prisma` comments mention PostgreSQL, and `README.md` mentions React Native/Expo and Fastify, none of which are implemented.

## 2. Confirmed Defects & Technical Debt (Read-Only Audit — Not Modified)
1. **Batch `simulate` vs Active Interactive Session (`match-simulation.service.ts` / `simulate/route.ts`):** `simulate/route.ts:20` maps `ActiveInteractiveSessionConflict` to `409`, but `MatchSimulationService.simulateMatch` does not check `loadMatchSession` before `acquireSimulationLock` (though `acquireSimulationLock` itself checks `match_sessions` inside its transaction). Also `FixtureAlreadyCompleted` thrown at `match-simulation.service.ts:100` is not mapped in `simulate/route.ts` (returns `500` instead of `409`).
2. **Side Effects in `GET` Handlers:** `GET .../tactics` (`TacticsService.getTactics:118`) and `GET .../matchday/[fixtureId]/preparation` (`MatchdayService.getPreparation:465`) write default records to SQLite on read.
3. **Double World Load (`players/[playerId]/route.ts:11,19,24`):** Loads the full career snapshot twice per request.
4. **Falsy `0` Coercion (`transfers/offers/route.ts:34-38`, `transfers/contracts/route.ts:31-32`, `scouting/assign/route.ts:23`):** `||` / `? :` coerces `0` values to `undefined` or `14`.
5. **Missing Concurrency/Active-Match Guards in Scouting & Transfers:** `ScoutingService` and `TransferService` do not accept `expectedVersion` or call `assertNoActiveMatchOrPostMatch`.
6. **Non-Atomic Dual Writes:** `MatchdayService.savePreparation`, `markPreparationReady`, and `MatchSimulationService.simulateMatch` use two separate DB calls with manual `try/catch` rollback instead of a single `$transaction`.
7. **Frontend UI Gaps:** `transfers/page.tsx:33,67` sets `error` without rendering it; `squad/page.tsx:44` and `scouting/page.tsx:65` toggle unused loading booleans; `matchday/[fixtureId]/page.tsx:346-350` omits `onSelectPlayer` on `SquadAvailabilityAudit`; `tailwind.config.js` lacks `tailwindcss-animate` despite `animate-in fade-in` class usage.
8. **Dead Code / Unused Imports:** Unused `RatingBadge` imports (`PitchBoard.tsx:5`, `MatchdayTacticsAndLineup.tsx:11`, `PlayerProfileModal.tsx:5`); identical ternary branches in `squad.service.ts:497`; unused imports in `matchday.service.ts:4`, `tactics.service.ts:7-13`, `post-match-processing.service.ts:5`.

---

# 37. Developer Maintenance Guide

- **Locate a Feature:** Start from the page route in `apps/web/src/app/career/[saveId]/<feature>/page.tsx` → inspect `fetch()` URL → open `apps/web/src/app/api/careers/[saveId]/<feature>/route.ts` → trace into `apps/web/src/server/services/<feature>.service.ts` → inspect `@fbm/engine` domain module and `@fbm/db` repository calls.
- **Inspect a Career Snapshot Safely (Read-Only):** Use SQLite URI mode `file:data/fbm_demo.db?mode=ro` and `json_extract(payload_json, '$.calendar')` rather than modifying `save_games` directly.
- **Debug a Failed Match or Stuck Post-Match Gate:** Check `match_sessions` (`status`, `phase`, `version`), `match_simulations` (`status`, `seed`), and `post_match_processing` (`status`, `fencing_version`, `lease_expires_at`, `last_error`).
- **Verify Determinism:** Run `MatchSimulationEngine.simulate` or `FootballWorld.advanceDay()` with identical `seed` and `SerializedWorldState` — Mulberry32 guarantees bit-identical results.
- **Add Focused Tests:** Use `prepareTestDatabase()` from `@fbm/db/testing` in `after()`-cleaned `node --test --experimental-strip-types` suites; never point tests at `data/fbm_core.db`.
- **Backup Runtime Data:** Stop `@fbm/web`, copy `data/fbm_runtime.db` (and `-wal`/`-shm` if present, or checkpoint WAL first), and verify with `PRAGMA integrity_check;`.

---

# 38. Documentation Coverage & Validation Report

**Generated:** 2026-11-30  
**Git HEAD:** `c19e382af19dce297f87c606ecf506a5c9a7667e`  
**Protected Core DB (`data/fbm_core.db`):** SHA-256 `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`, Size `1,349,169,152` bytes, `219` `save_games` (Verified untouched).

## 1. AST & Schema Coverage Matrix

| Category | Discovered | Documented | Excluded with Reason | Missing |
| :--- | ---: | ---: | :--- | ---: |
| Project-Owned Code Files (TS/TSX/JS/MJS/PY) | 301 | 301 | `node_modules/`, `.next/`, `dist/`, `data/raw/`, `docs/reports/screenshots/` (generated/deps/raw) | 0 |
| Functions / Methods / Constructors | 963 | 963 | Third-party dependency internals & generated Prisma client | 0 |
| Classes | 87+ (87 TS + PY) | 87+ | Generated Prisma client classes | 0 |
| Interfaces & Type Aliases | 317 (241 + 76) | 317 | Generated `.d.ts` files | 0 |
| Frontend Pages (+ Root Layout) | 19 (18 pages + 1 layout) | 19 | — | 0 |
| Reusable React Components | 24 | 24 | — | 0 |
| Backend Services | 20 | 20 | — | 0 |
| API Route Handlers | 72 | 72 | — | 0 |
| Database Tables (Prisma + Raw SQL) | 13 | 13 | `sqlite_*` internal tables | 0 |
| Database Columns | 165+ (10 core tables) + runtime | All | — | 0 |
| Test Files | 55 (21 engine + 33 web + 1 py) | 55 | — | 0 |

## 2. Cross-Reference Validation
- All file paths, line numbers, function signatures, and API routes were extracted via TypeScript Compiler API (`typescript ^5.7.3`), Python `ast`, and read-only SQLite `PRAGMA` inspection.
- Machine-readable inventories: [SOURCE_CODE_INVENTORY.json](SOURCE_CODE_INVENTORY.json), [FUNCTION_INVENTORY.json](FUNCTION_INVENTORY.json), [API_INVENTORY.json](API_INVENTORY.json), [DATABASE_INVENTORY.json](DATABASE_INVENTORY.json), [openapi.yaml](openapi.yaml).

---

