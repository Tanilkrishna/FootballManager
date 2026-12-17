# S8.2 Persistence & Scalability Benchmarks — FBM_GAME

**Stage:** S8.2 — Ecosystem Reliability, Economic Equilibrium & Endurance Closure  
**Date:** 2026-12-05

---

## 1. Scalability Optimizations Implemented

1. **Bounded Processed-Key Sets (`packages/engine/src/club/organization-finance-engine.ts`)**
   - Added `pushBounded()` sliding-window caps to prevent unbounded `clubOrgState` growth:
     - `processedGateFixtureIds`: capped at `6,000`
     - `processedSponsorshipKeys`, `processedBroadcastKeys`, `processedMaintenanceKeys`: capped at `3,000`
     - `processedPlayerPayrollWeeks`: capped at `7,000`
2. **Retired Player Payload Compaction (`packages/engine/src/world/football-world.ts`)**
   - Cleared `p.attributes = {} as any` and `p.provenanceJson = undefined` on player retirement.
3. **Promoted Youth Player Compaction (`packages/engine/src/club/youth-academy-engine.ts`)**
   - Cleared `yp.trainingHistory = []` and `yp.attributes = {} as any` when youth player status transitions to `PROMOTED`.

---

## 2. Observed SQLite Persistence Benchmarks

| Checkpoint | Active Snapshot | Logical Archive | Archive Counts (Fix / Log / Tx) | Save (Full / Ordinary) | Load | Physical DB (Main + WAL) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Seed `4242` S3 (`diag-2026-12-05T03-46-15-869Z`) | `22.38 MiB` (`23,462,982 B`) | `129.06 MiB` (`135,332,761 B`) | `10,580` / `517,137` / `57,660` | `34,325 ms` / `9,327 ms` | `4,390 ms` | `384.69 MiB` |
| Seed `4242` S4 (`diag-2026-12-05T04-14-14-712Z`) | `22.26 MiB` (`23,345,182 B`) | `136.55 MiB` (`143,185,699 B`) | `10,928` / `533,999` / `72,194` | `17,993 ms` / `14,657 ms` | `4,916 ms` | `353.85 MiB` |
| Seed `4242` S6 (`diag-2026-12-05T04-44-14-597Z`) | `28.36 MiB` (`29,736,056 B`) | `205.53 MiB` (`215,518,629 B`) | `16,392` / `795,057` / `112,358` | `1,460 ms` / `2,115 ms` | `753 ms` | `555.01 MiB` |
| Seed `4242` S10 (`diag-2026-12-05T05-01-23-184Z`) | **`41.07 MiB`** (`43,063,885 B`) | `343.68 MiB` (`360,377,075 B`) | `27,320` / `1,307,491` / `194,652` | `2,686 ms` / `2,721 ms` | `1,362 ms` | `857.11 MiB` |
| Seed `7777` S10 (`diag-2026-12-05T03-41-19-689Z`) | **`41.16 MiB`** (`43,164,049 B`) | `353.67 MiB` (`370,854,171 B`) | `27,320` / `1,342,391` / `194,496` | `20,710 ms` / `17,272 ms` | `8,815 ms` | `813.54 MiB` |
| Seed `7777` S22 (`diag-2026-12-05T05-14-37-594Z`) | **`77.55 MiB`** (`81,317,310 B`) | `851.18 MiB` (`892,526,028 B`) | `62,720` / `3,072,542` / `445,277` | `10,539 ms` / `5,074 ms` | `2,749 ms` | `1,897.18 MiB` |

### Round-Trip Verification & Archive Integrity
- All verified checkpoints (`4242` S3/S4/S6/S10 and `7777` S10/S22) passed `before === after` state equivalence (`clubsCount: 119`, `completedFixtures`, `totalBalance`, `playersCount`).
- Historical archive queries across sampled seasons (`2024/2025` through `2045/2046`) returned archived events in `19–211 ms`.
- **Scaling Limit Reached at Season 27 Day 1 (`2050-07-01`):** At `83.55 MiB` active snapshot (`126.66 MB` serialized payload, `~2.1 GB` physical DB), `SqliteWorldRepository.saveWorldSnapshotInTx` hit a `PrismaClientKnownRequestError` (`Transaction not found` timeout).

### Core DB & Test Suite Verification
- `data/fbm_core.db`: SHA-256 `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` (`219` saves, `ok`).
- `@fbm/web` persistence, matchday, closure & E2E suites (`s8-persistence-safety.test.ts`, `persistence-optimization-s7-sqlite.test.ts`, `stage-5-career-gameplay-e2e.test.ts`, `phase-5-5-2-matchday.test.ts`, `phase-6-closure-verification.test.ts`, `phase-6-interactive-matchday.test.ts`, `phase-7-browser-e2e.test.ts`, `phase-8-browser-e2e.test.ts`): **55/55 PASS**.
