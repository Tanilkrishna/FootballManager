# S8.3 Persistence Benchmarks — FBM_GAME

**Stage:** S8.3 — Persistence Scalability, Historical Integrity & Final Closure  
**Date:** 2026-12-06

---

## 1. Before vs After S8.3 Checkpoints

| Checkpoint | Active Snapshot | Logical Archive | Archive Counts (Fix / Log / Tx) | Full Save | Ordinary Save | Load | Peak RSS / Heap |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Pre-S8.3:** Seed `7777` S22 (`diag-2026-12-05T05-14-37-594Z`) | `77.55 MiB` (`81,317,310 B`) | `851.18 MiB` | `62,720` / `3,072,542` / `445,277` | `10,539 ms` | `5,074 ms` | `2,749 ms` | `811.0 MB` / `898.6 MB` |
| **Pre-S8.3:** Seed `7777` S27 baseline (`diag-2026-12-05T07-34-32-737Z`) | `83.62 MiB` (`87,684,102 B`) | `976.45 MiB` | `71,032` / `3,487,226` / `519,962` | `7,142 ms` | `8,782 ms` | `3,384 ms` | `634.0 MB` / `767.5 MB` |
| **S8.3:** Seed `7777` S27 (`diag-2026-12-05T07-47-22-002Z`) | **`59.15 MiB`** (`62,027,092 B`, **-29.3%**) | `976.45 MiB` | `71,032` / `3,487,226` / `519,962` | **`4,947 ms`** | **`5,396 ms`** | **`2,175 ms`** | `654.5 MB` / `600.3 MB` |
| **S8.3:** Seed `7777` S30 (`diag-2026-12-05T08-00-27-309Z`) | **`63.50 MiB`** (`66,587,211 B`) | `1,095.94 MiB` | `79,228` / `3,893,429` / `581,244` | **`4,260 ms`** | **`5,432 ms`** | **`4,044 ms`** | `704.3 MB` / `623.7 MB` |
| **S8.3:** Seed `1337` S10 (`diag-2026-12-05T08-18-33-604Z`) | **`33.08 MiB`** (`34,687,041 B`) | `352.86 MiB` | `27,320` / `1,350,299` / `193,940` | **`1,922 ms`** | **`2,832 ms`** | **`2,739 ms`** | `765.3 MB` / `513.1 MB` |
| **S8.3:** Seed `4242` S10 (`diag-2026-12-06T02-57-16-116Z`) | **`33.74 MiB`** (`35,377,788 B`) | `343.01 MiB` | `27,320` / `1,305,234` / `195,784` | **`2,723 ms`** | **`2,708 ms`** | **`2,579 ms`** | `713.6 MB` / `515.2 MB` |

- All checkpoints passed SQLite `before === after` state equivalence (`clubsCount: 119`, `playersCount`, `completedFixtures`, `totalBalance`) and sampled historical archive queries (`32–122 ms`).
- `s8-persistence-safety.test.ts` (`3/3`) and `persistence-optimization-s7-sqlite.test.ts` (`2/2`) passed.
- Core database [fbm_core.db](file:///c:/Projects/FBM_GAME/data/fbm_core.db) remains untouched (`SHA256: 23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`, `219` saves, `ok`).
