# S10 — Final Regression Verification

| Suite | Command | Result | Duration |
|---|---|---|---|
| Engine Configured + S10.1–S10.9 | `pnpm --filter @fbm/engine test` | `234/234 PASS` (199 baseline + 35 S10) | 38.82s |
| Engine Endurance (10+10+30 seasons) | `node --test --experimental-strip-types packages/engine/test/s10-10-endurance.test.ts` | `3/3 PASS` (2,800 matches) | 223.00s |
| S10.10 Release Gate & Browser E2E | `node --test --experimental-strip-types apps/web/test/s10-10-release-gate.test.ts` | `4/4 PASS` (0 console/net errors) | 43.77s |
| S9.10 Release Gate Regression | `node --test --experimental-strip-types apps/web/test/s9-10-release-gate.test.ts` | `4/4 PASS` | 111.62s |
| Diagnostic Stage 10 Check | `node tools/diagnose/cli.mjs s10` | `PASS` (DB warning only for prior test DBs) | 19.44s |
| Workspace Builds & Typecheck | `pnpm diagnose:quick` | `build PASS` (86.98s), `typecheck PASS` (20.63s), `lint FAIL` (ESLint unconfigured in `@fbm/web`) | 132.53s |
| Next.js Production Build | `pnpm --filter @fbm/web build` | `PASS` | — |
