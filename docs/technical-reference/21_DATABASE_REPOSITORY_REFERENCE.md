# 21. Database Repository Reference (`packages/db`)

**Primary File:** `packages/db/src/repository.ts` (2,155 lines)  
**Security File:** `packages/db/src/security.ts` (139 lines)  
**Test DB Helper:** `packages/db/src/test-db.ts` (229 lines)

## 1. Custom Error Classes (`packages/db/src/repository.ts`)

| Class | Lines | Meaning |
| :--- | :---: | :--- |
| `StaleFencingTokenError` | L11-L16 | Thrown when `lock_token`, `fencing_version`, active status, or SQLite clock lease check fails during post-match processing. |
| `ConcurrencyConflictError` | L18-L23 | Thrown on CAS `version` mismatch (`save_games`, `match_sessions`), active session/simulation mutual exclusion, or pending post-match blocks. |
| `SaveNotFoundError` | L25-L30 | Thrown when a referenced `saveId` or `match_session` does not exist in SQLite. |

## 2. `SqliteWorldRepository` Method Reference

### 2.1 Initialization & Static Reference Loaders
- `constructor(prismaClient?: PrismaClient)` (`L145-L159`): Calls `assertDatabaseAccessAllowed(process.env.DATABASE_URL)`, canonicalizes `DATABASE_URL` via `resolveDatabaseFilePath()`, verifies test DB existence in test mode, and instantiates `PrismaClient`.
- `get client()` (`L161-L163`): Exposes underlying `PrismaClient`.
- `loadCompetitions(onlyActive?: boolean)` (`L168-L172`): `prisma.competition.findMany(...)`.
- `loadClubs(competitionIds?: string[])` (`L177-L181`): `prisma.club.findMany(...)`.
- `loadPlayers(clubIds?: string[])` (`L186-L194`): `prisma.player.findMany({ include: { attributes: true, positions: true } })`.
- `loadFixtures(season?: string, competitionIds?: string[])` (`L199-L209`): `prisma.fixture.findMany(...)` ordered by `scheduledDate ASC`.
- `loadWorldData(season?: string, competitionIds?: string[])` (`L214-L231`): Orchestrates loading competitions, clubs, players, and fixtures into `LoadedWorldData`.
- `updateFixture(fixture)` (`L236-L252`) & `saveNewFixtures(fixtures)` (`L257-L274`): Prisma updates/inserts on `Fixture`.
- `ensureRuntimePragmas()` (`L281-L299`): Idempotently sets `busy_timeout=5000`, `foreign_keys=ON`, and (if not `fbm_core.db`) `journal_mode=WAL`, `synchronous=NORMAL`.

### 2.2 Career Snapshot Persistence (`save_games`)
- `ensureSaveGameTable()` (`L304-L328`): Creates `save_games` if absent and ensures `version` column exists.
- `insertNewCareerWorld(params, tx?)` (`L334-L350`): `INSERT INTO save_games ... VALUES (..., 1, ...)` (rejects duplicate IDs).
- `saveWorldSnapshotInTx(tx, params)` (`L356-L394`): CAS `UPDATE save_games SET ..., version = coalesce(version, 1) + 1 WHERE id = ? AND coalesce(version, 1) = ?`. If `0` rows updated, distinguishes `SaveNotFoundError` vs. `ConcurrencyConflictError`.
- `saveWorldSnapshot(id, name, season, currentDate, payloadJson, expectedVersion)` (`L399-L416`): Non-transactional wrapper around `saveWorldSnapshotInTx`.
- `commitCareerEmploymentMutationTx(params)` (`L423-L476`): Single SQLite `$transaction` that checks for `IN_PROGRESS` `match_sessions`, `IN_PROGRESS` `match_simulations`, and uncompleted `post_match_processing` before calling `saveWorldSnapshotInTx`.
- `loadWorldSnapshotWithMeta(id)` (`L481-L489`) & `loadWorldSnapshot(id)` (`L494-L497`): Loads `payload_json` and `version`.
- `deleteSaveGame(id)` (`L1152-L1158`): Deletes a save row by ID.

### 2.3 Match Preparation (`match_preparations`)
- `ensureMatchPreparationTable()` (`L502-L523`): Creates table + `idx_match_prep_career_fixture`.
- `saveMatchPreparation(prep, expectedVersion?)` (`L528-L599`): CAS update if `expectedVersion` provided, otherwise `INSERT ... ON CONFLICT(id) DO UPDATE`.
- `loadMatchPreparation(careerId, fixtureId)` (`L604-L655`): Loads single preparation record.
- `restoreMatchPreparation(prep)` (`L660-L687`): Rollback helper restoring exact previous preparation state.
- `deleteMatchPreparation(careerId, fixtureId)` (`L692-L699`) & `deleteMatchPreparations(careerId)` (`L1141-L1147`).

