# Phase 5.5.1 Initial Architecture & Competition Audit

**Project:** Football Manager Simulation Game (`C:\Projects\FBM_GAME`)  
**Phase:** 5.5 — Matchday & Competition Experience  
**Stage:** 5.5.1 — Competition and Fixture Foundation  
**Baseline Git Checkpoint:** `eb96899`  
**Date:** November 15, 2026  
**Auditor:** Principal Software Architect, Senior TypeScript Engineer, Database Architect & QA Lead  

---

## 1. Executive Summary

This initial audit establishes the architectural baseline of all competition, fixture, calendar, database, and ingestion systems in the codebase prior to implementing **Phase 5.5.1: Competition and Fixture Foundation**.

### Core Architecture Review:
- **Baseline Git State:** Confirmed clean tree at commit `eb96899`.
- **Core Database Safety:** Physical backup created at `data/fbm_core_backup_phase5_5_1_20261115.db` (384,860,160 bytes). `PRAGMA integrity_check` verified `ok`.
- **Existing Entities:**
  - `Club`: 119 records across 5 domestic leagues (GB1: 25, ES1: 26, IT1: 25, L1: 21, FR1: 22).
  - `Competition`: 7 records (GB1, ES1, IT1, L1, FR1, CL, EL).
  - `Fixture`: 1,354 records (1,339 completed historical, 15 scheduled).
  - `Player`: 5,067 records with 1:1 attributes and positions.
  - `save_games`: 87 serialized career snapshots.

---

## 2. In-Depth Component Analysis

### 2.1 Competition Types & Manager (`packages/engine/src/competition/`)
- **`SimCompetition` & `CompetitionFormat`:**
  - Current format enum supports `'LEAGUE' | 'KNOCKOUT' | 'TWO_LEGGED_KNOCKOUT' | 'GROUP_KNOCKOUT'`.
  - In `CompetitionManager`, only `'LEAGUE'` format is actively initialized with a `LeagueTable`.
  - `CupEngine` handles knockout logic (`ROUND_OF_64` through `FINAL`) with single or two-legged ties and modern away-goals rule elimination.
  - **Deficiency:** There is no declarative, season-specific competition configuration system. European competitions (`CL`, `EL`) with modern 36-team Swiss/League Phase formats cannot be described or scheduled with current static types.

### 2.2 League Table & Standings (`league-table.ts`)
- Implements standard 3-points-for-a-win, 1-point-for-a-draw.
- Sorts deterministically by: Points $\to$ Goal Difference $\to$ Goals Scored $\to$ Head-to-Head $\to$ Alphabetical.
- Tracks positions 1 to $N$, highlighting promotion, relegation, and European continental slots.
- **Strength:** Fully deterministic and mathematically validated.
- **Deficiency:** Hardcoded tie-breakers per competition rather than season-specific rule configs.

### 2.3 Schedule Generation & Round Robin (`round-robin-generator.ts`)
- Implements the circle method for double round-robin league schedules:
  - Generates $N \times (N - 1)$ fixtures for even-sized leagues ($20 \text{ teams} = 380 \text{ fixtures}$, $18 \text{ teams} = 306 \text{ fixtures}$).
  - Inverts home and away for the second half of the season.
  - Maps round fixtures to valid weekend dates from `SeasonCalendar`, skipping international breaks.
- **Strength:** Produces mathematically balanced, conflict-free league schedules.
- **Deficiencies:**
  1. Does not accept an explicit PRNG seed for randomized fixture pairings; circle order currently mirrors array input order.
  2. Does not account for midweek rounds, cup clashes, or continental matchday blackouts.
  3. Lacks a validation pass to assert that generated dates do not violate season boundaries or team rest periods.

### 2.4 Calendar & Scheduling Subsystems (`packages/engine/src/calendar/`)
- **`SeasonCalendar` (`season-calendar.ts`):**
  - Defines season boundaries (Kickoff: mid-August, Conclusion: late May).
  - Pre-configures match slots (`WEEKEND`, `MIDWEEK`, `RESERVE`) with flags `allowsDomestic` and `allowsContinental`.
  - Configures FIFA international windows (September, October, November, March) and transfer windows (Summer, Winter).
  - Implements `findNextAvailableSlot(homeClubId, awayClubId, fromDate, allFixtures, preferredSlotType)` to avoid team congestion (minimum 2 days rest between matches).
