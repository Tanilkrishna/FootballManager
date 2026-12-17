# 10. Competitions & World Calendar (`packages/engine`)

## 1. World Calendar & Scheduling (`packages/engine/src/calendar/`)

- **`WorldCalendar` (`world-calendar.ts:8-161`):** Default start date `2024-08-16`. Manages `advanceDay(allFixtures, allPlayers)`, `advanceToNextMatchday(allFixtures, allPlayers, maxDaysLimit=60)`, `serializeState()`, and `loadState()`.
- **`SeasonCalendar` (`season-calendar.ts:10-299`):**
  - Season rollover boundary: **July 1** (`month >= 6` → `Y/Y+1`).
  - Default schedule (`buildDefaultSchedule`): `seasonStartDate` July 1, `seasonEndDate` June 30, `leagueKickoffDate` Aug 16, `leagueConclusionDate` May 25.
  - Transfer windows: Summer **Jul 1 – Sep 1**, Winter **Jan 1 – Feb 1** (deadline day = final 24h).
  - FIFA international breaks: Sep 2–10, Oct 7–15, Nov 11–19, Mar 17–25.
  - `findNextAvailableSlot` enforces `MIN_REST_MS = 48h` and `!isInternationalBreak`.
- **`FixtureScheduler` (`fixture-scheduler.ts:26-400`):** Enforces `AUTHORIZED_SCHEDULING_ROLES` (`LEAGUE_OFFICIAL`, `COMPETITION_GOVERNANCE_BOARD`, `COMPETITION_SCHEDULING_COMMITTEE`, `UEFA_MATCH_DELEGATE`, `POLICE_SAFETY_ADVISORY`, `REGULATORY_COMMISSION`) and maintains a SHA-256 hash chain (`GENESIS_HASH = '0'.repeat(64)`) across postponements and reschedules.

---

## 2. Competition Engine (`packages/engine/src/competition/`)

### 2.1 Pre-Registered Competition Configs (`competition-config.ts:85-468`)
| Code | Teams | Matchdays | Fixtures | Tiebreakers | Continental / Relegation Slots | Bench / Subs |
| :--- | :---: | :---: | :---: | :--- | :--- | :---: |
| `GB1` | 20 | 38 | 380 | GD → GS → H2H | CL `[1..4]`, EL `[5]`, ECL `[6]`, Rel `[18..20]` | 9 / 5 |
| `ES1` | 20 | 38 | 380 | H2H → GD → GS | — | 12 / 5 |
| `IT1` | 20 | 38 | 380 | H2H → GD → GS | — | 15 / 5 |
| `L1` | 18 | 34 | 306 | GD → GS → H2H | RelPO `[16]`, Rel `[17,18]` | 9 / 5 |
| `FR1` | 18 | 34 | 306 | GD → GS → H2H | CL `[1..3]`, EL `[4]`, ECL `[5]`, RelPO `[16]`, Rel `[17,18]` | 9 / 5 |
| `CL` | 36 | 17 | 189 | `MULTI_STAGE` | Yellow thresholds `3,5,7,9`; direct red `1` | 12 / 5 |

### 2.2 Core Competition Modules
- **`CompetitionManager` (`competition-manager.ts:14-179`):** Owns `LeagueTable` and `CupEngine` instances, `recordMatchResult`, and `simulateFixtureWithLineups` (respects `isVerified` historical scores).
- **`RoundRobinGenerator` (`round-robin-generator.ts:17-186`):** Double round-robin circle method with weekend slots, `<60h` midweek conflict checks, and `PairedClubConstraint` (+24h Sunday stagger).
- **`LeagueTable` (`league-table.ts:11-289`):** Processes matches, computes `HEAD_TO_HEAD` (H2H pts → H2H GD → H2H GS), `GOAL_DIFFERENCE`, `GOALS_SCORED`, `WINS`, and tracks last 5 `form` results.
- **`CupEngine` (`cup-engine.ts:5-211`):** `generateRoundDraw`, `processTieResult` (single-leg ET `30%` goal chance + penalties; two-legged aggregate + penalties, `awayGoalsRule = false`).
- **`PromotionRelegationManager` (`promotion-relegation.ts:5-49`):** Swaps `min(relegationSlots, promotionSlots)` clubs' `competitionId` between Tier-1 and Tier-2 leagues.
- **`EuropeanQualificationResolver` (`european-qualification.ts:94-606`):** Resolves `OFFICIAL_2023_2024_UEFA_COEFFICIENTS` EPS spots (IT `21.000`, DE `19.357`), UEFA Annex A.3.1/A.3.2 titleholder rebalancing, and domestic cup cascades for `GB1`, `ES1`, `IT1`, `L1`, `FR1`.
- **`KnockoutResolutionEngine` (`knockout-resolution.ts:4-120`):** Resolves `ABANDONED` knockout fixtures via 1st-time `REPLAY` (+7 days) or repeated-abandonment `ADMINISTRATIVE_DECISION`.
- **`DisciplinaryEngine` (`disciplinary-engine.ts:50-403`):** Domestic yellow thresholds `5→1, 10→2, 15→3`, direct red `3` (`1` if DOGSO), 2nd yellow `1`; continental `3,5,7,9→1`, direct red `1`. Decrements 1 applicable ban per missed fixture.
- **`FixtureValidator` (`fixture-validator.ts:39-275`):** Validates club refs, self-fixtures, duplicate pairings, round collisions, H/A balance, date bounds, and fixture counts.
