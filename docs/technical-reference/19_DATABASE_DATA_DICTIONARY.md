# 19. Complete Database Data Dictionary

This data dictionary documents every column across all **13 SQLite tables** in FBM_GAME (7 static/reference Prisma tables + 6 runtime/lifecycle tables).

## 1. Static & Reference Tables (Prisma Schema)

### 1.1 `Competition` (7 rows in `fbm_core.db`)
| Column | SQLite Type | Nullable | Default | Key / Constraint | Meaning & Usage |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | NO | — | `PK` | Unique competition identifier (e.g., `"comp_eng_pl"`). |
| `name` | `TEXT` | NO | — | — | Full competition name (e.g., `"Premier League"`). |
| `code` | `TEXT` | NO | — | — | Short competition code (e.g., `"PL"`, `"BL1"`). |
| `country` | `TEXT` | NO | — | — | Country or confederation name. |
| `confederation` | `TEXT` | NO | `'UEFA'` | — | Governing confederation. |
| `tier` | `INTEGER` | NO | `1` | — | League pyramid tier (`1` = top flight). |
| `reputation` | `INTEGER` | NO | `50` | — | Competition reputation (`1-100`). |
| `format` | `TEXT` | NO | `'LEAGUE'` | — | `LEAGUE`, `KNOCKOUT`, or `GROUP_KNOCKOUT`. |
| `teamsCount` | `INTEGER` | NO | `20` | — | Number of participating clubs. |
| `relegationSlots` | `INTEGER` | NO | `3` | — | Automatic relegation positions. |
| `promotionSlots` | `INTEGER` | NO | `3` | — | Promotion positions. |
| `continentalSlots` | `INTEGER` | NO | `4` | — | Continental qualification positions. |
| `active` | `BOOLEAN` | NO | `false` | — | Staged activation flag. |
| `provenanceJson` | `TEXT` | YES | `NULL` | — | Source dataset provenance & license JSON. |

### 1.2 `Stadium` (119 rows in `fbm_core.db`)
| Column | SQLite Type | Nullable | Default | Key | Meaning & Usage |
| :--- | :--- | :---: | :--- | :---: | :--- |
| `id` | `TEXT` | NO | — | `PK` | Unique stadium identifier. |
| `name` | `TEXT` | NO | — | — | Stadium name. |
| `capacity` | `INTEGER` | NO | `25000` | — | Base seating capacity. |
| `city` | `TEXT` | NO | — | — | Host city (note: known source data gaps exist). |
| `country` | `TEXT` | NO | — | — | Host country. |
| `latitude` | `REAL` | YES | `NULL` | — | Geographic latitude (`NULL` for all 119 rows in `fbm_core.db`). |
| `longitude` | `REAL` | YES | `NULL` | — | Geographic longitude (`NULL` for all 119 rows in `fbm_core.db`). |

### 1.3 `Club` (119 rows in `fbm_core.db`)
| Column | SQLite Type | Nullable | Default | Key / FK | Meaning & Usage |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | NO | — | `PK` | Unique club identifier. |
| `name` | `TEXT` | NO | — | — | Official club name. |
| `shortName` | `TEXT` | NO | — | — | 3-letter code (e.g., `"ARS"`, `"MCI"`). |
| `competitionId` | `TEXT` | NO | — | `FK -> Competition(id)` | Domestic league competition ID. |
| `stadiumId` | `TEXT` | YES | `NULL` | `FK -> Stadium(id)` | Home stadium ID. |
| `reputation` | `INTEGER` | NO | `50` | — | Club reputation (`1-100`). |
| `primaryColor` | `TEXT` | NO | `'#FFFFFF'` | — | Primary kit hex color. |
| `secondaryColor` | `TEXT` | NO | `'#000000'` | — | Secondary kit hex color. |
| `balanceEur` | `INTEGER` (`BigInt`) | NO | `10000000` | — | Initial club cash balance in EUR. |
| `transferBudgetEur` | `INTEGER` (`BigInt`) | NO | `5000000` | — | Initial transfer budget in EUR. |
| `weeklyWageBudgetEur` | `INTEGER` (`BigInt`) | NO | `100000` | — | Initial weekly wage budget in EUR. |
| `trainingFacilities` | `INTEGER` | NO | `50` | — | Initial training facility rating (`1-100`). |
| `youthFacilities` | `INTEGER` | NO | `50` | — | Initial youth facility rating (`1-100`). |
| `dataQuality` | `REAL` | NO | `1.0` | — | Data completeness score (`0.0-1.0`). |
| `provenanceJson` | `TEXT` | YES | `NULL` | — | Source provenance metadata JSON. |

