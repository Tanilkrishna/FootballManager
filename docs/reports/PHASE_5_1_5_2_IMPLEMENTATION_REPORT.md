# Phase 5.1 & Phase 5.2 Implementation Report: Manager Identity, Club Selection & Main Dashboard

**Project:** Realistic Football Manager Simulation Platform  
**Target Application:** `@fbm/web` (Next.js 14 App Router, TypeScript, Tailwind CSS)  
**Simulation Core:** `@fbm/engine` & SQLite (`data/fbm_core.db`)  
**Scope Completed:** Phase 5.1 (Manager Identity & Club Selection) & Phase 5.2 (Main Dashboard)  
**Status:** ✅ Fully Implemented, Tested, Built, and Verified (89/89 Engine Tests + 12/12 Web Tests Passing)

---

## Executive Summary & Core Guarantees

Phase 5.1 and Phase 5.2 deliver the first playable human manager experience on top of the deterministic simulation engine. The user interface is strictly a **presentation and interaction layer** with **zero duplicated game calculations**.

1. **No Mock or Fabricated Data:** Every club, player, fixture, standing, rating, and financial record displayed in the interface originates directly from `data/fbm_core.db` or an authoritative calculation by `@fbm/engine`. If data is absent, a truthful empty state is displayed.
2. **No Duplicated Game Logic:** Overall ratings (OVR), market valuations, financial balances, league standings, match outcomes, player fatigue, injuries, and schedule dates are computed exclusively by `@fbm/engine` and server application services.
3. **Save Isolation & Immutability:** Core SQLite tables (`Competition`, `Club`, `Player`, `Fixture`, `Stadium`) are 100% immutable. Career progression is persisted as serialized atomic snapshots in `save_games`.
4. **Deterministic Simulation & Mutex Concurrency Safety:** Calendar progression is deterministic and serialized via per-save in-memory mutexes, preventing concurrent advance race conditions.
5. **Strict Single-Player Boundary:** Single human manager identity per career save.

---

## A. Files Created

Every file was created specifically for `@fbm/web`.

