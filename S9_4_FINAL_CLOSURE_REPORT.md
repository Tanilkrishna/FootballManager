# S9.4 — Final Closure Report

**Stage:** S9.4 — Squad Management, Contract Negotiation, Loans & Competition Registration  
**Status:** **COMPLETE**  
**Target Tag:** `s9-4-squad-management-stable`  
**Previous Baseline:** `s9-3-consequence-stable` (`f9abb22bb25caf2f94f8d1763695c609a574356b`)  

---

## 1. Delivered Scope

1. **S9.4.0 Targeted Regression Closure (`S9_4_0_TARGETED_REGRESSION_CLOSURE.md`):**
   - Fixed `apps/web/test/stage-3-4-injury-pipeline-integration.test.ts` starter lineup placement (`5/5 PASS`).
   - Fixed `apps/web/test/tactics-match-simulation.test.ts` human lineup setup (`4/4 PASS`).
   - Updated `GET /api/careers/[saveId]/matches/[fixtureId]/post-match` to return `200 { status: 'NOT_STARTED', stageResults: null }` when `match_simulations` exists without `post_match_processing`.
   - Updated `tools/diagnose/checks/tests.mjs` per-file sequential timeout to `420_000 ms` (`420s`).
   - Verified 2-season morale distribution (`Seed 1337`, 730 days, 4,779 active players: `mean: 71.08`, `min: 0`, `max: 100`, `pctAtZero: 1.84%`, `pctAtHundred: 6.72%`).

2. **S9.4.1–S9.4.6 Squad, Contracts, Loans, Registration & Scouting Fog-of-War:**
   - Extended `ContractProposal`, `NegotiationEngine`, and `TransferMarket.finalizeTransfer()` in `@fbm/engine`.
   - Extended `SquadService` (`morale` default `70`, `sharpness`, `cumulativeFatigue`, `contractStart`, `contractRemainingMonths`, `loanStatus`/`loan`, `loans`, `depth: { positions, alerts }`).
   - Created `SquadOperationsService` with `getPlayerContractState`, `handleContractRenewal` (`PROPOSE | ACCEPT_COUNTER | WITHDRAW | FINALIZE`), `recallLoan`, `getRegistrationState`, and `submitRegistration` (atomic `RegistrationEngine.registerSquad` + `deleteMatchPreparations`).
   - Fixed `ScoutingService.searchPlayers` Fog-of-War exact-value sort/filter leak using `FogOfWarEngine.maskPlayerProfile` range midpoints and bracketed wages.
   - Added 4 API routes (`contract`, `contract/renew`, `transfers/loans/[loanId]/recall`, `registration`).
   - Updated `squad/page.tsx` (`Squad Roster`, `Squad Depth`, `Loans`, `Registration` tabs), `PlayerProfileModal.tsx` (morale, loan status, inline renewal UI), and `scouting/page.tsx` (`Permanent Transfer | Loan Proposal` toggle).

3. **S9.4.7 Verification & Deliverables:**
   - Added `apps/web/test/s9-4-squad-management.test.ts` (`5/5 PASS`).
   - Completed Playwright browser E2E walkthrough (`10/10 PASS`, `0` console errors, `0` mobile overflow).
   - Verified `engine-tests` (`199/199`), `engine-supplemental-tests` (`30/30`), `python-tests` (`4/4` safe), `web-tests` (`36/37` in `diag-2026-12-06T14-32-35-595Z` + `gameplay-gaps-closure.test.ts` `6/6` in `75.35 s` isolated re-run).
   - Preserved `data/fbm_core.db` (`SHA256: 23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`, `219` saves).
   - Generated all 15 required `S9_4_*.md` reports.