### 1.4 `Player` (5,067 rows in `fbm_core.db`)
| Column | SQLite Type | Nullable | Default | Key / FK | Meaning & Usage |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | NO | — | `PK` | Unique player identifier. |
| `firstName` | `TEXT` | NO | — | — | Player given name. |
| `lastName` | `TEXT` | NO | — | — | Player family name. |
| `commonName` | `TEXT` | NO | — | — | Display name. |
| `birthDate` | `TEXT` | NO | — | — | ISO `YYYY-MM-DD` (3 rows have `"UNKNOWN"` in `fbm_core.db`). |
| `nationality` | `TEXT` | NO | — | — | Primary nationality (ISO-3). |
| `secondNationality` | `TEXT` | YES | `NULL` | — | Optional secondary nationality. |
| `heightCm` | `INTEGER` | NO | `180` | — | Height in cm. |
| `weightKg` | `INTEGER` | NO | `75` | — | Weight in kg. |
| `preferredFoot` | `TEXT` | NO | `'RIGHT'` | — | `LEFT`, `RIGHT`, or `BOTH`. |
| `clubId` | `TEXT` | YES | `NULL` | `FK -> Club(id)` | Current club ID (`NULL` = free agent). |
| `squadNumber` | `INTEGER` | YES | `NULL` | — | Shirt number. |
| `marketValueEur` | `INTEGER` (`BigInt`) | NO | `0` | — | Source/estimated market value in EUR. |
| `wageWeeklyEur` | `INTEGER` (`BigInt`) | NO | `500` | — | Initial weekly wage in EUR. |
| `overallRating` | `INTEGER` | NO | `60` | — | Synthesized 1–100 OVR. |
| `potentialRating` | `INTEGER` | NO | `70` | — | Synthesized 1–100 POT. |
| `dataQuality` | `REAL` | NO | `1.0` | — | Data quality score (`0.0-1.0`). |
| `isSynthetic` | `BOOLEAN` | NO | `false` | — | Whether player was synthetically generated. |
| `provenanceJson` | `TEXT` | YES | `NULL` | — | Field-level provenance JSON. |

### 1.5 `PlayerPosition` (5,067 rows in `fbm_core.db`)
| Column | SQLite Type | Nullable | Default | Key / FK | Meaning |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `INTEGER` | NO | `autoincrement` | `PK` | Surrogate row ID. |
| `playerId` | `TEXT` | NO | — | `FK -> Player(id) ON DELETE CASCADE` | Owning player ID. |
| `position` | `TEXT` | NO | — | — | Position code (`GK`, `CB`, `LB`, `RB`, `LWB`, `RWB`, `DM`, `CM`, `LM`, `RM`, `CAM`, `LW`, `RW`, `ST`, `CF`). |
| `proficiency` | `INTEGER` | NO | `100` | — | Position proficiency (`1-100`). |
| `isPrimary` | `BOOLEAN` | NO | `false` | — | Primary natural position flag. |

