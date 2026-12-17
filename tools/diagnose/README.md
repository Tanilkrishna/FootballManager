# FBM Automated Diagnostic CLI (`tools/diagnose`)

Lightweight, sequential diagnostic orchestrator for `FBM_GAME` using Node.js built-in capabilities.

## Commands

| Command | Mode | Scope |
| :--- | :--- | :--- |
| `pnpm diagnose -- --help` | — | Display CLI help and exit codes |
| `pnpm diagnose:quick` | `quick` | Environment, read-only DB check, build, typecheck, lint |
| `pnpm diagnose:test` | `test` | Engine tests, safe Python pipeline tests, isolated Web/Browser tests |
| `pnpm diagnose:coverage` | `coverage` | Native Node.js `@fbm/engine` line/branch/function coverage |
| `pnpm diagnose:db` | `db` | Read-only `fbm_core.db` integrity & `fbm_test*.db` audit |
| `pnpm diagnose:baseline` | `baseline` | Full Step 2 sequential diagnostic suite |

## Exit Codes

- `0`: All selected mandatory checks passed.
- `1`: One or more mandatory checks failed or were blocked.
- `2`: Invalid CLI arguments or diagnostic infrastructure failure.
- `3`: Protected core database (`data/fbm_core.db`) or critical safety violation.

## Safety Guarantees

- Runs checks **sequentially** (8 GB RAM constraint).
- Verifies `data/fbm_core.db` SHA-256, size, save count, `PRAGMA integrity_check`, and `PRAGMA foreign_key_check` before and after execution.
- Rejects any test configuration resolving to `fbm_core.db` (`BLOCKED`).
- Never deletes existing `data/fbm_test*.db` files; only tracks and cleans up artifacts explicitly created by the current diagnostic run.
- Streams large child outputs to per-check log files under `tools/diagnose/.reports/<runId>/logs/` and writes `report.json` + `report.md`.