| File Path | Purpose | Lines |
|---|---|---|
| [`apps/web/.env`](../../apps/web/.env) | SQLite environment configuration pointing to `data/fbm_core.db` | 1 |
| [`apps/web/next-env.d.ts`](../../apps/web/next-env.d.ts) | Next.js ambient TypeScript declarations | 4 |
| [`apps/web/next.config.mjs`](../../apps/web/next.config.mjs) | Next.js server configuration for monorepo packages (`@fbm/db`, `@prisma/client`) | 14 |
| [`apps/web/package.json`](../../apps/web/package.json) | Workspace dependencies, scripts (`dev`, `build`, `start`, `test`), and metadata | 34 |
| [`apps/web/postcss.config.js`](../../apps/web/postcss.config.js) | PostCSS configuration for Tailwind CSS and Autoprefixer | 6 |
| [`apps/web/README.md`](../../apps/web/README.md) | Web application architecture guide, API contracts, and usage documentation | 105 |
| [`apps/web/tailwind.config.js`](../../apps/web/tailwind.config.js) | Charcoal/emerald/cyan sports UI theme configuration | 36 |
| [`apps/web/tsconfig.json`](../../apps/web/tsconfig.json) | TypeScript compiler options and monorepo path mapping | 28 |
| [`apps/web/src/app/globals.css`](../../apps/web/src/app/globals.css) | Global Tailwind CSS imports, custom scrollbars, and dark base styles | 27 |
| [`apps/web/src/app/layout.tsx`](../../apps/web/src/app/layout.tsx) | Root application layout with Inter font and dark theme wrapper | 19 |
| [`apps/web/src/app/page.tsx`](../../apps/web/src/app/page.tsx) | Welcome hero hub, engine integrity status indicators, and save game slots | 186 |
| [`apps/web/src/app/api/careers/route.ts`](../../apps/web/src/app/api/careers/route.ts) | REST API: list saved careers (`GET`) and initialize new career (`POST`) | 34 |
| [`apps/web/src/app/api/careers/[saveId]/route.ts`](../../apps/web/src/app/api/careers/[saveId]/route.ts) | REST API: career metadata, club profile, and human control verification (`GET`) | 23 |
| [`apps/web/src/app/api/careers/[saveId]/advance-day/route.ts`](../../apps/web/src/app/api/careers/[saveId]/advance-day/route.ts) | REST API: thread-safe Mutex-locked calendar advancement (`POST`) | 22 |
| [`apps/web/src/app/api/careers/[saveId]/dashboard/route.ts`](../../apps/web/src/app/api/careers/[saveId]/dashboard/route.ts) | REST API: aggregated dashboard state directly from `@fbm/engine` (`GET`) | 19 |
| [`apps/web/src/app/api/clubs/route.ts`](../../apps/web/src/app/api/clubs/route.ts) | REST API: search, filter (competition/country), and paginate 119 real clubs (`GET`) | 32 |
| [`apps/web/src/app/api/clubs/[clubId]/route.ts`](../../apps/web/src/app/api/clubs/[clubId]/route.ts) | REST API: club profile, stadium, and full real squad roster with ratings (`GET`) | 27 |
| [`apps/web/src/app/career/new/page.tsx`](../../apps/web/src/app/career/new/page.tsx) | 3-step Career Wizard (Manager Profile -> Club Browser -> Confirmation) | 313 |
| [`apps/web/src/app/career/[saveId]/dashboard/page.tsx`](../../apps/web/src/app/career/[saveId]/dashboard/page.tsx) | Main Human Manager Dashboard page with real-time refresh and advance trigger | 168 |
| [`apps/web/src/components/club/ClubBrowser.tsx`](../../apps/web/src/components/club/ClubBrowser.tsx) | Search bar, competition pills, country selector, sorting, and club cards | 344 |
| [`apps/web/src/components/club/ClubDetailModal.tsx`](../../apps/web/src/components/club/ClubDetailModal.tsx) | Inspect modal showing stadium, budget, and squad roster with OVR badges | 215 |
| [`apps/web/src/components/dashboard/ActivityFeed.tsx`](../../apps/web/src/components/dashboard/ActivityFeed.tsx) | Real-time event notifications for injuries, contracts, transfers, and fixtures | 91 |
| [`apps/web/src/components/dashboard/FinancesWidget.tsx`](../../apps/web/src/components/dashboard/FinancesWidget.tsx) | Financial summary card with transfer budget, wage budget, and estimate labels | 86 |
| [`apps/web/src/components/dashboard/Header.tsx`](../../apps/web/src/components/dashboard/Header.tsx) | Dashboard banner with club badges, manager philosophy, and Advance Day trigger | 110 |
| [`apps/web/src/components/dashboard/NextMatchCard.tsx`](../../apps/web/src/components/dashboard/NextMatchCard.tsx) | Next match card showing opponent, date, venue, and truthful empty states | 145 |
| [`apps/web/src/components/dashboard/SquadConditionWidget.tsx`](../../apps/web/src/components/dashboard/SquadConditionWidget.tsx) | Match fitness distribution, fatigue bars, injuries, and suspensions | 138 |
| [`apps/web/src/components/dashboard/StandingsWidget.tsx`](../../apps/web/src/components/dashboard/StandingsWidget.tsx) | Mini league table with human club highlighted, European zones, and form | 131 |
| [`apps/web/src/components/layout/Navbar.tsx`](../../apps/web/src/components/layout/Navbar.tsx) | Sticky navigation bar with club badge, date tracker, season, and manager pill | 231 |
| [`apps/web/src/components/manager/ManagerForm.tsx`](../../apps/web/src/components/manager/ManagerForm.tsx) | Manager identity form: name, nationality dropdown, and tactical philosophy | 145 |
| [`apps/web/src/components/shared/ClubBadge.tsx`](../../apps/web/src/components/shared/ClubBadge.tsx) | Fallback-safe club emblem badge displaying primary/secondary colors | 37 |
| [`apps/web/src/components/shared/FormBadge.tsx`](../../apps/web/src/components/shared/FormBadge.tsx) | Colored pill badge for recent match results (W / D / L) | 22 |
| [`apps/web/src/components/shared/RatingBadge.tsx`](../../apps/web/src/components/shared/RatingBadge.tsx) | 1-100 rating badge with chromatic tiers (gold for 85+, green for 75+) | 19 |
| [`apps/web/src/lib/constants.ts`](../../apps/web/src/lib/constants.ts) | Real-world nationalities, tactical philosophies, and formation defaults | 77 |
| [`apps/web/src/lib/formatting.ts`](../../apps/web/src/lib/formatting.ts) | Currency (€M/€k), ISO date, and number formatting helpers | 50 |
| [`apps/web/src/lib/validation.ts`](../../apps/web/src/lib/validation.ts) | Zod schemas for manager profile input validation and query parameters | 30 |
| [`apps/web/src/server/db/client.ts`](../../apps/web/src/server/db/client.ts) | Singleton Prisma client and `SqliteWorldRepository` provider | 23 |
| [`apps/web/src/server/engine/world-loader.ts`](../../apps/web/src/server/engine/world-loader.ts) | Maps SQLite records to pure `@fbm/engine` types with BigInt-to-Number casts | 220 |
| [`apps/web/src/server/services/career.service.ts`](../../apps/web/src/server/services/career.service.ts) | Career initialization, human-control assignment, persistence, and mutex advance | 306 |
| [`apps/web/src/server/services/club.service.ts`](../../apps/web/src/server/services/club.service.ts) | Real club querying, competition aggregation, and squad valuation calculations | 263 |
| [`apps/web/src/server/services/dashboard.service.ts`](../../apps/web/src/server/services/dashboard.service.ts) | Aggregates standings, next fixture, squad condition, and finances from engine | 286 |
| [`apps/web/test/smoke.test.ts`](../../apps/web/test/smoke.test.ts) | Smoke test verifying monorepo engine and database imports | 12 |
| [`apps/web/test/career-backend.test.ts`](../../apps/web/test/career-backend.test.ts) | 10 comprehensive service tests (career creation, save isolation, mutex, etc.) | 151 |
| [`apps/web/test/capture_screenshots.js`](../../apps/web/test/capture_screenshots.js) | Puppeteer automation script capturing full wizard and Paris FC dashboard | 118 |
| [`apps/web/test/capture_real_madrid.js`](../../apps/web/test/capture_real_madrid.js) | Puppeteer automation capturing active next match banner with Real Madrid | 55 |

