# S9.4 — Database and Persistence Report

**Scope:** World state persistence, match preparation invalidation, and core DB preservation  

---

## 1. World State Persistence

- Contract renewals (`handleContractRenewal` `FINALIZE`), loan recalls (`recallLoan`), and squad registrations (`submitRegistration`) mutate the active `FootballWorld` state and persist through the repository save pipeline.
- `SquadOperationsService.submitRegistration()` couples `RegistrationEngine.registerSquad()` with `deleteMatchPreparations` atomically so persisted `match_preparations` rows cannot retain players who were just unregistered.
- `SquadService` safely defaults missing `morale` on legacy player records to `70` on read without requiring destructive schema migrations.

## 2. Post-Match Route Persistence Alignment

- `GET /api/careers/[saveId]/matches/[fixtureId]/post-match` returns `200 { status: 'NOT_STARTED', stageResults: null }` when a `match_simulations` row exists without a corresponding `post_match_processing` row, eliminating spurious `404` responses in UI polling.

## 3. Core Database Preservation

- All automated tests and browser walkthroughs run against isolated `data/fbm_test*.db*` copies.
- `data/fbm_core.db` remains untouched with all `219` original career saves intact.
