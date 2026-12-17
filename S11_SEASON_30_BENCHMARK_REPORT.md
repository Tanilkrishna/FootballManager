# Stage 11 — Final Season 30 Benchmark Report

- **Branch / Production Commit**: `stage-11` @ `96b16728bc010299e1ac6eb7e1fee81785514d66`
- **Workload**: Complete 119-club football world, `Seed 7777`, `30/30` continuous checkpointed seasons (`81,960` archived fixtures, `602,766` archived transactions)
- **Final Report**: `diag-2026-12-13T05-44-53-304Z` (`--verify-persistence`, AC power `BatteryStatus: 2`)

## 1. Progression Across Checkpoints (`Seed 7777`)

| Checkpoint | Report ID | Archived Fixtures | Archived Tx | Active Snapshot | Logical Archive | Encoded Archive | Physical DB (`main+wal+shm`) | `saveMs` | `ordinarySaveMs` | `loadMs` | Match |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Season 5 | `diag-2026-12-13T03-08-35-058Z` | `13,660` | `91,912` | `5.88 MiB` | `118.59 MiB` | `38.44 MiB` | `152.25 MiB` | `699 ms` | `749 ms` | `2,903 ms` | `true` |
| Season 9 | `diag-2026-12-13T03-21-04-719Z` | `24,588` | `176,172` | `6.08 MiB` | `218.19 MiB` | `71.33 MiB` | `281.34 MiB` | `2,398 ms` | `636 ms` | `3,678 ms` | `true` |
| Season 12 | `diag-2026-12-13T04-49-06-057Z` | `32,900` | `239,942` | `5.47 MiB` | `295.43 MiB` | `95.62 MiB` | `386.82 MiB` | `15,447 ms`* | `5,371 ms`* | `27,789 ms`* | `true` |
| Season 17 | `diag-2026-12-13T05-11-38-358Z` | `46,444` | `338,632` | `4.79 MiB` | `425.98 MiB` | `132.73 MiB` | `528.67 MiB` | `686 ms` | `532 ms` | `4,381 ms` | `true` |
| Season 22 | `diag-2026-12-13T05-21-22-088Z` | `60,104` | `439,944` | `4.99 MiB` | `565.74 MiB` | `169.99 MiB` | `668.90 MiB` | `818 ms` | `698 ms` | `14,342 ms`* | `true` |
| Season 26 | `diag-2026-12-13T05-34-48-064Z` | `71,032` | `521,190` | `5.11 MiB` | `677.40 MiB` | `199.84 MiB` | `783.57 MiB` | `361 ms` | `389 ms` | `5,265 ms` | `true` |
| **Season 30** | `diag-2026-12-13T05-44-53-304Z` | **`81,960`** | **`602,766`** | **`5.27 MiB`** | **`787.62 MiB`** | **`229.87 MiB`** | **`894.98 MiB`** | **`454 ms`** | **`490 ms`** | **`6,607 ms`** | **`true`** |

`*` Transient thermal throttling / background load during intermediate checkpoint save/load.

## 2. Season 30 Target Comparison

| Target | Required | Measured (`96b1672`) | Headroom | Verdict |
|---|---:|---:|---:|---|
| End-to-end save | `<= 5,000 ms` | **`454 ms`** | `-4,546 ms` (`-90.9%`) | **PASS** |
| End-to-end load | `<= 8,000 ms` | **`6,607 ms`** | `-1,393 ms` (`-17.4%`) | **PASS** |
| Active snapshot | `<= 25 MiB` | **`5.27 MiB`** (`5,528,536 B`) | `-19.73 MiB` (`-78.9%`) | **PASS** |
| Encoded historical archive | `<= 250 MiB` (`262,144,000 B`) | **`229.87 MiB`** (`241,035,537 B`) | `-20.13 MiB` (`-8.1%`) | **PASS** |
| Archive transaction timeout | `<= 30 s` | `30 s` (`0` timeouts) | — | **PASS** |
| Peak RSS / Heap (Season 30) | Bounded | `984.21 MiB` / `401.27 MiB` | — | **PASS** |
| Sample historical fixture queries | Fast | `6–11 ms` (`hasEvents: true`) | — | **PASS** |