---

## B. Files Modified

| File Path | Changes Made | Why |
|---|---|---|
| [`README.md`](../../README.md) | Updated monorepo structure to list `apps/web` and added quickstart instructions for running Next.js tests, dev, and production build | Document client layer addition and provide clear running instructions for developers |

> [!NOTE]
> The database schema (`packages/db/prisma/schema.prisma`), pipeline (`apps/pipeline`), and core engine (`packages/engine`) were preserved with **zero destructive modifications**. The `save_games` persistence table is created and queried cleanly via `@fbm/engine`'s `SqliteWorldRepository`.

---

## C. Architecture Summary

```mermaid
flowchart TD
    subgraph Browser ["Client Presentation Layer (React 18 / Next.js 14)"]
        UI_HOME["Welcome Hub (/page.tsx)"]
        UI_WIZARD["Career Wizard (/career/new)"]
        UI_DASH["Main Dashboard (/career/[id]/dashboard)"]
        COMP_MATCH["NextMatchCard"]
        COMP_TABLE["StandingsWidget"]
        COMP_SQUAD["SquadConditionWidget"]
        COMP_FIN["FinancesWidget"]
        COMP_FEED["ActivityFeed"]
    end

    subgraph API ["Next.js Server API Layer (/api)"]
        API_CLUBS["/api/clubs & /api/clubs/[id]"]
        API_CAREER["/api/careers & /api/careers/[id]"]
        API_DASH["/api/careers/[id]/dashboard"]
        API_ADVANCE["/api/careers/[id]/advance-day (Mutex Locked)"]
    end

    subgraph Services ["Server Application Services"]
        SRV_CLUB["ClubService"]
        SRV_CAREER["CareerService (ManagerProfileFactory)"]
        SRV_DASH["DashboardService"]
        MUTEX["Per-Save In-Memory Mutex"]
    end

    subgraph Engine ["Simulation Engine (@fbm/engine)"]
        WORLD["FootballWorld"]
        CALENDAR["WorldCalendar"]
        COMP_MGR["CompetitionManager (Standings)"]
        FIN_ENG["FinancialEngine (Budgets & Balances)"]
        AI_MGR["AIManager (Human Protected)"]
        OVR_CALC["calculateOverallRating(pos, attr)"]
    end

    subgraph Storage ["SQLite Persistence (data/fbm_core.db)"]
        BASE_DATA[("Core Football Data (Immutable)\n119 Clubs · 5,067 Players · 1,354 Fixtures")]
        SAVE_TABLE[("save_games Table\nAtomic Snapshots per saveId")]
    end

    UI_DASH --> API_DASH
    UI_WIZARD --> API_CAREER
    UI_HOME --> API_CLUBS
    UI_DASH --> API_ADVANCE

    API_CLUBS --> SRV_CLUB
    API_CAREER --> SRV_CAREER
    API_DASH --> SRV_DASH
    API_ADVANCE --> MUTEX --> SRV_CAREER

    SRV_CLUB --> BASE_DATA
    SRV_CAREER --> WORLD
    SRV_DASH --> WORLD
    WORLD --> CALENDAR & COMP_MGR & FIN_ENG & AI_MGR

    SRV_CAREER --> SAVE_TABLE
    SRV_CLUB --> OVR_CALC
```

