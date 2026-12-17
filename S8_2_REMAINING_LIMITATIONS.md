# S8.2 Remaining Limitations — FBM_GAME

**Stage:** S8.2 — Ecosystem Reliability, Economic Equilibrium & Endurance Closure  
**Date:** 2026-12-05

---

## 1. Season 27 Prisma Transaction Timeout (30-Season Endurance)
- Seed `7777` completed **26 consecutive full seasons** (`71,032` matches, `0` postponed/blocked), passing the 20-season endurance milestone.
- On `2050-07-01` (Season 27 Day 1), `SqliteWorldRepository.saveWorldSnapshotInTx` threw `PrismaClientKnownRequestError: Transaction not found` as the active snapshot reached `83.55 MiB` (`126.66 MB` serialized payload) and the physical DB reached `~2.1 GB` on an 8 GB RAM host.
- **Recommended Follow-up:** Increase Prisma interactive transaction `timeout`/`maxWait` in `SqliteWorldRepository` and/or archive retired player identities out of the active world snapshot after N seasons.

## 2. Residual Multi-Decade Cash Growth & Pre-Season GK Observations
- Aggregate cash at Season 10 was reduced by ~39% (`€35.93B` -> `€21.96B` on Seed `4242`), but net aggregate cash still grows (~€2.2B/year over 10 seasons, reaching `€66.07B` at Season 22 on Seed `7777`).
- Pre-season `CLUB_SQUAD_SHORTAGE` balance observations (primarily `GKs=0` on `07-01` / `07-xx` during summer rollover) still appear sporadically before AI recruitment fills them (`0` postponed/blocked fixtures resulted across all 26 seasons).

## 3. Engine Test `Phase 4.1 Audit 5` Threshold Mismatch
- `packages/engine/test/transfer-validation.test.ts:786` (`Phase 4.1 Audit 5`) failed with `Expected 25+ completed transfers across the full year, got 22` (`198/199` configured engine tests passed).
- **Cause:** S8.2's tighter Season 1 revenue/maintenance calibration reduced early-season transfer liquidity slightly below the legacy S4 threshold of `25`. The test assertion was intentionally not weakened.

## 4. Seed `1337` Not Re-Executed Under S8.2
- Seed `1337` passed 10/10 seasons in S8.1 (`27,320` matches, `0` postponed/blocked), and S8.2 focused multi-seed verification on Seed `4242` (10 seasons, eliminating the S8.1 Season 6 Club `366` failure) and Seed `7777` (26 seasons). Re-running Seed `1337` 10 seasons under S8.2 remains optional verification.

## 5. Test Database Disk Usage
- `pnpm diagnose:db` reports `688` existing `data/fbm_test*.db` files totaling `23.16 GB` from accumulated diagnostic and test runs. These can be pruned safely outside `data/fbm_core.db` when reclaiming disk space.
