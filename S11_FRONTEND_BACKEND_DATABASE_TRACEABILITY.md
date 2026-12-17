# Stage 11 — Frontend, Backend & Database Traceability

| Requirement | Frontend / CLI | API / Service | Engine | Database / Migration | Verification Evidence |
|---|---|---|---|---|---|
| S11.1 Hot-path optimization | N/A | N/A | `FootballWorld`, `WorldCalendar`, `LeagueTable` | N/A | `packages/engine/test/s11-1-hotpath-equivalence.test.ts` (`2/2 PASS`), `s10-closure-perf-compare.test.ts` |
| S11.2 Incremental persistence | N/A | `CareerService` via `SqliteStorageAdapter` | `SqliteStorageAdapter.saveActiveWithArchive` | `save_world_chunks`, `save_world_manifests`, `save_world_manifest_chunks` in `SqliteWorldRepository` | `apps/web/test/s11-persistence-crash-recovery.test.ts` (`3/3 PASS`), `s11-legacy-saves-compat.test.ts` (`1/1 PASS`, 219 saves) |
| S11.3 Archive optimization & parity | `GET /api/careers/[saveId]/archives` | `ArchivesService.query` | `FootballWorld.serializeActiveWorld` & `commitArchivedState` | `gz:` archive encoding + `getCareerStorageStats` | `apps/web/test/s11-7-archives-api.test.ts` (`1/1 PASS`), `s11-persistence-crash-recovery.test.ts` |
| S11.4 Manager log retention | N/A | N/A | `AIManager.logDecision` (`ROUTINE_AI` ring buffer + `decisionSummary`) | `career_manager_log_archives` (0 routine AI rows in Seed 1337 8-season run) | `s11-persistence-crash-recovery.test.ts`, Seed 1337 run |
| S11.5 AI squad sustainability | N/A | N/A | `TransferMarket.wouldCauseAiSquadShortage`, `TransferExecution` retired guard | N/A | `packages/engine/test/s11-5-6-sustainability-economy.test.ts` (`2/2 PASS`), Seed 1337 `0` blocked/postponed |
| S11.6 Long-term economy | N/A | N/A | `FootballWorld.computeWorldEconomySnapshot` | N/A | `s11-5-6-sustainability-economy.test.ts` (`0` ledger errors) |
| S11.7 Frontend/API & Lint | `apps/web/.eslintrc.json` | `ArchivesService` + `/archives/route.ts` | N/A | `SqliteWorldRepository` paginated queries | `pnpm diagnose:quick` (`lint: PASS`, `typecheck: PASS`, `build: PASS`), `s10-closure-browser-23.test.ts` |
| S11.8 Crash recovery | N/A | `PostMatchProcessingService` | `SqliteStorageAdapter` | `CorruptedSnapshotError`, CAS, `save_generations`, `gcOrphanedChunks` | `s11-persistence-crash-recovery.test.ts` (`3/3 PASS`) |
| S11.9 Cleanup & Python tests | `pnpm diagnose:cleanup` | N/A | N/A | `tools/diagnose/checks/cleanup.mjs`, `tests.mjs` | `diagnose:cleanup -- --execute` (`1022/1022` freed `51.37 GiB`), `pytest` (`5/5 PASS`) |
