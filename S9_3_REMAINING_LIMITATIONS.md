# FBM_GAME — S9.3 Remaining Limitations & Next Stage Handoff

**Date:** 2026-12-06  
**Stage:** S9.3 Complete — Ready for S9.4 Review

---

## 1. Known Observations & Deferred Items

1. **Initial `GET /post-match` `404` Console Log:** On `MatchLiveSimulationPage` first entry at full-time, the frontend polls `GET /api/careers/[saveId]/matches/[fixtureId]/post-match` before `POST /post-match` creates the row, producing a browser-console `404` resource log before immediately triggering `POST /post-match`. Returning `{ status: 'NOT_STARTED' }` (`200`) or skipping the initial `GET` when transitioning directly from live/instant completion can eliminate the console `404` in future polish.
2. **Morale Display on `/squad`:** `SimPlayer.morale` is now updated and persisted across all 3 match paths and shown in the full-time post-match breakdown; surfacing `morale` in `SquadPage` / `PlayerProfileModal` alongside contract renewal belongs to **S9.4**.
3. **Deferred S9.4–S9.9 Scope:** Human contract renewals, loan UI, manual squad registration (`S9.4`), actionable inbox (`S9.5`), dashboard/navbar polish (`S9.6`), unified tactics (`S9.7`), extended tactical engine wiring (`S9.8`), and staff/facility wiring (`S9.9`) remain scheduled per `S9_REVISED_IMPLEMENTATION_ROADMAP.md`.
