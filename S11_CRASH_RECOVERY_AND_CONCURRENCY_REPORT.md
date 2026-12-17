# Stage 11 — Crash Recovery & Concurrency Report

## Protections Implemented
- **Atomic Generation Staging**: `save_generations` (`STAGED` -> `COMMITTED`) isolates staged archive deltas from readers until final commit; failed saves invoke `cleanupStagedGeneration()`.
- **Bounded Sub-Transactions**: Archive deltas are written in 2,000-row sub-transactions (`timeout: 30000`), eliminating the Stage 10 `180 s` timeout workaround.
- **CAS & Fencing**: `save_games.version` optimistic concurrency (`ConcurrencyConflictError`) and `post_match_processing` fencing (`StaleFencingTokenError`).
- **SHA-256 Chunk & Manifest Verification**: `loadWorldSnapshotWithMeta` verifies `manifest_sha256` and every chunk's SHA-256, throwing `CorruptedSnapshotError` on mismatch or missing chunks (never silently loading partial state).
- **Safe GC**: `gcOrphanedChunks()` deletes only chunks unreferenced by any `save_world_manifest_chunks` row.

## Verification
- `apps/web/test/s11-persistence-crash-recovery.test.ts` (`3/3 PASS`)
- `apps/web/test/s8-persistence-safety.test.ts` (`3/3 PASS`)
