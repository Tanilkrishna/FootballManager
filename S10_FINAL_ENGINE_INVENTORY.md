# S10 — Final Engine Inventory

| Module | File Path | Key Classes / Exports |
|---|---|---|
| Personality | `packages/engine/src/personality/personality-engine.ts` | `PersonalityEngine` |
| Personality Types | `packages/engine/src/personality/types.ts` | `PersonalityAttributes`, `PersonalityClassification`, `PlayerPersonalityProfile`, `VisiblePersonalitySummary` |
| Dynamics | `packages/engine/src/dynamics/dynamics-engine.ts` | `DynamicsEngine` |
| Dynamics Types | `packages/engine/src/dynamics/types.ts` | `HierarchyTier`, `SocialGroup`, `DynamicsEvent`, `ClubDynamicsState` |
| Morale | `packages/engine/src/morale/morale-engine.ts` | `MoraleEngine` |
| Morale Types | `packages/engine/src/morale/types.ts` | `HappinessCategory`, `HappinessReason`, `PlayerHappinessState`, `VisibleHappinessSummary` |
| Promises | `packages/engine/src/promises/promise-engine.ts` | `PromiseEngine` |
| Interactions | `packages/engine/src/promises/interaction-engine.ts` | `InteractionEngine`, `AvailableInteractionOption` |
| Promises & Rel Types | `packages/engine/src/promises/types.ts` | `ExtendedSquadRole`, `PlayingTimeTracker`, `PlayerPromise`, `ManagerPlayerRelationship`, `InteractionRecord` |
| Reputation | `packages/engine/src/career/manager-reputation-engine.ts` | `ManagerReputationEngine` |
| Difficulty | `packages/engine/src/career/difficulty-config.ts` | `DifficultyConfigEngine`, `DifficultyLevel`, `DifficultyModifiers` |
| Legacy & HoF | `packages/engine/src/career/legacy-achievements-engine.ts` | `LegacyAchievementsEngine`, `HallOfFameSummary`, `HallOfFameTier` |
| Extended Core | `packages/engine/src/world/football-world.ts` | `FootballWorld` (daily ticks, post-match, academy, season rollover) |
| Extended Morale Hook | `packages/engine/src/match/post-match-consequences.ts` | `PostMatchConsequenceEngine.applyMatchMorale` |
| Extended Board | `packages/engine/src/career/board-engine.ts` | `BoardEngine` (supporter confidence + difficulty patience scaling) |
| Extended Fog of War | `packages/engine/src/scouting/fog-of-war.ts` | `FogOfWarEngine.maskPlayerProfile` (`personalitySummary`) |
| Extended Progression | `packages/engine/src/progression/progression-engine.ts` | `PlayerProgressionEngine.applyMatchProgression` |
| Extended Transfer Market | `packages/engine/src/transfer/transfer-market.ts` | `TransferMarket` (`setPlayerTransferListed`, `getTransferListedPlayerIds`) |
