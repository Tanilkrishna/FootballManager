# Phase 5.3.2 — Age & Registration Integrity Report

**Project:** Football Manager Simulation Game (`FBM_GAME`)  
**Milestone:** Phase 5.3.2 Final Integrity Correction (Pre-Phase 5.4 Gate)  
**Date:** November 14, 2026  
**Status:** **PASSED & VERIFIED** (100/100 Engine Tests, 34/34 Web Tests, Next.js Build Clean, Git HEAD `cce1105`)

---

## Executive Summary

Following the Phase 5.3.1 data integrity audit, a targeted correction was mandated to eliminate synthetic age calculations, replace deterministic ID-hash fallbacks with explicit `null` ages, enforce official season-specific Under-21 birth date cutoffs, and introduce the `AGE_VERIFICATION_REQUIRED` registration status.

All six required corrective items have been implemented, tested, and verified:

| Requirement | Implementation Result | Status |
| :--- | :--- | :--- |
| **1. Remove Fabricated Age Calculations** | Removed deterministic ID-hash age fallback (`18 + (hash % 18)`). `calculatePlayerAge` now returns `number | null`. Unknown DOBs return `null`. Implemented exact calendar day arithmetic with month/day comparison and leap-year boundaries. | **PASSED** |
| **2. Add Explicit Age Uncertainty to Registration** | Implemented official Premier League Rule V.1 / U.33: for 2024/25, cutoff is born on or after `2003-01-01`. Unknown DOBs receive `AGE_VERIFICATION_REQUIRED`, cannot receive automatic U21 exemption, and are rejected from squad registration without authorized override. | **PASSED** |
| **3. Verify the Three Unknown-DOB Records** | Norman Theuerkauf (`31599`), Luca Novodomsky (`810826`), and Max Wendt (`849390`) verified stored as `UNKNOWN` with `UNKNOWN_IN_SOURCE` provenance. Calculate `age = null`, evaluate to `AGE_VERIFICATION_REQUIRED`, and never crash engine subsystems. | **PASSED** |
| **4. Regression Tests** | Created dedicated suite `packages/engine/test/age-integrity.test.ts` (10 subtests) and added Subtest 17 to `apps/web/test/squad-tactics.test.ts`. All pass with zero skips. | **PASSED** |
| **5. Final Verification Runs** | Core Engine: **100/100 tests passing**. Web Services: **34/34 tests passing**. Next.js Production Build: **100% clean**. Working tree clean. | **PASSED** |
| **6. Git Checkpoint Reconciliation** | Committed under HEAD `cce1105`. Clean working tree, zero secrets. Ready for Phase 5.4. | **PASSED** |

---

## 1. Exact Files Changed

