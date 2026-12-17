# 28. Security, Concurrency & Integrity Architecture

## 1. Security Boundary & Unsupported Public Hosting
- **Local Single-User Trust Boundary:** FBM_GAME has **no user authentication, no session cookies, and no RBAC**. Any caller reaching `http://127.0.0.1:3000` can read/mutate any `saveId`. Public internet hosting and multi-tenant isolation are **unsupported**.
- **SQL Injection Protection:** All Prisma queries and `$queryRawUnsafe` / `$executeRawUnsafe` calls use positional `?` parameter bindings (no string interpolation of user input).
- **Registration Override Signing (`RegistrationEngine`):** `AgeVerificationOverrideRecord` uses HMAC-SHA256 (`FBM_OVERRIDE_HMAC_SECRET`, minimum 16 chars in production) with `crypto.timingSafeEqual`.
- **Core Database Protection (`packages/db/src/security.ts`):** `assertDatabaseAccessAllowed()` fails closed in test environments if `DATABASE_URL` is missing or resolves to `fbm_core.db`.

## 2. Concurrency Architecture

| Mechanism | Scope | Implementation |
| :--- | :--- | :--- |
| **SQLite WAL & Busy Timeout** | Writable runtime DBs | `ensureRuntimePragmas()` sets `busy_timeout=5000`, `foreign_keys=ON`, `journal_mode=WAL`, `synchronous=NORMAL` (skipped on `fbm_core.db`). |
| **In-Process Mutex** | `CareerService` per `saveId` | `saveLocks` Map serializes concurrent saves/advances in the same Node process. |
| **Optimistic Concurrency (CAS)** | `save_games`, `match_preparations`, `match_sessions` | `UPDATE ... SET version = version + 1 WHERE ... AND version = ?` → `0` rows throws `ConcurrencyConflictError` (`409`). |
| **Leased Fencing Tokens** | `post_match_processing` | `lock_token` (UUID) + `fencing_version` + SQLite `julianday(lease_expires_at) > julianday('now')`. |
| **Command Idempotency** | `match_session_requests` | `(career_id, fixture_id, request_id)` + SHA-256 `payload_hash` replays identical responses and rejects mismatched payloads (`409`). |
| **Atomic Employment & Finalization TX** | `commitCareerEmploymentMutationTx`, `finalizeInteractiveMatchTx` | Single SQLite `$transaction` verifying no active match/simulation/pending post-match before committing `save_games`. |

> [!IMPORTANT]
> **Atomic vs. Preflight Checks:** `commitCareerEmploymentMutationTx` and `finalizeInteractiveMatchTx` enforce mutual exclusion **inside** a single SQLite `$transaction`. By contrast, `MatchdayService.savePreparation` and `MatchSimulationService.simulateMatch` perform two separate writes with compensating `try/catch` rollbacks rather than a single transaction.
