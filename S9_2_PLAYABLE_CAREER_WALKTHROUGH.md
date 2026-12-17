# FBM_GAME — S9.2 Playable Career Walkthrough

**Date:** 2026-12-06  
**Environment:** Isolated SQLite DB (`data/fbm_test_s9_2_e2e.db`), Next.js production server (`http://127.0.0.1:3098`), Headless Microsoft Edge  
**Career:** `Alex Mercer` | `Paris FC` (`10004`, Ligue 1) | Save ID `career_1796539047700_9m96v4`

---

## Verified Walkthrough Steps

1. **Create Career & Load Dashboard:** Created `Paris FC` career (`2024-08-16`); dashboard rendered `Advance Day` and `Advance to Match` (`READY_TO_ADVANCE`).
2. **Advance to Match (`1440×900` Desktop):** Clicked `Advance to Match`. Calendar advanced 1 day to `2024-08-17` and **stopped before kickoff** (`status=MATCH_PREPARATION_REQUIRED`, `fixtureId=fix_FR1_r1_m3`). Header replaced `Advance Day` / `Advance to Match` with **`Prepare Match`** and displayed the blocking reason.
3. **Mobile Responsive Check (`390×844`):** Verified `Prepare Match` header, blocking message, and `Next Match` card render cleanly with `noHorizontalOverflow=true`.
4. **Match Preparation & Execution:** Prepared valid XI & bench for `fix_FR1_r1_m3`, marked `READY`, simulated match (`2-0`), and completed post-match processing.
5. **Resume & Reload Persistence:** Returned to dashboard (`READY_TO_ADVANCE`), clicked `Advance Day` (`2024-08-17` -> `2024-08-18`), reloaded page, and verified `played=1` (executed **exactly once**), with `0` browser console errors.