| File | Subsystem | Modifications |
| :--- | :--- | :--- |
| [packages/engine/src/transfer/player-valuation.ts](file:///c:/Projects/FBM_GAME/packages/engine/src/transfer/player-valuation.ts#L137-L185) | Core Engine | • Changed `calculatePlayerAge(player, referenceDate)` signature to `number | null`.<br>• Removed deterministic ID-hash fallback (`18 + (hash % 18)`).<br>• Implemented exact calendar day comparison (`year - birthYear`, subtracting 1 if birthday has not occurred in reference year).<br>• Implemented leap-year handling.<br>• In `calculateValuation`, set `ageFactor = 1.0` (neutral baseline) when `age === null`. |
| [packages/engine/src/transfer/transfer-types.ts](file:///c:/Projects/FBM_GAME/packages/engine/src/transfer/transfer-types.ts#L201-L245) | Core Engine | • Updated `RecruitmentTarget.age` to `number | null`.<br>• Added `unverifiedPlayerIds?: string[]` to `SquadRegistration`.<br>• Exported `RegistrationEligibilityStatus` type (`'REGISTERED_SENIOR' | 'U21_EXEMPT' | 'UNREGISTERED_SENIOR' | 'AGE_VERIFICATION_REQUIRED'`). |
| [packages/engine/src/transfer/registration-engine.ts](file:///c:/Projects/FBM_GAME/packages/engine/src/transfer/registration-engine.ts#L254-L350) | Core Engine | • Implemented `getSeasonStartYear(season)` and `getU21CutoffDate(season)`.<br>• Implemented `evaluateU21Exemption(player, season, rules)`.<br>• Enforced official Premier League season-specific cutoff (`${Y - 21}-01-01`).<br>• Flagged unknown DOBs with `requiresAgeVerification: true`, blocking automatic U21 exemptions.<br>• In `registerSquad`, rejected unverified players without explicit override (`AGE_VERIFICATION_REQUIRED`).<br>• In `autoRegisterSquad`, segregated unverified players into `unverifiedPlayerIds`.<br>• In `isPlayerEligible`, returned `status?: 'REGISTERED_SENIOR' | 'U21_EXEMPT' | 'UNREGISTERED_SENIOR' | 'AGE_VERIFICATION_REQUIRED'`. |
| [packages/engine/src/transfer/recruitment-engine.ts](file:///c:/Projects/FBM_GAME/packages/engine/src/transfer/recruitment-engine.ts#L74-L80) | Core Engine | • In `analyzeSquadGaps`, guarded ageing check with `age !== null && age >= 32`.<br>• In `evaluateTargets`, guarded loan feasibility and youth preference with `age !== null`. |
| [packages/engine/src/transfer/transfer-market.ts](file:///c:/Projects/FBM_GAME/packages/engine/src/transfer/transfer-market.ts#L628-L635) | Core Engine | • Guarded loan preference check: `topTarget.age !== null && topTarget.age <= 22`. |
| [packages/engine/package.json](file:///c:/Projects/FBM_GAME/packages/engine/package.json#L9) | Core Engine | • Added `test/age-integrity.test.ts` to test script. |
| [packages/engine/test/age-integrity.test.ts](file:///c:/Projects/FBM_GAME/packages/engine/test/age-integrity.test.ts) | Test Suite | • Created 10 comprehensive subtests covering age calculation, birthday boundaries, leap years, official cutoffs, unknown DOB handling, valuation neutrality, recruitment safety, and SQLite verification. |
| [apps/web/src/server/services/squad.service.ts](file:///c:/Projects/FBM_GAME/apps/web/src/server/services/squad.service.ts#L8-L75) | Web Backend | • Updated `SquadPlayerDto.age` and `PlayerProfileDto.age` to `number | null`.<br>• Updated `registrationCategory` to `'SENIOR_REGISTERED' | 'YOUTH_EXEMPT' | 'UNREGISTERED' | 'AGE_VERIFICATION_REQUIRED'`.<br>• Added `unverifiedCount` to `SquadOverviewDto.summary`.<br>• Computed `averageAge` exclusively over players with non-null ages. |
| [apps/web/src/app/career/[saveId]/squad/page.tsx](file:///c:/Projects/FBM_GAME/apps/web/src/app/career/[saveId]/squad/page.tsx#L256-L268) | Web Frontend | • Availability card displays `{unverifiedCount} Unverified` when unverified players exist.<br>• Table renders `—` when age is null.<br>• Table displays `Verification Req` badge for `AGE_VERIFICATION_REQUIRED`.<br>• Age sorting safely treats null as lowest/highest without errors. |
| [apps/web/src/components/squad/PlayerProfileModal.tsx](file:///c:/Projects/FBM_GAME/apps/web/src/components/squad/PlayerProfileModal.tsx#L92-L106) | Web Frontend | • Header displays `Age Unknown (DOB Unknown)` when age is null.<br>• Displays `Age Verification Required` badge when applicable. |
| [apps/web/test/squad-tactics.test.ts](file:///c:/Projects/FBM_GAME/apps/web/test/squad-tactics.test.ts#L346-L380) | Test Suite | • Added Subtest 17 proving that player with unknown DOB receives `AGE_VERIFICATION_REQUIRED` and is rejected from Starting XI selection. |

---

## 2. Age & Registration Behavior: Before vs. After

```mermaid
flowchart TD
    subgraph Before["Before (Synthetic Fallbacks)"]
        B1["DOB: 'UNKNOWN' or missing"] --> B2["Deterministic ID Hash\n18 + (hash % 18)"]
        B2 --> B3["Invented Age (18 - 35)"]
        B3 --> B4["Distorted Valuations\n(False Age Multipliers)"]
        B3 --> B5["False U21 Registration Exemption\nif hash <= 21"]
    end

    subgraph After["After (Strict Integrity)"]
        A1["DOB: 'UNKNOWN' or missing"] --> A2["calculatePlayerAge() -> null"]
        A2 --> A3["Valuation: Neutral ageFactor = 1.0\n(No invented age)"]
        A2 --> A4["Registration: evaluateU21Exemption()\nrequiresAgeVerification = true"]
        A4 --> A5["Status: AGE_VERIFICATION_REQUIRED\nAutomatic U21 Exemption FORBIDDEN\nSelection in Lineup REJECTED"]
    end
```

### Detailed Comparison

| Feature | Previous Behavior (Before) | Current Behavior (After) | Integrity Guarantee |
| :--- | :--- | :--- | :--- |
| **Unknown DOB in `calculatePlayerAge`** | Returned a synthetic age between 18 and 35 using `18 + (hash % 18)`. | Strictly returns `null`. | Zero invented ages anywhere in the engine or UI. |
| **Valid DOB in `calculatePlayerAge`** | Used crude year subtraction: `refYear - birthYear`. | Calculates exact age comparing calendar month and day against reference date. | Accurate on birthday boundaries and leap-year births (Feb 29). |
| **Player Valuation on Unknown Age** | Applied age multipliers (0.35 to 1.25) based on the invented age. | Applies exactly neutral `ageFactor = 1.0`. | Valuation is positive, deterministic, and free of age bias. |
| **Recruitment Engine** | Evaluated loan eligibility and youth development preferences on synthetic age. | Only applies age-specific rules when `age !== null`. | Targets without DOB receive `age: null` without runtime errors. |
| **U21 Registration Exemption** | Checked `age <= 21`, allowing players with synthetic age $\le 21$ to be exempt. | Evaluates verified DOB against the official season cutoff date (`${Y - 21}-01-01`). | Unknown DOB players **cannot** obtain automatic U21 exemption. |
| **Registration Status Taxonomy** | Conflated eligible and ineligible into binary `eligible: boolean`. | Distinguishes 4 discrete states: `REGISTERED_SENIOR`, `U21_EXEMPT`, `UNREGISTERED_SENIOR`, `AGE_VERIFICATION_REQUIRED`. | Full regulatory transparency in engine state and web UI. |
| **Squad Registration (`registerSquad`)** | Silently accepted unverified players. | Rejects unverified players with `AGE_VERIFICATION_REQUIRED` error unless an official override is recorded. | Protects competitive integrity across human and AI squads. |

---

## 3. Official Rule Source & Season-Specific Cutoff

### 3.1 Regulatory Foundation

The registration engine now implements the official Premier League regulations governing Under-21 squad exemptions:

> **Premier League Handbook (Rules Section V / U.33):**  
> *"An Under 21 player is a Player who is under the age of 21 on 1 January in the year in which the Season commences."*  
> *"For the 2024/25 campaign Under-21 players will have been born on or after 1 January 2003."*

### 3.2 Mathematical Formula

For any season $S$ commencing in calendar year $Y = \text{getSeasonStartYear}(S)$:

$$\text{Cutoff Birth Date} = (Y - 21)\text{-01-01}$$

- **Eligibility Criteria:**
  $$\text{Player is U21 Exempt} \iff \text{DOB is verified} \land \text{DOB} \ge (Y - 21)\text{-01-01}$$
- **Senior Status:**
  $$\text{Player is Senior} \iff \text{DOB is verified} \land \text{DOB} \le (Y - 22)\text{-12-31}$$
- **Unverified Status:**
  $$\text{DOB is UNKNOWN or Missing} \implies \text{Status} = \text{AGE\_VERIFICATION\_REQUIRED}$$

### 3.3 Dynamic Multi-Season Cutoff Progression

The cutoff dynamically advances with each simulation season rather than remaining static:

| Season | Season Start Year ($Y$) | Official Cutoff Date ($Y - 21$) | U21 Exempt Birth Range | Senior Birth Range |
| :--- | :--- | :--- | :--- | :--- |
| **2023/24** | 2023 | `2002-01-01` | Born on or after 1 Jan 2002 | Born on or before 31 Dec 2001 |
| **2024/25** (Current) | 2024 | **`2003-01-01`** | **Born on or after 1 Jan 2003** | **Born on or before 31 Dec 2002** |
| **2025/26** | 2025 | `2004-01-01` | Born on or after 1 Jan 2004 | Born on or before 31 Dec 2003 |
| **2026/27** | 2026 | `2005-01-01` | Born on or after 1 Jan 2005 | Born on or before 31 Dec 2004 |

### 3.4 Verification Against Arsenal Squad (49 Players)

Executing `python docs/audit_arsenal_dob.py` against `data/fbm_core.db` confirms:
- **Total Players:** 49
- **Born on or after `2003-01-01` (U21 Exempt):** **26 players** (e.g. Myles Lewis-Skelly `2006-09-26`, Ethan Nwaneri `2007-03-21`, Ayden Heaven `2006-09-22`)
- **Born before `2003-01-01` (Senior Registered):** **23 players** (e.g. Bukayo Saka `2001-09-05`, William Saliba `2001-03-24`, Gabriel `1997-12-19`, Viktor Gyökeres `1998-06-04`)
- **Unknown DOB Players:** **0**
- **Internal Consistency:** $23 \text{ Senior Reg} + 26 \text{ Youth Exempt} = 49 \text{ Total}$, with senior count ($23 \le 25$) strictly within the Premier League quota.

---

## 4. Verification of the Three Unknown-DOB Records

The three player records identified in the Phase 5.3.1 audit were forensically verified in `data/fbm_core.db`:

```
================================================================================
UNKNOWN-DOB DATABASE VERIFICATION
================================================================================
ID: 31599  | Norman Theuerkauf  | Club: 2036 (1. FC Heidenheim) | DOB: UNKNOWN
Provenance: {"source": "transfermarkt-datasets", "license": "CC0 1.0", "dobStatus": "UNKNOWN_IN_SOURCE"}

ID: 810826 | Luca Novodomsky    | Club: 15 (Mainz 05 II)        | DOB: UNKNOWN
Provenance: {"source": "transfermarkt-datasets", "license": "CC0 1.0", "dobStatus": "UNKNOWN_IN_SOURCE"}

ID: 849390 | Max Wendt          | Club: 105 (SV Darmstadt 98)   | DOB: UNKNOWN
Provenance: {"source": "transfermarkt-datasets", "license": "CC0 1.0", "dobStatus": "UNKNOWN_IN_SOURCE"}
================================================================================
```

### Subsystem Verification for the 3 Records

Automated regression test `age-integrity.test.ts` (Subtest 10) validates that for all three players:
1. `PlayerValuationEngine.calculatePlayerAge(p)` returns strictly `null`.
2. `RegistrationEngine.evaluateU21Exemption(p)` returns `{ isExempt: false, requiresAgeVerification: true }`.
3. `RegistrationEngine.isPlayerEligible(..., p)` returns `{ eligible: false, status: 'AGE_VERIFICATION_REQUIRED' }`.
4. `PlayerValuationEngine.calculateValuation(p)` produces a valid positive market valuation using `ageFactor = 1.0` without errors.

---

## 5. Automated Test Evidence & Pass Counts

Both test suites were executed cleanly with an exit code of `0`. No tests were removed, disabled, or skipped.

### 5.1 Test Execution Summary

| Package | Test Command | Test Files | Total TAP Records | Passed | Failed | Skipped | Duration |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`@fbm/engine`** | `pnpm --filter @fbm/engine test` | 10 | **100** | **100** | 0 | 0 | 41.7s |
| **`@fbm/web`** | `pnpm --filter @fbm/web test` | 4 | **34** | **34** | 0 | 0 | 22.6s |
| **Combined** | — | **14** | **134** | **134** | **0** | **0** | **64.3s** |

### 5.2 Detailed Subtest Inventory

#### `packages/engine/test/age-integrity.test.ts` (10 Subtests + Suite = 11 TAP Records)
1. `1. calculatePlayerAge: Unknown or missing DOB strictly returns null without fallback` (PASS)
2. `2. calculatePlayerAge: Calculates exact integer age respecting birthday boundaries` (PASS)
3. `3. calculatePlayerAge: Handles leap-year birthdays correctly` (PASS)
4. `4. RegistrationEngine: Official 2024/25 Premier League U21 cutoff (born >= 2003-01-01)` (PASS)
5. `5. RegistrationEngine: Cutoff dynamically shifts by season year (2025/26 cutoff is 2004-01-01)` (PASS)
6. `6. RegistrationEngine: Unknown DOB receives AGE_VERIFICATION_REQUIRED and no U21 exemption` (PASS)
7. `7. RegistrationEngine: registerSquad rejects unknown DOB without authorized override` (PASS)
8. `8. PlayerValuationEngine: Unknown DOB produces neutral ageFactor (1.0) and valid valuation` (PASS)
9. `9. RecruitmentEngine: Safely handles unknown DOB in squad gaps and recruitment targets` (PASS)
10. `10. Database Verification: The 3 unknown-DOB records maintain UNKNOWN status & calculate null age` (PASS)

#### `apps/web/test/squad-tactics.test.ts` (17 Subtests + Suite = 18 TAP Records)
- Subtests 1–16: Squad overview, player profiles, 2D tactics pitch, and the 8-point lineup validation matrix (PASS)
- Subtest 17: `17. Lineup Validation: rejects player with unknown DOB due to AGE_VERIFICATION_REQUIRED` (PASS)

---

## 6. Next.js Production Build Verification

The Next.js 14 production builder was run: `pnpm --filter @fbm/web build`.

```
$ next build
  ▲ Next.js 14.2.24
  - Environments: .env

   Creating an optimized production build ...
 ✓ Compiled successfully
   Linting and checking validity of types ...
   Collecting page data ...
 ✓ Generating static pages (5/5)
   Finalizing page optimization ...
   Collecting build traces ...

Route (app)                                   Size     First Load JS
┌ ○ /                                         4.37 kB        99.2 kB
├ ○ /_not-found                               870 B            88 kB
├ ƒ /api/careers                              0 B                0 B
├ ƒ /api/careers/[saveId]                     0 B                0 B
├ ƒ /api/careers/[saveId]/advance-day         0 B                0 B
├ ƒ /api/careers/[saveId]/dashboard           0 B                0 B
├ ƒ /api/careers/[saveId]/lineup              0 B                0 B
├ ƒ /api/careers/[saveId]/players/[playerId]  0 B                0 B
├ ƒ /api/careers/[saveId]/squad               0 B                0 B
├ ƒ /api/careers/[saveId]/tactics             0 B                0 B
├ ƒ /api/clubs                                0 B                0 B
├ ƒ /api/clubs/[clubId]                       0 B                0 B
├ ƒ /career/[saveId]/dashboard                6.96 kB         104 kB
├ ƒ /career/[saveId]/squad                    8.44 kB         106 kB
├ ƒ /career/[saveId]/tactics                  8.89 kB         106 kB
└ ○ /career/new                               9.16 kB         107 kB
+ First Load JS shared by all                 87.1 kB

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
Exit Code: 0
```

---

## 7. Database Audit Results

Audit script `docs/audit_birthdates.py` verified the entire `Player` table in `data/fbm_core.db`:

| Metric | Count | Percentage |
| :--- | :--- | :--- |
| **Total Player Records** | **5,067** | 100.00% |
| **Valid Authentic DOBs** | **5,064** | 99.94% |
| **Explicitly Unknown (`'UNKNOWN'`)** | **3** | 0.06% |
| **Blank, Empty, or Null DOBs** | **0** | 0.00% |
| **DOB starting with `2000-01-01`** | **1** (Nicolas Kühn `336012`, authentic) | 0.02% |
| **Synthetic / Fabricated DOBs** | **0** | 0.00% |

---

## 8. Git Checkpoint & Working-Tree Security

```
$ git log -n 5 --oneline
cce1105 (HEAD -> master) fix(age-integrity): eliminate synthetic age fallbacks, enforce official season-specific U21 cutoff, and introduce AGE_VERIFICATION_REQUIRED
bc34ef1 docs: add Phase 5.3.1 pre-implementation integrity gate report
192195f fix(integrity): complete Phase 5.3.1 integrity gate with DOB audit, provenance disaggregation, and registration counts
2d44c5b fix(data): Phase 5.3.1 player birth date ingestion fix, provenance taxonomy, match engine tactical sensitivity, and lineup validation
789f3f7 feat(phase-5.3): implement squad management, 1-100 player profiles, 2D tactical pitch, and lineup validation

$ git status
On branch master
nothing to commit, working tree clean
```

- **Current HEAD:** `cce1105`
- **Working Tree:** 100% clean
- **Security Check:** Zero API secrets, private keys, or `.env` files tracked.

---

## 9. Conclusion & Phase 5.4 Readiness

With the elimination of all synthetic age fallbacks, the introduction of `AGE_VERIFICATION_REQUIRED`, the enforcement of official Premier League season-specific U21 cutoffs, and 134/134 passing tests, this integrity gate is complete.

The codebase is certified ready to begin:

### **Phase 5.4: Scouting Network, Shortlists & Transfer Negotiations**
1. **Scouting Backend & Fog of War:** Server-side attribute masking ensuring raw 1–100 attributes of unscouted players are never sent to the client browser.
2. **Scout Entities & Calendar Progression:** `Scout`, `ScoutingAssignment`, and `ScoutingKnowledge` entities narrowing attribute uncertainty intervals over simulated calendar days.
3. **Player Search & Career Shortlists:** Filterable player database with uncertainty brackets and persistent career-isolated shortlists.
4. **Transfer Negotiation Centre:** Multi-round negotiations (bids, counter-offers, installments, wage demands) with calendar-day deliberation periods and atomic double-entry accounting.
