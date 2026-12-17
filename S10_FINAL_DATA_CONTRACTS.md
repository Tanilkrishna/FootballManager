# S10 — Final Data Contracts

## 1. Player Personality (`packages/engine/src/personality/types.ts`)
- `PersonalityAttributes`: 12 bounded integer traits (1–100): `ambition`, `professionalism`, `determination`, `loyalty`, `adaptability`, `leadership`, `temperament`, `pressureHandling`, `teamwork`, `competitiveness`, `consistency`, `mediaHandling`.
- `PlayerPersonalityProfile`: `{ attributes, classification, isSimulated: true, dataSource: 'SIMULATION_INITIALIZED', lastEvolvedDate? }` stored on `SimPlayer.personality`.
- `VisiblePersonalitySummary`: Fog-of-War safe projection (`classification`, `classificationLabel`, `summary`, `leadershipTrait`, `professionalAttitude`, `behavioralTendencies[]`, `knownTraits[]`, `unknownTraitsCount`, `managerObservations[]`, `knowledgeLevel`, `isSimulated: true`, `disclaimer`).

## 2. Dressing-Room Dynamics (`packages/engine/src/dynamics/types.ts`)
- `HierarchyTier`: `'TEAM_LEADER' | 'HIGHLY_INFLUENTIAL' | 'INFLUENTIAL' | 'ESTABLISHED' | 'FRINGE' | 'NEW_ARRIVAL'`.
- `ClubDynamicsState`: `{ clubId, cohesion, atmosphere, managerialSupport, leadershipStability, hierarchy, playerTenureDays, socialGroups, activeTensions, recentEvents, processedEventKeys, lastEvaluatedDate }` stored on `SerializedCareerManagementState.clubDynamics`.

## 3. Morale & Happiness (`packages/engine/src/morale/types.ts`)
- `PlayerHappinessState`: `{ longTermHappiness, clubSatisfaction, playingTimeSatisfaction, contractSatisfaction, managerRelationshipScore, dressingRoomSatisfaction, reasons[], activeConcerns[], processedEventKeys[], lastDailyTickDate }` stored on `SimPlayer.happiness`.
- `VisibleHappinessSummary`: projected for Squad / Player Profile UI.

## 4. Playing-Time & Promises (`packages/engine/src/promises/types.ts`)
- `PlayingTimeTracker`: `{ season, starts, subAppearances, minutesPlayed, eligibleFixtures, consecutiveOmissions, unavailableFixtures, lastMatchDate?, recordedFixtureIds[] }` stored on `SimPlayer.playingTimeStats`.
- `PlayerPromise`: `{ id, playerId, clubId, type, title, createdDate, deadlineDate, targetValue, currentValue, status, resolutionReason?, resolvedDate?, linkedOperationId? }` stored on `SerializedCareerManagementState.promises`.

## 5. Manager-Player Relationships (`packages/engine/src/promises/types.ts`)
- `ManagerPlayerRelationship`: `{ playerId, trust, respect, confidence, activeDisputes[], recentInteractions[], cooldowns }` stored on `SerializedCareerManagementState.relationships`.

## 6. Manager Reputation, Board, Difficulty & Legacy (`packages/engine/src/career/career-types.ts`, `difficulty-config.ts`, `legacy-achievements-engine.ts`)
- `HumanManagerIdentity.reputationBreakdown`: `{ clubStanding, domesticReputation, continentalReputation, lastUpdatedDate }`.
- `BoardState.supporterConfidence` (0–100), `supporterReasons[]`, `processedSupporterEventKeys[]`.
- `SerializedCareerManagementState.difficulty`: `'BEGINNER' | 'STANDARD' | 'PROFESSIONAL' | 'EXPERT'`.
- `HallOfFameSummary`: `{ totalScore, tier, tierLabel, careerTotals, scoreBreakdown, methodology }`.
