# S9.4 — Loan Lifecycle Report

**Engine:** `packages/engine/src/transfer/transfer-market.ts`, `packages/engine/src/transfer/loan-engine.ts`  
**Backend:** `SquadService`, `SquadOperationsService.recallLoan`  
**API:** `POST /api/careers/[saveId]/transfers/loans/[loanId]/recall`  
**UI:** `apps/web/src/app/career/[saveId]/squad/page.tsx` (`Loans` tab), `apps/web/src/app/career/[saveId]/scouting/page.tsx` (`Make Offer` modal)  

---

## 1. Loan Creation & Duration Integrity

- In `packages/engine/src/transfer/transfer-market.ts`, `finalizeTransfer()` was updated for `LOAN` deals so the resulting loan `endDate` honors `offer.loanDurationMonths` instead of ignoring the requested loan duration.
- In `apps/web/src/app/career/[saveId]/scouting/page.tsx`, the **Make Offer** modal now exposes a `Permanent Transfer | Loan Proposal` toggle, allowing human managers to initiate incoming loan proposals directly from Scouting.

## 2. Visibility & Recall Lifecycle

- `SquadService` populates per-player `loanStatus` and `loan` metadata as well as club-level `loans: { loanedIn, loanedOut }`.
- `SquadOperationsService.recallLoan()` handles early recall of eligible loaned-out players, exposed via `POST /api/careers/[saveId]/transfers/loans/[loanId]/recall`.
- The **Squad Roster** tab displays a `LOAN` badge on loaned-in players, `PlayerProfileModal` shows `Loaned In`, and the **Loans** tab lists both `loanedIn` and `loanedOut` players with a **Recall** button for loaned-out players.
