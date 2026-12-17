# FBM_GAME — S9.2 Remaining Limitations & Next Stage Handoff

**Date:** 2026-12-06  
**Stage:** S9.2 Complete — Ready for S9.3 Discussion

---

## 1. Explicitly Deferred to S9.3+ (Per Revised Roadmap)

1. **Post-Match Consequence Parity (`S9.3`):**
   - `PostMatchProcessingService` still omits **player morale updates** and **matchday gate receipts** (`OrganizationFinanceEngine.processMatchdayGateReceipts`), which currently only run in `FootballWorld.advanceDay()` batch simulation. Interactive/Instant matches do **not** yet award gate receipts or update morale.
2. **Squad Operations (`S9.4`):**
   - Human player contract renewals, loan bid/recall UI, and manual squad registration UI remain unimplemented.
3. **Actionable Inbox (`S9.5`):**
   - Inbox remains read-only (`advanceDay` / `advanceToNextMatchday` do not yet pause for unread inbox decisions because inbox decision handlers belong to S9.5).
4. **Dashboard & Navigation Polish (`S9.6`):**
   - `StandingsWidget` still shows all league rows; `Navbar` lacks unread inbox badge; `Inbox` / `MatchdayPreparationPage` still omit `Navbar` context props; `DELETE /api/careers/[saveId]` is not yet exposed.
5. **Tactics, Matchday & Staff/Facilities (`S9.7`–`S9.9`):**
   - `/tactics` vs `/matchday/[fixtureId]` duplication, unwired extended tactics (`width`, `counterAttack`, `buildUp`, `defensiveTransition`, `tacticalFamiliarity`), and unwired `MEDICAL`/`ANALYSIS`/`SCOUTING_NETWORK` facility & staff effects remain for S9.7–S9.9.

## 2. S9.2-Specific Notes

- **Legacy Internal Test Helper Compatibility:** Direct Node callers of `CareerService.advanceCareerDay(saveId)` without `options` retain `SIMULATE_ALL` default so existing Phase 5 internal test suites remain unbroken; the human-facing API `POST /api/careers/[saveId]/advance-day` strictly enforces `humanMatchPolicy: 'SKIP_HUMAN_FIXTURES'`.
- **Pre-Existing Legacy Test Failure:** `apps/web/test/phase-5-5-3-match-simulation.test.ts` (Suite 3.2) asserts `reloadedFix.matchEventsJson` on the active snapshot, which was moved to `career_fixture_archives` in S7/S8.
- **S9.2 Working Tree:** S9.2 code changes and reports are currently in the working tree on top of `4900cb8` (`s8-core-stable` is at `7452fa5`).