### 1.6 `PlayerAttributes` (5,067 rows in `fbm_core.db`)
All 48 attribute columns are `INTEGER NOT NULL` (`1-100` scale, default `50` except GK attributes default `10` and `controversy` default `20`), keyed by `playerId` (`PK`, `FK -> Player(id) ON DELETE CASCADE`):
- **Technical (16):** `ballControl`, `crossing`, `curve`, `dribbling`, `finishing`, `freeKickAccuracy`, `headingAccuracy`, `longPassing`, `longShots`, `marking`, `penalties`, `shortPassing`, `shotPower`, `slidingTackle`, `standingTackle`, `volleys`.
- **Mental (14):** `aggression`, `anticipation`, `composure`, `concentration`, `decisions`, `determination`, `flair`, `leadership`, `offTheBall`, `positioning`, `teamwork`, `vision`, `workRateAttacking`, `workRateDefending`.
- **Physical (8):** `acceleration`, `agility`, `balance`, `jumpingReach`, `naturalFitness`, `pace`, `stamina`, `strength`.
- **Goalkeeping (6):** `gkDiving`, `gkHandling`, `gkKicking`, `gkPositioning`, `gkReflexes`, `gkOneOnOnes`.
- **Hidden Simulation Traits (6):** `injuryProneness`, `consistency`, `bigMatchTemperament`, `controversy`, `ambition`, `loyalty`.

### 1.7 `Fixture` (1,354 rows in `fbm_core.db`)
| Column | SQLite Type | Nullable | Default | Key / FK | Meaning |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | NO | — | `PK` | Unique fixture ID. |
| `competitionId` | `TEXT` | NO | — | `FK -> Competition(id)` | Competition ID. |
| `season` | `TEXT` | NO | — | — | Season label (e.g., `"2024/2025"`). |
| `round` | `INTEGER` | NO | — | — | Matchday / round number. |
| `homeClubId` | `TEXT` | NO | — | `FK -> Club(id)` | Home club ID. |
| `awayClubId` | `TEXT` | NO | — | `FK -> Club(id)` | Away club ID. |
| `scheduledDate` | `TEXT` | NO | — | — | ISO date string. |
| `status` | `TEXT` | NO | `'SCHEDULED'` | — | `SCHEDULED`, `PLAYING`, `COMPLETED`, `POSTPONED`. |
| `homeScore` | `INTEGER` | YES | `NULL` | — | Final home score. |
| `awayScore` | `INTEGER` | YES | `NULL` | — | Final away score. |
| `isVerified` | `BOOLEAN` | NO | `true` | — | Source verification flag. |
| `matchEventsJson` | `TEXT` | YES | `NULL` | — | Serialized match events JSON. |

---

## 2. Runtime & Lifecycle Tables

### 2.1 `save_games` (219 rows in `fbm_core.db`)
| Column | Type | Nullable | Default | Key | Meaning |
| :--- | :--- | :---: | :--- | :---: | :--- |
| `id` | `TEXT` | NO | — | `PK` | Career save ID (`career_<ts>_<rand>`). |
| `name` | `TEXT` | NO | — | — | Career display name. |
| `season` | `TEXT` | NO | — | — | Active season string. |
| `current_date` | `TEXT` | NO | — | — | Current simulation date (`YYYY-MM-DD`). |
| `payload_json` | `TEXT` | NO | — | — | Complete `SerializedWorldState` JSON snapshot. |
| `version` | `INTEGER` | YES | `1` | — | Optimistic concurrency CAS version. |
| `updated_at` | `DATETIME` | YES | `CURRENT_TIMESTAMP` | — | Last write timestamp. |
| `created_at` | `DATETIME` | YES | `CURRENT_TIMESTAMP` | — | Creation timestamp. |

