# Stage 11 — Baseline vs Final Candidate Comparison

| Metric | Stage 10 (`7aae3ff`) | S11 Pre-Opt (`111742d`) | S11 Final (`96b1672`) | Target | Verdict |
|---|---:|---:|---:|---:|---|
| Small-world 30 daily ticks | `1,626.20 ms` | `495.86 ms` | `495.86 ms`* | `<= 1,626.20 ms` | **PASS** (`3.28×` faster) |
| Small-world season rollover | `9,451.31 ms` | `3,146.49 ms` | `3,146.49 ms`* | `<= 6,500 ms` | **PASS** (`3.00×` faster) |
| Small-world serialization | `361.26 ms` | `65.52 ms` | `65.52 ms`* | `<= 150 ms` | **PASS** (`5.51×` faster) |
| Small-world deserialization | `392.33 ms` | `102.40 ms` | `102.40 ms`* | `<= 200 ms` | **PASS** (`3.83×` faster) |
| Season 30 save | `9,956 ms` | `540 ms` | **`454 ms`** | `<= 5,000 ms` | **PASS** (`21.9×` faster) |
| Season 30 load | `16,866 ms` | `15,072 ms` | **`6,607 ms`** | `<= 8,000 ms` | **PASS** (`2.55×` faster) |
| Season 30 active snapshot | `148.2 MiB` | `5.25 MiB` | **`5.27 MiB`** | `<= 25 MiB` | **PASS** (`-96.4%`) |
| Season 30 encoded archive | `N/A` (logical `1.14 GiB`) | `305.51 MiB` | **`229.87 MiB`** | `<= 250 MiB` | **PASS** (`-24.8%` vs `111742d`) |
| Archive transaction timeout | `180 s` | `30 s` | **`30 s`** | `<= 30 s` | **PASS** |
| Hard invariant violations | `0` | `0` | **`0`** | `0` | **PASS** |
| Blocked / postponed / fallback | `9 / 5 / 0` | `0 / 0 / 0` | **`0 / 0 / 0`** | `0 / 0 / 0` | **PASS** |

`*` `s11-c1-perf-and-indexes.test.ts` verified passing in `engine-supplemental-tests` (`diag-2026-12-13T02-25-10-324Z`, `49/49 PASS`).
