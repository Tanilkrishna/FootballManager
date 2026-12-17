# S9.4 — Squad Management Implementation

**Scope:** Unified squad information, morale visibility, depth analysis, contract renewals, loans, and registration.

---

## 1. Backend Changes (`apps/web/src/server/services/squad.service.ts`)

`SquadService` was extended to expose a unified squad view:
- **Morale & Readiness:** Returns `morale` (defaulting absent legacy morale to `70` on read), `sharpness`, and `cumulativeFatigue`.
- **Contract Metadata:** Returns `contractStart` and `contractRemainingMonths` alongside existing contract end date and wage fields.
- **Loan State:** Returns `loanStatus`, `loan`, and club-level `loans: { loanedIn, loanedOut }`.
- **Tactical Depth:** Returns `depth: { positions, alerts }` computed via `SquadSelector.getPositionSuitability`.

## 2. New Operations Service (`apps/web/src/server/services/squad-operations.service.ts`)

`SquadOperationsService` centralizes stateful human squad operations:
- `getPlayerContractState(...)`
- `handleContractRenewal(...)` (`PROPOSE | ACCEPT_COUNTER | WITHDRAW | FINALIZE`)
- `recallLoan(...)`
- `getRegistrationState(...)`
- `submitRegistration(...)`

## 3. Scouting Fog-of-War Fix (`apps/web/src/server/services/scouting.service.ts`)

`searchPlayers` was updated to respect Fog-of-War during filtering and sorting when `knowledgeLevel < 100`, using `FogOfWarEngine.maskPlayerProfile` range midpoints and coarse bracketed wages rather than raw unmasked attributes.

## 4. Frontend Changes

- **`apps/web/src/app/career/[saveId]/squad/page.tsx`:**
  - Added tabs: **Squad Roster**, **Squad Depth**, **Loans**, and **Registration**.
  - **Squad Roster:** Includes a `Morale` column/sort and `LOAN` badge.
  - **Squad Depth:** Renders suitability and depth alerts across tactical positions.
  - **Loans:** Lists `loanedIn` and `loanedOut` players with a **Recall** action.
  - **Registration:** Displays competition rules/quotas and submits squad registration.
- **`apps/web/src/components/squad/PlayerProfileModal.tsx`:**
  - Displays `Morale` and `Loaned In` status.
  - Embeds an inline **Contract Renewal** negotiation UI.
- **`apps/web/src/app/career/[saveId]/scouting/page.tsx`:**
  - Added a `Permanent Transfer | Loan Proposal` toggle in the **Make Offer** modal.
