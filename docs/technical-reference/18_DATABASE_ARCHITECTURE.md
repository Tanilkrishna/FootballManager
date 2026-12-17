# 18. Database Architecture

## 1. Overview & Storage Topology

FBM_GAME uses **SQLite** as its sole persistence engine, accessed through **Prisma Client (`@prisma/client` `^6.4.1`)** in `packages/db` (`SqliteWorldRepository`) and Node's built-in `node:sqlite` (`DatabaseSync`) in `packages/db/src/test-db.ts` for fast isolated test database seeding.

### Database Files in `data/`

| File | Role | Mutability | Notes |
| :--- | :--- | :--- | :--- |
| `data/fbm_core.db` | Protected baseline core & reference database | **READ-ONLY / PROTECTED** | Contains 7 competitions, 119 clubs, 119 stadiums, 5,067 players/attributes/positions, 1,354 source fixtures, and 219 historical `save_games`. SHA-256: `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` (1,349,169,152 bytes). |
| `data/fbm_demo.db` | Live playable demonstration database | Writable (WAL) | Active runtime DB for the V1.0 demo career (`Mikel Demo - Arsenal FC`). |
| `data/fbm_enriched_v1.db` | Candidate enriched database | Candidate artifact | Produced by `apps/pipeline/enrich_candidate_v1.mjs`. |
| `data/fbm_test.db` & `data/fbm_test_*.db` | Isolated automated test databases | Writable (ephemeral) | Created by `prepareTestDatabase()` in `packages/db/src/test-db.ts` copying schema + 7 static reference tables from `fbm_core.db` without copying the 1.35 GB `save_games` table. |

## 2. Schema Architecture: Prisma Models vs. Raw SQL Runtime Tables

A critical architectural detail of FBM_GAME is that **Prisma schema (`packages/db/prisma/schema.prisma`) does NOT declare all runtime tables**:

- **8 tables in `schema.prisma`:** `Competition`, `Stadium`, `Club`, `Player`, `PlayerPosition`, `PlayerAttributes`, `Fixture`, and `PostMatchProcessing` (`@@map("post_match_processing")`).
- **5 runtime tables managed via raw SQL DDL in `SqliteWorldRepository` (`packages/db/src/repository.ts`):**
  1. `save_games` (`ensureSaveGameTable()`) — stores serialized `FootballWorld` JSON snapshots with optimistic concurrency `version`.
  2. `match_preparations` (`ensureMatchPreparationTable()`) — stores pre-match tactical/lineup preparation records per `(career_id, fixture_id)`.
  3. `match_simulations` (`ensureMatchSimulationTable()`) — stores authoritative batch/finalized match results, deterministic seeds, input fingerprints, and simulation locks (`IN_PROGRESS` / `COMPLETED` / `ABANDONED`).
  4. `match_sessions` (`ensureMatchSessionTable()`) — stores interactive live matchday session state (`IN_PROGRESS` / `COMPLETED` / `ABANDONED`), phase, minute, and CAS `version`.
  5. `match_session_requests` (`ensureMatchSessionTable()`) — stores idempotency keys `(career_id, fixture_id, request_id)` and `payload_hash` + `response_json` for interactive match commands.

Additionally, `ensurePostMatchProcessingTable()` in `repository.ts` runs `CREATE TABLE IF NOT EXISTS post_match_processing ...` so runtime databases created without `prisma db push` still have the table and indexes.

## 3. Entity Relationship Diagram

```mermaid
erDiagram
    Competition ||--o{ Club : "has"
    Competition ||--o{ Fixture : "schedules"
    Stadium ||--o{ Club : "hosts"
    Club ||--o{ Player : "employs"
    Club ||--o{ Fixture : "homeClub"
    Club ||--o{ Fixture : "awayClub"
    Player ||--|| PlayerAttributes : "has"
    Player ||--o{ PlayerPosition : "plays"

    save_games {
        TEXT id PK
        TEXT name
        TEXT season
        TEXT current_date
        TEXT payload_json
        INTEGER version
        DATETIME updated_at
        DATETIME created_at
    }

    match_preparations {
        TEXT id PK
        TEXT career_id
        TEXT fixture_id
        TEXT club_id
        TEXT opponent_club_id
        TEXT formation_id
        TEXT status
        TEXT payload_json
        INTEGER version
    }

    match_simulations {
        TEXT career_id PK
        TEXT fixture_id PK
        TEXT id
        TEXT status
        INTEGER seed
        TEXT input_fingerprint
        INTEGER home_score
        INTEGER away_score
        TEXT payload_json
    }

    match_sessions {
        TEXT career_id PK
        TEXT fixture_id PK
        TEXT status
        TEXT phase
        INTEGER minute
        INTEGER version
        INTEGER base_world_version
        TEXT payload_json
    }

    match_session_requests {
        TEXT career_id PK
        TEXT fixture_id PK
        TEXT request_id PK
        TEXT payload_hash
        TEXT response_json
    }

    post_match_processing {
        TEXT id PK
        TEXT career_id
        TEXT fixture_id
        TEXT status
        TEXT lock_token
        INTEGER fencing_version
        INTEGER attempt_count
        DATETIME lease_expires_at
        TEXT payload_json
    }
```

## 4. Runtime Pragmas & Core Database Protection

In `SqliteWorldRepository.ensureRuntimePragmas()` (`packages/db/src/repository.ts:281-299`):
- Always sets `PRAGMA busy_timeout = 5000;` and `PRAGMA foreign_keys = ON;`.
- Checks if `DATABASE_URL` resolves to `fbm_core.db`; if **not** the protected core DB, sets `PRAGMA journal_mode = WAL;` and `PRAGMA synchronous = NORMAL;`.
- In `packages/db/src/security.ts`, `assertDatabaseAccessAllowed()` enforces **Fail Closed** (`DATABASE_URL` must be set in test environments) and **Core Database Protection** (throws immediately if any automated test attempts to connect to `fbm_core.db`).
