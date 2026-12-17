# S9.7 — Regression Verification

- `@fbm/engine` build: `pnpm --filter @fbm/engine run build` -> **PASS** (exit 0)
- `@fbm/web` TypeScript check: `pnpm --filter @fbm/web exec tsc --noEmit` -> **PASS** (exit 0)
- `apps/web/test/s9-7-tactics-preparation.test.ts`: **4/4 PASS** (`73.74 s`)
  1. Competition-specific `maxBenchSubstitutes` enforced in `TacticsService.updateLineup()` and exposed in `TacticsStateDto`.
  2. `viceCaptainId` and `setPieces` (`penaltyTakerId`, `freeKickTakerId`, `cornerTakerId`) persist across save/reload.
  3. `PreMatchValidator` rejects nominated set-piece takers outside the starting XI (`SET_PIECE_TAKERS_IN_STARTERS`) and passes valid preparations.
