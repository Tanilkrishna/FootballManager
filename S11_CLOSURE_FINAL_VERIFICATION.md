# Stage 11 — Closure Final Verification Report

- **Branch**: `stage-11`
- **Frozen Production Candidate Commit**: `111742dc07a1f798f447abbf05f584ae913a63fb` (`111742d`)
- **Tag Status**: `s11-final-closure-stable` **NOT CREATED** (two Season 30 targets remain unmet; see below)
- **Protected Core DB (`data/fbm_core.db`)**:
  - SHA-256: `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` (unchanged)
  - `save_games`: `219`
  - `PRAGMA integrity_check`: `ok`
  - `PRAGMA foreign_key_check`: `0` violations

## 1. Full Verification Suites on `111742d`

| Check / Suite | Diagnostic Run | Result | Duration | Notes |
|---|---|---|---|---|
| `pnpm diagnose:quick` | `diag-2026-12-10T06-03-31-670Z` | **PASS** | `121.40 s` | `environment` (`476 ms`), `build` (`73.59 s`), `typecheck` (`17.06 s`), `lint` (`10.40 s`) |
| `engine-tests` | `diag-2026-12-10T06-05-33-969Z` | **PASS** (`234/234`) | `25.50 s` | 14 supplemental files executed in `engine-supplemental-tests` |
| `engine-supplemental-tests` | `diag-2026-12-10T06-05-33-969Z` | **PASS** (`49/49`) | `233.27 s` | All 14 files passed, 0 timeouts |
| `python-tests` | `diag-2026-12-10T06-05-33-969Z` | **PASS** (`5/5`) | `4.75 s` | Isolated temp DB, 0 deselected |
| `web-tests` | `diag-2026-12-10T06-05-33-969Z` | **PASS** (`318/318`) | `1,496.53 s` | All 49 web test files passed |
| `s11-c1-perf-and-indexes.test.ts` + `s11-5-6-sustainability-economy.test.ts` | Direct AC-power run | **PASS** (`4/4`) | `28.08 s` | `daily30MedianMs: 495.86`, `rolloverMedianMs: 3146.49`, `serializeMedianMs: 65.52`, `loadMedianMs: 102.40` |

## 2. Full-World 119-Club Endurance (`50/50` Seasons on `111742d`)

All three seeds completed sequentially on AC power (`BatteryStatus: 2`) with `--verify-persistence`:

| Seed | Target Seasons | Completed | Final Report | Archived Fixtures | Blocked / Postponed / Fallback | Hard Violations | `saveMs` | `loadMs` | Active Snapshot | Encoded Archive |
|---|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|
| `4242` | 10 | **10/10** (4 legs) | `diag-2026-12-10T08-00-34-688Z` | `27,320` | `0 / 0 / 0` | `0` | `716 ms` | `4,687 ms` | `6.11 MiB` | `104.07 MiB` |
| `1337` | 10 | **10/10** (3 legs) | `diag-2026-12-10T08-42-15-766Z` | `27,320` | `0 / 0 / 0` | `0` | `412 ms` | `2,696 ms` | `5.96 MiB` | `104.44 MiB` |
| `7777` | 30 | **30/30** (10 legs) | `diag-2026-12-11T05-50-30-144Z` | `81,960` | `0 / 0 / 0` | `0` | `540 ms` | `15,072 ms` | `5.25 MiB` | `305.51 MiB` |

- Note on `Seed 4242`: Before the `111742d` S11.C4 emergency squad-shortage recovery fix (loan recall, emergency academy promotion, and lowered free-agent threshold), Club `23826` dropped to 10/11 eligible players in Season 4 (`2027-08-21`), causing 5 blocked fixtures. On `111742d`, Seed `4242` completed all 10 seasons with **0** blocked, **0** postponed, and **0** fallback matches.
- Note on `Seed 7777` Season 30 Economy (`2054/2055`): `119` clubs, `0` insolvent clubs, `0` ledger integrity errors, median transfer fee `326,250 EUR`, median player weekly wage `1,742 EUR`, club cash median `787,360,722 EUR` (top-10 share `11.6%`), `4,398` free agents, `2,929` active contracts.

## 3. Stage 11 Target Reconciliation & Unmet Criteria

| Target | Required | Measured (`111742d`) | Verdict |
|---|---:|---:|---|
| Small-world `daily30MedianMs` | `<= 1,626.20 ms` | `495.86 ms` | **PASS** |
| Small-world `seasonRolloverMs` | `<= 6,500 ms` | `3,146.49 ms` | **PASS** |
| Small-world `serializeMs` | `<= 150 ms` | `65.52 ms` | **PASS** |
| Small-world `loadMs` | `<= 200 ms` | `102.40 ms` | **PASS** |
| Season 30 end-to-end save | `<= 5,000 ms` | `540 ms` (`ordinarySaveMs: 563 ms`) | **PASS** |
| Season 30 active snapshot | `<= 25 MiB` | `5.25 MiB` (`5,501,812 B`) | **PASS** |
| Archive transaction timeout | `<= 30 s` | `30 s` configured, `0` timeouts | **PASS** |
| Season 30 end-to-end load | `<= 8,000 ms` | `15,072 ms` | **UNMET** |
| Season 30 encoded archive | `<= 250 MiB` | `305.51 MiB` (`320,348,198 B`) | **UNMET** |

### Root-Cause Bottlenecks for Unmet Season 30 Targets
1. **`loadMs` (`15,072 ms`)**: `loadWorld()` eagerly loads `766,686` `career_financial_idempotency` rows at Season 30 alongside `save_world_chunks` decompression.
2. **`totalEncodedArchiveBytes` (`305.51 MiB`)**: `602,618` `career_transaction_archives` rows each store a base64-encoded `gz:` `payload_json` (`191.77 MB` total) and `81,960` `career_fixture_archives` rows store `gz:` `match_events_json` (`128.58 MB` total). While `-73.7%` smaller than Stage 10 (`1.14 GiB`), per-row `gz:` + base64 encoding still exceeds `250 MiB` at 30 seasons.

## 4. Artifact Cleanup

- `node tools/diagnose/cli.mjs cleanup --execute` (`diag-2026-12-11T05-58-47-597Z`): deleted `121/121` test DB artifacts (`10,226.18 MiB` = `9.99 GiB` freed); protected DBs (`data/fbm_core.db`, demo, enriched) untouched.
