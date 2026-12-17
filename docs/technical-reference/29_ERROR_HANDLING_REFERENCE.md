# 29. Error Handling Reference

## 1. Repository & Domain Error Classes
- `StaleFencingTokenError` (`packages/db/src/repository.ts:11`): Lease expired or superseded (`409`).
- `ConcurrencyConflictError` (`packages/db/src/repository.ts:18`): CAS version mismatch or active match/post-match mutual exclusion (`409`).
- `SaveNotFoundError` (`packages/db/src/repository.ts:25`): Missing `save_games` or `match_sessions` row (`404`).
- `InvalidPhaseTransitionError` (`packages/engine/src/match/match-phase-engine.ts`): Invalid match phase command (`400`).

## 2. HTTP Status Mapping Summary
- **`400 Bad Request`:** `ZodError`, `SyntaxError` (malformed JSON), `DomainValidation`, `ManagerUnemployed`, `PreMatchPreparationNotReady`, `InvalidLineupState`, `InvalidSubstitution`, `GoalkeeperRequired`.
- **`403 Forbidden`:** `UnauthorizedFixture`, `UnauthorizedClub`, `UnauthorizedAccess`.
- **`404 Not Found`:** `SaveNotFoundError`, `FixtureNotFound`, `MatchSessionNotFound`, `SimulationNotFound`, `VacancyNotFound`, `OfferNotFound`.
- **`409 Conflict`:** `ConcurrencyConflictError`, `StaleFencingTokenError`, `SessionVersionConflict`, `DuplicateRequestIdPayloadMismatch`, `ActiveMatchSessionPending`, `BatchSimulationInProgress`, `PostMatchProcessingPending`.
- **`500 Internal Server Error`:** Unhandled exceptions or `SimulationPersistenceFailure`.
