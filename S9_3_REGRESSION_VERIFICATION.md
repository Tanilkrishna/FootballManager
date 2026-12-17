# FBM_GAME — S9.3 Regression Verification

**Date:** 2026-12-06

| Suite / Check | Command | Result | Scope |
| :--- | :--- | :---: | :--- |
| **@fbm/engine Build** | `pnpm --filter @fbm/engine run build` | **PASS** | Clean `tsc` build. |
| **@fbm/web Typecheck & Build** | `pnpm --filter @fbm/web exec tsc --noEmit` & `pnpm --filter @fbm/web run build` | **PASS** | Clean TypeScript & Next.js 14.2.24 build. |
| **@fbm/engine Configured Suite** | `pnpm --filter @fbm/engine run test` | **PASS (199/199)** | All 26 configured engine test files pass. |
| **S8 Release Gate & Closure** | `pnpm --filter @fbm/engine exec node --test --experimental-strip-types test/s8-final-release-gate.test.ts test/s8-1-ecosystem-stabilization.test.ts test/s8-3-closure.test.ts` | **PASS (11/11)** | Committed-generation atomicity & financial idempotency intact. |
| **S9.3 Consequence Parity Suite** | `pnpm --filter @fbm/web exec node --env-file=.env.test --test --experimental-strip-types test/s9-3-post-match-consequence-parity.test.ts` | **PASS (6/6)** | Morale boundaries, Instant & Interactive parity, away isolation, failure rollback, lease recovery, determinism. |
| **S9.2 Calendar Lifecycle Suite** | `.../test/s9-2-calendar-match-lifecycle.test.ts` | **PASS (4/4)** | Human control & edge cases intact. |
| **Post-Match, Interactive, E2E & Safety** | Sequential run of `stage-2-post-match-processing`, `stage-3-3`, `phase-6-interactive-matchday`, `stage-5-career-gameplay-e2e`, `s8-persistence-safety` | **PASS (40/40)** | All post-match fencing, interactive matchday, career E2E, and S8 safety suites pass. |
| **S9.3 Live Browser Walkthrough** | `node .../scratch/s9_3_browser_e2e.mjs` (`1440×900` & `390×844`) | **PASS (8/8 functional)** | Interactive & Instant paths, consequences UI, finances ledger, zero duplicate gate receipts, `0` mobile overflow (2 expected `404` logs on initial `GET /post-match` poll before `POST`). |
| **Core DB Integrity** | `Get-FileHash -Path data/fbm_core.db -Algorithm SHA256` | **PASS** | `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` (219 saves unchanged). |
