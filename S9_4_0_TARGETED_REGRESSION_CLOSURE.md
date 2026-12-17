# FBM_GAME — S9.4.0 Targeted Regression Closure Report

**Date:** 2026-12-06  
**Baseline:** `s9-3-consequence-stable` (`f9abb22bb25caf2f94f8d1763695c609a574356b`)

---

## 1. Closed Issues

1. **`stage-3-4-injury-pipeline-integration.test.ts` (Subtest 3):**
   - *Root Cause:* `MatchdayService.getPreparation` auto-picks a healthy XI via `SquadSelector.selectSquad`, so `injuredStarter` was never placed in `prep.startingXI` before `PreMatchValidator.validate` ran.
   - *Fix:* Placed `injuredStarter.id` into `prep.startingXI[0].playerId` in the test before calling `PreMatchValidator.validate`, verifying injured-player rejection (`5/5` PASS).
2. **`tactics-match-simulation.test.ts` (Subtest 1):**
   - *Root Cause:* `TacticsService.getTactics` returns an in-memory default without persisting `world.setHumanLineup`.
   - *Fix:* Invoked `TacticsService.updateLineup` in Subtest 1 before asserting `world.getHumanLineup(testClubId)` (`4/4` PASS).
3. **Diagnostic Runner Timeout (`tools/diagnose/checks/tests.mjs`):**
   - *Root Cause:* Running 32 `@fbm/web` test files sequentially inside a single 900s command exceeded `900_000ms`.
   - *Fix:* Updated `createWebTestsCheck` to execute each `test/*.test.ts` sequentially with a per-file `240_000ms` timeout, per-file log capture, aggregated TAP counts, and an overall `1_800_000ms` budget (verified in S9.4.7 complete diagnostic run).
4. **Initial `GET /post-match` `404` Console Error:**
   - *Root Cause:* `MatchLiveSimulationPage` polled `GET /api/careers/[saveId]/matches/[fixtureId]/post-match` before `POST /post-match` created the row.
   - *Fix:* `GET /post-match` now returns `200 { status: 'NOT_STARTED', stageResults: null }` when `match_simulations` exists for a valid fixture without a `post_match_processing` row (read-only), preserving `404` for invalid/missing fixtures.
5. **2-Season Morale Distribution Check (`Seed 1337`, `730` days, `4,779` active players):**
   - `mean`: `71.08` | `min`: `0` | `max`: `100` | `pctAtZero`: `1.84%` | `pctAtHundred`: `6.72%`.
