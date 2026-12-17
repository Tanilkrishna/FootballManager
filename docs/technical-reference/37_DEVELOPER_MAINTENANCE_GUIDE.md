# 37. Developer Maintenance Guide

- **Locate a Feature:** Start from the page route in `apps/web/src/app/career/[saveId]/<feature>/page.tsx` → inspect `fetch()` URL → open `apps/web/src/app/api/careers/[saveId]/<feature>/route.ts` → trace into `apps/web/src/server/services/<feature>.service.ts` → inspect `@fbm/engine` domain module and `@fbm/db` repository calls.
- **Inspect a Career Snapshot Safely (Read-Only):** Use SQLite URI mode `file:data/fbm_demo.db?mode=ro` and `json_extract(payload_json, '$.calendar')` rather than modifying `save_games` directly.
- **Debug a Failed Match or Stuck Post-Match Gate:** Check `match_sessions` (`status`, `phase`, `version`), `match_simulations` (`status`, `seed`), and `post_match_processing` (`status`, `fencing_version`, `lease_expires_at`, `last_error`).
- **Verify Determinism:** Run `MatchSimulationEngine.simulate` or `FootballWorld.advanceDay()` with identical `seed` and `SerializedWorldState` — Mulberry32 guarantees bit-identical results.
- **Add Focused Tests:** Use `prepareTestDatabase()` from `@fbm/db/testing` in `after()`-cleaned `node --test --experimental-strip-types` suites; never point tests at `data/fbm_core.db`.
- **Backup Runtime Data:** Stop `@fbm/web`, copy `data/fbm_runtime.db` (and `-wal`/`-shm` if present, or checkpoint WAL first), and verify with `PRAGMA integrity_check;`.
