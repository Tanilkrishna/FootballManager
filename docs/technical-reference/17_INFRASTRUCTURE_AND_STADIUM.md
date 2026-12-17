# 17. Infrastructure & Stadium Operations (`packages/engine/src/club/infrastructure-engine.ts`)

## 1. Facility Ratings & Costs
- **Hydration (`ClubOrgHydrator.ensureClubInitialized`):** Initializes baseline facility ratings (`rep * 0.78..0.90`) and stadium capacity (`max(2500, rep * 450)` if not overridden by DB stadium).
- **Cost Formulas:**
  - Facility upgrade: `round((currentLevel * 28000 + 250000) * (delta / 5))`.
  - Stadium expansion: `requestedSeats * 1800`.

## 2. Construction Projects & Board Requests (`submitBoardRequest`)
- **Validation Guards:** Rejects if `outstandingObligations` pending `> 0`, `boardConfidence < 40`, or cash reserve floor would be breached.
- **Durations & Penalties:**
  - Facility upgrades take **45 days** (`processProjectCompletions`).
  - Stadium expansions take **90 days** and apply a temporary construction capacity penalty of `min(12% of baseCapacity, 50% of requestedSeats)`.
- **Effective Capacity (`getEffectiveStadiumCapacity`):** `baseCapacity + completedExpansions - activeConstructionPenalty`.
- **AI Club Operations (`processMonthlyAIClubOperations`):** AI clubs autonomously evaluate and initiate facility/stadium upgrades on the 1st of each month (`-01`).
