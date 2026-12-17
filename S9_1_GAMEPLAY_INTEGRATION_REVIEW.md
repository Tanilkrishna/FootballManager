# FBM_GAME — S9.1 Gameplay Integration & Product Readiness Review

**Date:** 2026-12-06  
**Stage:** S9.1 (Read-Only Assessment & Planning)  
**Baseline:** `S8.3-FINAL` (`S8_FINAL_RELEASE_GATE.md`, `S8_FINAL_BASELINE.json`)

---

## 1. Executive Summary & S8 Baseline Protection

FBM_GAME has a **remarkably complete, deterministic, server-authoritative backend and persistence architecture** (`@fbm/engine` + `@fbm/db` + Next.js App Router services), with 16 career pages, 50+ API endpoints, and atomic committed-generation SQLite persistence (`save_generations` + `save_games` CAS + `post_match_processing` fencing/leasing).

However, when evaluated from the perspective of a **football manager actually playing the game**, the experience suffers from **critical daily-loop disconnections, missing core manager actions, duplicated preparation screens, and several backend-only or cosmetic systems**:

1. **Git Baseline Freeze Warning (Immediate Action Required):**
   - `git log -n 1` is still `c19e382af19dce297f87c606ecf506a5c9a7667e` (`Phase 5.5.4 Stage 2.3 — Lease Precision and Reacquisition Closure`).
   - Only tag `phase-5-5-2-baseline` exists; **no `s8-core-stable` tag or S8 freeze commit exists yet**. All Phase 6–8 and S1–S8 source changes currently sit uncommitted in the working tree (`git status`).
   - **Recommendation:** Before starting S9.2, stage and commit verified S8 source files (excluding `data/fbm_test*.db*`, `.env`, caches, and build artifacts), tag `s8-core-stable`, and record the commit hash in `S8_FINAL_BASELINE.json`.
   - `data/fbm_core.db` SHA-256 was verified unchanged (`23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`, 219 saves intact).

2. **Top Gameplay Blockers Discovered:**
   - **Advance Day skips human matchdays:** `FootballWorld.advanceDay()` (`packages/engine/src/world/football-world.ts`) automatically simulates `SCHEDULED` human club fixtures on the current date instead of pausing and directing the manager to `/career/[saveId]/matchday/[fixtureId]`. `FootballWorld.advanceToNextMatchday()` exists in the engine but is **not exposed** in `CareerService`, API routes, or UI.
   - **No human player contract renewals:** `ContractEngine.renewContract` exists, and `TransferMarket.runAiContractRenewals` skips human clubs, but **no API endpoint or UI** exists for a human manager to renew an own-club player's contract.
   - **Post-match processing omits Morale and Gate Receipts:** `PostMatchProcessingService` (`apps/web/src/server/services/post-match-processing.service.ts`) updates condition/fatigue/sharpness, XP, injuries, suspensions, and career history, but **never updates player morale** and **never triggers `OrganizationFinanceEngine.processMatchdayGateReceipts`** (which only runs in `FootballWorld` day-advance batch simulation).
   - **Tactical & Staff/Facility disconnections:**
     - Live tactical changes (`mentality`, `tempo`, `pressingIntensity`, `defensiveLine`, `passingStyle`) and substitutions **do** affect `match-kernel.ts` simulation. However, `formation`, `width`, `counterAttack`, `defensiveTransition`, `buildUp`, `roles`, `captainId`, and `tacticalFamiliarity` are **ignored** by `match-kernel.ts` (sector ratings filter strictly by `player.primaryPosition`).
     - `StaffEngine.computeStaffEffects` computes `injuryRecoveryReductionPct` and `matchPrepInsightLevel`, and `InfrastructureEngine` maintains `MEDICAL`, `ANALYSIS`, and `SCOUTING_NETWORK` levels, but **none of these are wired** into `InjuryEngine`, `OpponentIntelGenerator`, or `ScoutingEngine`.
   - **Inbox is read-only & Navbar lacks unread badge / context on subpages:** `CareerInboxPage` only marks messages read and links to `/board` or `/jobs` (no inline decision handlers). `Navbar` has no unread inbox badge, and `Inbox` / `MatchdayPreparationPage` omit `manager`/`club`/`calendar` props from `<Navbar>`, causing the club badge and current date to disappear.
   - **Duplicated Tactics & Lineup UX:** `/career/[saveId]/tactics` (bench max 7 in UI, `TacticsService`) and `/career/[saveId]/matchday/[fixtureId]` Tab 4 (`MatchdayTacticsAndLineup`, bench max 9, `MatchdayService`) duplicate lineup/tactics editing with subtle differences.

---

## 2. Review of the Complete User Journey (Areas A–N)