### 2.4 Match Simulations (`match_simulations`)
- `ensureMatchSimulationTable()` (`L704-L737`): Creates table + `idx_match_sim_career_fixture`.
- `loadMatchSimulation(careerId, fixtureId)` (`L742-L790`): Loads `MatchSimulationRecord`.
- `acquireSimulationLock(params)` (`L796-L889`): Transactional lock acquisition. Rejects with `ConcurrencyConflictError` if an `IN_PROGRESS` or `ABANDONED` interactive `match_sessions` exists. Reclaims expired `IN_PROGRESS` simulation locks older than `lockTimeoutMs` (default `30000` ms).
- `releaseSimulationLock(careerId, fixtureId)` (`L894-L901`): Deletes `IN_PROGRESS` lock on failure/cancellation.
- `saveMatchSimulationAndWorldSnapshot(simulationRecord, worldSnapshotParams)` (`L907-L1031`): Single SQLite `$transaction` persisting `match_simulations` (`ON CONFLICT DO UPDATE`) and `save_games` (via `saveWorldSnapshotInTx` or `insertNewCareerWorld`).
- `saveMatchSimulation(record)` (`L1036-L1112`), `deleteMatchSimulation(careerId, fixtureId)` (`L1117-L1124`), `deleteMatchSimulations(careerId)` (`L1129-L1135`).

### 2.5 Post-Match Processing (`post_match_processing`)
- `ensurePostMatchProcessingTable()` (`L1163-L1192`): Creates table + `idx_post_match_career_fixture` + `idx_post_match_lease`.
- `loadPostMatchProcessing(careerId, fixtureId)` (`L1197-L1233`): Loads `PostMatchProcessingRecord`.
- `acquirePostMatchLock(params)` (`L1240-L1352`): Acquires or reclaims lease using SQLite authoritative clock (`julianday(lease_expires_at) <= julianday('now')`), incrementing `fencing_version` and `attempt_count` and issuing fresh UUID `lock_token`.
- `startPostMatchProcessing(params)` (`L1359-L1391`): Transitions `ACQUIRED -> PROCESSING` verifying `lock_token`, `fencing_version`, and active lease.
- `renewPostMatchLease(params)` (`L1401-L1439`): Extends `lease_expires_at` without changing `fencing_version`.
- `commitPostMatchProcessing(params)` (`L1448-L1546`): Single `$transaction` persisting `worldSnapshotParams` (if provided) and marking `post_match_processing` `COMPLETED` while clearing `lock_token` and `lease_expires_at`, enforcing `lock_token`, `fencing_version`, `status = 'PROCESSING'`, and `julianday(lease_expires_at) > julianday(strftime(..., 'now'))`.
- `failPostMatchProcessing(params)` (`L1554-L1591`) & `releasePostMatchLock(params)` (`L1599-L1633`): Marks `FAILED` or resets to `PENDING` with fencing validation.
- `deletePostMatchProcessing(careerId, fixtureId?)` (`L1638-L1652`) & `findPendingPostMatchFixture(careerId)` (`L1658-L1676`).

### 2.6 Interactive Match Sessions (`match_sessions` & `match_session_requests`)
- `ensureMatchSessionTable()` (`L1681-L1715`): Creates both tables and `idx_match_sessions_career_status`.
- `loadSessionRequest(...)` (`L1717-L1737`) & `saveSessionRequest(...)` (`L1739-L1757`): Idempotency store.
- `loadMatchSession(careerId, fixtureId)` (`L1780-L1795`) & `findActiveMatchSession(careerId)` (`L1800-L1811`).
- `createMatchSessionIfAbsent(params)` (`L1817-L1907`): Transactional creation verifying `save_games.version === baseWorldVersion` and ensuring no `match_simulations` row exists.
- `updateMatchSessionCAS(params)` (`L1912-L1949`): CAS `UPDATE` on `IN_PROGRESS` session.
- `finalizeInteractiveMatchTx(params)` (`L1959-L2122`): Single `$transaction` atomically updating `save_games` (CAS), `match_simulations` (`COMPLETED`/`ABANDONED`), and `match_sessions` (`COMPLETED`/`ABANDONED`).
- `deleteMatchSessions(careerId, fixtureId?)` (`L2127-L2150`) & `disconnect()` (`L2152-L2154`).
