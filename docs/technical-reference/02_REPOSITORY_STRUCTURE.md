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

