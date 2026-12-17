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

