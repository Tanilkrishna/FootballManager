# Stage 11 — Binary Archive Codec & Migration Report

## 1. Implementation (`stage-11@96b1672`)
- **Codec**: `ARCHIVE_BIN_MAGIC` (`"FBM\x01"`, 4-byte header + raw `gzipSync(utf8)`) in [repository.ts](file:///c:/Projects/FBM_GAME/packages/db/src/repository.ts).
- **Backward Compatibility**: `decodeArchivePayload()` supports:
  1. Versioned `FBM\x01` binary BLOBs (validating magic, codec version `=== 1`, and gzip CRC32 integrity via `gunzipSync`).
  2. Prisma base64-wrapped BLOB strings on `TEXT`-affinity columns (`stored.startsWith('RkJN')`).
  3. Legacy `gz:` Base64 strings.
  4. Legacy uncompressed JSON strings.
- **Logical vs Encoded Accounting**: Added `logical_bytes INTEGER` column to `career_fixture_archives`, `career_transaction_archives`, and `career_player_archives`. `getCareerStorageStats()` now reports `totalLogicalArchiveBytes` and `totalEncodedArchiveBytes` distinctly.
- **Resumable Migration**: `migrateCareerArchivesToBinary(careerId, { batchSize, verifyCanonicalParity })` converts legacy TEXT rows in bounded 30 s transactions with canonical decoded parity checks and explicit protection refusing to touch `fbm_core.db`.

## 2. Measured Impact (Season 30, `Seed 7777`, `119` Clubs)
| Metric | Previous S11 (`111742d`, `gz:` Base64) | Final S11 (`96b1672`, `FBM\x01` Binary) | Change |
|---|---:|---:|---:|
| `fixtureArchiveBytes` (`81,960` rows) | `128,581,888 B` (`122.63 MiB`) | `96,772,357 B` (`92.29 MiB`) | **`-24.7%`** |
| `transactionArchiveBytes` (`602,618` / `602,766` rows) | `191,766,310 B` (`182.88 MiB`) | `144,263,180 B` (`137.58 MiB`) | **`-24.8%`** |
| `totalEncodedArchiveBytes` | `320,348,198 B` (`305.51 MiB`) | **`241,035,537 B` (`229.87 MiB`)** | **`-24.8%`** (`<= 250 MiB` **PASS**) |
| `totalLogicalArchiveBytes` | conflated | **`825,881,489 B` (`787.62 MiB`)** | **3.43×** compression |
| Physical SQLite DB (`main+wal+shm`) | `1,065,477,080 B` (`1,016.12 MiB`) | **`938,457,352 B` (`894.98 MiB`)** | **`-11.9%`** |
