# S9.6 — Deletion Integrity, Traceability & Verification

## 1. Career-Owned Tables Deleted Atomically (`deleteCareerSaveCompletely`)
1. `match_session_requests` (`career_id`)
2. `match_sessions` (`career_id`)
3. `post_match_processing` (`career_id`)
4. `match_simulations` (`career_id`)
5. `match_preparations` (`career_id`)
6. `career_fixture_archives` (`career_id`)
7. `career_manager_log_archives` (`career_id`)
8. `career_transaction_archives` (`career_id`)
9. `career_player_archives` (`career_id`)
10. `career_financial_idempotency` (`career_id`)
11. `save_generations` (`career_id`)
12. `save_games` (`id`)

Shared real-world tables (`Club`, `Player`, `Competition`, etc.) and all other career saves remain untouched.
