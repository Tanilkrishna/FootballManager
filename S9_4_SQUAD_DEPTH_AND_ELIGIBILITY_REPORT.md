# S9.4 — Squad Depth and Eligibility Report

**Engine:** `SquadSelector.getPositionSuitability`  
**Service:** `apps/web/src/server/services/squad.service.ts`  
**UI:** `apps/web/src/app/career/[saveId]/squad/page.tsx` (`Squad Depth` tab)  

---

## 1. Position Suitability & Depth Calculation

`SquadService` computes `depth: { positions, alerts }` using `SquadSelector.getPositionSuitability` across tactical positions, grouping natural and secondary options while surfacing thin-depth warnings (`alerts`) for positions lacking adequate cover.

## 2. Eligibility & Readiness Signals

Alongside tactical depth, `SquadService` surfaces per-player readiness and eligibility context:
- `morale` (defaulting absent legacy morale to `70` on read)
- `sharpness` and `cumulativeFatigue`
- `loanStatus` / `loan`
- Registration eligibility via `SquadOperationsService.getRegistrationState()`

## 3. Live UI Verification

In the S9.4 browser walkthrough (`scratch/s9_4_e2e_results.json`), the **Squad Depth** tab rendered **12 tactical positions** cleanly on desktop (`1440×900`) and mobile (`390×844`) with zero horizontal overflow.
