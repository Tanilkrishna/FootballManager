# S10 — Final Technical Traceability

Every Stage 10 feature traces end-to-end from UI through API, validation, backend service, engine operation, authoritative state, persistence, and test coverage:

1. **Player Personality**:
   `PlayerProfileModal.tsx` (`coach` tab) → `GET /api/careers/[saveId]/players/[playerId]` → `SquadService.getPlayerProfile` / `ScoutingService.getPlayerProfile` → `PersonalityEngine.getVisibleSummary` / `FogOfWarEngine.maskPlayerProfile` → `SimPlayer.personality` (initialized via `PersonalityEngine.initializePersonality` / `normalizePersonality`) → `s10-1-personality.test.ts` & `s10-10-release-gate.test.ts`.
2. **Dressing-Room Hierarchy & Social Dynamics**:
   `squad/page.tsx` (`Dynamics` tab) → `GET /api/careers/[saveId]/squad/dynamics` → `SquadService.getSquadDynamics` → `FootballWorld.getOrInitializeClubDynamics` / `DynamicsEngine.processDailyTick` / `applyDynamicsEvent` → `SerializedCareerManagementState.clubDynamics` → `save_games.payload_json` → `s10-2-dynamics.test.ts` & `s10-10-release-gate.test.ts`.
3. **Advanced Morale & Happiness**:
   `PlayerProfileModal.tsx` (`Morale & Happiness`) → `SquadService.getPlayerProfile` → `MoraleEngine.getVisibleSummary` ← `PostMatchConsequenceEngine.applyMatchMorale` (`FootballWorld` & `PostMatchProcessingService`) + `MoraleEngine.processDailyTick` → `SimPlayer.morale` & `SimPlayer.happiness` → `s10-3-morale.test.ts`.
4. **Playing-Time & Promises**:
   `PlayerProfileModal.tsx` (`Make Manager Promise`) + `inbox/page.tsx` (`PROMISE_PLAYING_TIME`, `PROMISE_LOAN`, `TRANSFER_LIST`) → `GET / POST /api/careers/[saveId]/promises` & `POST /api/careers/[saveId]/inbox/[messageId]/action` → `SquadService.createPlayerPromise` & `InboxService.resolveDecision` (`PLAYER_COMPLAINT`) & `PromiseEngine.recordFixturePlayingTime` / `createPromise` / `evaluatePromises` (including `SQUAD_ROLE_ADJUSTMENT` with `targetRole`) → `SimPlayer.playingTimeStats` & `SerializedCareerManagementState.promises` → `s10-4-promises.test.ts` & `s10-closure-browser-23.test.ts`.
5. **Manager-Player Relationships & Interactions**:
   `PlayerProfileModal.tsx` (`Manager Relationship & Interactions`) → `POST /api/careers/[saveId]/players/[playerId]/interact` → `SquadService.interactWithPlayer` → `InteractionEngine.executeInteraction` → `SerializedCareerManagementState.relationships` + `MoraleEngine.applyEvent` → `CareerService.saveCareerWorld` (CAS) → `s10-5-relationships.test.ts` & `s10-10-release-gate.test.ts`.
6. **Manager Reputation & Job Interest**:
   `profile/page.tsx` & `jobs/page.tsx` → `GET /api/careers/[saveId]/manager` & `/jobs` → `ManagerCareerService.getManagerProfile` & `JobMarketService.getJobMarketState` → `ManagerReputationEngine.updateOnMatch` / `explainClubInterest` → `HumanManagerIdentity.reputation` & `reputationBreakdown` → `s10-6-manager-career.test.ts`.
7. **Board Expectations & Supporter Confidence**:
   `board/page.tsx` → `GET /api/careers/[saveId]/board` → `BoardService.getBoardState` → `BoardEngine.generateObjectives` (`LEAGUE_FINISH`, `DOMESTIC_CUP`, `TRANSFER_POLICY`) / `ensureSupporterState` / `updateSupporterConfidence` / `evaluate` → `SerializedCareerManagementState.boardState` → `s10-7-board-supporters.test.ts`, `s10-closure-human-career.test.ts`, & `s10-closure-browser-23.test.ts`.
8. **Difficulty Modes & AI Adaptation**:
   `career/new/page.tsx` (`ManagerForm.tsx`) → `POST /api/careers` → `createCareerSchema` → `CareerService.createCareer` → `DifficultyConfigEngine.normalizeLevel` / `getModifiers` → `BoardEngine.evaluate`, `InteractionEngine.executeInteraction`, `ContractEngine.evaluateContractProposal` (`negotiationFlexibility` + `loyalty`/`ambition`), & `RotationEngine.evaluateSquadRotation` (`aiRotationQuality`) → `SerializedCareerManagementState.difficulty` → `s10-8-difficulty-ai.test.ts` & `s10-10-release-gate.test.ts`.
9. **Career Records, Achievements & Hall of Fame**:
   `profile/page.tsx` → `GET /api/careers/[saveId]/manager` → `ManagerCareerService.getManagerProfile` → `LegacyAchievementsEngine.evaluateMatchMilestones` / `unlockAcademyPromotionMilestone` / `computeHallOfFameSummary` → `SerializedCareerManagementState.careerHistory` & `achievements` → `s10-9-career-legacy.test.ts`.
