# FBM_GAME Version 1.0 — Performance, Memory & Save Growth Report

## 1. Benchmark Environment
- **CPU:** 11th Gen Intel(R) Core(TM) i5-1135G7 @ 2.40GHz
- **RAM:** 8 GB installed (7.7 GB usable)
- **OS:** Windows 11
- **Drivers:** `apps/web/test/phase-8-club-integration.test.ts` and focused 5-iteration `perf_probe.ts` against isolated `fbm_test.db`

## 2. Measured Performance vs. Version 1.0 Targets

| Operation | Version 1.0 Target | Measured (p50 / p95 or Isolated Run) | Status |
| :--- | :---: | :---: | :---: |
| Career creation | — | `1,754–2,344 ms` | MEASURED |
| Career loading (cold) | `<= 5,000 ms` | `425 ms` (isolated) | PASS |
| Career loading (warm, 5 iters) | `<= 5,000 ms` | `p50: 384 ms` / `p95: 408 ms` (min `370 ms`, max `468 ms`) | PASS |
| Dashboard navigation (5 iters) | `<= 2,000 ms` | `p50: 388 ms` / `p95: 422 ms` (min `360 ms`, max `428 ms`) | PASS |
| Normal day advancement (5 iters) | `<= 3,000 ms` | `p50: 1,012 ms` / `p95: 1,059 ms` (min `947 ms`, max `2,048 ms`) | PASS |
| First-season full simulation (119 clubs) | `<= 30,000 ms` | `18,720 ms` (includes full season day loop + transition) | PASS |
| Server RSS memory (normal 5-day loop) | `<= 1,536 MB` (1.5 GB) | `419 MB` peak | PASS |
| Server RSS memory (3-season run) | `<= 2,560 MB` (2.5 GB peak) | `594–785 MB` (`heapUsed: 521–740 MB`) | PASS |

### Measurement Qualifications
- **Contention vs. Isolated Execution:** During the earlier 67-minute sequential 27-suite run (`task-330`), `advanceDay` inside `phase-8-club-integration.test.ts` measured `5,883 ms` immediately after the 569.9s 219-save hydration loop; CPU thermal throttling was suspected under sustained load, though CPU clock/temperature was not directly instrumented. In the clean final 27-suite run (`task-386`, 615s total) and in isolated `perf_probe.ts`, `advanceDay` completed within the `3,000 ms` target (`p50: 1,012 ms`, `p95: 1,059 ms`).
- **Not Separately Micro-Benchmarked:** Dedicated standalone p50/p95 micro-benchmarks were not collected for `InteractiveMatchService` commands (verified functionally in `phase-6-interactive-matchday.test.ts` and `phase-6-browser-e2e.test.ts`) or `Instant Result` (`MatchSimulationService`).

## 3. Multi-Season Save Snapshot Growth
- **Initial snapshot (`save_games.payload_json`):** `8,577,149` bytes (~8.18 MB)
- **After 3 consecutive full seasons:** `63,350,033` bytes (~60.4 MB)
- **Design Notes:** Phase 8 organizational state is lazily initialized per club (`ClubOrgHydrator.ensureClubInitialized`) and uses durable non-pruned idempotency sets (`OrgEventIdempotencyLedger`) so exact-once financial accounting is preserved across seasons.
- **219-Save Legacy Hydration Note:** Batch-loading all 219 `payload_json` blobs (~1.35 GB) into memory simultaneously can exceed a 2 GB Node heap; streaming row-by-row keeps heap usage bounded and completed all 219 hydrations in `27,566–46,688 ms`.