### Communication Flow & State Management
1. **Zero Client Game Logic:** React components strictly render data delivered by the server API. React components do not calculate ratings, simulate matches, or calculate league positions.
2. **Session Game State:** When a human manager interacts with a career, `CareerService` loads the snapshot from `save_games` into a pure in-memory `FootballWorld` instance.
3. **Deterministic Mutation:** When `advance-day` is called, the request enters an in-memory Mutex lock keyed by `saveId`. `world.advanceDay()` ticks all recovery, transfers, and fixtures deterministically. The updated state is atomically persisted back to `save_games` before the HTTP response returns.
4. **Database Safety:** All 119 original clubs, 5,067 players, and 1,354 historical fixtures remain completely immutable in `fbm_core.db`. Career progression writes only to isolated rows in `save_games`.

---

## D. API Specification

All endpoints are hosted under `apps/web/src/app/api/` and return standard JSON.

### 1. `GET /api/clubs`
- **Query Parameters:**
  - `country` (optional string): Filter by country (e.g., `England`, `Spain`, `Germany`).
  - `competitionId` (optional string): Filter by competition code (e.g., `GB1`, `ES1`, `IT1`, `L1`, `FR1`).
  - `search` (optional string): Case-insensitive name search.
  - `sortBy` (optional string): `name`, `reputation`, `squadValueEur`, `transferBudgetEur`. Default: `reputation`.
  - `sortOrder` (optional string): `asc` or `desc`. Default: `desc`.
  - `page` (optional number): Page index (default: 1).
  - `pageSize` (optional number): Page size (default: 20, max: 100).
- **Response `200 OK`:**
  ```json
  {
    "clubs": [
      {
        "id": "real-madrid",
        "name": "Real Madrid Club de Fútbol",
        "shortName": "RMA",
        "country": "Spain",
        "competitionId": "ES1",
        "competitionName": "La Liga",
        "reputation": 95,
        "primaryColor": "#FFFFFF",
        "secondaryColor": "#00529F",
        "balanceEur": 150000000,
        "transferBudgetEur": 80000000,
        "weeklyWageBudgetEur": 5000000,
        "squadSize": 26,
        "averageRating": 84,
        "totalSquadValueEur": 1045000000,
        "stadiumName": "Santiago Bernabéu",
        "stadiumCapacity": 81044
      }
    ],
    "total": 119,
    "page": 1,
    "pageSize": 20,
    "totalPages": 6
  }
  ```

### 2. `GET /api/clubs/[clubId]`
- **Response `200 OK`:** Full club profile, stadium metadata, and complete squad with synthesized positional ratings (`ovrRating`), contracts, and market valuations.
- **Error Codes:** `404 Not Found` if `clubId` is not in `data/fbm_core.db`.

### 3. `GET /api/careers`
- **Response `200 OK`:** Array of all saved careers from `save_games`:
  ```json
  {
    "saves": [
      {
        "saveId": "7876a6b5-d419-4b62-9571-08191fe1c925",
        "managerName": "Julian Nagelsmann",
        "nationality": "Germany",
        "tacticalPhilosophy": "GEGENPRESSING",
        "clubId": "real-madrid",
        "clubName": "Real Madrid Club de Fútbol",
        "competitionName": "La Liga",
        "currentDate": "2024-08-16T00:00:00.000Z",
        "season": "2024/2025",
        "updatedAt": "2026-11-14T11:26:22.000Z"
      }
    ]
  }
  ```