| Area | Summary of Current State | Key Gaps & Friction |
| :--- | :--- | :--- |
| **A. Authentication & Entry** | `HomePage` (`apps/web/src/app/page.tsx`) lists SQLite saves via `GET /api/careers` and links to `/career/new` and `/career/[saveId]/dashboard`. | **Missing:** Auth/login/registration, career deletion (`DELETE /api/careers/[saveId]`), and `/settings`. `HomePage` doesn't render `ClubBadge` or search/sort on save slots. |
| **B. New Career Creation** | 3-step wizard (`NewCareerPage`): Manager Profile -> Club Browser (`GET /api/clubs`, `GET /api/clubs/[clubId]`) -> Confirmation (`POST /api/careers`). | **Missing:** Custom club creation, difficulty/starting-season/seed selection (`WorldDataLoader.createFreshWorld(1337)` hardcodes seed `1337`; UI hardcodes `"16 August 2024"`). Club search requires submit rather than debounce. |
| **C. Manager Dashboard** | `CareerDashboardPage` renders `DashboardHeader`, `NextMatchCard`, `StandingsWidget`, `SquadConditionWidget`, `FinancesWidget`, `ActivityFeed`, plus Board/Career Office card and Unemployed/Retired banners. | **UX/State Gaps:** `StandingsWidget` renders all 20–22 teams instead of compact top 6 + human club; `Navbar` lacks unread inbox badge; `ActivityFeed` only shows `MATCH` items (`TRANSFER`/`INJURY` never populated); `DashboardHeader` `Advance Day` button isn't visually disabled when match/post-match gate is active; `handleAdvanceDay` omits `expectedVersion`. |
| **D. Inbox & Decision System** | `CareerInboxPage` + `InboxService` + `InboxEngine` support listing messages, `actionUrl` navigation, and marking single/`ALL` read with `expectedVersion` CAS. | **Read-only:** No inline decision handlers (contract/job/transfer offers). `CareerInboxPage` omits `Navbar` props and has no error UI on `409`/`500`. |
| **E. Calendar & Progression** | `POST /api/careers/[saveId]/advance-day` runs `FootballWorld.advanceDay()` with mutex + CAS + active-match/post-match guards. | **Critical Gap:** `advanceDay()` auto-simulates human matchdays instead of stopping for match prep. `FootballWorld.advanceToNextMatchday()` is **backend-only** (not exposed in API/UI). No stopping conditions for urgent inbox/contract/job decisions. |
| **F. Squad Management** | `SquadPage` + `PlayerProfileModal` (`GET /squad`, `GET /players/[playerId]`) show full roster, sector/availability filters, sorting, and Fog-of-War-safe profiles. Youth academy (`org.academyByClub`) is cleanly separated from `world.players`. | **Minor Gaps:** `SquadPage` is read-only; `match-kernel.ts` uses `player.primaryPosition` rather than slot `assignedPosition`, so out-of-position starters incur no tactical penalty. |
| **G. Tactics** | `TacticsPage` (`PitchBoard`, `TacticalInstructionsPanel`) edits formation (`4-3-3`, `4-2-3-1`, `4-4-2`, `3-5-2`, `3-4-3`, `5-3-2`), starters, bench (UI max 7 vs schema max 9), captain, roles, and 9 team instructions. | **Partial Sim Effect:** `mentality`, `defensiveLine`, `pressingIntensity`, `tempo`, `passingStyle` affect `match-kernel.ts`; `width`, `counterAttack`, `defensiveTransition`, `buildUp`, `roles`, `captainId` are persisted but **ignored** in match sim. No set-piece takers or tactical presets UI. |
| **H. Training & Development** | `TrainingPage` + `TrainingService` + `TrainingEngine` + `PlayerProgressionEngine` update daily condition, fatigue, sharpness, and attribute XP (weighted by focus, facilities, and coaching staff). | **Disconnected Metric:** `tacticalFamiliarity` is computed daily and shown in UI, but **never read** in `match-kernel.ts`. |
| **I. Scouting & Recruitment** | `ScoutingPage` & `TransfersPage` implement Fog-of-War (`FogOfWarEngine`), player scout assignments, shortlists, permanent transfer bids/counters, contract proposals, and atomic finalization (`TransferExecutionEngine`). | **Gaps:** Own-club player **contract renewal** has no API/UI (`runAiContractRenewals` skips human clubs). **Loans** work in engine/API (`POST /transfers/offers`) but `ScoutingPage` hardcodes `type: 'PERMANENT'` and has no loan recall UI. **Manual squad registration** & **regional scouting** are backend-only. |
| **J. Match Preparation** | `MatchdayPreparationPage` (5 tabs: Overview, Opponent, Squad, Tactics, Validation) enforces 20 server-authoritative checks in `PreMatchValidator.validate` before allowing `READY`. | **Duplication:** Tab 3 & Tab 4 duplicate `/squad` and `/tactics` with slightly different bench limits (9 vs 7) and vice-captain support. `Navbar` missing club/calendar props. |
| **K. Interactive Matchday** | `MatchLiveSimulationPage` supports `Instant Result` (`POST /simulate`) and `Play Live Match` (`POST /session` + `advance`/`continue`/`skip-halftime`/`tactics`/`substitute`/`complete`) with CAS, `requestId` idempotency, and refresh recovery. | **Sim & UX Notes:** Live subs & 5 core tactical instructions genuinely affect `InteractiveMatchSession` -> `match-kernel.ts`; `formation` & `width` do not. No pitch event replay/animation beyond `MatchPitchView` & text commentary. |
| **L. Post-Match Experience** | `PostMatchProcessingService` runs fenced, leased, idempotent pipeline (`condition/fatigue/sharpness`, `XP`, `injuries`, `suspensions`, `careerHistory`) and gates dashboard exit until `COMPLETED`. | **Missing Steps:** No **morale** update step and no **matchday gate receipts** step in `PostMatchProcessingService` (gate receipts only run in `FootballWorld.advanceDay()`). |
| **M. Club Management** | `FinancesPage` (ticket pricing, budgets, forecasts, ledger), `StaffPage` (hire/renew/release), `AcademyPage` (promote/release), `InfrastructurePage` (stadium & 6 facilities) are all implemented and persisted. | **Disconnected Effects:** `StaffEngine` `injuryRecoveryReductionPct` & `matchPrepInsightLevel`, and `Infrastructure` `MEDICAL`, `ANALYSIS`, `SCOUTING_NETWORK` have no gameplay effect beyond maintenance cost & staff slot caps. |
| **N. Manager Career Progression** | `BoardRoomPage`, `JobCentrePage`, `ManagerProfilePage` implement board objectives, monthly evaluations, dismissal/severance, manager contract renewals, job vacancies/applications/offers, club switching, resignation, and retirement. | **Missing:** **Hall of Fame** (only per-save `careerHistory` & `achievements` exist). |

