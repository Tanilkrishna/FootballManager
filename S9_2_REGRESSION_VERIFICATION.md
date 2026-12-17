# FBM_GAME — S9.2 Regression Verification

**Date:** 2026-12-06  
**Baseline:** `s8-core-stable` (`7452fa580d1c3b1de57c533a214456804d47df62`) + `4900cb83953654eebe4863532ed33d8c21e1b43f`

---

## Verification Matrix

| Suite / Check | Command | Result | Scope & Notes |
| :--- | :--- | :---: | :--- |
| **S9.2 Calendar & Match Lifecycle** | `pnpm --filter @fbm/web exec node --env-file=.env.test --test --experimental-strip-types test/s9-2-calendar-match-lifecycle.test.ts` | **PASS (3/3)** | Human matchday stop, AI same-day completion, zero duplicate ticks on retry, `NEXT_MATCH`, `409` CAS, active session & post-match guards, autonomous determinism. |
| **@fbm/engine Build** | `pnpm --filter @fbm/engine run build` | **PASS** | `tsc` clean. |
| **@fbm/web Typecheck & Build** | `pnpm --filter @fbm/web exec tsc --noEmit` & `pnpm --filter @fbm/web run build` | **PASS** | Clean TypeScript & Next.js 14.2.24 production build. |
| **@fbm/engine Configured Suite** | `pnpm --filter @fbm/engine run test` | **PASS (199/199)** | All 26 configured engine test files pass. |
| **S8 Release Gate & Closure** | `pnpm --filter @fbm/engine exec node --test --experimental-strip-types test/s8-final-release-gate.test.ts test/s8-1-ecosystem-stabilization.test.ts test/s8-3-closure.test.ts` | **PASS (11/11)** | Committed-generation atomicity, financial idempotency, archive integrity intact. |
| **@fbm/web Key E2E & Safety** | `pnpm --filter @fbm/web exec node --env-file=.env.test --test --experimental-strip-types test/stage-5-career-gameplay-e2e.test.ts test/s8-persistence-safety.test.ts test/phase-5-5-2-matchday.test.ts test/stage-2-post-match-processing.test.ts` | **PASS (65/65)** | Full career gameplay E2E, S8 persistence safety, 20-check matchday validation, fenced post-match processing. |
| **@fbm/web Sequential Legacy** | Sequential run of `test/career-backend.test.ts` & `test/phase-5-4-1-audit.test.ts` | **PASS (11/11, 8/8)** | Passed cleanly when run sequentially against `data/fbm_test.db`. (Note: `phase-5-5-3-match-simulation.test.ts` Suite 3.2 has a pre-existing S7/S8 archive assertion `assert.ok(reloadedFix.matchEventsJson)` unrelated to S9.2.) |
| **S9.2 Live Browser E2E** | `node .../scratch/s9_2_browser_e2e.mjs` (`1440×900` & `390×844`) | **PASS (10/10)** | Verified `Advance to Match` stop before kickoff, `Prepare Match` UI, mobile responsive layout (`0` overflow), match & post-match completion, resume, reload, and `0` console errors. |
| **Core DB Integrity** | `Get-FileHash -Path data/fbm_core.db -Algorithm SHA256` | **PASS** | `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` (219 saves unchanged). |
