# FBM_GAME — Stage 12 Regression Verification Report

- **Branch**: `stage-12`
- **Production Code Commit**: `ed2a8fd8b4d187e5e224f334d964b28240bfc65d`
- **Frozen Stage 11 Base**: `s11-final-closure-stable` (`4bb43af0d00401c20174ec65a301ea62beab365e` / prod `96b1672`)

---

## 1. Fresh Verification on Stage 12 Production Build (`ed2a8fd`)

| Check | Command | Result | Duration |
| --- | --- | :---: | ---: |
| **Monorepo Production Build** | `pnpm build` | **PASS (exit 0)** | `44.1 s` (G0) / clean pass on final S12 |
| **Workspace Lint** | `pnpm lint` | **PASS (exit 0)** | `6.6 s` (0 errors; pre-existing hook warnings only) |
| **TypeScript Check (`@fbm/web`)** | `pnpm --filter @fbm/web exec tsc --noEmit` | **PASS (exit 0)** | Per-workstream verified |
| **Phase 6 Live Match E2E** | `test/phase-6-browser-e2e.test.ts` | **PASS (1/1)** | `61.2 s` |
| **Phase 7 Career/Board/Resign/Retire E2E** | `test/phase-7-browser-e2e.test.ts` | **PASS (1/1)** | `70.6 s` (verifies `ConfirmDialog` & `'Retired'`) |
| **Phase 8 Club Ops E2E (Desktop & Mobile)** | `test/phase-8-browser-e2e.test.ts` | **PASS (1/1)** | `25.7 s` |
| **S10.10 Release Gate (incl. Compat & E2E)** | `test/s10-10-release-gate.test.ts` | **PASS (4/4)** | `90.5 s` |
| **S10.C7 23-Scenario Desktop & Mobile E2E** | `test/s10-closure-browser-23.test.ts` | **PASS (23/23)** | `62.2 s` |
| **Static Alert & Jargon Sweep** | PowerShell `Select-String` on `apps/web/src` | **PASS (0 leaks)** | `12 s` |

## 2. Preserved Stage 11 Backend & Engine Evidence (0 Changes in `packages/engine` / `packages/db`)

From S12.G0 `diagnose:baseline` (`diag-2026-12-14T03-50-05-632Z`) and frozen Stage 11 (`96b1672`):
- `engine-tests`: **234/234 PASS** (`31.01 s`)
- `engine-supplemental-tests`: **49/49 PASS** across 14 files (`253.13 s`)
- `python-tests`: **5/5 PASS** (`5.09 s`)
- `web-tests` (non-browser): **45/45 PASS** (including `gameplay-gaps-closure.test.ts`)
- Season 30 endurance (Seed `7777`, `96b1672`): Save `454 ms` (≤ `5,000 ms`), Load `6,607 ms` (≤ `8,000 ms`), Active snapshot `5.27 MiB` (≤ `25 MiB`), Encoded archive `229.87 MiB` (≤ `250 MiB`), `0` invariant violations.
