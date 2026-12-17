# S10 — Architecture Specification

## Design Principles

1. **Extend existing engines over creating duplicate engines**:
   - Morale: Extend `PostMatchConsequenceEngine` (`packages/engine/src/match/post-match-consequences.ts`) and `FootballWorld` daily ticks rather than creating a second morale system.
   - Board & Supporters: Extend `BoardEngine` (`packages/engine/src/career/board-engine.ts`) and `BoardState` (`packages/engine/src/career/career-types.ts`) with supporter confidence and enriched objective categories.
   - Career & Reputation: Extend `CareerHistoryTracker` (`packages/engine/src/career/career-history-tracker.ts`), `JobMarketEngine` (`packages/engine/src/career/job-market-engine.ts`), and `HumanManagerIdentity` rather than creating a parallel career tracker.
   - Scouting & Fog of War: Extend `FogOfWarEngine` (`packages/engine/src/scouting/fog-of-war.ts`) for personality visibility so hidden numerical attributes never leak.
   - AI & Difficulty: Extend `AIManager`, `SquadSelector`, `RotationEngine`, `TacticalEngine`, `NegotiationEngine`, and `RecruitmentEngine` with `DifficultyConfig` modifiers rather than overriding match outcomes.
2. **New domain modules only where no existing module owns the responsibility**:
   - `packages/engine/src/personality/` — Player personality model, deterministic initialization, classification, compatibility, and training/decision/response modifiers.
   - `packages/engine/src/dynamics/` — Dressing-room hierarchy, sparse social groups, team atmosphere, managerial support, and event-driven consequence propagation.
   - `packages/engine/src/promises/` — Playing-time tracking, squad-status satisfaction, player promise lifecycle (`ACTIVE -> FULFILLED / BROKEN / CANCELLED / EXPIRED`), and manager-player relationship/interactions.
3. **Authoritative State Ownership**:
   - All new career-specific gameplay state lives inside `SerializedWorldState` (`SimPlayer` extensions, `SerializedCareerManagementState`, and `SerializedClubOrgState` or `careerState` sub-objects) so it participates automatically in CAS save generations, atomic transactions, archive deltas, and `deleteCareerSaveCompletely`.
   - No unnecessary SQLite tables for minor stats; existing `save_games` + `career_*` archive tables remain authoritative.
4. **Determinism & Performance**:
   - All randomness uses `FootballWorld.prng` (`DeterministicPRNG`) with stable iteration order (sorted IDs).
   - No `Math.random()` or `Date.now()` in simulation logic; all cooldowns, deadlines, and histories use career-world ISO dates (`YYYY-MM-DD`).
   - Sparse group-based social dynamics and bounded histories (`MAX_RECENT_EVENTS`, `MAX_INTERACTION_HISTORY`) ensure O(N) daily ticks per club on target hardware (i5-1135G7 / 8GB RAM).

## Integration Lifecycle Hooks

| Lifecycle Point | Authoritative Owner | Stage 10 Operations |
|---|---|---|
| Career Creation / Legacy Load | `FootballWorld`, `hydrateLegacyCareerState`, `CareerService` | Persist `difficulty`, initialize deterministic player `personality`, `playingTimeStats`, `dynamics`, `supporterConfidence` |
| Daily Progression (`advanceDay`) | `FootballWorld.processCareerDailyTick` & `processClubOrgDailyTick` | Morale decay toward equilibrium, playing-time & promise deadline evaluation, squad integration, AI complaints/renewals, board/supporter periodic checks |
| Match Preparation | `MatchdayService`, `SquadSelector`, `AIManager` | Playing-time & promise awareness in AI selection; morale/pressure bounded context |
| Post-Match Processing | `PostMatchConsequenceEngine` (shared by `advanceDay` and `PostMatchProcessingService`) | Record match minutes/starts/omissions once, apply personality-modulated morale & happiness deltas, evaluate promise progress, update supporter confidence & manager reputation, check achievements |
| Transfers & Contracts | `TransferExecutionEngine`, `NegotiationEngine`, `TransferService` | Personality/loyalty/ambition negotiation modifiers, dressing-room leader departure effects, new signing integration & welcome state |
| Season Rollover | `FootballWorld.transitionSeason`, `CareerHistoryTracker` | Archive season history, evaluate seasonal board objectives, record trophies/promotions/relegations, evaluate achievements & Hall of Fame score, generate new season objectives |