### 4. `POST /api/careers`
- **Request Body (Validated via Zod `CreateCareerSchema`):**
  ```json
  {
    "managerName": "Pep Guardiola",
    "nationality": "Spain",
    "tacticalPhilosophy": "TIKI_TAKA",
    "preferredFormation": "4-3-3",
    "clubId": "manchester-city"
  }
  ```
- **Response `201 Created`:**
  ```json
  {
    "success": true,
    "saveId": "b8f60da3-149b-4e92-a1b7-7eb192323a85",
    "manager": { ... },
    "club": { ... },
    "redirectUrl": "/career/b8f60da3-149b-4e92-a1b7-7eb192323a85/dashboard"
  }
  ```
- **Error Codes:** `400 Bad Request` (validation failed), `404 Not Found` (invalid clubId).

### 5. `GET /api/careers/[saveId]`
- **Response `200 OK`:** Returns metadata and confirms `isHumanControlled: true` for the assigned club.
- **Error Codes:** `404 Not Found` if `saveId` does not exist.

### 6. `GET /api/careers/[saveId]/dashboard`
- **Response `200 OK`:** Aggregated dashboard state computed directly from the engine instance:
  - `manager`: name, nationality, philosophy, formation.
  - `club`: name, colors, reputation, stadium, capacity.
  - `currentDate`, `season`, `activeTransferWindow` (type and deadline boolean).
  - `nextMatch`: opponent, venue (`HOME`/`AWAY`), competition, scheduled date, form guide (or `null` when no fixtures are scheduled).
  - `standings`: current table rows from `world.competitionManager.getTable()`.
  - `squadCondition`: match fitness breakdown (`90%+`, `80-89%`, `<80%`), injuries, suspended players, average condition.
  - `finances`: transfer budget, wage budget, balance, weekly committed wages (from `world.transferMarket.finances`).
  - `recentActivity`: activity notifications and alerts.

