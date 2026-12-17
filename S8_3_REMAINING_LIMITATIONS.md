# S8.3 Remaining Limitations — FBM_GAME

**Stage:** S8.3 — Persistence Scalability, Historical Integrity & Final Closure  
**Date:** 2026-12-06

---

## 1. Pre-S8.3 Checkpoint Retired Player History
- Checkpoints created prior to S8.3 (such as Season 26 `fbm_test_diag_sim_1796450468792.db` resumed for Seasons 27–30) had already cleared `attributes` and `provenanceJson` on players who retired during Seasons 1–26. Those pre-S8.3 retired records cannot be retroactively recovered without replaying from Day 1, though all post-S8.3 retirements and academy promotions preserve full historical payloads in `career_player_archives`.

## 2. Residual Multi-Decade Cash Accumulation
- While 10-season aggregate cash was reduced by ~38–41% (`€35.93B` -> `€21.21B–€22.12B`), net aggregate cash still grows at ~€1.9B–€3.0B/year over multi-decade careers (`€91.12B` at Season 30 on Seed `7777`). A full itemised external-vs-internal ledger reconciliation table per season was not added to `world-runner.mjs` (only opening/closing balance and market totals are emitted).

## 3. Preseason `CLUB_SQUAD_SHORTAGE` Observations
- Intermittent `CLUB_SQUAD_SHORTAGE` (`GKs=0`) `GAME_BALANCE_OBSERVATION` entries still occur on `07-01` immediately after June 30 contract expiries, before summer transfer window recruitment resolves them. Zero competitive fixtures were postponed or blocked across all S8.3 runs.

## 4. Test Database Disk Usage (`32.17 GB`)
- `pnpm diagnose:db` reports `713` `data/fbm_test*.db` files totaling `32.17 GB`. A dry-run inventory classifying retained S8.3 checkpoints vs disposable test DBs has been generated in [S8_3_CHECKPOINT_MANIFEST.json](file:///c:/Projects/FBM_GAME/S8_3_CHECKPOINT_MANIFEST.json); destructive cleanup was intentionally deferred until review sign-off.
