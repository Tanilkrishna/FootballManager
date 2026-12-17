# 36. Known Limitations, Confirmed Defects & Technical Debt

## 1. Architectural & Scope Limitations
- **Local Single-User Only:** No authentication, session management, or multi-tenant isolation; public hosting and multiplayer are unsupported.
- **Snapshot Growth:** `save_games.payload_json` grows from `8.18 MB` to `60.4 MB` over 3 seasons (`docs/PERFORMANCE_REPORT.md`).
- **Baseline Data Gaps (`data/fbm_core.db`):** `119` stadiums have `NULL` `latitude`/`longitude`, `3` players have `birthDate = "UNKNOWN"`, and `849` players have `marketValueEur = 0` (addressed in candidate `data/fbm_enriched_v1.db`, not yet promoted to `fbm_core.db`).
- **Dual-DB Comment Drift:** `schema.prisma` comments mention PostgreSQL, and `README.md` mentions React Native/Expo and Fastify, none of which are implemented.

## 2. Confirmed Defects & Technical Debt (Read-Only Audit — Not Modified)
1. **Batch `simulate` vs Active Interactive Session (`match-simulation.service.ts` / `simulate/route.ts`):** `simulate/route.ts:20` maps `ActiveInteractiveSessionConflict` to `409`, but `MatchSimulationService.simulateMatch` does not check `loadMatchSession` before `acquireSimulationLock` (though `acquireSimulationLock` itself checks `match_sessions` inside its transaction). Also `FixtureAlreadyCompleted` thrown at `match-simulation.service.ts:100` is not mapped in `simulate/route.ts` (returns `500` instead of `409`).
2. **Side Effects in `GET` Handlers:** `GET .../tactics` (`TacticsService.getTactics:118`) and `GET .../matchday/[fixtureId]/preparation` (`MatchdayService.getPreparation:465`) write default records to SQLite on read.
3. **Double World Load (`players/[playerId]/route.ts:11,19,24`):** Loads the full career snapshot twice per request.
4. **Falsy `0` Coercion (`transfers/offers/route.ts:34-38`, `transfers/contracts/route.ts:31-32`, `scouting/assign/route.ts:23`):** `||` / `? :` coerces `0` values to `undefined` or `14`.
5. **Missing Concurrency/Active-Match Guards in Scouting & Transfers:** `ScoutingService` and `TransferService` do not accept `expectedVersion` or call `assertNoActiveMatchOrPostMatch`.
6. **Non-Atomic Dual Writes:** `MatchdayService.savePreparation`, `markPreparationReady`, and `MatchSimulationService.simulateMatch` use two separate DB calls with manual `try/catch` rollback instead of a single `$transaction`.
7. **Frontend UI Gaps:** `transfers/page.tsx:33,67` sets `error` without rendering it; `squad/page.tsx:44` and `scouting/page.tsx:65` toggle unused loading booleans; `matchday/[fixtureId]/page.tsx:346-350` omits `onSelectPlayer` on `SquadAvailabilityAudit`; `tailwind.config.js` lacks `tailwindcss-animate` despite `animate-in fade-in` class usage.
8. **Dead Code / Unused Imports:** Unused `RatingBadge` imports (`PitchBoard.tsx:5`, `MatchdayTacticsAndLineup.tsx:11`, `PlayerProfileModal.tsx:5`); identical ternary branches in `squad.service.ts:497`; unused imports in `matchday.service.ts:4`, `tactics.service.ts:7-13`, `post-match-processing.service.ts:5`.
