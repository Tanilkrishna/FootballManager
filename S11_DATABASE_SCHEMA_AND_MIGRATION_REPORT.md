# Stage 11 — Database Schema & Migration Report

## 1. New SQLite Tables (Idempotent Runtime DDL in `SqliteWorldRepository.ensureChunkPersistenceTables`)
- `save_world_chunks (chunk_hash TEXT PRIMARY KEY, category TEXT NOT NULL, encoding TEXT NOT NULL DEFAULT 'gzip', uncompressed_bytes INTEGER NOT NULL, encoded_bytes INTEGER NOT NULL, payload_blob TEXT NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`
- `save_world_manifests (career_id TEXT NOT NULL, version INTEGER NOT NULL, schema_version TEXT NOT NULL DEFAULT '3.0.0', generation_id TEXT, manifest_json TEXT NOT NULL, manifest_sha256 TEXT NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (career_id, version))`
- `save_world_manifest_chunks (career_id TEXT NOT NULL, version INTEGER NOT NULL, slice_key TEXT NOT NULL, chunk_hash TEXT NOT NULL, PRIMARY KEY (career_id, version, slice_key))` with index `idx_swmc_chunk_hash` on `(chunk_hash)`.

## 2. Backward Compatibility & Migration
- `v1.0.0` and `v2.0.0` saves in `save_games.payload_json` are read directly by `SqliteWorldRepository.loadWorldSnapshotWithMeta` without mutating `data/fbm_core.db` or read-only databases.
- When saved via `SqliteStorageAdapter` on a writable database, saves automatically upgrade to `v3.0.0` manifest + chunked format.
- Verified on an isolated copy of `data/fbm_core.db`: all `219/219` saves deserialized cleanly, and `30/30` representative saves advanced, saved as `v3.0.0`, and reloaded identically (`apps/web/test/s11-legacy-saves-compat.test.ts`).
