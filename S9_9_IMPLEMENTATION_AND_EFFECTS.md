# S9.9 — Club Development, Staff & Facility Integration

**Stage:** S9.9 — Training, Staff and Facility Integration  
**Previous Baseline:** `s9-8-tactical-simulation-stable` (`d878ff58beaf312e6a8c28ab6369b42ae2e27eed`)  

---

## 1. Effect Matrix & Bounds

| System | Connected Source | Consumer | Bounded Formula & Safeguards |
| --- | --- | --- | --- |
| **Medical Facilities + Head Physio** | `infra.medicalFacilities` + `StaffEngine.computeStaffEffects().injuryRecoveryReductionPct` (`0–15%`) | `FootballWorld.advanceDay` -> `WorldCalendar.advanceDay` -> `RecoveryEngine.simulateDayRecovery` & `InjuryEngine` | `combinedMedPct = min(25, max(0, (med - 50) * 0.2) + injuryRecoveryReductionPct)`. Boosts daily condition recovery (`max 32%/day`) and deterministic 1-extra-day injury healing every `max(4, round(100/medPct))` days when `daysRemaining > 1`. Never makes injuries 0-day or impossible. |
| **Analysis Facilities + Performance Analyst** | `infra.analysisFacilities` + `StaffEngine.computeStaffEffects().matchPrepInsightLevel` (`0–100`) | `MatchdayService.getOpponentReport` -> `OpponentIntelGenerator.generateBriefing` | `knowledgeLevel = min(95, baseKnowledge + round((insightLevel/100) * 25))`. Improves pre-match tactical intelligence while preserving Fog of War (`<= 95`, never leaking exact `100` attributes). |
| **Scouting Network** | `infra.scoutingNetworkLevel` | `FootballWorld.advanceDay` -> `TransferMarket.processDay` -> `ScoutingEngine.processDay` | `scoutingSpeedBonusPct = min(40, max(0, (level - 50) * 0.4))`. Scales daily scouting knowledge gain by `(1 + bonusPct/100)`. |
| **Training, Youth & Coaching Staff** | `TrainingEngine.processClubDailyTraining`, `YouthAcademyEngine` | `FootballWorld` daily club org tick | Verified existing consumption of `infra` and `staffEffects` with age/potential caps. |

## 2. Frontend Integration
- `InfrastructureService.getInfrastructureState()` computes `activeEffects` (`medicalRecoveryBonusPct`, `injuryRecoveryReductionPct`, `matchPrepInsightLevel`, `scoutingSpeedBonusPct`) and `apps/web/src/app/career/[saveId]/infrastructure/page.tsx` displays them clearly.

## 3. Regression Verification
- `@fbm/engine` build: **PASS** (exit 0)
- `@fbm/web` TypeScript check: **PASS** (exit 0)
- `apps/web/test/s9-9-club-development.test.ts`: **5/5 PASS**
