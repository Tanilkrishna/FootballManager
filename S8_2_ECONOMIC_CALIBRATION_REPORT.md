# S8.2 Economic Calibration Report — FBM_GAME

**Stage:** S8.2 — Ecosystem Reliability, Economic Equilibrium & Endurance Closure  
**Date:** 2026-12-05

---

## 1. Objective

S8.1 left unresolved aggregate cash inflation of approximately **€3.1B/year** (~€31.46B+ by Season 10). S8.2.2 calibrated club revenues and operating maintenance costs to curb aggregate cash growth while preserving club solvency, wage sustainability, and transfer activity.

---

## 2. Calibration Changes Implemented

1. **`packages/engine/src/club/club-org-hydrator.ts`**
   - Ticket pricing adjusted to `12 + (rep - 40) * 0.52`.
   - Annual sponsorship revenue calibrated to `rep^2 * 1050 * tierMult`.
   - Annual broadcasting revenue calibrated to `rep^2 * 1650 * tierMult`.
2. **`packages/engine/src/club/organization-finance-engine.ts`**
   - Evaluated 4x maintenance (`*10`, `*1400`), which constrained Season 10 Seed `7777` cash to `€18.60B` (`diag-2026-12-05T02-42-23-807Z`) but caused `106` clubs to hit `overWage` in Season 1.
   - Tuned to **2x maintenance** (`effectiveCap * 5 + facilityScore * 700`) with `0.72` wage pool ratio.

---

## 3. Observed Macroeconomic Trajectory

| Metric | S8 Baseline (10 Seasons) | S8.2 Seed `4242` (S4) | S8.2 Seed `4242` (S6) | S8.2 Seed `4242` (S10) | S8.2 Seed `7777` (S9) | S8.2 Seed `7777` (S22) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Combined Club Cash (119 clubs) | €35.93B | €6.96B | €11.81B | **€21.96B** | **€19.50B** | €66.07B |
| Reduction vs S8 10-Season (€35.93B) | — | — | — | **-38.9%** | **-45.7%** (at S9) | — |

### Market Activity Observed (Seed `4242`, Seasons 5–10, `diag-2026-12-05T05-01-23-184Z`)
- **Contract renewals:** `26,687` attempts, `26,613` succeeded, `74` rejected due to affordability.
- **Free-agent signings:** `458`
- **Completed transfers:** `1,308`
- **Expired contracts:** `970`

### Trade-offs Observed
- Aggregate 10-season cash growth dropped by **~39%** (`€35.93B` -> `€21.96B` on Seed `4242`), though long-term net cash accumulation still remains positive (~€2.2B/year over 10 seasons, reaching `€66.07B` by Season 22 on Seed `7777`).
- Tighter Season 1 budgets caused `packages/engine/test/transfer-validation.test.ts` (`Phase 4.1 Audit 5`) to record `22` Season 1 transfers vs the legacy assertion of `>= 25`.