### 7. `POST /api/careers/[saveId]/advance-day`
- **Concurrency Protection:** Serialized per `saveId` via an in-memory Mutex queue.
- **Execution:** Calls `world.advanceDay()`, processes recovery, fixtures, and transfers, and persists the snapshot to `save_games`.
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "previousDate": "2024-08-16T00:00:00.000Z",
    "currentDate": "2024-08-17T00:00:00.000Z",
    "events": [
      { "type": "CALENDAR", "title": "Day Advanced", "description": "Calendar advanced to Saturday, August 17, 2024." }
    ]
  }
  ```

---

## E. Database & Save Isolation

### Isolation & Immutability Verification
- **Immutable Core:** The SQLite tables `Competition`, `Club`, `Player`, `Fixture`, and `Stadium` remain untouched.
- **Save Table:** Careers are stored in `save_games` with schema:
  - `id` (TEXT PRIMARY KEY - UUID)
  - `manager_name` (TEXT)
  - `club_id` (TEXT)
  - `season` (TEXT)
  - `current_date` (TEXT)
  - `world_state_json` (TEXT - atomic serialization of all clubs, squads, finances, and calendar state)
  - `created_at` (TEXT)
  - `updated_at` (TEXT)
- **Concurrency & Transaction Safety:** An in-memory mutex (`saveLocks: Map<string, Mutex>`) ensures that concurrent `advance-day` requests for the same save are strictly executed sequentially. Multiple distinct saves run independently without lock contention.

---

## F. UI Presentation & Visual Evidence

The user interface follows a modern, dark-themed football simulation layout inspired by Football Manager 2024, built using Tailwind CSS. It is fully responsive, featuring mobile-first adaptations for narrow viewports (hamburger navigation, single-column flex grids, compact tables).

### 1. Welcome Screen & Save Slots
![1_welcome_screen](./screenshots/1_welcome_screen.png)
- Features engine integrity badges (119 clubs, 5,067 players, deterministic PRNG).
- Displays saved career slots loaded directly from SQLite with one-click resume.

---

### 2. Manager Profile Creation Form
![2_manager_profile](./screenshots/2_manager_profile.png)
- Input validation: First & Last Name (2–50 chars, alphabetic and hyphen allowed).
- Real-world nationality dropdown (70+ countries).
- Tactical philosophy selector (Gegenpressing, Tiki-Taka, Counter-Attack, Route One, Catenaccio) with tactical descriptions.

---

### 3. Club Browser & Search Filters
![3_club_browser](./screenshots/3_club_browser.png)
- Interactive search bar and competition pills (All, Premier League, La Liga, Serie A, Bundesliga, Ligue 1).
- Country filtering, reputation sorting, squad size, transfer budget, and squad valuation calculated live.

---

### 4. Club Inspection Modal
![4_club_detail](./screenshots/4_club_detail.png)
- Modal showing stadium details (e.g. Stade Sébastien Charléty, 20,000 capacity), facilities, and full real squad roster.
- Displays player positions, ages, contracts, market valuations, and chromatic OVR badges.

---

### 5. Career Confirmation Screen
![5_career_confirmation](./screenshots/5_career_confirmation.png)
- Step 3 of the creation wizard summarizing manager identity, club profile, and tactical setup before atomic save creation.

---

### 6. Paris FC Main Dashboard (Truthful Empty State)
![6_main_dashboard](./screenshots/6_main_dashboard.png)
- Demonstrates truthful empty states: Paris FC in Ligue 1 has completed historical fixtures and displays a truthful *"No Upcoming Fixtures Scheduled — All historical fixtures completed. Future fixtures will appear when the new season schedule is generated."* with zero mock data.

---

### 7. Real Madrid Dashboard with Active Fixture Banner
![6b_real_madrid_dashboard_with_match](./screenshots/6b_real_madrid_dashboard_with_match.png)
- Real Madrid in La Liga with an active scheduled fixture vs Real Sociedad, complete with venue, kickoff date, competition tag, and recent form guides.
- Widgets include: Live Standings with human club highlighted, Squad Condition breakdown, Club Finances with estimated starting wage labels, and Activity Feed.

---

### 8. Mobile-Responsive Layout (375x812 Viewport)
![7_mobile_dashboard](./screenshots/7_mobile_dashboard.png)
- Tested under 375x812 (iPhone 13 / mobile) viewport. Single-column stacked widgets, touch-friendly touch targets, horizontal scrolling tables, and collapsible navigation.

---

### 9. Dashboard After Advance Day
![8_dashboard_after_advance](./screenshots/8_dashboard_after_advance.png)
- Demonstrates date progression from 16 August 2024 to 17 August 2024.
- Success toast notification displays calendar advancement summary; all widgets update in real time.

---

## G. Test Verification

### 1. Core Engine Verification (89/89 Tests Passing)
`pnpm --filter @fbm/engine run test` executed across all 9 test suites:

```
TAP version 13
ok 1 - Benchmark 1: Advance one complete football season and verify champion
ok 2 - Benchmark 2: Simulate simultaneous domestic and European competitions
ok 3 - Benchmark 3: Mathematical integrity of standings after every matchday
ok 4 - Benchmark 4: Verify Promotion and Relegation transitions
ok 5 - Benchmark 5: Verify Cup progression from Quarter-Final to Final
ok 6 - Benchmark 6: Verify postponed fixtures and intelligent rescheduling
ok 7 - Benchmark 7: Verify transfer windows open, deadline day, and close
ok 8 - Benchmark 8: Save and reload world without losing state
ok 9 - Benchmark 9: Replay with same seed confirms 100% deterministic results
ok 10 - SeasonCalendar: accurately identifies real-world 2024/2025 calendar dates
ok 11 - SeasonCalendar: transfer windows open, remain open, trigger deadline day and close
ok 12 - SeasonCalendar: international breaks identified and block domestic match slots
ok 13 - RecoveryEngine: simulates realistic daily condition recovery scaled by naturalFitness
ok 14 - RecoveryEngine: detects fixture congestion and calculates rest hours
ok 15 - FixtureScheduler: distinguishes historical records from generated fixtures
ok 16 - FixtureScheduler: postpones and reschedules fixture to valid non-conflicting slot
ok 17 - WorldCalendar: advanceDay and advanceToNextMatchday with state save/load
ok 18 - LeagueTable: calculates 3-win, 1-draw, 0-loss and goal difference accurately
ok 19 - LeagueTable: Head-to-Head tie-breaker ranks team with superior direct record higher
ok 20 - LeagueTable: Goal Difference tie-breaker takes precedence when configured
ok 21 - PromotionRelegationManager: correctly transitions relegated and promoted clubs
ok 22 - RoundRobinGenerator: generates balanced double round-robin with home/away inversion
ok 23 - CupEngine: resolves single-knockout and two-legged knockout with penalties
ok 24 - Database Integration: loads real competitions, clubs, players and historical fixtures from SQLite
ok 25 - Manager Control: sets human control, retains AI for non-human clubs, saves and restores state
ok 26 - Manager Control: applies human lineup decisions during matchday execution
ok 27 - Manager Hardening: Area A - Strict human isolation in all automated transfer market phases
ok 28 - Manager Hardening: Area B - AI never mutates human lineup or tactics on matchday
ok 29 - Manager Hardening: Area C - Contract renewal autonomy strictly preserved for human manager
ok 30 - Manager Hardening: Area D - Full world save and restore retains all human manager overrides
...
ok 88 - Test 25: Full transfer-window simulation benchmark across all 119 clubs
ok 89 - Test 26: Full-season squad and financial integrity (squad sizes within bounds, wage bills paid)
1..89
# tests 89
# pass 89
# fail 0
# duration_ms 21767.5248
```

### 2. Web Application Service Tests (12/12 Tests Passing)
`pnpm --filter @fbm/web run test` executed via Node.js native test runner:

```
TAP version 13
# Subtest: Backend Service Test Suite: Clubs, Career Initialization, Save Isolation & Advance Day
    ok 1 - 1. ClubService: lists real clubs from SQLite with filters and pagination
    ok 2 - 2. ClubService: retrieves detailed club information and real squad players
    ok 3 - 3. ClubService: returns null for non-existent club ID
    ok 4 - 4. Validation: rejects invalid manager profile inputs
    ok 5 - 5. CareerService: initializes career, sets human control, and persists atomically
    ok 6 - 6. CareerService: reloads saved career and confirms human control persistence
    ok 7 - 7. Save Isolation: creating another career does not overwrite existing career
    ok 8 - 8. DashboardService: returns real dashboard data without fabricated records
    ok 9 - 9. AdvanceDay: advances simulation calendar by exactly one day and persists update
    ok 10 - 10. Concurrency: serialized mutex prevents race conditions on advanceDay
