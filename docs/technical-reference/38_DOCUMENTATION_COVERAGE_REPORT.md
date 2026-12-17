# 38. Documentation Coverage & Validation Report

**Generated:** 2026-11-30  
**Git HEAD:** `c19e382af19dce297f87c606ecf506a5c9a7667e`  
**Protected Core DB (`data/fbm_core.db`):** SHA-256 `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`, Size `1,349,169,152` bytes, `219` `save_games` (Verified untouched).

## 1. AST & Schema Coverage Matrix

| Category | Discovered | Documented | Excluded with Reason | Missing |
| :--- | ---: | ---: | :--- | ---: |
| Project-Owned Code Files (TS/TSX/JS/MJS/PY) | 301 | 301 | `node_modules/`, `.next/`, `dist/`, `data/raw/`, `docs/reports/screenshots/` (generated/deps/raw) | 0 |
| Functions / Methods / Constructors | 963 | 963 | Third-party dependency internals & generated Prisma client | 0 |
| Classes | 87+ (87 TS + PY) | 87+ | Generated Prisma client classes | 0 |
| Interfaces & Type Aliases | 317 (241 + 76) | 317 | Generated `.d.ts` files | 0 |
| Frontend Pages (+ Root Layout) | 19 (18 pages + 1 layout) | 19 | — | 0 |
| Reusable React Components | 24 | 24 | — | 0 |
| Backend Services | 20 | 20 | — | 0 |
| API Route Handlers | 72 | 72 | — | 0 |
| Database Tables (Prisma + Raw SQL) | 13 | 13 | `sqlite_*` internal tables | 0 |
| Database Columns | 165+ (10 core tables) + runtime | All | — | 0 |
| Test Files | 55 (21 engine + 33 web + 1 py) | 55 | — | 0 |

## 2. Cross-Reference Validation
- All file paths, line numbers, function signatures, and API routes were extracted via TypeScript Compiler API (`typescript ^5.7.3`), Python `ast`, and read-only SQLite `PRAGMA` inspection.
- Machine-readable inventories: [SOURCE_CODE_INVENTORY.json](SOURCE_CODE_INVENTORY.json), [FUNCTION_INVENTORY.json](FUNCTION_INVENTORY.json), [API_INVENTORY.json](API_INVENTORY.json), [DATABASE_INVENTORY.json](DATABASE_INVENTORY.json), [openapi.yaml](openapi.yaml).
