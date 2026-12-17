# FBM_GAME Version 1.0 — Data Quality & Enrichment Report

**Project:** `C:\Projects\FBM_GAME`  
**Date:** 2026-11-30  
**Verdict:** **CANDIDATE ENRICHED DATABASE GENERATED & VALIDATED — READY FOR USER ADOPTION REVIEW**  
*(Protected `data/fbm_core.db` and active `data/fbm_demo.db` were NOT modified or overwritten. Version 1.0 remains unfrozen pending explicit user approval.)*

---

## 1. Executive Verdict

A targeted, reproducible data-quality audit and enrichment was completed against `data/fbm_core.db` (`5,067` players, `119` clubs, `119` stadiums, `7` competitions, `1,354` source fixtures, `219` existing saves). A candidate enriched database was generated at **`data/fbm_enriched_v1.db`** via `apps/pipeline/enrich_candidate_v1.mjs` using CC0 1.0 public sources (`transfermarkt-datasets`, `openfootball/football.json`, `Wikidata`) and the deterministic `PlayerValuationEngine`.

---

## 2. Original Database Inventory (`data/fbm_core.db`)

- **Competitions:** `7` (`GB1`, `ES1`, `IT1`, `L1`, `FR1`, `CL`, `EL`)
- **Clubs:** `119` (`0` club-to-competition country mismatches; `0` duplicate IDs)
- **Stadiums:** `119` (`119/119` had `city = stadium_name`; `119/119` had `latitude = NULL, longitude = NULL`)
- **Players:** `5,067` (`5,067` `PlayerPosition` rows, `5,067` `PlayerAttributes` rows, `0` synthetic players, `0` OVR/POT bound violations, `0` `POT < OVR`, `0` misclassified GK/outfield attributes)
- **Fixtures:** `1,354` (`1,339` `COMPLETED`, `15` `SCHEDULED`, all `isVerified = 1`)
- **Saved Careers (`save_games`):** `219`

---

## 3. Verified Data Sources & Licensing

Per `data/LICENSE_PROVENANCE.json` and `apps/pipeline/registry.py`:
- **`dcaribou/transfermarkt-datasets`** (`CC0 1.0 Universal`, snapshot cutoff `2026-07-06`): `competitions.csv`, `clubs.csv`, `players.csv`, `appearances.csv`, and newly fetched `player_valuations.csv`.
- **`openfootball/football.json`** (`CC0 1.0 Universal`): `ES1_fixtures.json`, `FR1_fixtures.json`, `GB1_fixtures.json`, `IT1_fixtures.json`, `L1_fixtures.json`.
- **`Wikidata`** (`CC0 1.0 Universal`): SPARQL queries cached locally in `data/raw/wikidata_stadiums_cache.json` (`3,224` rows) and player birth-date lookup.
- **Trademark Segregation:** No copyrighted club crests, official logos, or player photos exist in the repository.

---

## 4. Before-and-After Completeness Metrics

| Metric | `fbm_core.db` (Before) | `fbm_enriched_v1.db` (After) | Method / Provenance |
| :--- | :---: | :---: | :--- |
| **Non-zero `Player.marketValueEur`** | `4,218 / 5,067` (`83.24%`) | **`5,067 / 5,067` (`100%`)** | `0` recovered from `player_valuations.csv`; `849` derived via `PlayerValuationEngine` & tagged `SIMULATION_ESTIMATE_PLAYER_VALUATION_ENGINE` |
| **Verified `Player.birthDate`** | `5,064 / 5,067` (`99.94%`) | **`5,066 / 5,067` (`99.98%`)** | `2` verified via CC0 Wikidata (`31599` Norman Theuerkauf `1987-01-24`, `810826` Luca Novodomsky `2005-04-26`); `1` (`849390` Max Wendt) preserved as `UNKNOWN` |
| **Corrected `Stadium.city`** | `0 / 119` (`0%` non-stadium-name) | **`110 / 119` (`92.44%`)** | Country-verified Wikidata municipality labels |
| **Populated `Stadium.latitude`/`longitude`** | `0 / 119` (`0%`) | **`113 / 119` (`94.96%`)** | Country-verified Wikidata `P625` coordinates (`6` unresolved left `NULL`) |

---

## 5. Field-Level Provenance Audit

