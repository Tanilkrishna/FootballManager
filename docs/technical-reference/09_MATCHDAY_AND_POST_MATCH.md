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
