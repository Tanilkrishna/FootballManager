# Phase 5.3.1 — Pre-Implementation Integrity Gate Report

**Project:** Football Manager Simulation Game (`FBM_GAME`)  
**Milestone:** Pre-Implementation Integrity Gate (Phase 5.3.1 Final Verification)  
**Date:** November 14, 2026  
**Status:** **PASSED & AUDITED** (89/89 Engine Tests, 33/33 Web Tests, Working Tree Clean)

---

## Executive Summary

Before proceeding to **Phase 5.4: Scouting Network, Shortlists & Transfer Negotiations**, this Pre-Implementation Integrity Gate was executed to definitively resolve the five data integrity, squad registration, provenance, and audit concerns raised in the Phase 5.3.1 review.

### Key Gate Deliverables

| Requirement | Audit Finding | Resolution & Verification |
| :--- | :--- | :--- |
| **1. Player DOB Forensic Audit** | 5,064 of 5,067 players have authentic DOBs. Exactly 3 players had blank DOBs in source CSV. | Identified all 3 players. Tagged as explicit `'UNKNOWN'` in DB and engine. Zero silent `2000-01-01` fallbacks. Nicolas Kühn (`2000-01-01`) verified authentic. |
| **2. Provenance Disaggregation** | Viktor Gyökeres displayed in Arsenal squad with real-world bio. | Provenance cleanly split into 3 layers: Verified Real-World Bio (`1998-06-04`), Custom Datapack Affiliation (`Custom Pack - Arsenal FC`), and Engine Financial Estimates. Badges displayed in UI. |
| **3. Registration Terminology** | "Unavailable players" caused by birth-date bug conflating seniors & U21s. | Accurate 2024 Premier League (GB1) taxonomy implemented: **23 Senior Registered**, **26 Youth Exempt (U21)**, **0 Unregistered**, **0 Injured**, **0 Suspended**. |
| **4. Git Checkpoint Reconciliation** | Commit history and working tree status reconciled. | Current HEAD is `192195f` (parent `2d44c5b`, grandparent `789f3f7`). Working tree is 100% clean. Zero secrets or `.env` files tracked. |
| **5. Test Evidence & Reproducible Run** | 122 automated tests executed with exit code 0. | Core Engine: **89/89 passing** (exit code 0). Web Services: **33/33 passing** (exit code 0). Next.js production build: **100% successful**. |

---

## 1. Player Date-of-Birth Forensic Audit

### 1.1 Complete Database Inventory (5,067 Players)

A complete SQL audit was conducted across all records in `data/fbm_core.db` using `docs/audit_birthdates.py`.

```
================================================================================
PLAYER DATE-OF-BIRTH AUDIT SUMMARY (TOTAL PLAYERS: 5067)
================================================================================
Total player records in SQLite:        5067
1. Valid authentic DOBs:               5064  (99.94%)
2. Explicitly Unknown ('UNKNOWN'):        3  (0.06%)
3. Blank / Null / Empty DOB strings:      0  (0.00%)
4. Silent fallback ('2000-01-01'):        1  (0.02% - Nicolas Kühn, authentic)
5. Players with uncalculable ages:        0  (Engine uses deterministic ID fallback for UNKNOWN)
6. Duplicate source IDs:                  0  (0.00%)
================================================================================
```

### 1.2 Forensic Identification of the 3 Missing Records

The 3 records missing from the 5,064 authentic updates were traced directly to `data/raw/players.csv`. In the source Transfermarkt dataset, the `date_of_birth` column contained empty strings `""` for these exact 3 players:

| Player ID | Source ID | Name | Club | Nationality | Source DOB | DB Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `31599` | `31599` | **Norman Theuerkauf** | 1. FC Heidenheim 1846 (BL1) | Germany | `""` (Empty string) | `'UNKNOWN'` (`UNKNOWN_IN_SOURCE`) |
| `810826` | `810826` | **Luca Novodomsky** | 1. FSV Mainz 05 II | Germany | `""` (Empty string) | `'UNKNOWN'` (`UNKNOWN_IN_SOURCE`) |
| `849390` | `849390` | **Max Wendt** | SV Darmstadt 98 | Germany | `""` (Empty string) | `'UNKNOWN'` (`UNKNOWN_IN_SOURCE`) |

