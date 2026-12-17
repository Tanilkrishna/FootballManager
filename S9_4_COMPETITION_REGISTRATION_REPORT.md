# S9.4 — Competition Registration Report

**Engine:** `packages/engine/src/transfer/registration-engine.ts`  
**Service:** `apps/web/src/server/services/squad-operations.service.ts`  
**API:** `GET /api/careers/[saveId]/registration`, `PUT /api/careers/[saveId]/registration`  
**UI:** `apps/web/src/app/career/[saveId]/squad/page.tsx` (`Registration` tab)  

---

## 1. Registration Rules & Quotas

`RegistrationEngine.registerSquad()` enforces competition-specific registration limits, including non-homegrown quotas (`maxSquadSize - minHomegrownPlayers`, e.g., `17` non-homegrown players in the Premier League `GB1`).

## 2. Backend & Atomic Persistence

- `SquadOperationsService.getRegistrationState()` retrieves the club's current registration list, competition rules/quotas, and player eligibility flags.
- `SquadOperationsService.submitRegistration()` runs `RegistrationEngine.registerSquad()` and clears stale match preparations atomically via `deleteMatchPreparations` so unregistered players cannot remain locked into an invalid matchday preparation.

## 3. Frontend & Verification

- The **Registration** tab in `apps/web/src/app/career/[saveId]/squad/page.tsx` allows human managers to toggle player registration status against live quota counters and submit changes.
- Verified in both `apps/web/test/s9-4-squad-management.test.ts` and the live Playwright walkthrough (`registered=17` for `Arsenal FC` in `GB1`).
