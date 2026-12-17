# FBM_GAME — S9.3 Frontend, Backend & Database Traceability

**Date:** 2026-12-06

| Layer | File | Symbol / Type | Responsibility & Contract |
| :--- | :--- | :--- | :--- |
| **Types** | `packages/engine/src/types/index.ts` | `SimPlayer.morale?: number` | Optional `0..100` morale field (defaults to `70` on legacy saves). |
| **Engine** | `packages/engine/src/match/post-match-consequences.ts` | `PostMatchConsequenceEngine` (`applyMatchMorale`, `applyMatchGateReceipts`, `MatchMoraleResult`, `MatchGateReceiptsResult`) | Shared deterministic morale & gate-receipt domain logic (zero PRNG steps, zero DB/Next.js deps). |
| **Engine** | `packages/engine/src/match/index.ts` | Re-export | Exports `post-match-consequences.js`. |
| **Engine** | `packages/engine/src/world/football-world.ts` | `FootballWorld.advanceDay`, `durableIdempotencyGuard` | Calls `PostMatchConsequenceEngine.applyMatchMorale` on batch fixtures; exposes `durableIdempotencyGuard` getter. |
| **Service** | `apps/web/src/server/services/post-match-processing.service.ts` | `PostMatchProcessingService` (`createMoraleStep`, `createGateReceiptsStep`, `getDefaultSteps`, `processPostMatch`) | Executes morale & gate receipts inside fenced lease, syncs club finances, returns `stageResults` on both fresh and `alreadyCompleted` paths. |
| **API** | `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/post-match/route.ts` | `GET()`, `POST()` | `GET` returns `stageResults` read-only from `payloadJson`; `POST` executes idempotent fenced pipeline. |
| **Frontend** | `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/live/page.tsx` | `MatchLiveSimulationPage` (`showConsequenceDetails`) | Renders **Post-Match Consequences** card (Attendance, Gate Receipts, Morale, Fitness & XP) + expandable details table. |
| **Tests** | `apps/web/test/s9-3-post-match-consequence-parity.test.ts` | S9.3 Parity & Fault-Tolerance Suite | Verifies unit boundaries, Instant & Interactive parity, away isolation, duplicate/failure rollback, lease recovery, and determinism. |
