# S10 — Final Performance Report

Target hardware: Windows 11, Intel Core i5-1135G7, 8 GB RAM.

| Metric | Stage 9 Baseline | Stage 10 Final | Notes |
|---|---|---|---|
| Engine Configured Suite | 199/199 in 20.60s | 234/234 in 38.82s | Includes 35 new Stage 10 tests |
| 10-Season Endurance (Seed 1337) | — | 19.44s (560 matches) | Sparse group dynamics + O(1) event dedup |
| 10-Season Endurance (Seed 4242) | — | 22.95s (560 matches) | — |
| 30-Season Endurance (Seed 7777) | — | 180.14s (1,680 matches) | ~6.0s per season average |
| `diagnose:s10` Check | — | 19.44s | Verified 11 modules/routes + 8 exports |

## Performance Optimizations Applied
- Sparse group-based social dynamics (`O(N log N)`) instead of `O(N^2)` pairwise player matrices.
- Weekly AI club dynamics ticks (`dayNum % 7 === 0`) and bounded history arrays (`MAX_RECENT_EVENTS = 15`, `MAX_REASONS = 12`).
- Streaming `SELECT payload_json WHERE id = ?` in compatibility checks to avoid loading 1.26 GB of save blobs into heap simultaneously.
