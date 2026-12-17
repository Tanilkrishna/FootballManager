# 35. Architectural Decision Register

| Decision | Choice | Rationale (Source-Verified or Inferred) |
| :--- | :--- | :--- |
| **TypeScript Monorepo (`pnpm`)** | `@fbm/engine`, `@fbm/db`, `@fbm/web` | Isolates deterministic simulation logic from Next.js/Prisma I/O (*architectural inference* + `README.md`). |
| **SQLite + Prisma + Raw SQL** | SQLite with `WAL` mode | Zero-config embedded local database; raw SQL used for `save_games`, `match_sessions`, and `julianday()` lease checks where Prisma lacks native SQLite clock/CAS primitives. |
| **Snapshot Persistence (`save_games.payload_json`)** | Full `FootballWorld` JSON blob | Enables isolated per-career universes without mutating shared static `Club`/`Player`/`Fixture` reference tables. |
| **Deterministic PRNG (Mulberry32)** | Seeded per-world & per-fixture | Ensures reproducible match outcomes, regression testing, and save/reload consistency. |
| **Fenced Leases (`post_match_processing`)** | UUID `lock_token` + `fencing_version` + SQLite clock | Prevents split-brain or duplicate post-match XP/fatigue/disciplinary mutations across concurrent workers. |
| **CAS Optimistic Concurrency** | `version` column on `save_games`, `match_sessions`, `match_preparations` | Prevents lost updates from stale browser tabs or double-clicks (`409 Conflict`). |
| **Protected `fbm_core.db`** | `assertDatabaseAccessAllowed()` + `ensureRuntimePragmas()` skip | Preserves the 1.35 GB baseline dataset and 219 historical saves from accidental test or runtime corruption. |
| **Field-Level Provenance** | `data/LICENSE_PROVENANCE.json` | Separates CC0 1.0 factual data from synthesized 1–100 ratings and simulation-initialized finances. |
