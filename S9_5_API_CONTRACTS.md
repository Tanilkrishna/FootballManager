# S9.5 — API Contracts & Traceability

## 1. `GET /api/careers/[saveId]/inbox`
- **Service:** `InboxService.getInbox(saveId)` (read-only)
- **Response:** `{ version, currentDate, messages: EnrichedInboxMessage[], unreadCount, pendingDecisionCount, mandatoryDecisionCount }`

## 2. `POST /api/careers/[saveId]/inbox/[messageId]/read`
- **Service:** `InboxService.markRead(saveId, messageId, expectedVersion, unread)`
- **Payload:** `{ expectedVersion?: number, unread?: boolean }`
- **Behavior:** Toggles `read` state only; never alters `actionStatus` or re-enables resolved decisions.

## 3. `POST /api/careers/[saveId]/inbox/[messageId]/action`
- **Service:** `InboxService.resolveDecision(saveId, messageId, dto)`
- **Payload:** `{ action: 'ACCEPT' | 'REJECT' | 'COUNTER' | 'FINALIZE' | 'ACKNOWLEDGE', expectedVersion?: number, counterFeeEur?: number, requestedWeeklyWageEur?: number, requestedDurationYears?: number, requestedSigningBonusEur?: number }`
- **Delegation:**
  - `TRANSFER_INCOMING` / `LOAN_INCOMING` -> `TransferService.respondToIncomingOffer`
  - `TRANSFER_COUNTER` / `LOAN_COUNTER` -> `TransferService.respondToOutgoingCounter`
  - `PLAYER_CONTRACT_RENEWAL` -> `SquadOperationsService.handleContractRenewal`
  - `MANAGER_RENEWAL` -> `BoardService.respondToRenewalOffer`
  - `JOB_OFFER` -> `JobMarketService.respondToOffer`
- **Errors:** `400` (`DecisionExpired`, `DecisionAlreadyResolved`, `InvalidInboxAction`), `403` (`Unauthorized`), `404` (`InboxMessageNotFound`), `409` (`ConcurrencyConflict`).
