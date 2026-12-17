# 12. Transfers, Contracts, Registration & Scouting (`packages/engine`)

## 1. Transfer Market Orchestration (`packages/engine/src/transfer/transfer-market.ts`)
`TransferMarket.processDay(currentDate, currentSeason, isWindowOpen, isDeadline)` runs daily in `FootballWorld.advanceDay()`:
1. `LoanEngine.processLoanReturns`
2. `ContractEngine.processContractExpiries`
3. `FinancialEngine.processDueInstallments`
4. `ScoutingEngine.processDay`
5. If `isWindowOpen`: `stepActiveNegotiations` → `runAiRecruitmentCycle` (every 5 days + final week + deadline day; `25` clubs, `60` on deadline) → `runAiContractRenewals` (monthly `-01`, `+15%` wage, 3y).

## 2. Valuation & Negotiation (`player-valuation.ts`, `negotiation-engine.ts`)
- **Valuation (`PlayerValuationEngine`):**
  - `ovrBase = 50000 * (ovr / 50)^4.8`
  - `potFactor = 1 + max(0, pot - ovr) * 0.035`
  - `ageFactor`: `<=20: 1.25`, `<=23: 1.20`, `<=28: 1.10`, `<=31: 0.90`, `<=33: 0.60`, `>33: 0.35`, unknown: `1.0`
  - `contractFactor`: `<=0y: 0.40`, `1y: 0.70`, `2y: 0.95`, `3y: 1.10`, `4+y: 1.20`, free agent: `0.30`
  - `repFactor = 0.70 + (sellingRep / 100) * 0.45`; `formFactor`: `-15%` injured, `-10%` `injuryProneness > 75`
  - `askingPrice`: `KEY_PLAYER: 1.45`, `FIRST_TEAM: 1.30`, `BACKUP: 1.05`, default `1.20` (`0.80` if expiring), capped by `releaseClauseEur`.
  - `calculatePlayerAge` returns `null` if DOB is missing or `"UNKNOWN"` (never fabricates).
- **Negotiation (`NegotiationEngine`):** `OFFER_SUBMITTED` → `PENDING_RESPONSE` (human seller) | `TERMS_AGREED` (`>=90%` asking or loan `wagePct>=70`/`fee>500k`) | `COUNTER_OFFER` (`65-89%` round `<3`, or `50-64%` round `<2`) | `REJECTED` (`<50%` or max rounds) → `COMPLETED` / `CANCELLED`.
- **Atomic Execution (`TransferExecutionEngine`):** Snapshots player, finances, ledger, and contract and rolls back all mutations on any error.

## 3. Contracts & Loans (`contract-engine.ts`, `loan-engine.ts`)
- **Baseline Contracts:** 1–4y, `weeklyWage = max(500, round((ovr / 50)^4 * 1500))`, ~10% release clause (`wage * 52 * 6`).
- **Contract Proposals:** `wageRatio < 0.70` → reject; `< 0.95` → counter; `ovr >= 80 && clubRep < 65 && wageRatio < 1.4` → reject.
- **Loans:** `createLoan`, `recallLoan`, `processLoanReturns` (reverts `player.clubId = parentClubId` at `endTime`).

## 4. Registration & Eligibility (`registration-engine.ts`)
- Enforces competition rules for `GB1`, `ES1`, `IT1`, `L1`, `FR1`, `CL`, `EL` (e.g., `maxSquadSize: 25` [30 `L1`], `minHomegrownPlayers: 8` [4 `ES1`], `foreignPlayerLimit: 3` `ES1`/`IT1` or `4` `FR1`, `minClubTrained: 4` `IT1`/`CL`/`EL`).
- **U21 Cutoff:** `(startYear - 21)-01-01`. Unknown DOBs require `AGE_VERIFICATION_REQUIRED` unless overridden by an HMAC-SHA256 signed `AgeVerificationOverrideRecord` (`FBM_OVERRIDE_HMAC_SECRET`, `timingSafeEqual`).
- **Homegrown Classification:** `36+` months between ages 15–21 (`CLUB_TRAINED`, `ASSOCIATION_TRAINED`, `NONE`, `UNVERIFIED`).

## 5. Scouting & Fog of War (`scouting-engine.ts`, `fog-of-war.ts`)
- Clubs start with `2–4` scouts (`rep>=80: 4`, `>=65: 3`, else `2`).
- **Fog of War (`FogOfWarEngine.maskPlayerProfile`):** For external players with `knowledgeLevel < 100`, `overallRating = null`, `potentialRating = null`, `exactAttributes = undefined`. Uncertainty spreads scale with `factor = (100 - knowledge) / 100`: `attrSpread = max(1, round(8 * factor))`, `ovrSpread = max(1, round(5 * factor))`, `potSpread = max(2, round(7 * factor))`. Pros/cons unlock at `>=40`, recommendation at `>=50`, personality traits at `>=80`.
- **Daily Progress:** Player assignment advances `round(100 / durationDays) + round(judgingAbility / 25)` per day; region assignments discover players every 3 days (`+25%` up to `80%`).