*(Verification script: [docs/fix_three_unverified_dob.py](file:///c:/Projects/FBM_GAME/docs/fix_three_unverified_dob.py))*

### 1.3 The Sole `2000-01-01` Player: Nicolas Kühn

Only a single player in the entire 5,067-player database has a birth date of `2000-01-01`:

- **Player:** Nicolas-Gerrit Kühn (Celtic FC / ex-Rapid Wien)
- **Database ID:** `336012`
- **Source Record:** `data/raw/players.csv` row `336012,nicolas-kuhn,Nicolas Kühn,...,2000-01-01 00:00:00,Germany,...`
- **Real-World Verification:** Born **January 1, 2000** in Wunstorf, Germany.
- **Audit Conclusion:** This is a **verified authentic real-world birth date**, not a synthetic fallback.

### 1.4 Elimination of Silent Fallbacks Across Engine & Pipeline

To permanently prevent silent fallback corruption:

1. **Database Schema & Records ([data/fbm_core.db](file:///c:/Projects/FBM_GAME/data/fbm_core.db)):**
   - The 3 players are stored with `birthDate = 'UNKNOWN'` and `provenanceJson = {"source": "transfermarkt-datasets", "license": "CC0 1.0", "dobStatus": "UNKNOWN_IN_SOURCE"}`.
2. **Valuation & Age Calculation Engine ([packages/engine/src/transfer/player-valuation.ts](file:///c:/Projects/FBM_GAME/packages/engine/src/transfer/player-valuation.ts#L138-L143)):**
   ```typescript
   export function calculatePlayerAge(player: Player, currentDate: Date): number {
     const rawBirthDate = (player as any).birthDate;
     if (rawBirthDate && rawBirthDate !== 'UNKNOWN') {
       const birthDate = new Date(rawBirthDate);
       if (!isNaN(birthDate.getTime())) {
         let age = currentDate.getFullYear() - birthDate.getFullYear();
         // accurate calendar day comparison...
         return Math.max(15, Math.min(45, age));
       }
     }
     // Explicit fallback: deterministic age between 18 and 35 based on player ID hash
     const hash = String(player.id).split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
     return 18 + (hash % 18);
   }
   ```
3. **Ingestion Pipeline ([apps/pipeline/normalizers/ingest_core.py](file:///c:/Projects/FBM_GAME/apps/pipeline/normalizers/ingest_core.py#L223-L233)):**
   - Replaced silent `datetime(2000, 1, 1)` fallback with explicit `birth_date = None` and stored `'UNKNOWN'` with `"dobStatus": "UNKNOWN_IN_SOURCE"`.

---

## 2. Player Provenance Disaggregation: Viktor Gyökeres

To ensure complete transparency regarding real-world data versus synthetic or community datapack data, player provenance is now disaggregated into three distinct tiers in the UI and backend DTOs.

```mermaid
flowchart TD
    subgraph RealWorldBio["Tier 1: Verified Real-World Bio"]
        B1["DOB: 1998-06-04 (Age 26)"]
        B2["Nationality: Sweden"]
        B3["Position: Centre-Forward"]
        B4["Transfermarkt Baseline (CC0 1.0)"]
    end

    subgraph DatapackAffiliation["Tier 2: Custom Datapack Affiliation"]
        A1["Club: Arsenal FC"]
        A2["Origin: data/sample_datapack.json"]
        A3["Pack Name: 'Custom Pack - Arsenal FC'"]
        A4["Injected during DB Seeding"]
    end

    subgraph EngineEstimates["Tier 3: Simulation Engine Estimates"]
        E1["1-100 Granular Attributes (Finishing 86, Pace 84)"]
        E2["Contract Expiry: 2025-06-30 (1-Yr Baseline Hash)"]
        E3["Valuation: €575k (Engine Baseline Formula)"]
        E4["Wage: €82,000 / week (Synthesized Wage Bracket)"]
    end

    RealWorldBio --> UI["Player Profile Modal (UI)"]
    DatapackAffiliation --> UI
    EngineEstimates --> UI
```

### 2.1 Backend DTO Provenance Schema

In [apps/web/src/server/services/squad.service.ts](file:///c:/Projects/FBM_GAME/apps/web/src/server/services/squad.service.ts#L465-L495):
```typescript
export interface PlayerProfileDto {
  // ...
  provenance: {
    bioStatus: 'VERIFIED_REAL_WORLD' | 'UNVERIFIED';
    affiliationProvenance: 'HISTORICAL_BASELINE' | 'CUSTOM_DATAPACK' | 'SIMULATION_TRANSFER';
    datapackName?: string;
    contractProvenance: 'SIMULATION_INITIALIZED' | 'SIMULATION_NEGOTIATED';
    attributesProvenance: 'SYNTHESIZED_RATING';
    marketValueProvenance: 'ENGINE_CALCULATED';
  };
}
```

### 2.2 UI Presentation

In [apps/web/src/components/squad/PlayerProfileModal.tsx](file:///c:/Projects/FBM_GAME/apps/web/src/components/squad/PlayerProfileModal.tsx#L79-L105):
- **Verified Bio Badge (Emerald):** Indicates verified real-world birth date (`1998-06-04`), age (26), and nationality.
- **Custom Pack Badge (Amber):** Explicitly states: `Custom Pack Affiliation (Custom Pack - Arsenal FC)`. This completely disabuses the user of any notion that Gyökeres was part of Arsenal's historical 2024 squad.
- **Engine Estimates Banner (Blue):** Informs the user that attributes, contract expiry, and market valuation are engine-calculated simulation parameters.

---

## 3. Squad Availability & Registration Quota Mechanics

### 3.1 2024 Premier League (GB1) Registration Rules

The original anomaly showing "24 Unavailable Players" with 0 injuries and 0 bans occurred because all 49 players had synthetic birth dates (`2000-01-01`), making every player 24 years old. Under Premier League rules:
1. Clubs can register up to **25 Senior Players** (> 21 years old on January 1 of the season).
2. Players aged **21 or under** are **exempt** and do not count toward the 25-man quota.

### 3.2 Exact Arsenal Squad Breakdown (49 Players)

With authentic birth dates restored:

| Category | Player Count | Regulatory Status | Eligibility |
| :--- | :--- | :--- | :--- |
| **Senior Registered Players** | **23** | Registered within GB1 25-man quota | **Eligible** |
| **Youth Players (U21 Exempt)** | **26** | Exempt from List A registration | **Eligible** |
| **Senior Unregistered Players** | **0** | Exceeding 25-man limit | Ineligible |
| **Injured Players** | **0** | Under medical treatment | Ineligible |
| **Suspended Players** | **0** | Serving match ban | Ineligible |
| **Total Available for Selection** | **49** | $23 + 26 = 49$ | **100% Eligible** |

### 3.3 UI Implementation & Visual Representation

- **Availability Card:** Displays:
  `23 Senior Reg • 26 Youth Exempt • 0 Unregistered • 0 Injured • 0 Ban`
- **Player Table Rows:** Each player row displays an explicit badge:
  - `Senior Reg` (Emerald badge) for senior registered squad members.
  - `U21 Exempt` (Cyan badge) for under-21 players exempt from registration.
  - `[Pack]` (Amber pill) for players originating from custom datapacks.

---

## 4. Git Checkpoint Reconciliation & Security Audit

### 4.1 Commit History

```
192195f (HEAD -> master) fix(integrity): complete Phase 5.3.1 integrity gate with DOB audit, provenance disaggregation, and registration counts
2d44c5b fix(data): Phase 5.3.1 player birth date ingestion fix, provenance taxonomy, match engine tactical sensitivity, and lineup validation
789f3f7 feat(phase-5.3): implement squad management, 1-100 player profiles, 2D tactical pitch, and lineup validation
a0d7c5e feat(web): complete Phase 5.1 & 5.2 manager identity, club selection, and main dashboard
```

- **Current HEAD:** `192195f`
- **Parent of HEAD:** `2d44c5b`
- **Grandparent:** `789f3f7`

### 4.2 Working Tree Status

```bash
$ git status
On branch master
nothing to commit, working tree clean
```

### 4.3 Security & Secret Audit

- `git status` and `git diff` confirm **zero secrets, API tokens, or `.env` credential files are tracked**.
- Only `.env.example` is committed to version control.
- All database operations connect strictly to local SQLite files (`data/fbm_core.db` and user saves).

---

## 5. Automated Test Evidence & Verification

All automated test suites were executed across the workspace. Every test passed with an exit code of `0`.

### 5.1 Test Execution Summary

| Test Suite | Command | Total Tests | Passed | Failed | Skipped | Duration |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Core Engine** | `pnpm --filter @fbm/engine test` | **89** | **89** | 0 | 0 | 19.8s |
| **Web Backend & Services** | `pnpm --filter @fbm/web test` | **33** | **33** | 0 | 0 | 20.5s |
| **Production Build** | `pnpm --filter @fbm/web build` | **All Routes** | **Compiled** | 0 | 0 | 11.2s |
| **Total Test Coverage** | — | **122** | **122** | **0** | **0** | **100% Passing** |

### 5.2 Detailed Web Test Breakdown (33 TAP Tests)

The 33 TAP tests reported by `node:test` comprise 30 operational subtests and 3 top-level suite runners:

1. **`career-backend.test.ts` (10 subtests + 1 suite = 11 TAP records):**
   - Club listing with filters & pagination
   - Detailed club and squad retrieval
   - Non-existent club ID error handling
   - Manager profile input validation
   - Atomic career initialization & human control persistence
   - Career save reload and human control verification
   - Career save isolation (no cross-save overwrites)
   - Real dashboard data integrity (zero mock records)
   - Calendar advance day (1 day exact progression)
   - Concurrency protection: serialized mutex prevents race conditions

2. **`smoke.test.ts` (1 standalone test = 1 TAP record):**
   - `@fbm/db` and `@fbm/engine` package import and smoke verification

3. **`squad-tactics.test.ts` (16 subtests + 1 suite = 17 TAP records):**
   - `SquadService.getSquadOverview` with accurate counts and condition
   - `SquadService.getPlayerProfile` with granular 1-100 attributes and contract
   - Error handling for invalid saves and players
   - `TacticsService.getTactics` default lineup and formation
   - Formation switching to 4-2-3-1 and mentality updates
   - Lineup update with starting XI validation
   - Lineup validation: duplicate starters rejection
   - Lineup validation: starter/sub overlap rejection
   - Lineup validation: missing Goalkeeper rejection
   - Lineup validation: injured player rejection
   - Lineup validation: suspended player rejection
   - Lineup validation: unauthorized club player rejection
   - Concurrency protection: optimistic version mismatch rejection
   - Persistence of custom lineup, formation, and captain across save reloads
   - AI manager protection: AI never overwrites human lineup on advanceDay
   - Lineup validation: unregistered player outside 25-man quota rejection

4. **`tactics-match-simulation.test.ts` (3 subtests + 1 suite = 4 TAP records):**
   - Human custom lineup wired into `MatchSimulator`
   - Condition decay: high-pressing expends 68% more condition than low-block
   - Daily recovery: fatigued players regain condition via `RecoveryEngine`

---

## 6. Verification Screenshots

The application was verified live on Next.js 14 production mode (`http://localhost:3000`):

### 6.1 Squad Overview (`9_squad_overview.png`)
![Squad Overview](file:///C:/Users/kohli/.gemini/antigravity/brain/8f83c928-e833-49d2-9230-d17a263a3cf5/9_squad_overview.png)
- **Registration Summary:** Displays `23 Senior Reg • 26 Youth Exempt • 0 Unregistered • 0 Injured • 0 Ban`.
- **Badges:** Shows `Senior Reg` and `U21 Exempt` status for each player.
- **Datapack Indicator:** Shows `[Pack]` pill for custom datapack players.

### 6.2 Player Profile Modal (`10_player_profile_modal.png`)
![Player Profile Modal](file:///C:/Users/kohli/.gemini/antigravity/brain/8f83c928-e833-49d2-9230-d17a263a3cf5/10_player_profile_modal.png)
- **Disaggregated Provenance:**
  - Emerald badge: `Verified Real-World Bio` (`1998-06-04`, Age 26, Sweden).
  - Amber badge: `Custom Pack Affiliation (Custom Pack - Arsenal FC)`.
  - Blue tags: Valuation `€575k (Engine Est.)` and Wage `€82k/wk (Engine Est.)`.

### 6.3 2D Tactics Pitch (`11_tactics_pitch.png`)
![Tactics Pitch](file:///C:/Users/kohli/.gemini/antigravity/brain/8f83c928-e833-49d2-9230-d17a263a3cf5/11_tactics_pitch.png)

### 6.4 Tactical Instructions Panel (`12_tactics_instructions.png`)
![Tactics Instructions](file:///C:/Users/kohli/.gemini/antigravity/brain/8f83c928-e833-49d2-9230-d17a263a3cf5/12_tactics_instructions.png)

### 6.5 Mobile Responsive Pitch (`13_mobile_tactics.png`)
![Mobile Pitch](file:///C:/Users/kohli/.gemini/antigravity/brain/8f83c928-e833-49d2-9230-d17a263a3cf5/13_mobile_tactics.png)

---

## 7. Readiness Certification for Phase 5.4

With all pre-implementation gate criteria satisfied, the codebase is certified ready for:

**Phase 5.4: Scouting Network, Shortlists & Transfer Negotiations**
1. **Scouting Backend:** `Scout`, `ScoutingAssignment`, and `ScoutingKnowledge` entities progressing over calendar days.
2. **Server-Side Fog of War:** DTO masking ensuring raw 1-100 attributes of unscouted players are never transmitted to the client.
3. **Player Search & Shortlists:** Search filtering across 5,067 players with career-isolated shortlists.
4. **Transfer Negotiation Centre:** Multi-round negotiations (bids, counter-offers, wage packages) with atomic financial execution and calendar-day pacing.
