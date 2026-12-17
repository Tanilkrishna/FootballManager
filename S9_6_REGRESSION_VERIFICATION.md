# S9.6 — Regression Verification

- `@fbm/db` build: `pnpm --filter @fbm/db run build` -> **PASS** (exit 0)
- `@fbm/web` TypeScript check: `pnpm --filter @fbm/web exec tsc --noEmit` -> **PASS** (exit 0)
- `apps/web/test/s9-6-dashboard-navigation.test.ts`: **4/4 PASS** (`60.52 s`)
  1. `DashboardService.getDashboardData` returns standings, `unreadInboxCount`, `mandatoryDecisionCount`, `recentActivity`, and `progression`.
  2. `CareerService.deleteCareer` atomically deletes all 12 career-owned tables while preserving other saves and shared real-world tables (`Club`, etc.).
  3. `CareerService.deleteCareer` blocks deletion when an `IN_PROGRESS` `match_sessions` row exists (`ActiveProcessingConflict`).
