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
