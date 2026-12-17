# 30. Performance Architecture

## 1. Implemented Optimizations
1. **`CareerService.listCareers()` (`json_extract`):** Queries `save_games` metadata directly in SQLite using `json_extract(payload_json, ...)` instead of deserializing 8–60 MB `FootballWorld` snapshots for every save row.
2. **Optimized World Hydration (`loadCareerWorld`):** Instantiates `new FootballWorld([], [], [], [])` and calls `world.loadWorld(snapshot)` instead of building a pristine world from `WorldDataLoader` before overwriting it.
3. **Database Indexes:** Composite primary keys and targeted indexes (`idx_match_prep_career_fixture`, `idx_match_sim_career_fixture`, `idx_post_match_career_fixture`, `idx_post_match_lease`, `idx_match_sessions_career_status`).
4. **Test DB Isolation (`prepareTestDatabase`):** Copies only schema + 7 static reference tables from `fbm_core.db`, avoiding copying the 1.35 GB `save_games` table.

## 2. Measured Benchmarks (`docs/PERFORMANCE_REPORT.md`)
**Environment:** Intel i5-1135G7 / 8 GB RAM / Windows 11 against `data/fbm_test.db`:
- **Career Creation:** `1,754–2,344 ms`
- **Cold World Load:** `425 ms` (target `<= 5,000 ms`)
- **Warm World Load (p50 / p95):** `384 ms` / `408 ms`
- **Dashboard Navigation (p50 / p95):** `388 ms` / `422 ms` (target `<= 2,000 ms`)
- **Day Advance (p50 / p95):** `1,012 ms` / `1,059 ms` (target `<= 3,000 ms`)
- **1st-Season Full Sim (119 clubs):** `18,720 ms` (target `<= 30,000 ms`)
- **RSS Peak:** `419 MB` (5-day loop), `594–785 MB` (3-season run)

## 3. Scalability Limitations
- **3-Season Snapshot Growth:** Initial save snapshot is **8.18 MB** (`8,577,149` bytes) and grows to **60.4 MB** (`63,350,033` bytes) after 3 full seasons due to accumulated `fixtures`, `matchEventsJson`, financial ledgers, and career history. Multi-decade careers without snapshot pruning will increase JSON parse/stringify latency and memory footprint.
