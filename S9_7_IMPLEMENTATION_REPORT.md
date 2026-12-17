# S9.7 — Implementation Report: Match Preparation & Tactics Unification

**Stage:** S9.7 — Match Preparation and Tactics Unification  
**Previous Baseline:** `s9-6-dashboard-stable` (`6c5c7e3f2e1ce56a6cdbda949b13365f6dde2e61`)  

---

## 1. Competition-Specific Bench Limits
- **`packages/engine/src/manager/squad-selector.ts`:** Replaced hardcoded `7`-sub cap with `CompetitionConfigRegistry.getConfig(targetCompetitionId)?.maxBenchSubstitutes ?? 7`.
- **`apps/web/src/server/services/tactics.service.ts`:** Resolved `maxBenchSubstitutes` and `maxInMatchSubstitutions` from `CompetitionConfigRegistry`, enforced `dto.substitutes.length <= maxBench` in `updateLineup()`, and exposed both limits in `TacticsStateDto`.
- **`apps/web/src/server/services/matchday.service.ts` & `MatchdayTacticsAndLineup.tsx`:** Replaced hardcoded `9` bench limit with competition-driven `maxBenchSubstitutes` and `maxInMatchSubstitutions`.

## 2. Tactical Presets, Vice-Captain & Set-Piece Takers
- **`packages/engine/src/types/index.ts` & `matchday-types.ts`:** Added `SetPieceTakers` (`penaltyTakerId`, `freeKickTakerId`, `cornerTakerId`) and `viceCaptainId` to `TeamLineup` and `MatchPreparation`.
- **`packages/engine/src/matchday/pre-match-validator.ts`:** Added `SET_PIECE_TAKERS_IN_STARTERS` validation ensuring nominated takers are in the starting XI.
- **`apps/web/src/lib/tactical-presets.ts`:** Added 6 supported presets (`Balanced`, `Gegenpress`, `Possession`, `Direct Counterattack`, `Defensive Block`, `Wing Play`) wired into both `TacticalInstructionsPanel.tsx` and `MatchdayTacticsAndLineup.tsx`.