- **`FixtureScheduler` (`fixture-scheduler.ts`):**
  - Identifies historical fixtures (`isVerified === true || isHistorical === true`).
  - Implements basic `postponeFixture(fixture, reason)` and `rescheduleFixture(...)`.
- **Deficiencies:**
  1. Postponement does not maintain a full audit trail/history of previous dates or rescheduling attempts.
  2. If a fixture is postponed multiple times, previous intermediate dates are lost.
  3. No explicit status for `ABANDONED` or `CANCELLED`.

### 2.5 Data Ingestion Pipeline (`apps/pipeline/normalizers/fixture_normalizer.py`)
- Ingests raw JSON match files from OpenFootball / Transfermarkt datasets.
- Maps club name aliases to canonical club IDs in SQLite.
- Outputs normalized fixtures with date, round, scores, and status (`COMPLETED` if scores exist).
- **Audit Findings on Ingested Data:**
  - `GB1` (Premier League): 380 fixtures (100% of the 2024/25 historical season).
  - `ES1` (La Liga): 342 fixtures (333 completed, 9 scheduled). 38 fixtures missing from dataset.
  - `IT1` (Serie A): 240 fixtures (234 completed, 6 scheduled). 140 fixtures missing.
  - `FR1` (Ligue 1): 210 fixtures (all completed). 96 fixtures missing.
  - `L1` (Bundesliga): 182 fixtures (all completed). 124 fixtures missing.
  - `CL` & `EL` (Champions League & Europa League): 0 fixtures.
- **Conclusion:** The SQLite database contains **historical completed match archives**, not a full forward-looking game calendar. Sourcing limitations in public data packs explain the gaps.

### 2.6 Persistence & Schema (`packages/db/` & `save_games`)
- **`Fixture` Table Schema:**
  - Columns: `id`, `competitionId`, `season`, `round`, `homeClubId`, `awayClubId`, `scheduledDate`, `status`, `homeScore`, `awayScore`, `isVerified`, `matchEventsJson`.
  - Missing native columns: `scheduleProvenance`, `originalScheduledDate`, `postponedReason`, `rescheduleCount`.
- **Save Game Serialization (`FootballWorld`):**
  - World snapshot serializes `fixtures: Fixture[]` directly into JSON in `save_games.payload_json`.
  - When loading from save, `FootballWorld.deserializeWorld` restores `state.fixtures`.
  - **Critical Rule:** In-memory `Fixture` objects already carry `isHistorical`, `originalScheduledDate`, and `scheduleProvenance` without requiring schema alterations to legacy records.

---

## 3. Gap Analysis & Architecture Roadmap for Phase 5.5.1

| Component | Current State | Required State for 5.5.1 |
| :--- | :--- | :--- |
| **Competition Config** | Generic enum in database; hardcoded in `CompetitionManager` | Typed, season-specific `CompetitionConfiguration` registry supporting league, knockout, and multi-stage formats with explicit tie-breakers |
| **Playable Season Schedules** | Mixed with historical fixtures; incomplete for 4 of 5 leagues | Dedicated playable season schedule provisioning: active career seasons use deterministic `RoundRobinGenerator` (380/306 matches) tagged `PROCEDURALLY_GENERATED_SCHEDULE` |
| **Historical Match Archives** | 1,354 ingested matches with missing gaps in ES1/IT1/FR1/L1 | Clearly segregated as `OFFICIAL_HISTORICAL_INGESTION`, preserving real-world source provenance and reporting gaps without fabrication |
| **Fixture Validation** | Basic round/leg checks in tests | Comprehensive `FixtureValidationService` checking missing pairings, duplicates, team congestion, self-play, date boundaries, and mathematical totals |
| **Postponement Engine** | Single date overwrite in `FixtureScheduler` | Full status lifecycle (`SCHEDULED`, `POSTPONED`, `RESCHEDULED`, `COMPLETED`, `CANCELLED`) with immutable rescheduling history audit log |
| **API & Services** | Endpoints exist for careers/squad/transfers; no fixture endpoints | Read-only API routes for competition formats, season fixtures, matchdays, and validation reports |

---

## 4. Verification Checkpoint
- Pre-audit Git commit: `eb96899`
- Database: verified intact (`[{"integrity_check":"ok"}]`)
- Next action: Implement Task B (Competition Format Definitions) and Task C (Playable Season Schedule Generation).
