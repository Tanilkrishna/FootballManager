# S10 — Data Contracts

## S10.1 — Player Personality (`packages/engine/src/personality/types.ts`)
- Stored on `SimPlayer.personality?: PlayerPersonalityProfile` (career-specific, simulation-initialized, provenance `'SIMULATION_INITIALIZED'`).
- Attributes (1–100 bounded integers): `ambition`, `professionalism`, `determination`, `loyalty`, `adaptability`, `leadership`, `temperament`, `pressureHandling`, `teamwork`, `competitiveness`, `consistency`, `mediaHandling`.
- Derived classification (`PersonalityType`): `'MODEL_PROFESSIONAL' | 'NATURAL_LEADER' | 'HIGHLY_AMBITIOUS' | 'LOYAL_SERVANT' | 'TEAM_ORIENTED' | 'COMPETITIVE' | 'BALANCED' | 'RESERVED' | 'TEMPERAMENTAL' | 'INCONSISTENT' | 'ADAPTABLE'`.
- Public projection (`VisiblePersonalitySummary`) via `FogOfWarEngine`: exposes `classification`, `leadershipTrait`, `professionalismNote`, `behavioralTendencies[]`, `knownTraits[]`, `unknownTraitCount`, `managerObservations[]`. Never exposes raw hidden numbers.

## S10.2 — Dressing-Room Hierarchy & Social Dynamics (`packages/engine/src/dynamics/types.ts`)
- Stored on `SerializedCareerManagementState.clubDynamics?: Record<string, ClubDynamicsState>` (human club + simplified AI club state).
- `HierarchyTier`: `'TEAM_LEADER' | 'HIGHLY_INFLUENTIAL' | 'INFLUENTIAL' | 'ESTABLISHED' | 'FRINGE' | 'NEW_ARRIVAL'`.
- `SocialGroup`: `{ id, name, memberIds, cohesion, leaderId?, sharedFocus }`.
- `ClubDynamicsState`: `{ clubId, cohesion (0-100), atmosphere (0-100), managerialSupport (0-100), leadershipStability (0-100), hierarchy: Record<string, HierarchyTier>, socialGroups: SocialGroup[], activeTensions: string[], recentEvents: DynamicsEvent[] }`.

## S10.3 — Advanced Morale & Happiness (`packages/engine/src/types/index.ts` & `packages/engine/src/morale/`)
- `SimPlayer.morale` (0–100, short-term) preserved as authoritative scalar for backward compatibility.
- `SimPlayer.happiness?: PlayerHappinessState`:
  - `longTermHappiness` (0–100), `clubSatisfaction` (0–100), `playingTimeSatisfaction` (0–100), `contractSatisfaction` (0–100), `managerRelationshipScore` (0–100), `dressingRoomSatisfaction` (0–100).
  - `reasons: HappinessReason[]` (bounded, deduplicated by `eventKey`, with `decayDate` and `delta`).
  - `lastUpdatedDate: string`.

## S10.4 — Playing-Time Expectations & Promises (`packages/engine/src/promises/types.ts`)
- `ExtendedSquadRole`: `'STAR_PLAYER' | 'IMPORTANT_PLAYER' | 'REGULAR_STARTER' | 'SQUAD_PLAYER' | 'ROTATION' | 'BACKUP' | 'PROSPECT' | 'YOUTH_PROSPECT'` (mapped cleanly with legacy `SquadRole`).
- `SimPlayer.playingTimeStats?: PlayingTimeTracker`: `{ season, starts, subAppearances, minutesPlayed, eligibleFixtures, consecutiveOmissions, unavailableFixtures, lastMatchDate }`.
- `PlayerPromise`: `{ id, playerId, clubId, type: PromiseType, createdDate, deadlineDate, targetValue, currentValue, status: 'ACTIVE' | 'FULFILLED' | 'BROKEN' | 'CANCELLED' | 'EXPIRED', resolutionReason?, linkedOperationId? }`.
- Stored on `SerializedCareerManagementState.promises: PlayerPromise[]`.

## S10.5 — Manager-Player Relationships & Interactions (`packages/engine/src/promises/types.ts`)
- `ManagerPlayerRelationship`: `{ playerId, trust (0-100), respect (0-100), confidence (0-100), activeDisputes: string[], recentInteractions: InteractionRecord[], cooldowns: Record<InteractionType, string> }`.
- Stored on `SerializedCareerManagementState.relationships: Record<string, ManagerPlayerRelationship>`.

## S10.6 — Manager Reputation & Career Progression (`packages/engine/src/career/career-types.ts`)
- Extend `HumanManagerIdentity` with `reputationBreakdown?: { clubStanding: number; domesticReputation: number; continentalReputation: number; lastUpdatedDate: string }`.
- `CareerHistoryEntry` already tracks `matchesManaged`, `wins`, `draws`, `losses`, `goalsFor`, `goalsAgainst`, `trophiesWon`, `promotions`, `relegations`. Extend with `seasonSummaries?: SeasonRecordSummary[]`.

## S10.7 — Board Expectations & Supporter Confidence (`packages/engine/src/career/career-types.ts`)
- Extend `BoardState` with `supporterConfidence: number` (0–100), `supporterReasons: Array<{ date: string; reason: string; delta: number }>`, and `gracePeriodUntilDate?: string`.
- Extend `ObjectiveCategory` with `'TRANSFER_POLICY' | 'CLUB_REPUTATION' | 'LONG_TERM'`.

## S10.8 — Difficulty Modes & Intelligent AI (`packages/engine/src/career/career-types.ts`)
- `DifficultyLevel`: `'BEGINNER' | 'STANDARD' | 'PROFESSIONAL' | 'EXPERT'`.
- Stored on `SerializedCareerManagementState.difficulty: DifficultyLevel` (default `'STANDARD'` for legacy saves).
- `DifficultyModifiers`: `{ boardPatienceMultiplier, negotiationFlexibility, aiRecruitmentQuality, aiRotationQuality, aiTacticalAdaptation, scoutingAssistance, financialTolerance, relationshipChallenge }`.

## S10.9 — Career Records, Achievements & Hall of Fame (`packages/engine/src/career/career-types.ts`)
- Extend `CareerAchievement` with `achievementKey: string` (idempotent deterministic key) and `category: 'MATCH' | 'TROPHY' | 'CAREER' | 'YOUTH' | 'SEASON'`.
- `HallOfFameSummary`: computed deterministically from `careerHistory` and `achievements` (trophy points, prestige, promotions, win rate, longevity) — career-local, no fabricated real-world managers.
