# 11. AI Manager System (`packages/engine/src/manager/`)

## 1. Architecture & Components

- **`AIManager` (`ai-manager.ts:17-210`):** Orchestrates `prepareMatchSelection(players, context, congestion)` (`RotationEngine` → `FormationSelector` → `TacticalEngine` → `SquadSelector`), `makeSubstitutionDecision`, and `evaluateInMatchAdaptation` (trailing `>=60'`, protecting 1-goal lead `>=75'`, countering high defensive line / `VERY_ATTACKING` at `45'`/`60'`, fatigue `<62%`).
- **`ManagerProfileFactory` (`manager-profile.ts:4-267`):** Provides 6 tactical presets (`Gegenpress`, `TikiTaka`, `DirectCounter`, `ParkTheBus`, `WingPlay`, `Balanced`) plus `generateProfileForClub`.
- **`FormationSelector` (`formation-selector.ts:6-140`):** Evaluates `['4-3-3', '4-2-3-1', '3-5-2', '4-4-2', '5-3-2']` starting from base score `50`, applying manager preference (`+(25 - idx*5)`), squad depth checks (e.g., `-40` if `<3` CBs for 3-back), average slot suitability (`* 20`), and opponent/home-away modifiers.
- **`SquadSelector` (`squad-selector.ts:11-399`):** Defines slot templates for 6 formations (`4-3-3`, `4-2-3-1`, `3-5-2`, `4-4-2`, `5-3-2`, `3-4-3`), computes `getPositionSuitability` (`1.0` primary, `0.85` secondary, `0.05` GK↔outfield, cluster affinities `0.60–0.95`, fallback `0.35`), and scores slots via `baseOvr * suitability * conditionFactor * tacticalSynergy + youthBonus`. Picks 1 GK + 10 outfield + up to 7 bench.
- **`RotationEngine` (`rotation-engine.ts:15-101`):** Caps rested players at `maxRestedAllowed = 4`. Rests outfield players with `<75%` condition, key players ahead of big matches (`<=4d`, rep `>=82`, low priority), or under congestion (`SEVERE`: `cond <= 86`; `MODERATE`: `cond <= 82 + round(rotTendency * 4)`).
- **`SubstitutionEngine` (`substitution-engine.ts:6-182`):** Evaluates substitutions in priority order: (A) Red card `<4` defenders → sub attacker for defender; (B) Condition `<68%` → `findBestBenchReplacement`; (C) `minute < timingStartMinute` → skip; (D) Trailing `>=60'`; (E) Leading `>=70'`; (F) `minute >= 72` & `cond < 76`.
- **`TacticalEngine` (`tactical-engine.ts:14-159`):** `decideTactics` and `adaptTacticsInMatch`.
- **`ManagerEvaluation` (`manager-evaluation.ts:18-131`):** `validateSelection` and `evaluateTacticalAlignment`.
