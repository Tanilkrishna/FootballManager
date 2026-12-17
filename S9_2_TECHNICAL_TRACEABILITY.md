# FBM_GAME — S9.2 Technical Traceability

**Date:** 2026-12-06

| Layer | File | Symbol / Function | Change Summary |
| :--- | :--- | :--- | :--- |
| **Engine** | `packages/engine/src/world/football-world.ts` | `FootballWorld.findDueHumanFixtures` | Added helper returning due `SCHEDULED` human fixtures (`scheduledDate <= referenceDate`). |
| **Engine** | `packages/engine/src/world/football-world.ts` | `FootballWorld.advanceDay` | Added `options?: { humanMatchPolicy?: 'SIMULATE_ALL' \| 'SKIP_HUMAN_FIXTURES' }`. Default `'SIMULATE_ALL'` preserves autonomous behavior; `'SKIP_HUMAN_FIXTURES'` skips human fixtures while simulating AI fixtures. |
| **Engine** | `packages/engine/src/world/football-world.ts` | `FootballWorld.advanceToNextMatchday` | Added `options?: { humanMatchPolicy }` to stop on earliest due human matchday without simulating it. |
| **Service** | `apps/web/src/server/services/career.service.ts` | `CareerService.deriveProgressionState` | Added canonical server-side progression state derivation (`CareerProgressionState`). |
| **Service** | `apps/web/src/server/services/career.service.ts` | `CareerService.advanceCareerDay` | Added `mode: 'DAY' \| 'NEXT_MATCH'`, `humanMatchPolicy`, due-fixture pre-check (`daysAdvanced: 0` no-op), and retired guard. Preserves `saveLocks` mutex & `saveWorldWithArchive` CAS. |
| **Service** | `apps/web/src/server/services/dashboard.service.ts` | `DashboardService.getDashboardData` | Added `version` and `progression` to `DashboardData` (including Unemployed/Retired branch). |
| **API** | `apps/web/src/app/api/careers/[saveId]/advance-day/route.ts` | `POST()` | Parses `{ expectedVersion, mode, maxDaysAhead }`, enforces `humanMatchPolicy: 'SKIP_HUMAN_FIXTURES'`, maps `400` / `404` / `409`. |
| **Frontend** | `apps/web/src/components/dashboard/Header.tsx` | `DashboardHeader` | Renders `Advance Day`, `Advance to Match`, `Prepare Match`, `Play Match`, `Resume Match`, `Complete Post-Match`, and `blockingReason` from `progression`. |
| **Frontend** | `apps/web/src/app/career/[saveId]/dashboard/page.tsx` | `CareerDashboardPage` | Sends `expectedVersion` and `mode` in `handleAdvanceCalendar`, handles `409` with refresh + warning banner, wires matchday navigation. |
| **Tests** | `apps/web/test/s9-2-calendar-match-lifecycle.test.ts` | S9.2 Regression Suite | Covers human stop, AI same-day completion, zero duplicate ticks on retry, `NEXT_MATCH`, `409` CAS, active session & post-match guards, and autonomous determinism. |

- **Database & Save Compatibility:** Zero schema changes; zero new persisted snapshot fields; 100% backward-compatible with all 219 existing saves and `worldSnapshotFormatVersion: 2.0.0`.
