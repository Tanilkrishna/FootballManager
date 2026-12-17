# FBM_GAME — S9.2 Calendar & Match Lifecycle Report

**Date:** 2026-12-06  
**Stage:** S9.2 (Human-Controlled Calendar & Match Lifecycle)  
**Base Commit:** `4900cb83953654eebe4863532ed33d8c21e1b43f` (on `s8-core-stable` `7452fa580d1c3b1de57c533a214456804d47df62`)

---

## 1. Confirmed Issue & Root Cause

- **Confirmed Issue:** `POST /api/careers/[saveId]/advance-day` called `CareerService.advanceCareerDay()`, which unconditionally invoked `FootballWorld.advanceDay()`. When the calendar reached a date with a `SCHEDULED` human-controlled fixture, `FootballWorld.advanceDay()` automatically simulated that human fixture instead of stopping for match preparation and interactive/explicit match execution. Additionally, `FootballWorld.advanceToNextMatchday()` was backend-only and not exposed to the UI.
- **Root Cause:** `FootballWorld.advanceDay()` had no progression policy distinguishing autonomous/batch simulation (`SIMULATE_ALL`) from human-interactive career progression (`SKIP_HUMAN_FIXTURES`), and `CareerService` / `DashboardService` did not compute or enforce a canonical progression state before advancing.

---

## 2. Implemented Solution

1. **Engine Progression Policy (`packages/engine/src/world/football-world.ts`):**
   - Added `FootballWorld.findDueHumanFixtures(referenceDate?: Date): Fixture[]` returning all `SCHEDULED` human-club fixtures with `scheduledDate <= referenceDate` sorted chronologically.
   - Updated `FootballWorld.advanceDay(options?: { humanMatchPolicy?: 'SIMULATE_ALL' | 'SKIP_HUMAN_FIXTURES' })` — defaults to `'SIMULATE_ALL'` so all autonomous/endurance/CLI callers remain 100% unchanged; when `'SKIP_HUMAN_FIXTURES'`, human fixtures remain `SCHEDULED` while AI-only fixtures on that same date simulate normally.
   - Updated `FootballWorld.advanceToNextMatchday(maxDaysAhead = 60, options?)` to stop on the earliest day where `findDueHumanFixtures()` is non-empty (without simulating the human fixture).
2. **Backend Service & API (`apps/web/src/server/services/career.service.ts`, `dashboard.service.ts`, `apps/web/src/app/api/careers/[saveId]/advance-day/route.ts`):**
   - Added `CareerService.deriveProgressionState(saveId, world, version, prechecked?)` deriving one authoritative `CareerProgressionState` from `match_sessions`, `post_match_processing`, `employmentStatus`, `match_preparations`, and `world.findDueHumanFixtures()`.
   - Updated `CareerService.advanceCareerDay(saveId, expectedVersion, options?)` to support `mode: 'DAY' | 'NEXT_MATCH'` and `humanMatchPolicy`. `POST /api/careers/[saveId]/advance-day` always passes `humanMatchPolicy: 'SKIP_HUMAN_FIXTURES'`.
   - If a human fixture is already due (`dueBefore.length > 0`), `advanceCareerDay` stops immediately (`daysAdvanced: 0`, no world mutation, no duplicate payroll/training/AI ticks).
   - `DashboardService.getDashboardData()` now returns `version` and `progression`.
3. **Frontend Dashboard Controls (`apps/web/src/components/dashboard/Header.tsx`, `apps/web/src/app/career/[saveId]/dashboard/page.tsx`):**
   - `DashboardHeader` renders authoritative controls from `dashboard.progression`: `Advance Day` + `Advance to Match` when `READY_TO_ADVANCE`, `Prepare Match` / `Play Match` when `MATCH_PREPARATION_REQUIRED` / `MATCHDAY_READY`, `Resume Match` when `MATCH_IN_PROGRESS`, and `Complete Post-Match` when `POST_MATCH_PENDING`.
   - `CareerDashboardPage` sends `expectedVersion: dashboard.version` and `mode`, prevents duplicate in-flight requests, and handles HTTP `409` non-destructively by refreshing state and displaying a warning banner.
