# S9.4 — Contract Negotiation Contract

**Engine:** `packages/engine/src/transfer/transfer-types.ts`, `packages/engine/src/transfer/negotiation-engine.ts`  
**Service:** `apps/web/src/server/services/squad-operations.service.ts`  
**API:** `GET /api/careers/[saveId]/players/[playerId]/contract`, `POST /api/careers/[saveId]/players/[playerId]/contract/renew`  
**UI:** `apps/web/src/components/squad/PlayerProfileModal.tsx`  

---

## 1. Engine Extensions

- **`ContractProposal` (`packages/engine/src/transfer/transfer-types.ts`):**
  - Added `isRenewal?: boolean` and `agentFeeEur?: number`.
- **`NegotiationEngine` (`packages/engine/src/transfer/negotiation-engine.ts`):**
  - Updated `submitContractProposal()` to support `isRenewal` and `agentFeeEur`.
  - Added `updateContractProposalStatus()` to manage negotiation proposal state transitions.

## 2. Backend Negotiation Lifecycle (`SquadOperationsService`)

`SquadOperationsService.getPlayerContractState()` returns the player's current contract details, wage/morale context, and active renewal proposal state.

`SquadOperationsService.handleContractRenewal()` processes four explicit actions:
1. **`PROPOSE`:** Evaluates a manager's renewal offer (wage, contract duration/end date, signing bonus, agent fee) with bounded morale factor, wage headroom, and cash checks.
2. **`ACCEPT_COUNTER`:** Accepts the player/agent counter-offer.
3. **`WITHDRAW`:** Cancels the active renewal negotiation.
4. **`FINALIZE`:** Commits the agreed contract terms to the player record and posts idempotent `SIGNING_BONUS` and `AGENT_FEE` financial transactions.

## 3. UI Integration

Inside `PlayerProfileModal.tsx`, managers can inspect current contract terms, submit renewal proposals, respond to counter-offers, withdraw, or finalize the new contract directly from the Squad view.
