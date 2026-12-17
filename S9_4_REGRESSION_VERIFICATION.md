# S9.4 — Regression Verification

**Diagnostic Run:** `diag-2026-12-06T14-32-35-595Z` (`pnpm run diagnose:test`)  
**Baseline HEAD:** `f9abb22bb25caf2f94f8d1763695c609a574356b` (`s9-3-consequence-stable`)  

---

## 1. Summary of Post-Edit Verification

| Check | Scope | Result | Notes |
| --- | --- | --- | --- |
| Engine Build | `pnpm --filter @fbm/engine run build` | **PASS** | Exit 0 |
| Web Type-Check | `pnpm --filter @fbm/web exec tsc --noEmit` | **PASS** | Exit 0 |
| Web Production Build | `pnpm --filter @fbm/web run build` | **PASS** | Exit 0 |
| Engine Configured Tests (`engine-tests`) | 199 tests | **199/199 PASS** | `205.43 s` |
| Engine Supplemental Tests (`engine-supplemental-tests`) | 6 omitted files (`interactive-match`, `phase-7`, `phase-8`, `s8-1`, `s8-3`, `s8-final-release-gate`) | **30/30 PASS** | `20.64 s` |
| Python Pipeline Safe Tests (`python-tests`) | `apps/pipeline/tests/test_pipeline.py` (excluding `test_datapack_import_export`) | **4/4 safe PASS** | `1` unsafe test blocked by safety guard (`SQLITE_DB_PATH`) |
| Web Backend & E2E Suite (`web-tests` in `diag-2026-12-06T14-32-35-595Z`) | 37 files sequential | **36/37 PASS, 1 TIMEOUT** | `gameplay-gaps-closure.test.ts` timed out at `420 s` under sequential load |
| Isolated Re-run: `apps/web/test/gameplay-gaps-closure.test.ts` | 6 subtests | **6/6 PASS** | `75.35 s` (`75350.34 ms`) |
| S9.4 Dedicated Suite (`apps/web/test/s9-4-squad-management.test.ts`) | 5 tests | **5/5 PASS** | `34.66 s` (`34656.93 ms`) |
| S9.4 Live Browser Walkthrough (`scratch/s9_4_browser_e2e.mjs`) | Desktop `1440×900` + Mobile `390×844` | **10/10 PASS** | `0` console errors, `0` horizontal overflow |

---

## 2. Core Database Integrity Verification

- **Path:** `data/fbm_core.db`
- **Pre SHA-256:** `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`
- **Post SHA-256:** `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`
- **Career Saves:** `219 -> 219`
- **Integrity Check:** `ok`
- **Foreign Key Violations:** `0`
- **Core DB Unchanged:** **YES**
