# S9.8 — Regression Verification

- `@fbm/engine` build: `pnpm --filter @fbm/engine run build` -> **PASS** (exit 0)
- `@fbm/web` TypeScript check: `pnpm --filter @fbm/web exec tsc --noEmit` -> **PASS** (exit 0)
- `packages/engine/test/s9-8-tactical-effects.test.ts`: **6/6 PASS** (`0.79 s`)
  1. Neutral/default settings preserve deterministic baseline repeatability.
  2. `buildUp` (`PATIENT` vs `FAST_TRANSITION`) produces expected possession vs shot-volume tradeoffs across 20 fixed seeds.
  3. `counterAttack` + `defensiveTransition` (`COUNTER_PRESS` vs `REGROUP`) produce expected shot and foul tradeoffs across 20 fixed seeds.
  4. `SquadSelector.getPositionSuitability` (`0.0–1.0`) penalizes out-of-position assignments (`GK` in `CM` < `CM` in `CM`), `tacticalFamiliarity` is bounded `[0.94, 1.04]` (neutral `1.0` at `75`/undefined), and `width` (`NARROW` vs `WIDE`) affects possession split.
  5. Interactive live tactical changes preserve already completed match events.
