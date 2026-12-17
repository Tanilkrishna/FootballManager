# FBM_GAME — S9.2 Progression State Contract

**Date:** 2026-12-06  
**Source:** `apps/web/src/server/services/career.service.ts`, `apps/web/src/server/services/dashboard.service.ts`, `apps/web/src/app/api/careers/[saveId]/advance-day/route.ts`

---

## 1. Canonical Progression State (`CareerProgressionState`)

Derived authoritatively on the server by `CareerService.deriveProgressionState()` from existing database tables and `FootballWorld` state (no duplicate persisted state machine):

```ts
export type CareerProgressionStatus =
  | 'READY_TO_ADVANCE'
  | 'MATCHDAY_READY'
  | 'MATCH_PREPARATION_REQUIRED'
  | 'MATCH_IN_PROGRESS'
  | 'POST_MATCH_PENDING'
  | 'NO_UPCOMING_FIXTURE'
  | 'RETIRED';

export type CareerProgressionAction =
  | 'ADVANCE_DAY'
  | 'ADVANCE_TO_MATCH'
  | 'PREPARE_MATCH'
  | 'PLAY_MATCH'
  | 'RESUME_MATCH'
  | 'COMPLETE_POST_MATCH'
  | 'OPEN_JOB_CENTRE';

export interface CareerProgressionState {
  status: CareerProgressionStatus;
  canAdvance: boolean;
  stopReason: string | null;
  blockingReason: string | null;
  fixtureId: string | null;
  currentDate: string;
  currentSeason: string;
  version: number;
  permittedActions: CareerProgressionAction[];
}
```

## 2. State Transitions & Priority Order

1. **`MATCH_IN_PROGRESS`** (`worldRepository.findActiveMatchSession(saveId)` != null) -> `canAdvance: false`, `permittedActions: ['RESUME_MATCH']`.
2. **`POST_MATCH_PENDING`** (`worldRepository.findPendingPostMatchFixture(saveId)` != null) -> `canAdvance: false`, `permittedActions: ['COMPLETE_POST_MATCH']`.
3. **`RETIRED`** (`employmentStatus === 'RETIRED'`) -> `canAdvance: false`, `permittedActions: []`.
4. **`MATCHDAY_READY` / `MATCH_PREPARATION_REQUIRED`** (`world.findDueHumanFixtures().length > 0`) -> checks `worldRepository.loadMatchPreparation(saveId, dueFixture.id)` (`status === 'READY'`). `canAdvance: false`, `stopReason: 'HUMAN_MATCHDAY_DUE'`.
5. **`READY_TO_ADVANCE`** (`UNEMPLOYED` -> `['ADVANCE_DAY', 'OPEN_JOB_CENTRE']`; `EMPLOYED` with upcoming fixture -> `['ADVANCE_DAY', 'ADVANCE_TO_MATCH']`).
6. **`NO_UPCOMING_FIXTURE`** (`EMPLOYED` with 0 `SCHEDULED` human fixtures) -> `canAdvance: true`, `permittedActions: ['ADVANCE_DAY']` (calling `mode: 'NEXT_MATCH'` returns `400 NoUpcomingFixture`).

## 3. API Contract: `POST /api/careers/[saveId]/advance-day`

- **Request Body:** `{ expectedVersion?: number, mode?: 'DAY' | 'NEXT_MATCH', maxDaysAhead?: number }`
- **Response `200`:** `{ success: true, currentDate, currentSeason, version, daysAdvanced, stoppedForHumanMatchday, advanceResult, progression }`
- **Error Responses:** `400` (`InvalidProgressionMode`, `NoUpcomingFixture`, `ManagerRetired`), `404` (career not found), `409` (`ConcurrencyConflict`, `ActiveMatchSessionPending`, `PostMatchProcessingPending`), `500` (persistence/unexpected failure).
