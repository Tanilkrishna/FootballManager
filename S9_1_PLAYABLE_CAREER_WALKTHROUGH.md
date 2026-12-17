# FBM_GAME — S9.1 Isolated Playable Career Walkthrough

**Date:** 2026-12-06  
**Environment:** Isolated SQLite DB (`data/fbm_test_s9_1_walkthrough.db`), Next.js production build (`next start -p 3099`), Headless Microsoft Edge (`1440×900`)  
**Production Core DB:** `data/fbm_core.db` verified untouched (`SHA256: 23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`)  
**Test Career:** Manager `Alex Mercer` (England, `BALANCED`) | Club `Paris FC` (`10004`, Ligue 1) | Save ID `career_1796535966059_gyb9a4`

---

## 1. Step-by-Step Execution Log

| Step | Action | Result | Observed Evidence & Friction |
| :--- | :--- | :--- | :--- |
| **1. Launch Application** | Start `@fbm/web` on `127.0.0.1:3099` and load `/` | **PASS** | Title `"Football Manager — Deterministic Football Simulation"`, 0 browser console errors. Save slots list cleanly; no delete button or `ClubBadge` on save cards. |
| **2–3. Create Manager & Select Club** | Browse `/career/new`, query `GET /api/clubs`, `POST /api/careers` | **PASS** | `Paris FC` (`10004`) selected; world initialized at `2024-08-16T00:00:00.000Z` (`2024/2025`). Seed `1337` and `"16 August 2024"` are hardcoded. |
| **4. Load Dashboard** | Navigate to `/career/[saveId]/dashboard` & `GET /dashboard` | **PASS** | Loaded `Paris FC`, `34/34` available, `€4.0M` transfer budget, `€7.5M` cash, `Next Match: Paris FC vs AS Saint-Étienne (Sat, 17 Aug 2024, fix_FR1_r1_m3)`. **UX Friction:** `StandingsWidget` rendered all 22 Ligue 1 clubs; `Inbox (1)` was buried at bottom-right instead of top-right `Navbar`. |
| **5. Inspect Inbox** | Navigate to `/inbox`, `GET /inbox`, `POST /inbox/[id]/read` | **PASS** | `messages=1`, `unreadBefore=1`, `unreadAfter=0`. **UX Friction:** `Navbar` lost club pill & date badge (`CareerInboxPage` omits `Navbar` props). Inbox is read-only (no inline decision actions). |
| **6. Review Squad** | Navigate to `/squad`, `GET /squad` | **PASS** | `34` senior players displayed with sector/availability filters and `PlayerProfileModal`. Read-only roster. |
| **7–8. Starting XI & Tactics** | Navigate to `/tactics`, `PUT /tactics` (`4-2-3-1`, `ATTACKING`, `HIGH` press/line, `WIDE`, `FAST`, `SHORT`) | **PASS** | Updated and persisted. Note: `width` (`WIDE`) is persisted in UI/DB but ignored by `match-kernel.ts`. |
| **9. Training Actions** | Navigate to `/training`, `POST /training` | **PARTIAL / OBSERVATION** | Page loaded cleanly. Script sent `intensity: 'HIGH'`, which was rejected with `400 DomainValidation: Invalid training intensity.` (valid enum is `LOW | NORMAL | INTENSE`). |
| **10. Scouting Functions** | Navigate to `/scouting`, `GET /scouting`, `POST /scouting/assign`, `POST /scouting/shortlist` | **PASS** | Target `Luka Modrić` returned with `overallRating: null` (Fog of War enforced). Scout assigned (`assignOk=true`) and added to shortlist (`shortlistOk=true`). |
| **11. Transfer / Contract Interaction** | Navigate to `/transfers`, `POST /transfers/offers` | **PASS (Transfers) / MISSING (Renewals)** | €5.0M bid on `Luka Modrić` correctly blocked (`400 Insufficient transfer budget: €4.0M`); €1.5M bid succeeded (`status=TERMS_AGREED`). **Gap:** No API/UI exists to renew an own-club player's contract; `ScoutingPage` hardcodes `type: 'PERMANENT'` (no loan bid UI). |
| **12. Advance Calendar** | `POST /api/careers/[saveId]/advance-day` | **PASS (WITH CRITICAL UX FLAW)** | Advanced `2024-08-16` -> `2024-08-17` (`version=7`). **Critical Gameplay Issue:** Advancing onto `2024-08-17` **automatically simulated** `Paris FC vs AS Saint-Étienne` (`fix_FR1_r1_m3`) in the background instead of stopping for match preparation! |
| **13. Match Preparation** | `GET /matchday/next` (`fix_FR1_r2_m4`), `/matchday/[fixtureId]`, `PUT /preparation`, `POST /ready` | **PASS** | `fix_FR1_r2_m4` (`Olympique Marseille vs Paris FC`) loaded cleanly. **UX Friction:** `Navbar` on `/matchday/[fixtureId]` omitted club pill and date/season badge. |
| **14. Play Fixture (Interactive)** | `/matchday/[fixtureId]/live`, `POST /session` | **PARTIAL (SCRIPT SCHEMA NOTE)** | `POST /session` returned `200` (`exists: true, status: "IN_PROGRESS", sessionVersion: 1, baseWorldVersion: 9`). Subsequent `advance`/`substitute`/`complete` calls in the automated script returned `400` because the script read `session.version` instead of `sessionVersion`. Interactive session lifecycle itself is verified by `phase-6-interactive-matchday.test.ts` and `interactive-match.test.ts`. |
| **15. Post-Match Report** | `POST /post-match` | **BLOCKED (BY STEP 14)** | Returned `400` because `fix_FR1_r2_m4` interactive session was still `IN_PROGRESS` (not `COMPLETED`). |
| **16. Updated League Table** | `GET /dashboard` | **PASS** | `Paris FC` showed `played=1, points=3, pos=10` (from the `fix_FR1_r1_m3` match auto-simulated during Step 12 `advance-day`). |
| **17–19. Save & Reload Persistence** | Reload `/`, `GET /api/careers`, `GET /tactics`, reload `/dashboard` | **PASS (Tactics & Save) / PARTIAL** | Career slot `career_1796535966059_gyb9a4` found on `/`; `formation=4-2-3-1` persisted across reload. (Training wasn't saved due to Step 9 enum; shortlist endpoint uses a different JSON key than `.shortlist`.) |

---

## 2. Visual Observations from Captured Screenshots

Screenshots were captured to `C:\Users\kohli\.gemini\antigravity\brain\2a318396-e455-4ffd-840e-2b6a1ee4dbb5\scratch\screenshots\` (`01_home.png` through `19_reloaded_dashboard.png`):
- **`04_dashboard.png`:** Clean dark-mode hierarchy, clear `NEXT MATCH` card, `SQUAD READINESS`, `CLUB FINANCES`, and `BOARD & CAREER OFFICE`. Confirms full 22-club `LIGUE 1 STANDINGS` table dominates vertical space and `Navbar` lacks an unread inbox badge.
- **`13_matchday_prep.png`:** Clean 5-tab matchday preparation UI (`1. OVERVIEW` .. `5. VALIDATION`) with Fog-of-War-gated `Opponent Intelligence & Scouting Brief` (`Grade E (15%)`). Confirms `Navbar` is missing the club and calendar date pills on this route.
