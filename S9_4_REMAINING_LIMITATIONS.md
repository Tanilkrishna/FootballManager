# S9.4 — Remaining Limitations

Items intentionally out of scope for S9.4 and deferred to subsequent stages:

1. **Inbox Actionable Decisions (S9.5):**
   - While contracts, loans, and registration are now actionable from the Squad and Scouting pages, inbox messages remain informational and do not yet execute direct decision actions from the Inbox UI.
2. **Dashboard & Navigation Integration (S9.6):**
   - Cross-page navigation polish, compact standings, and save deletion remain scheduled for S9.6.
3. **Match Preparation & Tactics Unification (S9.7) / Tactical Engine (S9.8):**
   - Duplicate tactics/lineup editors, bench limit unification, and deeper tactical simulation instructions remain scheduled for S9.7–S9.8.
4. **Training, Staff & Facility Integration (S9.9):**
   - Connecting staff and facility bonuses into training and player progression remains scheduled for S9.9.
5. **Test Runtime on 8 GB Windows Hosts:**
   - Sequential execution of `apps/web/test/*.test.ts` (specifically `phase-8-club-integration.test.ts` at ~282s) keeps total `pnpm run diagnose:test` execution time around ~21–24 minutes on this machine.
