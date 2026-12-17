# S8 Final Known Limitations (Non-Blocking) — FBM_GAME

**Gate:** `S8.3-FINAL`  
**Date:** 2026-12-06

---

1. **Long-Term Economic Balance:** Aggregate 10-season club cash is controlled (`€21.21B–€22.12B`), and all transactions reconcile to the exact Euro (`€1,346,014,284` opening cash, `€0` internal transfer sum), but multi-decade net cash still grows (`€94.91B` at Season 30 on Seed `7777`). Further economic tuning belongs to S9+ gameplay balance rather than core engine stabilization.
2. **Preseason Squad Shortage Observations:** Intermittent `CLUB_SQUAD_SHORTAGE` (`GKs=0`) balance observations occur immediately after June 30 contract expiries before summer window recruitment resolves them (`0` competitive fixtures postponed or blocked across all S8.3/S8.3-FINAL runs).
3. **Pre-S8.3 Checkpoint Historical Data:** Players who retired during Seasons 1–26 in the pre-S8.3 Seed `7777` checkpoint (`fbm_test_diag_sim_1796450468792.db`) had their attributes cleared under S8.2 and cannot be retroactively restored; all new careers and post-S8.3 retirements/promotions preserve full historical payloads in `career_player_archives`.
4. **In-Memory Durable Idempotency Set Growth:** `FootballWorld._durableIdempotencyKeys` loads committed `career_financial_idempotency` keys into memory on `loadWorld()` (~`200k` short composite strings over 10 seasons, ~10–15 MB heap). Moving to an on-demand SQLite LRU/point-lookup if careers exceed 50+ seasons is straightforward without schema changes.
5. **Disposable Test Database Storage:** `S8_FINAL_CHECKPOINT_MANIFEST.json` inventories all `data/fbm_test*.db` files (dry run only; no destructive cleanup was executed).
