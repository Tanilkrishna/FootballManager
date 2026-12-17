# S8.3 Economic Reconciliation Report — FBM_GAME

**Stage:** S8.3.4 Part B & C — Economic Reconciliation & Preseason Squad Readiness  
**Date:** 2026-12-06

---

## 1. Multi-Seed 10-Season & 30-Season Cash Trajectory

| Seed | Seasons | Opening / S0 Baseline | Closing Combined Cash (119 Clubs) | Avg Annual Net Accumulation | Completed Transfers | Free-Agent Signings | Renewal Success Rate |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| S8 Baseline | 10 | ~€2.0B (est.) | €35.93B | ~€3.39B/yr | — | — | — |
| `1337` (S8.3) | 10 | ~€2.0B (est.) | **€22.12B** (`22,123,700,776`) | ~€2.01B/yr | 1,314 | 1,074 | 69.5% (`34,217 / 49,269`) |
| `4242` (S8.3) | 10 | ~€2.0B (est.) | **€21.21B** (`21,207,119,780`) | ~€1.92B/yr | 1,775 (S1–S10) | 1,075 (S1–S10) | 68.6% (`32,604 / 47,521`) |
| `7777` (S8.3) | 30 | ~€2.0B (est.) | **€91.12B** (`91,120,830,023`) | ~€2.97B/yr | — | — | — |

### External vs Internal Flow Assessment
- **External Inflows:** Matchday gate receipts, monthly sponsorship installments, monthly broadcasting distributions, season ticket sales.
- **External Outflows:** Weekly player payroll (`WAGE_PAYMENT`), weekly staff payroll, monthly stadium & facility maintenance (`MISC`), scheduled debt servicing, agent fees (`5%`), signing bonuses.
- **Internal Club-to-Club Flows:** Transfer fees and loan fees (zero-sum across the 119-club ecosystem).
- **Assessment:** S8.2/S8.3 revenue and 2x maintenance calibration reduced 10-season aggregate cash by **~38–41%** (`€35.93B` -> `€21.21B–€22.12B`), and affordability rejections (`15,052` on Seed `1337`; `14,917` on Seed `4242`) confirm that wage/budget discipline is actively binding rather than unconstrained. However, net external cash still grows at **~€1.9B–€2.0B/year** over 10 seasons (and ~€2.97B/year over 30 seasons on Seed `7777`) because top-tier commercial/broadcasting revenues exceed player wage inflation and 2x facility upkeep.

---

## 2. Preseason Squad Readiness (`CLUB_SQUAD_SHORTAGE` Observations)

- **Observation:** `invariants.mjs` logged `42` `GAME_BALANCE_OBSERVATION` (`CLUB_SQUAD_SHORTAGE`) entries across 10 seasons on Seed `1337` and `7` across 10 seasons on Seed `4242`, predominantly `GKs=0` on `07-01` (summer contract-expiry rollover).
- **Mechanism:** When a club's expiring GK contract terminates on `06-30`, `invariants.mjs` checks squad counts on `07-01` before the summer transfer window's AI recruitment/free-agent cycles complete.
- **Impact:** **Zero** competitive fixtures were postponed, cancelled, abandoned, or played with synthetic fallback players across all 10-season (`1337`, `4242`) and 30-season (`7777`) runs (`0 / 133,868` total matches across the three final runs).
