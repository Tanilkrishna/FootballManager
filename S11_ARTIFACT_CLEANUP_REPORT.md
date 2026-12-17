# Stage 11 — Artifact Cleanup Report

- **Tool**: `tools/diagnose/checks/cleanup.mjs` (`pnpm diagnose:cleanup`)
- **Safety Guarantees**:
  - Defaults to `--dry-run` (non-destructive inspection).
  - Deletion requires explicit `--execute`.
  - Canonical path & symlink/directory validation inside `data/` (`^fbm_test_.*\.(db|db-wal|db-shm|db-journal)$`).
  - Strict allowlist protecting `fbm_core.db`, `fbm_demo.db`, `fbm_enriched_v1.db` (and their `-wal`/`-shm` companions).
- **Execution Result (`diag-2026-12-09T14-44-05-755Z`)**:
  - Deleted `1,022 / 1,022` stale test DB artifacts, freeing **`51,373.88 MiB` (`50.17 GiB`)** while preserving `data/fbm_core.db` (`219` saves, unchanged SHA-256).
