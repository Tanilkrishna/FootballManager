# FBM_GAME — S9.0 Baseline Freeze Report

**Date:** 2026-12-06  
**Previous HEAD:** `c19e382af19dce297f87c606ecf506a5c9a7667e` (`Phase 5.5.4 Stage 2.3 — Lease Precision and Reacquisition Closure`)  
**S8 Implementation Commit:** `7452fa580d1c3b1de57c533a214456804d47df62`  
**S8 Tag:** `s8-core-stable` -> `7452fa580d1c3b1de57c533a214456804d47df62`  
**Metadata Freeze Commit:** `4900cb83953654eebe4863532ed33d8c21e1b43f` (`S8_FINAL_BASELINE.json` updated with `gitCommit` and `gitTag`)

---

## 1. Git Tree Audit & Classification

Before staging, `git status --short` and `git diff --stat` were audited:

- **Committed into `7452fa5` (`s8-core-stable` — 348 files, +109,488 / -1,987):**
  - Verified S8 / Phase 6–8 source code (`packages/engine/src/**`, `packages/db/src/**`, `apps/web/src/**`, `apps/pipeline/**`).
  - Regression tests (`packages/engine/test/**`, `apps/web/test/**`).
  - Diagnostic CLI (`tools/diagnose/**`).
  - S8 / Phase 6–8 documentation (`S8_*.md`, `S8_*.json`, `phase_*.md`, `stage_5_*.md`, `docs/**`, `README.md`, `CHANGELOG.md`).
- **Explicitly Excluded (Not Committed):**
  - `.env`, `.env.test` (credentials / local environment).
  - `data/fbm_test*.db*` (including `-wal` and `-shm` files).
  - `data/fbm_demo.db`, `data/fbm_enriched_v1.db`, `data/processed/`.
  - `apps/web/tsconfig.tsbuildinfo`, `.next/`, `node_modules/`, `.pytest_cache/`.
  - Post-S8 S9.1 deliverables (`S9_1_*.md`, `S9_IMPLEMENTATION_ROADMAP.md`).

---

## 2. Core Database Integrity Verification

- **Path:** `data/fbm_core.db`
- **SHA-256:** `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`
- **Career Saves:** `219` (preserved, unchanged)
- **Status:** `S9.0` **PASS**