---

## 3. Gameplay Design Evaluation

| System | Manager Decisions | Supporting Info | Consequences & Sim Impact | Enjoyment, Friction & Delegation |
| :--- | :--- | :--- | :--- | :--- |
| **Daily Loop (Dashboard / Calendar)** | Advance day, inspect inbox, prepare next match | Next fixture, standings, squad readiness, finances | Advances world ticks, training, transfers, and (unfortunately) auto-sims matchdays | **High friction:** `Advance Day` can accidentally auto-sim your match; no `Advance to Next Match` button; full 22-row standings clutters dashboard. |
| **Squad & Tactics** | Pick XI, bench, formation, captain, 9 instructions, roles | OVR, condition, fatigue, sharpness, eligibility | Starters/subs + 5 instructions drive `match-kernel.ts`; 4 instructions + roles + familiarity do not | **Moderate friction:** Duplicated between `/tactics` and `/matchday/[fixtureId]`; "Auto-Pick" exists, which is good delegation. |
| **Training** | Weekly Mon–Sun sessions, intensity, individual focus | Condition, sharpness, XP, facility/staff bonuses | Directly drives attribute growth, fitness, and fatigue | **Good:** Clear weekly control; could benefit from assistant-manager auto-schedule presets. |
| **Scouting & Transfers** | Search, assign scouts, shortlist, bid, counter, contract | Fog-of-war ranges, scout knowledge %, budget/wage headroom | Builds squad, enforces budget & registration | **Incomplete loop:** Can sign new players, **cannot renew own players' contracts** or submit **loan** offers from UI. |
| **Matchday (Prep + Live)** | 20-check validation, live subs, tactical shifts, speed/skip | Opponent intel (FoW-gated), assistant manager tips, live stats | Live subs & 5 tactics directly alter match outcome | **Strongest feature:** Engaging, responsive, crash-safe; missing post-match morale & gate receipts in live/instant path. |
| **Club Ops & Career** | Ticket price, hire/fire staff, promote youth, upgrade facilities, board/jobs | Forecasts, board confidence, objectives, vacancies | Wages, training, youth, stadium capacity, club switching | **Over-engineered vs under-wired:** 6 facilities & 5 staff roles exist, but Medical/Analysis/Scouting Network upgrades don't affect injuries/intel/scouting. |

---

## 4. Mobile & Performance Readiness Notes

- **Layout:** `Navbar` includes a responsive mobile drawer (`mobileMenuOpen`), and pages use Tailwind responsive grids (`grid-cols-1 lg:grid-cols-3`). However, dense tables (`StandingsWidget`, `SquadPage`, `TransfersPage`) and `PitchBoard` drag/click interactions require targeted mobile viewport QA during S9.
- **Hardware Profile (Windows 11, i5-1135G7, 8 GB RAM):** Single-world JSON snapshot serialization in `saveWorldWithArchive()` takes ~4–7s on 10–30 season worlds (`S8_FINAL_RELEASE_GATE.md`), and ~0.5–1.5s on Season 1 saves. Avoiding unnecessary redundant `saveCareerWorld` calls and keeping dashboard queries lean is important for snappy UI responsiveness.

---

## 5. Verdict & Next Steps

FBM_GAME does **not** need new core simulation engines. All major engines already exist and are tested. S9 should focus exclusively on **closing the daily gameplay loop, wiring disconnected engine outputs to `match-kernel.ts` / `PostMatchProcessingService`, exposing missing human-manager actions (contract renewals, loans, advance-to-match), and streamlining the UI** (see `S9_IMPLEMENTATION_ROADMAP.md`).
