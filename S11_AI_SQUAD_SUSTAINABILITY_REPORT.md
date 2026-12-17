# Stage 11 — AI Squad Sustainability Report

## Root Cause & Fix
- Diagnosed Seed 1337 Club `1005` (`10/11` eligible players in Stage 10 Season `2031/2032`):
  1. AI selling clubs did not check whether outgoing sales/loans would leave them below safe competition eligibility depth.
  2. `runAiShortageFreeAgentCycle` ignored fit-player shortages when total registered count was `>= 16`.
  3. `TransferMarket` (line 823) and `TransferExecution.executeFreeAgentTransfer` lacked `isRetired` guards.
- Implemented `TransferMarket.wouldCauseAiSquadShortage()` (protecting `>= 2` GKs, `>= 14` eligible, `>= 13` fit eligible for clubs with `>= 14` players) and fit-eligible checks in `runAiShortageFreeAgentCycle()`.

## Verification
- `packages/engine/test/s11-5-6-sustainability-economy.test.ts` (`2/2 PASS`): verifies outgoing GK sale rejection.
- Seed 1337 119-club simulation (`diag-2026-12-09T15-02-52-837Z`, including Season `2031/2032`): `24,588` legal matches, **`0` blocked fixtures**, **`0` postponed fixtures**, **`0` synthetic fallback matches**.
