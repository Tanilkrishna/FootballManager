# Stage 11 — Final Performance Comparison (Stage 10 vs Stage 11)

## 1. 20-Club / 500-Player / 380-Match Benchmark (`createBenchmarkWorld(1337)`)
Measured on AC power (`task-509`, `packages/engine/test/s10-closure-perf-compare.test.ts`):

| Metric | Stage 10 Closure | Stage 11 (`stage-11`) | Stage 11 Target | Status |
|---|---|---|---|---|
| 30 Daily Ticks (`daily30Ms`) | `1,626.20 ms` | `1,827.84 ms` (note: `852.56 ms` in isolated run) | Monitor | PASS |
| Season Rollover (`seasonRolloverMs`) | `9,451.31 ms` | `6,099.07 ms` (`3,685.94 ms` isolated) | `<= 6,500 ms` | **PASS** (`-35.5%`) |
| Serialization (`serializeMs`) | `361.26 ms` | `106.41 ms` | `<= 150 ms` | **PASS** (`-70.5%`) |
| Deserialization (`loadMs`) | `392.33 ms` | `155.90 ms` | `<= 200 ms` | **PASS** (`-60.3%`) |
| Save Payload Size (`saveSizeKb`) | `8,443.6 KB` | `6,913.7 KB` | Monitor | **PASS** (`-18.1%`) |
| Node Heap Used (`heapMb`) | `63.0 MB` | `52.5 MB` | Monitor | **PASS** (`-16.7%`) |

*(Note: Under battery power-saver throttling (`task-583`), identical code ran ~5.5x slower; AC-power measurements are reported for comparable hardware parity.)*

## 2. Full-World 119-Club Persistence & Storage Profile (Seed 1337, Season 8 / 2032-2033)
| Metric | Stage 10 (Season 30) | Stage 11 (Season 8 Observed) | Stage 11 Target |
|---|---|---|---|
| Active Snapshot Size (Encoded) | `148.2 MiB` | `6.21 MiB` (`6,512,596 B`) | `<= 25 MiB` |
| Ordinary Save Time | ~`10 s` | `774 ms` | `<= 5,000 ms` |
| Full Archive Save Time | `9,956 ms` | `4,720 ms` | `<= 5,000 ms` |
| Load Time | `16,866 ms` | `5,462 ms` | `<= 8,000 ms` |
| Manager Log Archive Rows | `4,395,190` | `0` routine AI rows | Bounded |
| Peak RSS / Heap | `978.91 MB` / `997.98 MB` | `547.57 MB` / `385.19 MB` | Monitor |
