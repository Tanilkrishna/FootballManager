# S9.4 — Financial Integrity Report

**Service:** `apps/web/src/server/services/squad-operations.service.ts`  
**Scope:** Contract renewals, signing bonuses, agent fees, wage headroom, and cash validation  

---

## 1. Pre-Commitment Checks

Before accepting or finalizing a contract renewal in `SquadOperationsService.handleContractRenewal()`:
- **Wage Headroom Check:** Verifies the proposed weekly/annual wage increase against the club's available wage budget headroom.
- **Cash Balance Check:** Verifies sufficient club cash for upfront `SIGNING_BONUS` and `AGENT_FEE` outlays.
- **Bounded Morale Factor:** Uses bounded morale adjustments during negotiation evaluation rather than unbounded multipliers.

## 2. Idempotent Transaction Posting

When `FINALIZE` commits a renewed contract:
- `SIGNING_BONUS` and `AGENT_FEE` ledger entries are posted idempotently so retried or duplicate finalization calls cannot double-charge the club's cash balance.

## 3. Loan & Scouting Financial Consistency

- Loan deals finalized via `TransferMarket.finalizeTransfer()` honor `offer.loanDurationMonths` for `endDate` calculation.
- Scouting `searchPlayers` uses coarse bracketed wages when `knowledgeLevel < 100`, preventing exact unmasked wage leakage prior to scouting.
