# FBM_GAME — S8.1: Long-Term Football Ecosystem Stabilization Report

**Generated:** 2026-12-05  
**Technical Readiness Verdict:** **PASS**  
**Gameplay Readiness Verdict:** **PASS WITH LIMITATIONS** (10/10 consecutive complete seasons verified on seed `1337`; seed `4242` completed 5/5 + Season 7 after a 1-club dip in Season 6; 20–30 season runs not executed; aggregate club cash still grows ~€3.1B/season)

---

## 1. Confirmed Club-Level Root Causes & Implemented Fixes

Inspection of the isolated S8 Run C checkpoint (`fbm_test_diag_sim_1796371595320.db`) and SQLite transaction archives identified the exact causal chains behind every S8 failure:

1. **Burnley (`1132`) 4-Player Collapse & Wage-Budget Lock (`FBM-S8-001`, `FBM-S8-004`):**
   - `committedWeeklyWagesEur` drifted across **26 of 119 clubs** due to loan/expiry/retirement edge cases: Burnley (`1132`) had **`committedWeeklyWagesEur = €1,810,387/wk`** while its 2 actual active contracts summed to **`€5,953/wk`** (and Club `1003` had `€0` committed vs `€534,211/wk` actual).
   - **Fix:** Added authoritative `FinancialEngine.reconcileWageCommitments(activeContracts, activeLoans)` in [financial-engine.ts](file:///c:/Projects/FBM_GAME/packages/engine/src/transfer/financial-engine.ts), invoked on contract expiries, loan returns ([transfer-market.ts](file:///c:/Projects/FBM_GAME/packages/engine/src/transfer/transfer-market.ts)), and annual retirements ([football-world.ts](file:///c:/Projects/FBM_GAME/packages/engine/src/world/football-world.ts)).

2. **Auxerre (`290`, 236 players) & Nantes (`995`, 288 players) Squad Bloat (`FBM-S8-002`):**
   - `RecruitmentEngine.analyzeSquadGaps()` emitted `HIGH`/`LOW` depth and quality gaps regardless of total squad size, and `runAiContractRenewals()` renewed surplus players indefinitely (Auxerre renewed 140 players on `2035-01-01`).
   - **Fix:** Added soft/hard squad-size guards (`34`/`38`, allowing only `GK < 2` above 38) in [recruitment-engine.ts](file:///c:/Projects/FBM_GAME/packages/engine/src/transfer/recruitment-engine.ts), capped active pending offers at 3, prioritized `GK` gaps exclusively when `gkCount < 2`, and added surplus non-renewal (`size > 28`) + tighter renewal cutoff in [transfer-market.ts](file:///c:/Projects/FBM_GAME/packages/engine/src/transfer/transfer-market.ts).

3. **Goalkeeper Supply, Youth Nationality & Registration Sync (`FBM-S8-003`):**
   - `YouthAcademyEngine.runAnnualYouthIntake()` used `(club as any).country || 'England'`, generating `'England'` (non-EU) youth for `FR1`/`ES1`/`IT1`/`L1` clubs and causing `Club 417` (`FR1`) to hit its 4-player non-EU cap in Season 5.
   - `runAiShortageFreeAgentCycle()` checked raw `squad.length >= 16` instead of `eligibleCount >= 16`, and `promoteAcademyPlayer()` did not sync `RegistrationEngine.autoRegisterSquad()`.
   - **Fix:** Mapped youth nationality to competition country and balanced `YOUTH_POSITIONS` (`2/14` GK) + GK promotion up to squad size 32 in [youth-academy-engine.ts](file:///c:/Projects/FBM_GAME/packages/engine/src/club/youth-academy-engine.ts); added `foreignPlayerLimit` filtering to `runAiRecruitmentCycle()`, `eligibleCount` checks to `runAiShortageFreeAgentCycle()`, and `autoRegisterSquad()` on AI free-agent signings and academy promotions.

4. **Economic Reconciliation & Calibration (`FBM-S8-005`):**
   - Reconciled 9 seasons of `career_transaction_archives` (zero duplicate transactions): **+€83.127B** external inflows (`MATCHDAY_INCOME` €36.312B, `PRIZE_MONEY` €31.945B, `SPONSORSHIP` €14.870B) vs **-€50.234B** external outflows (`WAGE_PAYMENT` €37.296B, `SIGNING_BONUS` €8.587B, `MISC` €4.164B, `AGENT_FEE` €0.187B); `TRANSFER_FEE` & `LOAN_FEE` netted to **€0.000B**.
   - **Fix:** Moderated `sponsorshipAnnualEur` (`2200 -> 1350`), `broadcastingAnnualEur` (`3600 -> 2200`), and `ticketPriceEur` (~24% reduction) in [club-org-hydrator.ts](file:///c:/Projects/FBM_GAME/packages/engine/src/club/club-org-hydrator.ts). Season 5 combined cash dropped from **€20.33B** to **€15.28B** (seed 1337).

5. **Application Defects (`FBM-S8-007` through `FBM-S8-011`):**
   - **`TacticsService.updateTactics()`:** Extracted pure `resolveOrInitHumanLineup()` in [tactics.service.ts](file:///c:/Projects/FBM_GAME/apps/web/src/server/services/tactics.service.ts) so `updateTactics()` operates on the same authoritative `world` instance while keeping `GET /tactics` read-only.
   - **`MatchPreparation` Version Conflict:** Fixed `saveMatchPreparation()` in [repository.ts](file:///c:/Projects/FBM_GAME/packages/db/src/repository.ts) to insert `version = 2` when saving a draft with `expectedVersion = 1` and no existing DB row.
   - **Web TypeScript (`tsc --noEmit`):** Fixed all 11 errors across `tactics.service.ts`, `persistence-optimization-s7-sqlite.test.ts`, and `s8-persistence-safety.test.ts` (**0 errors**).
   - **Unsafe Python Test:** Isolated `test_datapack_import_export` in [test_pipeline.py](file:///c:/Projects/FBM_GAME/apps/pipeline/tests/test_pipeline.py) to a `tmp_path` copy (**5/5 pytest passed**).
   - **ESLint:** Confirmed `eslint` / `eslint-config-next` are not installed in `@fbm/web` (documented without adding dependencies).

---

## 2. Multi-Season Endurance Results

| Gate / Run | Seed | Seasons Completed | Matches Completed | Postponed | Violations | Squad Min–Max | Active Snap | Archive Logical |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Gate B** | `4242` | **5 / 5** | 13,660 / 13,660 | 0 | **0** | 16–29 | 27.12 MiB | 169.62 MiB |
| **Gate C (S1–S10)** | `1337` | **10 / 10** | 27,320 / 27,320 | **0** | **0** | **16–29** | **45.93 MiB** | **352.85 MiB** |
| **Gate D (S6–S7)** | `4242` | S6: 2700/2732, S7: 2732/2732 | 5,432 / 5,464 | S6: 32 (`366`), S7: 0 | 1 (S6) | — | 34.44 MiB | 238.80 MiB |
| **Gates E & F (20–30s)** | — | Not executed | — | — | — | — | — | — |

- **Gate C (Seed `1337` Season 10):** `clubsOver34: 0`, `clubsUnder16: 0`, `totalClubBalanceEur: €34.01B`, `physicalDb: 840.47 MiB`, SQLite reload `match: true` (`loadMs: 7,593 ms`, `saveMs: 18,332 ms`, `ordinarySaveMs: 16,978 ms`), Peak RSS `390.74 MB`.

---

## 3. Regression & Build Verification

- **Engine Configured Tests:** **199 / 199 PASS**
- **Engine Supplemental + S8.1 Gate A ([s8-1-ecosystem-stabilization.test.ts](file:///c:/Projects/FBM_GAME/packages/engine/test/s8-1-ecosystem-stabilization.test.ts)):** **23 / 23 PASS** (19 supplemental + 4 S8.1)
- **Python Pipeline Tests (`test_pipeline.py`):** **5 / 5 PASS** (isolated)
- **Web TypeScript (`tsc --noEmit`):** **0 errors (PASS)**
- **Web Production Build (`next build`):** **Compiled successfully**
- **Phase 5.5.2 Matchday Preparation:** **5 / 5 suites PASS**
- **Stage 5 Career E2E:** Subtest 1 (full career loop + `TacticsService`) **PASS**; Subtest 2 (injured/suspended starter check) **FAIL** (pre-existing).
- **Protected Core DB (`data/fbm_core.db`):** SHA-256 unchanged (`23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`), **219 saves intact**.
