# 16. Staff, Training & Youth Academy (`packages/engine/src/club/`)

## 1. Backroom Staff (`staff-engine.ts:34-323`)
- **Roles & Reuse:** Supports 8 backroom roles (coaching, fitness, medical, youth, performance analysis, plus scouts reused from `ScoutingEngine`), bounded by `getRoleCapacity()`.
- **Operations:** `hireStaff` (requires `offeredWeeklyWageEur >= 85%` asking and `>= 4` weeks cash), `renewStaffContract`, `releaseStaff` (`50%` severance capped at 26 weeks).
- **Gameplay Modifiers (`computeStaffEffects`):** Non-stacking best-in-role bonuses: `0–20%` training & tactical familiarity, `0–15%` recovery/injury/youth development, and `0–100` `matchPrepInsight`.

## 2. Training System (`training-engine.ts:32-245`)
- **Daily Execution (`processClubDailyTraining`):**
  - Automatically overrides matchday sessions to `REST`/`LIGHT` and day-before sessions to `PHYSICAL`/`INTENSE` → `MATCH_PREP`/`LIGHT`.
  - Updates `tacticalFamiliarity`, `condition`, `cumulativeFatigue`, and `matchSharpness`.
  - Feeds `PlayerProgressionEngine.applyTrainingXp(player, baseDailyXp * playerIntensityMult * facilityMult * staffMult)`.

## 3. Youth Academy (`youth-academy-engine.ts:22-386`)
- **Annual Intake (`runAnnualYouthIntake`):** Generates 4 deterministic prospects per season (ages `15–17`, `baseOvr 38–62`, `potential <= 92`).
- **Weekly Tick (`processWeeklyAcademyTick`):** Ages out prospects at `19+`, grants `14 * facilityMult * coachMult` weekly XP, and increments `weeksTrainedAtClub`.
- **Home-Grown Eligibility (`isClubTrainedEligible`):** `weeksTrainedAtClub >= 156` (3 years).
- **First-Team Promotion (`promoteAcademyPlayer`):** Transfers prospect into senior squad preserving exact `player.id`, attributes, and training history without duplication.
