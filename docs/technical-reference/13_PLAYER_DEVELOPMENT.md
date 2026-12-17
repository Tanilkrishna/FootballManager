# 13. Player Development, Condition, Injuries & Discipline

## 1. Positional OVR Rating (`packages/engine/src/rating/ovr-calculator.ts`)
`calculateOvr(attributes, position)` computes a weighted sum of position-specific attributes (`POSITIONAL_WEIGHTS`), rounded and clamped to `[1, 100]`.

## 2. Player Progression (`packages/engine/src/progression/progression-engine.ts`)
- **Configuration:** `baseMatchXp = 25`, `xpPerAttributePoint = 100`, `minAttributeValue = 1`, `maxAttributeValue = 99`.
- **Age Multipliers:** `<=18: 1.8`, `<=21: 1.5`, `<=23: 1.25`, `<=25: 1.0`, `<=27: 0.65`, `<=29: 0.45`, `<=31: 0.15`, `<=33: 0.05`, `34+: 0.0`.
- **Potential Headroom Multiplier (`pot - ovr`):** `<=0: 0`, `<=2: 0.15`, `<=5: 0.4`, `<=8: 0.7`, `<=12: 0.9`, `>12: 1.0`.
- **Performance Multiplier:** `(min(1, mins/90)) * ratingFactor` (`<5.5: 0.4`, `5.5-6.5: 0.7..1.0`, `6.5-7.5: 1.0..1.35`, `7.5-8.5: 1.35..1.80`, `>=8.5: 1.80..2.30`).
- **Attribute Growth:** `applyMatchProgression` & `applyTrainingXp` accumulate `progressionXp`; each `100 XP` increments 1 weighted positional attribute (`2.5x` weight for `preferredAttrs`), reverting if `calculateOvr > potentialRating`.
- **Annual Aging (`age >= 30`):** Physical decline (`pace`, `acceleration`, `agility`, `stamina`, `jumpingReach`) with `effectiveDeclineChance = max(0.15, min(0.90, 0.35 + (age-30)*0.12) - min(0.85, NF/110))` (`-1`, or `-2` at `age>=34` with `40%` chance), plus `35%` chance of `+1` mental (`anticipation`/`composure`/`decisions`).

## 3. Condition, Fatigue, Recovery & Sharpness (`packages/engine/src/calendar/recovery-engine.ts`)
- **Condition Ceiling:** `clamp(60, 100, 100 - round(cumulativeFatigue * 0.4))`, further capped by `InjuryEngine.getConditionCeiling(player)`.
- **Daily Recovery (`simulateDayRecovery`):** Fatigue dissipates `clamp(3, 12, 6 + (naturalFitness - 50) * 0.08)`/day; Condition recovers `clamp(10, 25, 18 + (naturalFitness - 50) * 0.12)`/day up to ceiling; Sharpness decays `-1.0`/day down to `35` (preserving `null`).
- **Match Fatigue Accumulation:** `14.0 * (min(120, mins)/90) * congestionMult (<48h:1.50, <72h:1.25) * ageMult (<=23:0.90, <=28:1.0, <=32:1.25, >32:1.50) * clamp(0.65, 1.35, 1.0 - ((NF-50)*0.005 + (stamina-50)*0.003))`, clamped `[1, 35]`.
- **Match Sharpness Gain:** `clamp(1, 20, round(15 * (min(120, mins)/90)))`.

## 4. Injury Engine (`packages/engine/src/injury/`)
- **Catalog (`injury-catalog.ts:3-96`):** 9 injury types (`HAMSTRING_STRAIN`, `CALF_STRAIN`, `GROIN_STRAIN`, `THIGH_STRAIN`, `ANKLE_SPRAIN`, `KNEE_LIGAMENT_SPRAIN`, `DEAD_LEG`, `CONCUSSION`, `FOOT_FRACTURE`) with `MINOR`/`MODERATE`/`SEVERE` day ranges, `lightTrainingRatio` (`0.15–0.30`), and `conditionCap` (`TREATMENT: 50–60`, `LIGHT_TRAINING: 75–85`).
- **Lifecycle (`injury-engine.ts:11-384`):** `generateMatchInjury` (55% muscle, 30% joint, 15% other; caps `player.condition <= 45`) and `advanceDay` (transitions `TREATMENT → LIGHT_TRAINING` when `newDays <= ceil(totalDays * lightTrainingRatio) && totalDays >= 7`, clears at `0`).

## 5. Disciplinary Engine (`packages/engine/src/competition/disciplinary-engine.ts`)
- Domestic yellow thresholds: `5→1`, `10→2`, `15→3` match bans; direct red `3` (`1` if DOGSO); 2nd yellow `1`.
- Continental yellow thresholds: `3, 5, 7, 9 → 1`; direct red `1`.
- `serveSuspensionsForFixture` decrements 1 applicable ban per missed fixture; `PostMatchProcessingService` executes `serveSuspensionsForFixture` before `recordMatchDisciplinaryEvents` to prevent same-match ban consumption.
