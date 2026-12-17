# S9.5 — Implementation Report: Inbox & Actionable Decisions

**Stage:** S9.5 — Inbox and Actionable Decisions  
**Previous Baseline:** `s9-4-squad-management-stable` (`a3409f143dcc6215230aaadf0c5f0291f030a415`)  

---

## 1. Engine Changes (`@fbm/engine`)

- **`packages/engine/src/career/career-types.ts`:**
  - Extended `InboxMessageCategory` with `TRANSFER_OFFER`, `LOAN_OFFER`, `CONTRACT_NEGOTIATION`, and `BOARD_DECISION`.
  - Added `InboxActionStatus`, `InboxDecisionType`, and `InboxMessagePriority`.
  - Extended `CareerInboxMessage` with `priority`, `decisionType`, `operationId`, `actionStatus`, `mandatory`, `deadlineDate`, `resolvedAt`, and `resolvedAction`.
- **`packages/engine/src/career/inbox-engine.ts`:**
  - Extended `InboxEngine.addMessage()` to accept decision metadata.
  - Added `markUnread()`, `resolveDecision()`, `expireStaleDecisions()`, and `findMandatoryBlockingDecisions()`.
  - Preserved strict separation between `read` state and `actionStatus`.
- **`packages/engine/src/world/football-world.ts`:**
  - Tagged `RENEWAL_OFFER` (`MANAGER_RENEWAL`, `mandatory: true`) and `JOB_OFFER` (`JOB_OFFER`, `mandatory: false`) with decision metadata.
  - Emits actionable `TRANSFER_OFFER` / `LOAN_OFFER` inbox messages for incoming offers (`OFFER_SUBMITTED`) and outgoing counters (`COUNTER_OFFER`) during daily market processing (`mandatory: isDeadline`).
  - Expires stale inbox decisions via `InboxEngine.expireStaleDecisions()` and stops `advanceToNextMatchday()` when mandatory blocking decisions are pending.

## 2. Backend & Progression Integration (`@fbm/web`)

- **`apps/web/src/server/services/inbox.service.ts`:**
  - `getInbox()`: Read-only projection of live authoritative `actionStatus`, `availableActions`, and `linkedContext` from `TransferMarket`, `BoardState`, `JobMarket`, and `ContractProposal` without mutating DB on `GET`.
  - `markRead()`: Updates `read` / `unread` without touching `actionStatus`.
  - `resolveDecision()`: Enforces CAS (`expectedVersion`), checks `actionStatus` and `deadlineDate`, delegates mutations to `TransferService`, `SquadOperationsService`, `BoardService`, or `JobMarketService`, and persists resolved inbox state.
- **`apps/web/src/server/services/career.service.ts`:**
  - Added `DECISION_REQUIRED` / `RESOLVE_DECISION` to `CareerProgressionState` and `deriveProgressionState()` after active match, post-match, retired, and matchday guards.
  - `advanceCareerDay()` halts cleanly with `daysAdvanced: 0` when `DECISION_REQUIRED` is active.
- **`apps/web/src/server/services/board.service.ts` & `job-market.service.ts`:**
  - Synchronized direct Board/Jobs actions back to linked inbox messages via `InboxEngine.resolveDecision()`.

## 3. Frontend (`apps/web/src/app/career/[saveId]/inbox/page.tsx`)

- Added category filter tabs (`All`, `Action Required`, `Transfers & Loans`, `Contracts & Board`, `Job Market`, `Club & Milestones`).
- Added priority, mandatory, deadline, and action-status badges separate from read/unread indicators.
- Added inline `Accept`, `Reject`, `Counter`, `Finalize`, and `Acknowledge` buttons driven by `availableActions`, plus inline counter-offer inputs.
