# FBM_GAME Version 1.0 — Data Provenance & Licensing

**Assessment Status:** **DATA PROVENANCE REVIEW COMPLETE — DECLARED OPEN LICENSES VERIFIED — THIRD-PARTY RIGHTS QUALIFICATIONS DOCUMENTED.**  
**Release Scope:** Local single-player personal gameplay (`127.0.0.1`). Public or commercial distribution is **not** authorized without independent legal and rights clearance.

---

## 1. Unofficial Game Disclaimer & Third-Party Rights Qualification

- **Unofficial Project:** `FBM_GAME` is an independent, unofficial football management simulation. It is **not** affiliated with, endorsed by, sponsored by, or associated with any football club, league, governing body (including FIFA, UEFA, or domestic football associations), Transfermarkt, or any commercial football management game publisher.
- **No Absolute Rights Guarantee:** Although the upstream datasets below declare CC0 1.0 Public Domain dedications, `FBM_GAME` does **not** claim or guarantee that the project is free from all copyright, trademark, database-rights, or personality-rights concerns—especially for any public or commercial redistribution.
- **Transfermarkt Upstream Qualification:** `dcaribou/transfermarkt-datasets` declares **CC0 1.0 Universal**, but explicitly obtains its underlying factual football data from **Transfermarkt** (an upstream third-party source). As Creative Commons notes, a CC0 dedication does not independently guarantee that the dedicating party holds or clears every underlying third-party right. Retaining the dataset for local single-player gameplay with documented provenance is reasonable; public or commercial redistribution requires independent legal review.

---

## 2. Verified Upstream Data Sources

| Data Source | Repository / URL | Declared License | Dataset Version / Snapshot | Observation Date | Usage & Qualification |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`dcaribou/transfermarkt-datasets`** | `https://github.com/dcaribou/transfermarkt-datasets` | CC0 1.0 Universal (`https://creativecommons.org/publicdomain/zero/1.0/`) | Snapshot cutoff `2026-07-06` (`competitions.csv`, `clubs.csv`, `players.csv`, `appearances.csv`, `player_valuations.csv`) | `2026-07-06` (manifest `2026-11-13`, valuation check `2026-11-30`) | Competitions, clubs, player identities, appearances. Derived from upstream Transfermarkt; CC0 does not guarantee third-party rights clearance. |
| **`openfootball/football.json`** | `https://github.com/openfootball/football.json` | CC0 1.0 Universal (`https://creativecommons.org/publicdomain/zero/1.0/`) | `2024/2025` season (`ES1`, `FR1`, `GB1`, `IT1`, `L1` fixtures) | `2026-11-13` | Historical match fixtures and results (`1,354` source fixtures). |
| **`Wikidata`** | `https://www.wikidata.org` (`https://www.wikidata.org/wiki/Wikidata:Licensing`) | CC0 1.0 Universal (Structured Data) | SPARQL snapshot cached in `data/raw/wikidata_stadiums_cache.json` (`3,224` rows) | `2026-11-30` | Enriched `110` stadium cities, `113` stadium coordinates, and `2` player DOBs (`31599`, `810826`) in candidate `data/fbm_enriched_v1.db`. |

---

## 3. Data Provenance Categories

`FBM_GAME` explicitly distinguishes five categories of data across `data/fbm_core.db`, `data/fbm_enriched_v1.db`, and runtime career snapshots:

1. **Source-Verified Factual Records:** Player names, nationalities, verified birth dates, heights (when present in source), preferred foot, club names, competition memberships, stadium names/capacities, Wikidata-verified stadium cities/coordinates, and historical `openfootball` fixtures (`isVerified: true`).
2. **Independently Calculated Player Attributes & Valuations:**
   - `Player.overallRating`, `Player.potentialRating`, and all `PlayerAttributes` (`RatingSynthesizer`, `apps/pipeline/synthesizers/rating_engine.py`).
   - `Player.wageWeeklyEur` formulaic baseline.
   - `849` estimated market values in `data/fbm_enriched_v1.db` computed by `PlayerValuationEngine` (`SIMULATION_ESTIMATE_PLAYER_VALUATION_ENGINE` / `MISSING_IN_SOURCE_ESTIMATED`), never labeled as verified real-world values.
3. **Simulation-Initialized Financial & Facility Values (`SIMULATION_INITIALIZED`):** Club cash balances, transfer budgets, weekly wage budgets, training/youth facility ratings, reputation, sponsorship, and ticket price baselines derived during ingestion or career initialization (not audited club financial statements).
4. **Simulation-Generated Players, Staff, Schedules & Events:**
   - `PROCEDURALLY_GENERATED_SCHEDULE`: Clean `2024/2025` and `2025/2026` round-robin schedules (`isVerified: false`, `isHistorical: false`).
   - `SIMULATION_GENERATED_STAFF`: Backroom coaches, physios, analysts, and scouts.
   - `SIMULATION_GENERATED_YOUTH`: Annual youth academy intakes (`isSynthetic: true`).
   - `SIMULATED_TRANSACTION` & `SIMULATED_ADMINISTRATIVE_POLICY`: Matchday receipts, wages, transfers, maintenance ledger entries, and abandoned knockout resolutions.
5. **Unknown or Unavailable Information:** Explicitly preserved rather than fabricated—including `849390` Max Wendt (`birthDate = "UNKNOWN"`, `dobStatus: "UNKNOWN_IN_SOURCE"`), `6` unresolved stadium coordinates (`NULL`), and uniform `75` kg default `weightKg` where source weight is absent.

---

## 4. Media, Assets & Community Data Packs Policy

- **No Bundled Restricted Media:** `FBM_GAME` does **not** bundle official club crests, official competition logos, player photographs, proprietary Football Manager assets, or other restricted third-party media.
- **Original UI & Branding:** Original `FBM_GAME` interface code, SVG/ICO app icon, and local verification screenshots are retained for local Version 1.0 use (subject to standard name/trademark clearance if any commercial release were ever pursued).
- **Community Data Packs (`apps/pipeline/normalizers/mod_manager.py`):** Any community-created data pack must preserve original source provenance and licensing qualifications (`provenanceJson`), and optional community packs (including any third-party graphics or rosters) remain solely subject to applicable third-party copyright, trademark, and personality rights.

---

## 5. Open-Data & Software Attribution

- Built with TypeScript, Node.js, Next.js, React, Tailwind CSS, Prisma, and SQLite.
- Upstream dataset attribution and license manifests are maintained in [LICENSE_PROVENANCE.json](file:///c:/Projects/FBM_GAME/data/LICENSE_PROVENANCE.json) and [registry.py](file:///c:/Projects/FBM_GAME/apps/pipeline/registry.py).
