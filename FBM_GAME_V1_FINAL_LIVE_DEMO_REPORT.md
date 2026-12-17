# FBM_GAME Version 1.0 — Final Live Gameplay Demonstration & UAT Report

**Project:** `C:\Projects\FBM_GAME`  
**Date:** 2026-11-30  
**Verdict:** **BACKEND AND LIVE GAMEPLAY VERIFIED — READY FOR FINAL USER ACCEPTANCE**  
*(Version 1.0 remains unfrozen pending explicit user approval.)*

---

## 1. Executive Summary & Corrected Defect Inventory
A complete live gameplay demonstration and closure verification was executed against the rebuilt production `next start` server (`http://127.0.0.1:3000`) backed by `data/fbm_demo.db` (`PRAGMA journal_mode=WAL`). Across the demonstration and closure cycle, **6 defect records** were logged (**3 P0/P1 critical defects** and **3 P3 UI/UX defects, including grouped record DEMO-006**); **all 6 defect records are now FIXED and verified**.

| Defect ID | Defect Summary | Severity | Final Status | Resolution & Verification |
| :--- | :--- | :---: | :---: | :--- |
| **DEMO-001** | Career listing crashes due to excessive memory usage (`listCareers()` parsing 219 full snapshots) | **P0** | **FIXED** | Replaced with SQLite `json_extract` + `prisma.club` lookup; verified on `/` |
| **DEMO-002** | SQLite database locking (`database is locked`) under concurrent requests | **P1** | **FIXED** | Added `ensureRuntimePragmas()` (`WAL`, `busy_timeout=5000`, `synchronous=NORMAL`) in `SqliteWorldRepository` |
| **DEMO-003** | New Premier League (and `ES1`/`IT1`) careers start without clean playable fixtures | **P1** | **FIXED** | Fixed `WorldDataLoader.createFreshWorld()` across all 5 domestic leagues (`GB1`, `ES1`, `IT1`, `L1`, `FR1`) |
| **DEMO-004** | Outdated homepage version badge | **P3** | **FIXED** | Updated homepage badge to Version 1.0 |
| **DEMO-005** | Navbar wrapping on desktop layout | **P3** | **FIXED** | Fixed navbar spacing and flex wrapping |
| **DEMO-006** | Grouped UI defects: (A) `/favicon.ico` 404, (B) Home/Away team ordering, (C) Mobile `390x844` scoreboard wrapping | **P3** | **FIXED** | Added `icon.svg` + `public/favicon.ico` (`200 OK`); fixed `NextMatchCard`, `MatchHeader`, and `live/page.tsx` so Home is always Left and Away is always Right; fixed mobile scoreboard `whitespace-nowrap` (`scrollWidth=390`, `scoreHeight=28px`) |

---

## 2. Playable Demonstration Career (Preserved for User)
- **Career Save ID:** `career_1795941793942_v54hn6`
- **Dashboard URL:** `http://127.0.0.1:3000/career/career_1795941793942_v54hn6/dashboard`
- **Manager:** `Mikel Demo` (England, `GEGENPRESS`)
- **Club:** `Arsenal FC` (`id: "11"`, Premier League `GB1`, Emirates Stadium)
- **Status:** Active (`EMPLOYED`), playable, un-retired, `version: 76` in `data/fbm_demo.db`.

---

## 3. Closure Verification Highlights (Post-Fix Production Build)
- **Favicon (`DEMO-006A`):** `GET /favicon.ico` returns `200 OK` (`1150` bytes); `0` browser console errors and `0` 404 network responses on `/`.
- **Home/Away Presentation (`DEMO-006B`):** Verified on an away fixture (`Manchester United` Home vs `Arsenal FC` Away) across Dashboard `NextMatchCard`, Pre-Match, Live Match, Half-Time, Full-Time, Match Statistics, and Desktop/Mobile views (`23_away_prematch_corrected.png`, `27_desktop_away_fulltime_corrected.png`).
- **Mobile Scoreboard (`DEMO-006C`):** Verified at `390x844` (`24_mobile_live_scoreboard_corrected.png`, `25_mobile_halftime_corrected.png`, `26_mobile_fulltime_corrected.png`) — single-line horizontal score (`scoreHeight=28px`), `0` horizontal overflow (`scrollW=390 === clientW=390`), clock visible, and controls accessible.
- **Instant Result End-to-End:** Prepared valid Starting XI + subs, marked `READY`, clicked `Instant Result` in live browser, confirmed `FULL-TIME MATCH RESULT`, persisted across full page reload, verified standings update (`played=1`), and confirmed duplicate `simulate` requests do not duplicate results.
- **Remaining Gameplay Evidence Gaps Closed (`test/gameplay-gaps-closure.test.ts`, 6/6 PASS):**
  - Transfers (genuine offer -> AI negotiation/counteroffer -> contract/finalization or genuine rejection)
  - Scouting (assignment -> 12-day advancement -> report retrieval & `knowledgeLevel > 0` persistence)
  - Training (schedule update -> 14-day advancement -> persistence & squad tracking)
  - Infrastructure (genuinely affordable upgrade -> `APPROVED` -> 60-day construction -> level increment)
  - Managerial employment (resign -> advance unemployed -> apply to external `OPEN` vacancy -> accept offer -> club switch in same career, old club AI-controlled)
  - Full-season progression from corrected `createFreshWorld()` -> clean `2025/2026` schedules across all 5 domestic leagues.

---

## 4. Final Consolidated Regression & Safeguards
- **Builds & Type-Check (`task-1208`):** `@fbm/db`, `@fbm/engine`, `apps/web` `tsc --noEmit`, `next build` — **PASS (`exitCode 0`)**.
- **`@fbm/engine` Regression (`task-1208`):** **160 / 160 PASS** across 18 suites (`exitCode 0`).
- **`@fbm/web` Regression (`task-1212`):** **262 / 262 PASS** across 42 suites (`exitCode 0`).
- **Protected Core DB (`data/fbm_core.db`):** SHA-256 `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`, `1,349,169,152` bytes, `219` saves, `integrity: ok`, `0` FK violations.
- **Git HEAD:** `c19e382af19dce297f87c606ecf506a5c9a7667e` (uncommitted working changes preserved).
