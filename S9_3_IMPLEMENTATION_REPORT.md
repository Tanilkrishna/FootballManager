# FBM_GAME — S9.3 Implementation Report

**Date:** 2026-12-06  
**Stage:** S9.3 — Post-Match Consequence Parity  
**Base Tag:** `s9-2-calendar-stable` (`346e67a2ea536ffeb4b7e88169ec103f6179f862`)

---

## 1. Architecture Summary

```
AI Batch (FootballWorld.advanceDay) ──┐
Instant (MatchSimulationService)     ─┼─► PostMatchConsequenceEngine (@fbm/engine)
Interactive (InteractiveMatchService)─┘     ├── applyMatchMorale() [0 PRNG steps]
                                            └── applyMatchGateReceipts() [OrganizationFinanceEngine]
                                                    │
                                                    ▼
                                     PostMatchProcessingService (CAS + Fencing + Idempotency)
                                                    │
                                                    ▼
                                     MatchLiveSimulationPage (FULL_TIME Consequences UI)
```

## 2. Implemented Changes

1. **Shared Domain Contract (`packages/engine/src/match/post-match-consequences.ts`):**
   - `PostMatchConsequenceEngine.applyMatchMorale()` updates `SimPlayer.morale` (`0..100`, default `70` for legacy saves) deterministically without consuming PRNG steps: outcome base (`+4/+5` win, `0/+1` draw, `-5/-4` loss), rating bonus/penalty (`>=8.0: +3`, `>=7.2: +2`, `<5.8: -2`), goal bonus (`+1`), red card penalty (`-3`), and dampened bench/unused ripple (`+1/0/-1`).
   - `PostMatchConsequenceEngine.applyMatchGateReceipts()` delegates to `OrganizationFinanceEngine.processMatchdayGateReceipts()` with `refId = gate_${fixture.id}` and returns `MatchGateReceiptsResult` (attendance, paying spectators, season-ticket holders, gross/net revenue, ticket price, occupancy %).
2. **Backend Pipeline (`apps/web/src/server/services/post-match-processing.service.ts`):**
   - Added `createMoraleStep()` and `createGateReceiptsStep()` (calling `world.syncClubFinancesToWorldClubs()`) to `getDefaultSteps()`.
   - Updated `alreadyCompleted` paths (`processPostMatch` and `GET /api/careers/[saveId]/matches/[fixtureId]/post-match`) to return persisted `stageResults`.
3. **Frontend Full-Time Experience (`apps/web/src/app/career/[saveId]/matchday/[fixtureId]/live/page.tsx`):**
   - Added compact **Post-Match Consequences** card displaying Attendance, Gate Receipts, Morale Updates, and Fitness & XP, plus an expandable `View Details` breakdown table of ticket splits and player morale deltas.
