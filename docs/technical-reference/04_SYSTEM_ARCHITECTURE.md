# 04. System Architecture & Design Patterns

## 1. Complete System Architecture

```mermaid
flowchart TB
    subgraph Client["Presentation Layer (Browser)"]
        UI["Next.js 14 Client Pages (18 routes)"]
        Comp["React Components (24 reusable components)"]
        UI --> Comp
    end

    subgraph Server["Server Layer (Next.js App Router)"]
        API["API Route Handlers (72 endpoints + Zod)"]
        Services["Backend Services (20 static service classes)"]
        Loader["WorldDataLoader"]
        API --> Services
        Services --> Loader
    end

    subgraph Engine["Simulation Core (@fbm/engine)"]
        World["FootballWorld Aggregate Root"]
        Match["MatchKernel / InteractiveMatchSession / MatchSimulator"]
        Sub["Calendar, Competition, AI, Transfer, Scouting, Career, ClubOrg"]
        World --> Match
        World --> Sub
    end

    subgraph Persistence["Persistence Layer (@fbm/db)"]
        Repo["SqliteWorldRepository + PrismaClient"]
        Guard["Security Guard (assertDatabaseAccessAllowed)"]
        Repo --> Guard
    end

    subgraph Data["SQLite & Data Pipeline"]
        DB[("SQLite (fbm_core.db / fbm_demo.db / fbm_test.db)")]
        Pipe["Python 3.11 ETL Pipeline (apps/pipeline)"]
        Pipe --> DB
    end

    UI -->|"fetch() JSON"| API
    Services --> World
    Services --> Repo
    Loader --> Repo
    Repo --> DB
```

## 2. Monorepo Package Dependencies

```mermaid
flowchart LR
    WEB["@fbm/web (apps/web)"] --> ENGINE["@fbm/engine (packages/engine)"]
    WEB --> DB["@fbm/db (packages/db)"]
    ENGINE -.->|"zero runtime dep"| DB
```

## 3. Runtime Request & Persistence Lifecycle

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant R as API Route Handler
    participant S as Backend Service
    participant E as FootballWorld (@fbm/engine)
    participant D as SqliteWorldRepository (@fbm/db)
    participant SQL as SQLite

    U->>R: HTTP Request (JSON + expectedVersion)
    R->>R: Parse & Zod Validate
    R->>S: Service Method Call
    S->>D: loadWorldSnapshotWithMeta(saveId)
    D->>SQL: SELECT payload_json, version FROM save_games
    SQL-->>D: Snapshot + Version
    S->>E: new FootballWorld([]) + loadWorld(snapshot)
    S->>E: Mutate Domain State
    S->>D: saveWorldSnapshot(..., expectedVersion)
    D->>SQL: UPDATE save_games SET version = version + 1 WHERE id=? AND version=?
    SQL-->>D: Affected Rows (1 or 0 -> 409)
    D-->>S: New Version
    S-->>R: Response DTO
    R-->>U: HTTP 200/201 JSON
```

## 4. Implemented Design Patterns

1. **Aggregate Root + Snapshot Persistence:** `FootballWorld` owns all mutable in-memory career state and serializes/deserializes via `serializeWorld()` / `loadWorld()` into `save_games.payload_json`.
2. **Repository Pattern (`SqliteWorldRepository`):** Centralizes all Prisma queries, raw SQLite DDL/DML, CAS updates, and fenced transactions in `packages/db/src/repository.ts`.
3. **Stateless Service Layer (`apps/web/src/server/services/*`):** 20 static service classes orchestrate validation, world hydration, engine calls, and persistence.
4. **Optimistic Concurrency Control (CAS):** `save_games.version`, `match_preparations.version`, and `match_sessions.version` reject stale writes with `ConcurrencyConflictError` (HTTP `409`).
5. **Leased Fencing Tokens:** `post_match_processing` uses `lock_token` (UUID), monotonically increasing `fencing_version`, and SQLite clock `lease_expires_at` to guarantee exactly-once post-match commits.
6. **Idempotent Command Log:** `match_session_requests` keys `(career_id, fixture_id, request_id)` with SHA-256 `payload_hash` to safely replay retried interactive match commands.
7. **Deterministic Simulation:** `DeterministicPRNG` (Mulberry32) with per-fixture seeds (`(_seed + i * 1013 + round * 37) >>> 0`) guarantees reproducible outcomes.
8. **State Machines:** Explicit transition validation in `MatchPhaseEngine`, `NegotiationEngine`, `PostMatchProcessingService`, and manager employment (`EMPLOYED` / `UNEMPLOYED` / `RETIRED`).
