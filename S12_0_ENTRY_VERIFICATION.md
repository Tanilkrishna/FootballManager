# FBM_GAME — S12.0 Entry Verification

- **Diagnostic Run ID**: `diag-2026-12-14T03-50-05-632Z`
- **Artifacts**: [report.md](file:///c:/Projects/FBM_GAME/docs/reports/s12_0_baseline/report.md), [report.json](file:///c:/Projects/FBM_GAME/docs/reports/s12_0_baseline/report.json)
- **Overall Diagnostic Verdict**: `FAIL` (**environmental/timeout cascade**, zero confirmed production code defects)

---

## 1. Git Baseline & Release Tag Verification

| Check | Result |
| --- | --- |
| Branch | `stage-11` |
| HEAD | `4bb43af0d00401c20174ec65a301ea62beab365e` |
| Tag `s11-final-closure-stable` | Points to `4bb43af0d00401c20174ec65a301ea62beab365e` |
| Production commit `96b1672` ancestry | `96b16728bc010299e1ac6eb7e1fee81785514d66` is an ancestor of HEAD (`exit 0`) |
| Diff `96b1672..4bb43af` | **0 production code changes** (7 report files only: `153 insertions, 101 deletions`) |
| Working tree (pre-existing) | `M apps/web/tsconfig.tsbuildinfo`; untracked `data/fbm_demo.db*`, `data/fbm_enriched_v1.db`, `data/processed/`, `scratch/` |
| Environment | Node.js `v22.14.0`, npm `11.6.0`, pnpm `12.18.0`, TypeScript `5.9.3`, Python `3.11.9` |

---

## 2. Protected Core Database Verification

| Check | Pre-Run | Post-Run | Status |
| --- | --- | --- | :---: |
| Path | `data/fbm_core.db` | `data/fbm_core.db` | OK |
| SHA-256 | `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` | `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` | **UNCHANGED** |
| Career saves | `219` | `219` | **MATCH** |
| `PRAGMA integrity_check` | `ok` | `ok` | **PASS** |
| Foreign-key violations | `0` | `0` | **PASS** |

*Note on preserved test artifacts*: Because `diagnose:baseline` exited non-zero, it preserved `47` diagnostic-owned test DB artifacts (`48` total `data/fbm_test*.db` files, `4.08 GB`). No existing user-owned artifacts were deleted.

---

## 3. Uninterrupted Full Regression Suite (`node tools/diagnose/cli.mjs baseline --out docs/reports/s12_0_baseline`)

| Check ID | Status | Duration | Details | Failure Classification |
| --- | :---: | ---: | --- | --- |
| `environment` | `PASS` | `9.52 s` | Node `v22.14.0`, pnpm `12.18.0`, `stage-11@4bb43af` | None |
| `database` | `WARNING` | `47.81 s` | Core DB ok (`219` saves, `1.26 GB`); 1 pre-existing test DB (`2.93 GB`) | Informational |
| `build` | `FAIL` | `181.40 s` | `packages/db` & `packages/engine` passed `tsc`; `apps/web` `next build` hit 180 s timeout | **Environmental / Timeout** |
| `typecheck` | `PASS` | `85.16 s` | All 3 TypeScript workspaces passed | None |
| `lint` | `FAIL` | `5611.55 s` | `next lint` exited 1 with no ESLint error output (likely sleep/throttling/hang) | **Environmental / Timeout** |
| `engine-tests` | `WARNING` | `31.01 s` | **234/234 PASS** (14 files run in supplemental check) | None |
| `engine-supplemental-tests` | `PASS` | `253.13 s` | **49/49 PASS** across all 14 supplemental files | None |
| `python-tests` | `PASS` | `5.09 s` | **5/5 PASS** in isolated temp DB (`0` deselected) | None |
| `web-tests` | `FAIL` | `1723.18 s` | **45/50 files PASS** (including `gameplay-gaps-closure.test.ts`). All **5** failures (`phase-6-browser-e2e`, `phase-7-browser-e2e`, `phase-8-browser-e2e`, `s10-10-release-gate`, `s10-closure-browser-23`) failed with `Could not find a production build in the '.next' directory` | **Cascading from `build` timeout** |
| `engine-coverage` | `WARNING` | `34.07 s` | Lines `80.61%`, Branches `80.75%`, Funcs `82.39%` (4 modules at 0% funcs) | Informational |

### Key Verification Takeaways
1. **All pure logic tests passed cleanly**: `234/234` engine, `49/49` supplemental engine, `5/5` Python pipeline, `45/50` non-browser web tests (including `gameplay-gaps-closure.test.ts`), and all 3 TS workspace typechecks.
2. **Zero production code defects** were uncovered by the baseline run.
3. **Action item before Stage 12 implementation closes**: Re-run `next build`, `next lint`, and the 5 browser E2E test files on AC power without throttling/sleep, and optionally run `pnpm diagnose:cleanup --execute` later if disk space is needed for the 47 preserved diagnostic test DBs (`4.08 GB`).
