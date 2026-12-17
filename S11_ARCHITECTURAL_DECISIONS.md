# Stage 11 — Architectural Decisions

## 1. Indexed Simulation Hot Paths (S11.1)
- **Decision**: Maintain O(1) lookup maps (`_clubById`, `_playerById`, `_fixturesByDateKey`, `_fixturesBySeason`) on `FootballWorld` and a cached `sortedStandings` array on `LeagueTable`.
- **Consistency Contract**: Every mutation (`processMatch`, `applyPointsAdjustment`, `updateRules`, `rescheduleFixtureDate`, `promoteAcademyPlayerToFirstTeam`, `transitionSeason`, `commitArchivedState`, `loadWorld`) updates or invalidates the corresponding index/cache. An O(1) count guard (`_indexedClubCount`, `_indexedPlayerCount`, `_indexedFixtureCount`) at the entry of `advanceDay()` and `transitionSeason()` catches direct array mutations by external callers or legacy tests.

## 2. Content-Addressed Chunked Incremental Persistence (S11.2 & S11.8)
- **Decision**: Implement `v3.0.0` manifest + immutable gzip-compressed, SHA-256 content-addressed slice chunks (`save_world_chunks`, `save_world_manifests`, `save_world_manifest_chunks`) layered on top of `save_games` and `save_generations` (`STAGED` -> `COMMITTED`).
- **Rationale**: Re-writing a monolithic 148.2 MiB `save_games.payload_json` on every save caused O(N) serialization and SQLite write amplification. Splitting into 9 slices (`competitions`, `clubs`, `players`, `fixtures`, `standingsByCompetition`, `managers`, `transferMarket`, `careerState`, `clubOrgState`) + `baseMeta` allows `SqliteStorageAdapter` to skip unchanged slices and `SqliteWorldRepository` to deduplicate chunks via `INSERT OR IGNORE`.
- **Backward Compatibility**: `v1.0.0` and `v2.0.0` inline JSON saves in `save_games.payload_json` remain directly readable without forced migration; `v3.0.0` activates only when `repo.supportsChunkedSnapshots === true`.
- **Transaction Safety**: Large archive deltas are staged in bounded 2,000-row sub-transactions (`timeout: 30000`) under `generationId` (invisible to readers until `save_generations.status = 'COMMITTED'`), eliminating the Stage 10 `180 s` timeout workaround.

## 3. Active / Archive Separation & Compaction (S11.3)
- **Decision**: Evict retired players (`isRetired && !protectedActivePlayerIds.has(id)`) and prior-season completed fixtures (`status === 'COMPLETED' && season !== currentSeason`) from `activePlayers`/`activeFixtures` and in-memory `FootballWorld` arrays *only after* the durable SQLite archive transaction commits (`commitArchivedState`).
- **Encoding**: Archive payloads (`match_events_json`, `payload_json`) larger than 128 bytes are gzip-compressed (`gz:<base64>`) and transparently decoded by all `SqliteWorldRepository` readers. Logical (uncompressed) and encoded (stored) sizes are measured separately.

## 4. Classified Manager Log Retention (S11.4)
- **Decision**: Separate routine AI match/tactical diagnostics (`ROUTINE_AI`) into a bounded 25-entry `_routineAiBuffer` + structured `_decisionSummary` counters on `AIManager`, while preserving meaningful `MILESTONE`, `HUMAN`, and `TRANSFER_CONTRACT` logs in `_decisionLog` for durable archival.

## 5. Competition-Aware AI Squad Sustainability (S11.5)
- **Decision**: Enforce `wouldCauseAiSquadShortage` in `TransferMarket` for AI selling clubs (`>= 14` squad size) so outgoing sales/loans cannot drop an AI club below 2 GKs, 14 eligible players, or 13 fit eligible players. Guard `executeFreeAgentTransfer` against signing retired players.

## 6. Safe Diagnostic Cleanup & Paginated Archives (S11.7 & S11.9)
- **Decision**: Expose read-only paginated `/api/careers/[saveId]/archives` via `ArchivesService`, configure non-interactive ESLint in `apps/web/.eslintrc.json`, run all 5 Python pipeline tests in an isolated temp DB copy, and provide `pnpm diagnose:cleanup` (dry-run default, `--execute` required, protected DB allowlist).
