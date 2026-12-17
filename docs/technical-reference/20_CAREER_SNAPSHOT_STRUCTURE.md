# 20. Career Snapshot Structure (`save_games.payload_json`)

**Owner:** `FootballWorld.serializeWorld()` / `FootballWorld.loadWorld()` (`packages/engine/src/world/football-world.ts`)  
**Storage:** `save_games.payload_json` (`TEXT NOT NULL` in SQLite)

## 1. Root `SerializedWorldState` Properties

| Property | Type | Owner / Writer | Purpose |
| :--- | :--- | :--- | :--- |
| `schemaVersion` | `number` | `FootballWorld` | Snapshot format version for backward-compatible hydration. |
| `seed` | `number` | `FootballWorld` | Initial PRNG seed (`1337` by default). |
| `prngState` | `number` | `DeterministicPRNG.getState()` | Current Mulberry32 internal state for deterministic resume. |
| `calendar` | `object` | `WorldCalendar.serializeState()` | `currentDate`, `currentSeason`, `seasonSchedule`. |
| `competitions` | `Competition[]` | `FootballWorld` | Competition definitions, rules, and tiebreakers. |
| `clubs` | `Club[]` | `FootballWorld` | Club metadata, budgets, reputations, facility ratings. |
| `players` | `Player[]` | `FootballWorld` | All ~5,067+ players with attributes, condition, fatigue, sharpness, XP, injuries, suspensions. |
| `fixtures` | `Fixture[]` | `FootballWorld` | All scheduled and completed fixtures (including `matchEventsJson`). |
| `humanControlledClubs` | `string[]` | `FootballWorld` | Array of human-controlled `clubId`s. |
| `humanLineups` | `Record<string, TeamLineup>` | `FootballWorld` | Saved human starting XI, subs, captain, formation, tactical instructions. |
| `managers` | `Record<string, SerializedManager>` | `AIManager` | AI & human manager profiles and tactical preferences. |
| `competitionTables` | `Record<string, LeagueTableState>` | `CompetitionManager` | Standings rows, points, GD, form arrays. |
| `transferMarket` | `SerializedTransferMarket` | `TransferMarket` | Active/completed offers, contracts, loans, finances, ledger, scouting, registrations. |
| `careerState` | `CareerState \| undefined` | `LegacyCareerHydrator` / `FootballWorld` | Phase 7: `humanManager`, `activeContract`, `contractHistory`, `boardState`, `vacancies`, `applications`, `offers`, `inbox`, `careerHistory`, `achievements`. |
| `clubOrgState` | `ClubOrgState \| undefined` | `ClubOrgHydrator` / `FootballWorld` | Phase 8: `infrastructureByClub`, `stadiumOpsByClub`, `staffByClub`, `trainingByClub`, `academyByClub`, `orgFinancesByClub`, `boardRequestsByClub`, `processedEvents`. |
| `metadata` | `CareerMetadata` | `CareerService` | `saveId`, `managerName`, `nationality`, `tacticalPhilosophy`, `clubId`, `createdAt`, `updatedAt`. |

## 2. Snapshot Growth & Operational Consequences
Per `docs/PERFORMANCE_REPORT.md`, an initial career snapshot is **~8.18 MB** (`8,577,149` bytes) and grows to **~60.4 MB** (`63,350,033` bytes) after 3 full simulated seasons (primarily due to accumulated `fixtures`, `matchEventsJson`, financial ledger transactions, and inbox/career history). This is why `CareerService.listCareers()` uses SQLite `json_extract(payload_json, ...)` instead of deserializing every save row.
