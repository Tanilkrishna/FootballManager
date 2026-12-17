# S9.4 — API Contracts

---

## 1. Player Contract State
- **Endpoint:** `GET /api/careers/[saveId]/players/[playerId]/contract`
- **Route File:** `apps/web/src/app/api/careers/[saveId]/players/[playerId]/contract/route.ts`
- **Handler:** `SquadOperationsService.getPlayerContractState`
- **Response:** Current contract terms (`contractStart`, `contractEnd`, `contractRemainingMonths`, wage), player morale context, and active renewal proposal state.

## 2. Contract Renewal Negotiation
- **Endpoint:** `POST /api/careers/[saveId]/players/[playerId]/contract/renew`
- **Route File:** `apps/web/src/app/api/careers/[saveId]/players/[playerId]/contract/renew/route.ts`
- **Handler:** `SquadOperationsService.handleContractRenewal`
- **Actions:** `PROPOSE | ACCEPT_COUNTER | WITHDRAW | FINALIZE`
- **Behavior:** Validates wage headroom and cash for signing bonus/agent fee; evaluates bounded morale factor; posts idempotent `SIGNING_BONUS` and `AGENT_FEE` transactions on `FINALIZE`.

## 3. Loan Recall
- **Endpoint:** `POST /api/careers/[saveId]/transfers/loans/[loanId]/recall`
- **Route File:** `apps/web/src/app/api/careers/[saveId]/transfers/loans/[loanId]/recall/route.ts`
- **Handler:** `SquadOperationsService.recallLoan`
- **Behavior:** Recalls an eligible loaned-out player back to the parent club and persists the updated world state.

## 4. Competition Registration
- **Endpoints:**
  - `GET /api/careers/[saveId]/registration`
  - `PUT /api/careers/[saveId]/registration`
- **Route File:** `apps/web/src/app/api/careers/[saveId]/registration/route.ts`
- **Handlers:** `SquadOperationsService.getRegistrationState`, `SquadOperationsService.submitRegistration`
- **Behavior:** Reads competition quotas (`maxSquadSize`, `minHomegrownPlayers`, non-HG limits) and atomically applies `RegistrationEngine.registerSquad` + `deleteMatchPreparations`.

## 5. Post-Match Status Alignment (S9.4.0)
- **Endpoint:** `GET /api/careers/[saveId]/matches/[fixtureId]/post-match`
- **Route File:** `apps/web/src/app/api/careers/[saveId]/matches/[fixtureId]/post-match/route.ts`
- **Behavior:** Returns `200 { status: 'NOT_STARTED', stageResults: null }` when `match_simulations` exists without a `post_match_processing` row.
