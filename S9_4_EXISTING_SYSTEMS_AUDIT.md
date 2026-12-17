# S9.4 — Existing Systems Audit

**Stage:** S9.4 (Squad Management, Contract Negotiation, Loans & Competition Registration)  
**Baseline:** `s9-3-consequence-stable` (`f9abb22bb25caf2f94f8d1763695c609a574356b`)  

---

## 1. Engine Capabilities Available Prior to S9.4

An audit of `packages/engine/src/transfer/` and `apps/web/src/server/services/` showed that the core simulation engine already contained substantial squad, contract, loan, and registration logic, but several pieces were either disconnected from the web backend/UI or had gaps:

1. **Contract Engine & Negotiation (`packages/engine/src/transfer/contract-engine.ts`, `negotiation-engine.ts`, `transfer-types.ts`)**
   - `NegotiationEngine.submitContractProposal()` handled contract proposals, counter-offers, and acceptances, and `ContractProposal` lacked explicit `isRenewal?: boolean` and `agentFeeEur?: number` fields as well as a status-update helper (`updateContractProposalStatus()`).
   - Human managers had no UI or API route to renew contracts for players already at their club.

2. **Loan Engine & Finalization (`packages/engine/src/transfer/loan-engine.ts`, `transfer-market.ts`)**
   - `LoanEngine` and `TransferMarket.finalizeTransfer()` supported loan creation, but `finalizeTransfer()` did not honor `offer.loanDurationMonths` when computing loan `endDate`.
   - There was no human-facing loan recall endpoint or UI, nor a permanent vs. loan toggle in the Scouting `Make Offer` modal.

3. **Registration Engine (`packages/engine/src/transfer/registration-engine.ts`)**
   - `RegistrationEngine.registerSquad()` already enforced competition-specific non-homegrown quotas (`maxSquadSize - minHomegrownPlayers`, e.g., `17` non-HG in Premier League `GB1`), but human managers had no `GET`/`PUT` registration endpoint or Squad `Registration` tab.

4. **Squad Service & Depth (`apps/web/src/server/services/squad.service.ts`)**
   - `SquadSelector.getPositionSuitability` existed in the engine, but the squad page lacked a position-by-position depth breakdown, morale display/sorting, contract start/remaining months, and loan status visibility.
   - Legacy saves without persisted `morale` on player records needed a safe read-time default (`70`).

5. **Scouting Fog-of-War (`apps/web/src/server/services/scouting.service.ts`)**
   - `searchPlayers` leaked exact unmasked values during filtering and sorting when `knowledgeLevel < 100`, instead of using `FogOfWarEngine.maskPlayerProfile` range midpoints and coarse bracketed wages.

---

## 2. Audit Conclusion

Rather than building new engines, S9.4 wires `NegotiationEngine`, `LoanEngine`, `RegistrationEngine`, `SquadSelector.getPositionSuitability`, and `FogOfWarEngine.maskPlayerProfile` cleanly through `SquadService`, `SquadOperationsService`, four new API routes, and the Squad/Scouting frontend pages.