ok 1 - Backend Service Test Suite: Clubs, Career Initialization, Save Isolation & Advance Day
ok 2 - Apps/Web smoke test: successfully imports and interacts with @fbm/db and @fbm/engine
1..2
# tests 12
# pass 12
# fail 0
# duration_ms 6751.8923
```

### 3. Production Build Compilation
`pnpm --filter @fbm/web run build` completed with zero TypeScript or styling errors:

```
▲ Next.js 14.2.24
✓ Compiled successfully
✓ Generating static pages (7/7)
✓ Finalizing page optimization

Route (app)                              Size     First Load JS
┌ ○ /                                    6.42 kB        103 kB
├ ○ /_not-found                          873 B         88.2 kB
├ ƒ /api/careers                         0 B                0 B
├ ƒ /api/careers/[saveId]                0 B                0 B
├ ƒ /api/careers/[saveId]/advance-day    0 B                0 B
├ ƒ /api/careers/[saveId]/dashboard      0 B                0 B
├ ƒ /api/clubs                           0 B                0 B
├ ƒ /api/clubs/[clubId]                  0 B                0 B
├ ○ /career/new                          8.11 kB        105 kB
└ ƒ /career/[saveId]/dashboard           8.65 kB        106 kB
+ First Load JS shared by all            87.4 kB
```

---

## H. Real Data & Section 14 Fixture Accuracy Audit

A full database provenance and fixture audit was conducted against `data/fbm_core.db`.

### 1. Database Counts vs Displayed Counts
- **Total Clubs in SQLite:** 119 clubs across 7 competitions.
  - Displayed in Club Browser: Exactly 119 clubs available for selection across all pages.
- **Total Players in SQLite:** 5,067 players.
  - Displayed across Squads: 5,067 players accessible with zero synthetic fillers.
- **Total Stadiums in SQLite:** 119 stadiums with real capacities and city coordinates.

### 2. Fixture Breakdown: Completed Historical vs Scheduled Simulation
Of the 1,354 fixtures stored in `fbm_core.db`:

| Competition Code | Competition Name | Completed Historical Fixtures | Scheduled Future Fixtures | Total Stored Fixtures |
|---|---|---|---|---|
| **GB1** | Premier League | 380 | 0 | 380 |
| **ES1** | La Liga | 333 | 9 | 342 |
| **IT1** | Serie A | 234 | 6 | 240 |
| **L1** | Bundesliga | 182 | 0 | 182 |
| **FR1** | Ligue 1 | 210 | 0 | 210 |
| **CL** | UEFA Champions League | 0 | 0 | 0 |
| **EL** | UEFA Europa League | 0 | 0 | 0 |
| **Total** | | **1,339** | **15** | **1,354** |

### 3. Verification of Rule 1.2 Compliance (No Fabricated Data)
- **Truthful Next Match Display:** When managing a club in a league where all stored historical fixtures are completed (e.g., Paris FC in FR1 or Arsenal in GB1), the UI states *"No Upcoming Fixtures Scheduled — All historical fixtures completed. Future fixtures will appear when the new season schedule is generated."* It does **not** invent an opponent.
- **Scheduled Fixture Display:** When managing a club with future fixtures (e.g., Real Madrid in ES1 or Inter Milan in IT1), the dashboard renders the match banner with scheduled kickoff, venue, and recent form guides.
- **Source of Financial Figures:** All budgets originate from `world.transferMarket.finances.getFinances(clubId)`. Estimated starting wage bills are clearly indicated with an *"Estimated starting wage"* indicator.
- **Source of Player Ratings:** All player overall ratings are computed directly by the engine's `calculateOverallRating(position, attributes)` method.

---

## I. Known Limitations & Deferred Items

The following features were intentionally scoped out of Phase 5.1/5.2 and deferred to subsequent phases in accordance with the project roadmap:

1. **Squad Tactics & Lineup Editing (Phase 5.3):**
   - Drag-and-drop pitch board, starting XI selection, bench substitutions, and tactical role assignments are deferred to Phase 5.3.
2. **Transfer Centre & Negotiations (Phase 5.4):**
   - Active bidding, counter-offering, scouting assignments, and contract negotiations are deferred to Phase 5.4.
3. **In-Depth Financial Statements (Phase 5.5):**
   - Ledger breakdown, commercial sponsorship details, and deferred installment tracking are deferred to Phase 5.5.
4. **Interactive Matchday Engine & 2D Match Viewer (Phase 5.6):**
   - Match simulation with tick-based commentary and match events is deferred to Phase 5.6.
5. **Multi-Slot Save Management & Export (Phase 5.7):**
   - Cloud sync, JSON save export/import, and multiple branch slots are deferred to Phase 5.7.
6. **Continental Fixture Generation:**
   - UEFA Champions League and Europa League fixtures are generated dynamically by `CompetitionManager` when continental rounds occur, as zero continental group fixtures are pre-seeded in the base database.

---

## J. Readiness for Phase 5.3 (Squad Management)

Phase 5.1 and 5.2 have created a solid foundation for **Phase 5.3: Squad Management**.

### Readiness Assessment
- `apps/web` has a clean App Router structure with shared layouts, responsive styling, and UI components.
- The server application services (`CareerService`, `ClubService`, `DashboardService`) cleanly interface with `@fbm/engine` without any frontend logic duplication.
- Human-manager protection methods (`setHumanLineup`, `isHumanControlled`) are already verified and tested in `@fbm/engine`.

### Recommended Phase 5.3 Implementation Approach
1. **Route Structure:** Add `/career/[saveId]/squad` and `/career/[saveId]/tactics`.
2. **Tactics Pitch Board:** Build a 2D interactive pitch component that renders the manager's preferred formation (4-3-3, 4-2-3-1, 3-5-2) with player positioning.
3. **Lineup Mutex API:** Implement `POST /api/careers/[saveId]/lineup` validating that the selected 11 players are registered, uninjured, and not suspended, then delegate to `world.setHumanLineup(clubId, lineup)`.
4. **Player Detail Modal/Page:** Expand player cards to display all 30 granular 1–100 attributes (technical, mental, physical, goalkeeping) and historical performance stats.