### 2.2 `match_preparations`
| Column | Type | Nullable | Default | Key / Index | Meaning |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | NO | — | `PK` | Preparation record ID. |
| `career_id` | `TEXT` | NO | — | `idx_match_prep_career_fixture` | Owning career ID. |
| `fixture_id` | `TEXT` | NO | — | `idx_match_prep_career_fixture` | Target fixture ID. |
| `club_id` | `TEXT` | NO | — | — | User-controlled club ID. |
| `opponent_club_id` | `TEXT` | NO | — | — | Opponent club ID. |
| `formation_id` | `TEXT` | NO | — | — | Selected formation ID. |
| `status` | `TEXT` | NO | — | — | Preparation status (`DRAFT`, `READY`, etc.). |
| `payload_json` | `TEXT` | NO | — | — | Lineup, bench, and tactical settings JSON. |
| `version` | `INTEGER` | YES | `1` | — | Optimistic concurrency version. |
| `created_at` | `DATETIME` | YES | `CURRENT_TIMESTAMP` | — | Creation timestamp. |
| `updated_at` | `DATETIME` | YES | `CURRENT_TIMESTAMP` | — | Update timestamp. |

### 2.3 `match_simulations`
Composite `PK (career_id, fixture_id)` and unique index `idx_match_sim_career_fixture`.
Columns: `id` (`TEXT`), `career_id` (`TEXT`), `fixture_id` (`TEXT`), `home_club_id` (`TEXT`), `away_club_id` (`TEXT`), `seed` (`INTEGER`), `engine_version` (`TEXT`), `input_fingerprint` (`TEXT`), `status` (`TEXT`: `IN_PROGRESS`/`COMPLETED`/`ABANDONED`), `home_score` (`INTEGER`), `away_score` (`INTEGER`), `regular_time_home_score` (`INTEGER`), `regular_time_away_score` (`INTEGER`), `extra_time_played` (`INTEGER` 0/1), `extra_time_home_score` (`INTEGER` nullable), `extra_time_away_score` (`INTEGER` nullable), `penalty_shootout_played` (`INTEGER` 0/1), `penalty_home_score` (`INTEGER` nullable), `penalty_away_score` (`INTEGER` nullable), `winner_club_id` (`TEXT` nullable), `payload_json` (`TEXT`), `created_at` (`DATETIME`), `completed_at` (`DATETIME` nullable).

### 2.4 `match_sessions`
Composite `PK (career_id, fixture_id)` and index `idx_match_sessions_career_status (career_id, status)`.
Columns: `career_id` (`TEXT`), `fixture_id` (`TEXT`), `status` (`TEXT`: `IN_PROGRESS`/`COMPLETED`/`ABANDONED`), `phase` (`TEXT`), `minute` (`INTEGER`), `payload_json` (`TEXT`), `version` (`INTEGER`), `schema_version` (`INTEGER`), `engine_version` (`TEXT`), `base_world_version` (`INTEGER`), `created_at` (`DATETIME`), `updated_at` (`DATETIME`), `completed_at` (`DATETIME` nullable).

### 2.5 `match_session_requests`
Composite `PK (career_id, fixture_id, request_id)` for interactive command idempotency.
Columns: `career_id` (`TEXT`), `fixture_id` (`TEXT`), `request_id` (`TEXT`), `payload_hash` (`TEXT`), `response_json` (`TEXT`), `created_at` (`DATETIME`).

### 2.6 `post_match_processing`
`PK (id)`, unique index `idx_post_match_career_fixture (career_id, fixture_id)`, index `idx_post_match_lease (status, lease_expires_at)`.
Columns: `id` (`TEXT`), `career_id` (`TEXT`), `fixture_id` (`TEXT`), `status` (`TEXT`: `PENDING`/`ACQUIRED`/`PROCESSING`/`COMPLETED`/`FAILED`), `lock_token` (`TEXT` nullable), `fencing_version` (`INTEGER` default `1`), `attempt_count` (`INTEGER` default `0`), `started_at` (`DATETIME` nullable), `lease_expires_at` (`DATETIME` nullable), `completed_at` (`DATETIME` nullable), `last_error` (`TEXT` nullable), `payload_json` (`TEXT` default `'{}'`), `created_at` (`DATETIME`), `updated_at` (`DATETIME`).
