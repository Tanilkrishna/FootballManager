# S8.3 Persistence Root Cause Report — FBM_GAME

**Stage:** S8.3.3 — Resolve Season 27 Persistence Failure  
**Date:** 2026-12-06

---

## 1. Confirmed Root Cause

- **Failure Event:** Seed `7777`, Season 27 Day 1 (`2050-07-01`), `SqliteWorldRepository.saveWorldWithArchive` -> `saveWorldSnapshotInTx` (`packages/db/src/repository.ts`).
- **Exact Error:** `PrismaClientKnownRequestError: Transaction API error: Transaction not found` (and on Seed `4242` Season 4 rollover `diag-2026-12-06T01-30-31-004Z`: `Transaction already closed ... The timeout for this transaction was 60000 ms, however 62826 ms passed since the start of the transaction`).
- **Mechanism:**
  1. `saveWorldWithArchive()` previously executed ALL append-only archive batch inserts (`fixtureEvents`, `managerLogs`, `transactions`, `players`, `financialIdempotency` — up to ~160k+ rows across ~80+ Prisma `$executeRawUnsafe` roundtrips) **inside the same Prisma interactive `$transaction(..., { timeout: 60000 })`** as the `UPDATE save_games` snapshot write.
  2. When a multi-season or season-rollover archive delta coincided with SQLite WAL checkpointing on a `~2.0 GB` database or large `payload_json` (`85.2 MB` at Season 26), total execution crossed `60,000 ms`, causing Prisma to close the interactive transaction before `saveWorldSnapshotInTx()` completed.

---

## 2. Active Snapshot Composition Analysis (Season 26 Checkpoint `fbm_test_diag_sim_1796450468792.db`)

Measured directly via `node:sqlite` on `save_games.payload_json` (`85,206,465` bytes):

| Component | Bytes | Share | Root Cause of Growth | S8.3 Resolution |
| :--- | :---: | :---: | :--- | :--- |
| `clubOrgState` | `26,480,924` | 31.1% | `academyByClub` (`21.02 MB`: promoted/released youth kept forever) + `idempotency` (`4.73 MB`) | Archive `RELEASED` & prior-season `PROMOTED` youth to `career_player_archives`; reduce bounded cache to `1,000` backed by `career_financial_idempotency` |
| `fixtures` | `26,392,630` | 31.0% | `71,032` fixture summary records (~370 B each) | Retained for web/diagnostic backward compatibility (`~1 MB/season`) |
| `players` | `21,524,088` | 25.3% | `16,115` players (including ~11k retired players) | Archive retired players losslessly to `career_player_archives`; serialize compact `isArchived: true` stubs |
| `transferMarket` | `10,108,546` | 11.9% | `activeContractProposals` (`8,565` = `2.28 MB`), `completedTransfers` (`2.33 MB`), `registrations` (`2.50 MB`) | Prune resolved `ContractProposal`s in `NegotiationEngine.pruneResolvedOffers()` |
| `managers` / `clubs` / other | `700,277` | 0.8% | Bounded | Unchanged |

---

## 3. Architectural Fix Implemented

1. **Snapshot Payload Reduction (`football-world.ts`, `negotiation-engine.ts`, `organization-finance-engine.ts`):**
   - Reduced Season 27 active snapshot from **`87,684,102` bytes (`83.62 MiB`)** down to **`62,027,092` bytes (`59.15 MiB`, `-29.3%`)** on the exact same Season 26->27 checkpoint (`diag-2026-12-05T07-47-22-002Z`).
   - At Season 30 (`diag-2026-12-05T08-00-27-309Z`), active snapshot was **`66,587,211` bytes (`63.50 MiB`)** — smaller than Season 22 (`77.55 MiB`) prior to S8.3.
2. **Staged Per-Category Archive Persistence (`packages/db/src/repository.ts`, `saveWorldWithArchive`):**
   - Pre-checks `save_games.version === expectedVersion` up front (throwing `ConcurrencyConflictError` / `SaveNotFoundError` before any writes).
   - Stages each append-only idempotent archive category (`fixtureEvents`, `managerLogs`, `transactions`, `players`, `financialIdempotency`) in its own bounded transaction (`INSERT OR IGNORE` + `ArchiveConflictError` verification).
   - Commits `save_games` via CAS (`UPDATE save_games ... WHERE id = ? AND version = ?`) in a final short dedicated transaction.
   - Preserves optimistic concurrency, `ArchiveConflictError` atomicity, and rollback safety (`FootballWorld.commitArchivedState()` runs only after full success).
