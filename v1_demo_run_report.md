# FBM_GAME Version 1.0 — Live Demo & UAT Test Run Report (`v1_demo_run_report`)

**Date:** 2026-11-30  
**Demo Database:** `data/fbm_demo.db` (WAL mode, `busy_timeout=5000`)  
**Server URL:** `http://127.0.0.1:3000`  
**Playable Demo Career:** `career_1795941793942_v54hn6` (`Mikel Demo` — `Arsenal FC`)

---

## Every Test Executed & Final Result

| Test ID | Area / Scenario | Method | Result | Evidence |
| :--- | :--- | :--- | :---: | :--- |
| **LIVE-01** | Production Startup (`next start` on `fbm_demo.db`) | Daemon Process | **PASS** | Running on `http://127.0.0.1:3000` (`task-1218`) |
| **LIVE-02** | Main Menu, Saved Careers List & Favicon (`/`, `/favicon.ico`) | Edge Browser + HTTP | **PASS** | `/favicon.ico` -> `200 OK` (`1150` bytes), `0` 404s, `0` console errors |
| **LIVE-03** | Career Creation Validation (empty manager name) | Chrome | **PASS** | Inline validation error; `02a_career_create_validation.png` |
| **LIVE-04** | Career Creation — Search & Select `Arsenal FC` | Chrome | **PASS** | `02b_career_create_club.png`, `02c_career_create_confirm.png` |
| **LIVE-05** | Fresh-World Schedule Initialization (`GB1`, `ES1`, `IT1`, `L1`, `FR1`) | Automated + Browser | **PASS** | `test/demo-closure-verification.test.ts` #2–#3; 0 historical `COMPLETED` fixtures contaminating standings |
| **LIVE-06** | Dashboard Advance Day | Chrome | **PASS** | `03b_dashboard_after_advance.png` |
| **LIVE-07** | Arsenal Squad Accuracy (`49` players, `0` duplicates, `0` wrong club) | API + Chrome | **PASS** | `04_squad.png` |
| **LIVE-08** | Tactics Page Load & Controls | Chrome | **PASS** | `05_tactics.png` |
| **LIVE-09** | Scouting Assignment Creation, Advancement & Report Retrieval | Chrome + Integration | **PASS** | `06_scouting.png` + `test/gameplay-gaps-closure.test.ts` #2 (`knowledgeLevel > 0`) |
| **LIVE-10** | Transfer Negotiation, Counteroffer & Finalization / Rejection | Integration | **PASS** | `07_transfers.png` + `test/gameplay-gaps-closure.test.ts` #1 |
| **LIVE-11** | Finances Page & Ticket Pricing Mutation (`€52`) + Input Validation | Chrome + HTTP | **PASS** | `08_finances.png`; HTTP malformed JSON / negative price -> `400` |
| **LIVE-12** | Staff Page, Release & Free-Agent Hire (`David Fischer`) | Chrome + API | **PASS** | `09_staff.png`, `STAFF-01` |
| **LIVE-13** | Training Schedule Configuration & 14-Day Persistence | Chrome + Integration | **PASS** | `10_training.png` + `test/gameplay-gaps-closure.test.ts` #3 |
| **LIVE-14** | Youth Academy Page & Identity-Preserving Promotion (`Kai Kone`) | Chrome + API | **PASS** | `11_academy.png` (`youth_11_20242025_1` -> `squad=50`) |
| **LIVE-15** | Infrastructure Cash-Reserve Rejection & Approved Project Completion | Chrome + Integration | **PASS** | `12_infrastructure.png` (rejection) + `test/gameplay-gaps-closure.test.ts` #4 (approval & 60-day completion) |
| **LIVE-16** | Board Room, Job Centre, Inbox, Manager Profile Pages | Chrome | **PASS** | `13_board.png`, `14_jobs.png`, `15_inbox.png`, `16_profile.png` |
| **LIVE-17** | Match Preparation & Lineup Validation (`READY` & `INVALID` guard) | Chrome + Edge | **PASS** | `18_pre_match.png`, `run_browser_closure.mjs` |
| **LIVE-18** | Interactive Live Match, Half-Time, Refresh Recovery & Home/Away Order | Chrome + Edge | **PASS** | `19_live_match.png`, `20_halftime.png`, `23_away_prematch_corrected.png`, `27_desktop_away_fulltime_corrected.png` |
| **LIVE-19** | Full-Time Report, Statistics & Post-Match Processing | Chrome + Edge | **PASS** | `21_fulltime.png`, `27_desktop_away_fulltime_corrected.png` |
| **LIVE-20** | Instant Result Completion from `READY` Lineup + Reload Persistence | Edge Browser (`task-1220`) | **PASS** | `run_browser_closure.mjs` — `FULL-TIME MATCH RESULT` persisted across reload, `played=1`, duplicate `simulate` guarded |
| **LIVE-21** | Manager Lifecycle (Resign -> Unemployed -> Apply -> Accept -> Switch Club; Retire) | Integration | **PASS** | `test/gameplay-gaps-closure.test.ts` #5 + `UAT-13`; primary demo career preserved active |
| **LIVE-22** | Mobile Responsive Layout (`390x844` Dashboard & Matchday Scoreboard) | Edge Browser (`task-1220`) | **PASS** | `24_mobile_live_scoreboard_corrected.png`, `25_mobile_halftime_corrected.png`, `26_mobile_fulltime_corrected.png` (`scrollW=390`, `scoreHeight=28px`) |
| **LIVE-23** | Server Stop, Restart & Resume Persistence | Daemon + API | **PASS** | Primary career intact (`version=76`, `Mikel Demo - Arsenal FC`) |
| **LIVE-24** | Core DB & Git Safeguards | CLI + SQLite (`task-1230`) | **PASS** | `fbm_core.db` SHA-256 unchanged, `219` saves, `integrity: ok`, `0` FK violations, `HEAD=c19e382af19dce297f87c606ecf506a5c9a7667e` |
| **LIVE-25** | Full-Season Progression (`2024/2025` -> `2025/2026` across 5 leagues) | Integration | **PASS** | `test/gameplay-gaps-closure.test.ts` #6 |
