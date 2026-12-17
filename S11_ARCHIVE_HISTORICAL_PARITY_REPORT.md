# Stage 11 — Archive & Historical Parity Report

## Active / Archive Eviction & Dependency Guards
- `FootballWorld.serializeActiveWorld()` and `commitArchivedState()` evict:
  1. Completed fixtures from prior seasons (`f.status === 'COMPLETED' && f.season !== currentSeason`) after `career_fixture_archives` commit.
  2. Retired players (`p.isRetired && !protectedActivePlayerIds.has(p.id)`) after `career_player_archives` commit, checking active contracts, active loans, and active transfer offers.
- Archive payloads (`match_events_json`, `payload_json`) > 128 bytes are stored with `gz:` gzip-base64 encoding and transparently decoded by `getArchivedPlayer`, `getArchivedPlayers`, `getArchivedFixtureEvents`, `queryArchivedFixtures`, and `queryArchivedTransactions`.
- Verified parity in `apps/web/test/s11-persistence-crash-recovery.test.ts` (`3/3 PASS`), `apps/web/test/s11-7-archives-api.test.ts` (`1/1 PASS`), and Seed 1337 `archiveIntegrity` checks (`queryMs: 13-28 ms`, `hasEvents: true` across `2024/2025`, `2028/2029`, `2031/2032`).
