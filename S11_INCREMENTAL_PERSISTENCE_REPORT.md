# Stage 11 — Incremental Persistence Report

## Architecture
- `SqliteStorageAdapter.saveActiveWithArchive()` splits `SerializedWorldState` into `baseMeta` + 9 slices (`competitions`, `clubs`, `players`, `fixtures`, `standingsByCompetition`, `managers`, `transferMarket`, `careerState`, `clubOrgState`), computes SHA-256 per slice, and omits `payloadJson` for slices whose SHA-256 matches `lastSavedSliceHashes`.
- `SqliteWorldRepository.saveWorldWithArchive()` checks existing `chunk_hash`es in `save_world_chunks`, gzip-compresses (`gzip_b64`) and inserts only missing chunks, stages archive deltas in 2,000-row sub-transactions (`timeout: 30000`), and atomically commits `save_world_manifests`, `save_world_manifest_chunks`, `save_games` (CAS `expectedVersion`), and `save_generations` (`COMMITTED`).

## Observed Metrics (Seed 1337, Season 8 / 2032-2033, 119 Clubs)
- **Active Snapshot (Encoded)**: `6,512,596` bytes (`6.21 MiB`) vs Stage 10 Season 30 `148.2 MiB`
- **Active Chunks (Uncompressed)**: `62,488,800` bytes (`59.59 MiB`)
- **Ordinary Save Time (0 new archive records)**: `774 ms`
- **Full Save Time (with archive flush)**: `4,720 ms` (`<= 5,000 ms` target)
- **Load Time**: `5,462 ms` (`<= 8,000 ms` target)