### Player Fields (`apps/pipeline/normalizers/ingest_core.py`, `synthesizers/rating_engine.py`)
- **Directly Sourced (`transfermarkt-datasets`):** `id`, `firstName`, `lastName`, `commonName`, `birthDate` (`5,064`), `nationality`, `clubId`, `marketValueEur` (`4,218`), `heightCm` (`4,433` non-`182` or sourced; `634` have `182` including fallback), `preferredFoot` (`foot` or `"RIGHT"` fallback).
- **Wikidata-Enriched (`CC0 1.0`):** `birthDate` for `31599` (`Q1779180`) and `810826` (`Q131320918`).
- **Simulation-Derived / Estimated:** `overallRating`, `potentialRating`, all `PlayerAttributes` (`RatingSynthesizer` deterministic formulas from source stats/tier), `wageWeeklyEur` (`max(500, int((base_ovr**2.7)*0.45 + market_val*0.00006))`), and `849` `marketValueEur` estimates (`PlayerValuationEngine`, tagged `MISSING_IN_SOURCE_ESTIMATED`).
- **Simulation Defaults / Unknown:** `weightKg = 75` (`5,067 / 5,067` default because `players.csv` lacks weight), `squadNumber = NULL`, `birthDate = "UNKNOWN"` (`849390` Max Wendt — safely yields `null` age and denies U21 exemption).

### Club, Stadium & Fixture Fields
- **Club Finances & Facilities (`ingest_core.py`):** `reputation`, `balanceEur` (`15%` of club market value), `transferBudgetEur` (`8%`), `weeklyWageBudgetEur` (`0.35%`), `trainingFacilities`, and `youthFacilities` are **simulation-derived** from `clubs.csv` `total_market_value` (not audited club financial statements).
- **Fixtures (`1,354` rows):** Historical `openfootball` `2024/2025` results (`1,339` `COMPLETED`, `15` `SCHEDULED`). For new careers, `WorldDataLoader.createFreshWorld()` isolates historical completed results and generates clean `2024/2025` simulated schedules (`isVerified: false`, `isHistorical: false`, `scheduleProvenance: 'PROCEDURALLY_GENERATED_SCHEDULE'`) across all 5 domestic leagues (`GB1`, `ES1`, `IT1`, `L1`, `FR1`).

---

## 6. Unresolved Data Gaps (Not Fabricated)
- **`1` Player Birth Date (`849390` Max Wendt):** Preserved as `UNKNOWN` (`dobStatus: "UNKNOWN_IN_SOURCE"`).
- **`6` Stadium Coordinates (`9` city names still equal stadium name or alternate label):** `std_1003` (King Power Stadium), `std_1041` (Groupama Stadium), `std_1237` (AMEX Stadium), `std_4172` (Cetilar® Arena), `std_506` (Allianz Stadium), `std_607` (Pier Luigi Penzo) remain `latitude = NULL, longitude = NULL` rather than fabricated.
- **`Player.weightKg`:** Uniform `75` kg simulation default across `5,067` players (no weight column in `transfermarkt-datasets`).

---

## 7. Candidate Database Validation & Career Compatibility
- **Output Path:** `data/fbm_enriched_v1.db` (SHA-256: `DE99FEC772C0B0E4C8670E84EC6225417355D31BEF0B10CF053F03059BC80E2E`)
- **Reproducible Script & Manifest:** `apps/pipeline/enrich_candidate_v1.mjs` -> `data/processed/enrichment_v1_manifest.json`
- **SQLite Validation (`task-1284`, `task-1290`):** `PRAGMA integrity_check = ok`, `PRAGMA foreign_key_check = 0`, identical row counts across all 8 tables (`7` competitions, `119` clubs, `119` stadiums, `5,067` players/positions/attributes, `1,354` fixtures, `219` saves).
- **Career Compatibility (`task-1317`, exitCode `0`):** Verified on an isolated temporary copy of `data/fbm_enriched_v1.db`: new career creation (`5,067` players all `> €0` market value, `849390` unknown DOB preserved, stadium info, scouting, playable fixture) and existing legacy save loading both passed.

---

## 8. Protected Database, Git Safeguards & Adoption Procedure
- **`data/fbm_core.db`:** **UNTOUCHED** — SHA-256 `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`, size `1,349,169,152` bytes, `219` saves, `integrity: ok`, `0` FK violations.
- **`data/fbm_demo.db`:** **UNTOUCHED** — primary demo career `career_1795941793942_v54hn6` remains active.
- **Git HEAD:** `c19e382af19dce297f87c606ecf506a5c9a7667e` (nothing staged or committed).
- **Recommended Adoption Procedure:** New careers created against `data/fbm_enriched_v1.db` inherit all enriched valuations, DOBs, and stadium metadata immediately, while the 219 existing saves remain authoritative snapshots. When ready to adopt, point `DATABASE_URL` to a writable copy of `data/fbm_enriched_v1.db` (e.g. `data/fbm_demo_enriched.db`) for new-career testing without replacing `data/fbm_core.db`.
