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
