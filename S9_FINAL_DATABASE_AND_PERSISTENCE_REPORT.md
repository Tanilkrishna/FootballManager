# S9_FINAL_DATABASE_AND_PERSISTENCE_REPORT

- **Core Database (`data/fbm_core.db`):** Preserved (`219` saves, `SHA256: 23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`, `PRAGMA integrity_check = ok`, `0` foreign key violations).
- **Committed-Generation & CAS:** Preserved across all career saves (`save_generations`, `save_games.version`).
- **Atomic Career Save Deletion (`SqliteWorldRepository.deleteCareerSaveCompletely`):** Deletes all 12 career-owned tables (`match_session_requests`, `match_sessions`, `post_match_processing`, `match_simulations`, `match_preparations`, `career_fixture_archives`, `career_manager_log_archives`, `career_transaction_archives`, `career_player_archives`, `career_financial_idempotency`, `save_generations`, `save_games`) inside `prisma.$transaction`, guarding against `IN_PROGRESS` sessions/post-match jobs while preserving shared tables and all other saves.
- **Season Rollover Persistence:** Verified in `s9-10-release-gate.test.ts` (`2024/2025 -> 2025/2026` rollover, scheduled next-season fixtures, save/reload, `PRAGMA integrity_check = ok`).
