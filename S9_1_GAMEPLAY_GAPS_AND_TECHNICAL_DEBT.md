# FBM_GAME — S9.1 Gameplay Gaps & Technical Debt

**Date:** 2026-12-06  
**Source:** Direct code inspection + isolated playable career walkthrough

---

## 1. Critical Gameplay Gaps (Must Fix in S9)

| ID | Gap | Impact on Player Experience | Exact Location |
| :--- | :--- | :--- | :--- |
| **GAP-01** | **`Advance Day` auto-simulates human matchdays** | Clicking `Advance Day` on a matchday silently simulates the user's fixture without letting them prepare or play it. `advanceToNextMatchday()` is backend-only. | `packages/engine/src/world/football-world.ts`, `apps/web/src/server/services/career.service.ts` |
| **GAP-02** | **No human player contract renewals** | Managers cannot renew expiring contracts of their own squad players; `runAiContractRenewals` skips human clubs. | `packages/engine/src/transfer/contract-engine.ts`, `transfer-market.ts`, `apps/web/src/app/career/[saveId]/transfers/page.tsx` |
| **GAP-03** | **Post-match processing omits Morale & Gate Receipts** | Playing a match via Interactive Matchday or Instant Simulate never updates player morale or awards matchday gate receipts (unlike batch `advanceDay`). | `apps/web/src/server/services/post-match-processing.service.ts`, `packages/engine/src/club/organization-finance-engine.ts` |
| **GAP-04** | **Inbox is read-only (no decision handlers)** | Manager cannot accept/reject transfer bids, contract renewals, or job offers directly from Inbox; must hunt across `/transfers`, `/board`, `/jobs`. | `apps/web/src/app/career/[saveId]/inbox/page.tsx`, `apps/web/src/server/services/inbox.service.ts` |
| **GAP-05** | **Dashboard `Advance Day` omits `expectedVersion` & visual gate** | Stale tabs can overwrite state; button is not visually disabled when a match session or post-match gate is pending. | `apps/web/src/app/career/[saveId]/dashboard/page.tsx`, `apps/web/src/components/dashboard/Header.tsx` |

---

## 2. Disconnected Engine & UI Systems (Over-Engineered Infrastructure vs Under-Wired Gameplay)

| ID | System | What Exists | What Is Disconnected |
| :--- | :--- | :--- | :--- |
| **DISC-01** | **Extended Tactics & Familiarity** | `width`, `counterAttack`, `defensiveTransition`, `buildUp`, `roles`, `captainId`, and daily `tacticalFamiliarity` are computed/persisted. | `packages/engine/src/match/match-kernel.ts` & `match-simulation-engine.ts` never read any of them; sector ratings filter by `player.primaryPosition` (ignoring out-of-position slots). |
| **DISC-02** | **Staff Effects (`Head Physio`, `Performance Analyst`)** | `StaffEngine.computeStaffEffects` computes `injuryRecoveryReductionPct` and `matchPrepInsightLevel` and displays them on `/staff`. | Neither `InjuryEngine` nor `OpponentIntelGenerator` / `MatchdayService` consumes these values. |
| **DISC-03** | **Club Facilities (`MEDICAL`, `ANALYSIS`, `SCOUTING_NETWORK`)** | `InfrastructurePage` lets managers spend cash to upgrade all 6 facilities and charges monthly maintenance. | `MEDICAL`, `ANALYSIS`, and `SCOUTING_NETWORK` have **no gameplay effect** on injury rate/recovery, match intel, or scout speed/knowledge. |
| **DISC-04** | **Loan System** | `LoanEngine` & `POST /transfers/offers` (`type: 'LOAN'`) work in backend/engine. | `ScoutingPage` hardcodes `type: 'PERMANENT'`; no loan offer form or loan recall UI exists. |
| **DISC-05** | **Manual Squad Registration & Regional Scouting** | `RegistrationEngine` & `ScoutingEngine.assignScoutToRegion` exist in `@fbm/engine`. | Both are `BACKEND ONLY` with no API routes or UI. |
| **DISC-06** | **Dashboard `ActivityFeed`** | Type supports `'MATCH' | 'TRANSFER' | 'INJURY'`. | `DashboardService.getDashboardData` only populates `'MATCH'`. |

---

## 3. UX, Navigation & Duplication Friction

1. **Duplicated Tactics & Lineup Screens:** `/career/[saveId]/tactics` (bench max 7 in UI) and `/career/[saveId]/matchday/[fixtureId]` Tab 4 (`MatchdayTacticsAndLineup`, bench max 9) duplicate lineup editing.
2. **Inconsistent `Navbar` Props:** `CareerInboxPage` and `MatchdayPreparationPage` render `<Navbar saveId={saveId} />` without `manager`, `club`, or `calendar`, hiding the club pill and date/season. `Navbar` also lacks an unread inbox badge.
3. **Crowded Dashboard Standings:** `StandingsWidget` renders all 20–22 league clubs instead of a compact Top 6 + Human Club view.
4. **Missing Entry & Career Polish:** No `DELETE /api/careers/[saveId]` button on `HomePage`, no `ClubBadge` on save cards, no `/settings`, no auth/multi-profile support, no custom club or seed selection.
5. **Minor Fog-of-War Server Sort Leak:** `ScoutingService.searchPlayers` sorts `ratingRange` and filters `minValuation`/`maxValuation`/`maxWage` on exact server values before masking JSON output.
6. **Silent Error Handling on `/inbox`:** `load()` and `markRead()` in `CareerInboxPage` lack error state feedback on `409`/`500`.

---

## 4. Carried-Over S8 Technical Debt (Non-Blocking for S9.1)

From `S8_FINAL_KNOWN_LIMITATIONS.md` and Git inspection:
1. **Uncommitted S8 Baseline & Missing Tag (`Immediate`):** `HEAD` is still `c19e382` with all Phase 6–8 and S1–S8 files uncommitted and no `s8-core-stable` tag. Must be committed & tagged before S9.2.
2. **Disposable Test Databases (`Maintenance`):** 712 disposable test DBs (~23.83 GiB) remain in `data/` (`S8_FINAL_CHECKPOINT_MANIFEST.json`); manifest `currentDate` extraction issue noted.
3. **Long-Term Cash Accumulation (`Medium`):** Multi-decade aggregate cash grows (`€94.91B` at S30) — treat via gameplay economic balancing.
4. **Durable Idempotency Memory Growth (`Low`):** `_durableIdempotencyKeys` loads into heap on `loadWorld()`.
5. **Preseason GK Shortages (`Low`):** Transient `CLUB_SQUAD_SHORTAGE` after June 30 expiries before summer AI recruitment.
6. **Large Historical Save Files (`Medium`):** ~65 MiB active snapshot at S30 (~7.6s save/load).
