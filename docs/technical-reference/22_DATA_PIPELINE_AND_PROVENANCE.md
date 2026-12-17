# 22. Data Pipeline & Provenance (`apps/pipeline/` & `data/`)

## 1. ETL Pipeline Architecture (`apps/pipeline/main.py`)

```mermaid
flowchart LR
    TM["Transfermarkt Datasets (CC0 1.0)"] --> DL1["TransfermarktDownloader"]
    OF["OpenFootball football.json (CC0 1.0)"] --> DL2["OpenFootballDownloader"]
    WD["Wikidata Cache (CC0 1.0)"] --> ENR["enrich_candidate_v1.mjs"]
    DL1 --> NORM["NormalizationEngine"]
    NORM --> SYN["RatingSynthesizer (1-100)"]
    DL2 --> FNORM["FixtureNormalizer"]
    SYN & FNORM --> EXP["SQLiteExporter"]
    EXP --> DB[("data/fbm_core.db")]
    DB --> VAL["DataQualityValidator"]
    DB --> ENR --> EDB[("data/fbm_enriched_v1.db")]
```

## 2. Pipeline Modules (`apps/pipeline/`)
- **`config.py`:** Defines `ACTIVE_COMPETITIONS` (`GB1`, `ES1`, `IT1`, `L1`, `FR1`, `CL`, `EL`), `DB_TIERS` (`small`, `medium`, `large`), `TM_BASE_URL`, and `SQLITE_DB_PATH` (`data/fbm_core.db`).
- **`registry.py` (`ProvenanceRegistry`):** Computes SHA-256 hashes and exports `data/LICENSE_PROVENANCE.json` for `transfermarkt-datasets`, `openfootball`, and `wikidata`.
- **`downloaders/transfermarkt.py` (`TransfermarktDownloader`):** Downloads and decompresses `.csv.gz` tables (`competitions`, `clubs`, `players`, `appearances`, `transfers`, `player_valuations`).
- **`downloaders/openfootball.py` (`OpenFootballDownloader`):** Downloads `2024-25/*.1.json` fixtures for `GB1`, `ES1`, `L1`, `IT1`, `FR1`.
- **`normalizers/ingest_core.py` (`NormalizationEngine`):** Maps 13 Transfermarkt positions (`POSITION_MAP`), filters `last_season >= 2023`, derives club budgets (`balance = 15%`, `transferBudget = 8%`, `weeklyWageBudget = 0.35%`), and computes `wageWeeklyEur = max(500, int(base_ovr**2.7 * 0.45 + market_val * 0.00006))`.
- **`normalizers/fixture_normalizer.py` (`FixtureNormalizer`):** Maps OpenFootball club names via `NAME_ALIASES` into `fix_{comp}_{round}_{idx}` (`2024/2025`, `isVerified = True`).
- **`synthesizers/rating_engine.py` (`RatingSynthesizer`):** Synthesizes `overallRating` (`[40, 100]`), `potentialRating` (`[base_ovr, 100]`), and all 50 `PlayerAttributes` (`[1, 100]`).
- **`exporters/sqlite_exporter.py` (`SQLiteExporter`):** Creates the 7 static tables + 7 indexes and bulk-inserts normalized DataFrames.
- **`validators/data_validator.py` (`DataQualityValidator`):** Verifies `PRAGMA foreign_key_check`, `[1, 100]` attribute/OVR/POT bounds, `POT >= OVR`, squad sizes (`15–45`), top-10 club avg OVR (`>= 82`), and fixture count (`>= 1000`).
- **`normalizers/mod_manager.py` (`DataPackManager`):** Imports/exports community roster JSON packs (`data/sample_datapack.json`) tagged `community_datapack`.
- **`enrich_candidate_v1.mjs`:** Non-destructively copies `data/fbm_core.db` → `data/fbm_enriched_v1.db` (SHA-256 `DE99FEC772C0B0E4C8670E84EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73E`), filling `849` zero-value players via `PlayerValuationEngine` (100% coverage), `2` Wikidata DOBs (99.98%, preserving `849390` Max Wendt as `UNKNOWN`), `110/119` stadium cities (92.44%), and `113/119` stadium coordinates (94.96%).

## 3. Data Completeness Baseline (`data/fbm_core.db`)
- **Counts:** `7` competitions, `119` clubs, `119` stadiums, `5,067` players, `5,067` position records, `5,067` attribute records, `1,354` source fixtures, `219` `save_games`.
- **Known Baseline Gaps:** `119` stadiums have `NULL` `latitude`/`longitude`; `3` players have `birthDate = "UNKNOWN"`; `849` players have `marketValueEur = 0`; `weightKg` defaults to `75`.
