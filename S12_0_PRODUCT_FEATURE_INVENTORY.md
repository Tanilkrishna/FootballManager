# FBM_GAME — S12.0 Product Feature Inventory

- **Baseline**: Branch `stage-11`, HEAD `4bb43af0d00401c20174ec65a301ea62beab365e` (tag `s11-final-closure-stable`), production commit `96b16728bc010299e1ac6eb7e1fee81785514d66`
- **Scope**: Complete read-only audit of all 18 UI routes under `apps/web/src/app/`, all 29 components under `apps/web/src/components/`, and all API endpoints under `apps/web/src/app/api/careers/[saveId]/**`.
- **Method**: Direct source inspection of routes, components, API handlers, and server services. No production code was modified.
- **Note on verification**: Screen interactivity and browser rendering are cross-referenced with [S12_0_FIRST_SEASON_PLAYER_JOURNEY.md](file:///c:/Projects/FBM_GAME/S12_0_FIRST_SEASON_PLAYER_JOURNEY.md) and Stage 11 browser suite evidence (`S11_BROWSER_VERIFICATION.md`).

---

## 1. Status Summary

| Status | Count | Features / Areas |
| --- | ---: | --- |
| `COMPLETE_AND_PLAYABLE` | 3 | Finances, Live Match Playback & Post-Match, Core Matchday Components (5 of 8) |
| `FUNCTIONAL_BUT_NEEDS_UX` | 15 | Launch/Saves (`/`), New Career Wizard, Dashboard, Inbox, Profile, Job Centre, Board & Contract, Squad (5 tabs + Player Modal), Tactics, Training, Staff, Academy, Infrastructure, Scouting, Transfers, Matchday Prep |
| `PARTIALLY_IMPLEMENTED` | 1 | Historical Archives API (`transactions` exposed in `/finances`; `fixtures`, `players`, `stats` have no UI) |
| `BACKEND_ONLY` | 2 | `GET .../matches/[fixtureId]/statistics`, `GET .../matches/[fixtureId]/events` (superseded by `/report`) |
| `NOT_IMPLEMENTED` | 4 | Dedicated Calendar page, Dedicated Competitions/Standings/Fixtures hub, Dedicated Club Records & History page, Dedicated Settings page |
| `UI_ONLY` | 0 | — |
| `DISCONNECTED` | 0 | — |
| `DUPLICATED` | 1 | Tactical philosophy vs preset terminology (`TIKI_TAKA` vs `POSSESSION`) |
| `BROKEN` | 0 | (Note: targeted functional bugs exist inside `FUNCTIONAL_BUT_NEEDS_UX` screens and are cataloged in [S12_0_PRIORITIZED_BACKLOG.md](file:///c:/Projects/FBM_GAME/S12_0_PRIORITIZED_BACKLOG.md)) |

**Key takeaway**: FBM_GAME has **zero** mock/UI-only/disconnected pages. Every visible route is wired to a real server service and persisted in SQLite. The primary product gaps are **UX polish, destructive-action confirmations, raw enum/jargon cleanup, missing dedicated Calendar/History/Settings surfaces, and a handful of localized interactive bugs**.

---

## 2. Screen-by-Screen Inventory (18 Routes)

### 2.1 Launch & Career Save Selection — `/`
- **Source**: `apps/web/src/app/page.tsx` (285 lines)
- **Purpose**: Entry screen, new career launch, resume or delete existing saves.
- **Actions**: Start New Career (`/career/new`), Resume Saved Career, Load Save (`/career/[saveId]/dashboard`), Delete Save (with confirmation modal).
- **Backend / Persistence**: `GET /api/careers`, `DELETE /api/careers/[saveId]`.
- **States**: Loading spinner, empty CTA, delete error banner.
- **Key Findings**:
  - Developer-facing copy: `"PRNG / Mulberry32 Engine"`, `"SQL / Isolated Saves / Pristine Source DB"`, `"1-100 CC0 Attributes"`, `"Save Slot(s) in SQLite"`.
  - Save card omits `clubName` and `ClubBadge` despite importing `ClubBadge` (line 6).
  - Flat 2-column grid with no search/filter/sort/pagination (poor scaling with 219 existing saves in `data/fbm_core.db`).
  - Delete modal lacks focus trap and Escape key handling.
- **Status**: `FUNCTIONAL_BUT_NEEDS_UX`

### 2.2 New Career Wizard — `/career/new`
- **Source**: `apps/web/src/app/career/new/page.tsx` (356 lines), `ManagerForm.tsx` (201 lines), `ClubBrowser.tsx` (375 lines), `ClubDetailModal.tsx` (235 lines).
- **Purpose**: 3-step onboarding (Manager Profile → Club Selection → Confirmation).
- **Actions**: Set name/nationality/philosophy/difficulty; search/filter/sort/paginate clubs (12/page); inspect club details & squad modal; initialize save.
- **Backend / Persistence**: `GET /api/clubs`, `GET /api/clubs/[clubId]`, `POST /api/careers` → `CareerService.createCareer()`.
- **States**: Spinners, empty club filter, form validation errors, step 3 error banner. **Gap**: `ClubBrowser` fetch errors only `console.error` (line 64) and render empty state instead of error.
- **Key Findings**: Step 3 omits chosen `difficulty` and hardcodes `"16 August 2024"` (line 277). Search only triggers on Enter/button submit. Clickable `<div>`s used for stepper, philosophy cards, difficulty cards. Developer jargon (`"@fbm/engine"`, `"SQLite"`, `"Deterministic World"`).
- **Status**: `FUNCTIONAL_BUT_NEEDS_UX`

### 2.3 Career Dashboard — `/career/[saveId]/dashboard`
- **Source**: `apps/web/src/app/career/[saveId]/dashboard/page.tsx` (372 lines), `components/dashboard/{Header,NextMatchCard,StandingsWidget,SquadConditionWidget,FinancesWidget,ActivityFeed}.tsx`.
- **Purpose**: Central managerial hub and day/matchday progression controls.
- **Actions**: Advance Day, Advance to Match, Prepare/Review/Play/Resume Match, Complete Post-Match, Resolve Mandatory Decision, expand league table, jump to Inbox/Board/Jobs/Profile. Handles unemployed/retired states.
- **Backend / Persistence**: `GET /api/careers/[saveId]/dashboard`, `POST /api/careers/[saveId]/advance-day` (optimistic concurrency via `expectedVersion`, 409 refresh).
- **States**: Full-screen loading, error fallback, unemployed view, dismissible feedback/warning banners.
- **Key Findings**: `SquadConditionWidget` accepts `suspendedCount` prop (line 11) but never renders it. `ActivityFeed` items aren't clickable. `FinancesWidget`/`SquadConditionWidget` lack deep links. `StandingsWidget` lacks legend for CL/relegation row shading. Minor jargon (`"Rehydrating simulation state from SQLite"`, `"Engine Official Table"`).
- **Status**: `FUNCTIONAL_BUT_NEEDS_UX`

### 2.4 Career Inbox — `/career/[saveId]/inbox`
- **Source**: `apps/web/src/app/career/[saveId]/inbox/page.tsx` (523 lines).
- **Purpose**: Filterable decision hub (`ALL`, `ACTION_REQUIRED`, `TRANSFERS`, `CONTRACTS_BOARD`, `JOBS`, `CLUB`).
- **Actions**: Mark Read/Unread, Mark All Read, Accept, Finalize, Counter (inline fee or wage+years), Reject, Acknowledge, Promise Playing Time/Loan, Transfer List, contextual `actionUrl` link.
- **Backend / Persistence**: `GET .../inbox`, `POST .../inbox/[messageId]/read`, `POST .../inbox/[messageId]/action` (`expectedVersion`, 409 refresh).
- **Key Findings**: Every action/read toggle calls `load()` with `loading=true`, replacing the whole list with a spinner (scroll jump + flicker). Raw enum badges (`category`, `actionStatus`, `priority`). Missing `Navbar` context props. No confirmation on binding decisions (`REJECT`, `TRANSFER_LIST`, `ACCEPT`). Tabs lack ARIA tablist roles.
- **Status**: `FUNCTIONAL_BUT_NEEDS_UX`

### 2.5 Manager Profile — `/career/[saveId]/profile`
- **Source**: `apps/web/src/app/career/[saveId]/profile/page.tsx` (223 lines).
- **Purpose**: Reputation, Hall of Fame totals, employment stints, honours, retirement.
- **Backend / Persistence**: `GET .../manager`, `POST .../manager/retire`.
- **Key Findings**: **Critical UX hazard** — `Retire From Management` executes permanently on **single click with no confirmation modal**. Reputation scale inconsistency (`/ 100` overall vs `/99` breakdown). Raw enum strings. Missing `Navbar` context props.
- **Status**: `FUNCTIONAL_BUT_NEEDS_UX`

### 2.6 Managerial Job Centre — `/career/[saveId]/jobs`
- **Source**: `apps/web/src/app/career/[saveId]/jobs/page.tsx` (250 lines).
- **Purpose**: Browse club vacancies, submit applications, negotiate/accept/decline offers.
- **Backend / Persistence**: `GET .../jobs`, `POST .../jobs/[vacancyId]/apply`, `POST .../jobs/offers/[offerId]/respond`.
- **Key Findings**: Applications display raw `vacancyId` instead of club name. Negotiation inputs lack visible labels/units (`aria-label` only). Apply button stays enabled after applying. No confirmation on accepting offer. Missing `Navbar` props.
- **Status**: `FUNCTIONAL_BUT_NEEDS_UX`

### 2.7 Board Room & Contract — `/career/[saveId]/board`
- **Source**: `apps/web/src/app/career/[saveId]/board/page.tsx` (282 lines).
- **Purpose**: Board/supporter confidence, season objectives, evaluations, contract renewal, resignation.
- **Backend / Persistence**: `GET .../board`, `POST .../board/contract/respond`, `POST .../manager/resign`.
- **Key Findings**: **Critical UX hazard** — `Resign From Club` executes immediately on **single click with no confirmation modal**. Renewal inputs lack visible labels/units. Heading says `"Season Objectives (Simulated)"`. No 409 refresh handling. Missing `Navbar` props.
- **Status**: `FUNCTIONAL_BUT_NEEDS_UX`

### 2.8 Squad Management — `/career/[saveId]/squad`
- **Source**: `apps/web/src/app/career/[saveId]/squad/page.tsx` (959 lines), `components/squad/PlayerProfileModal.tsx` (1,020 lines).
- **Purpose**: 5-tab hub (`ROSTER`, `DEPTH`, `LOANS`, `REGISTRATION`, `DYNAMICS`) + 4-tab player modal (`attributes`, `contract`, `coach`, `stats`).
- **Backend / Persistence**: `GET .../squad`, `GET/PUT .../registration`, `GET .../squad/dynamics`, `POST .../transfers/loans/[loanId]/recall`, `GET .../players/[playerId]`, `GET .../contract`, `POST .../contract/renew`, `POST .../interact`, `POST .../promises`.
- **Key Findings**:
  - `fetchRegistration` (lines 80–91) and dynamics fetch (lines 97–104) swallow errors silently (stuck on loading).
  - Player profile fetch error uses blocking browser `alert()` (line 165).
  - `loadingProfile` state (line 55) is never rendered.
  - **Bug**: `PlayerProfileModal` header morale (line 240) and `happinessSummary` (line 726) read stale `player` instead of `displayPlayer` after interactions.
  - `agentFee` sent on renewal (line 153) has no UI input.
  - Modal lacks `role="dialog"`, `aria-modal`, Escape close, focus trap.
- **Status**: `FUNCTIONAL_BUT_NEEDS_UX`

### 2.9 Tactics & Lineup — `/career/[saveId]/tactics`
- **Source**: `apps/web/src/app/career/[saveId]/tactics/page.tsx` (645 lines), `PitchBoard.tsx` (210 lines), `TacticalInstructionsPanel.tsx` (226 lines).
- **Purpose**: Formation, captain, Starting XI, bench, roles, presets, 9 team tactical instructions.
- **Backend / Persistence**: `GET/PUT .../tactics`, `PUT .../lineup` (`expectedVersion`).
- **Key Findings**:
  - **Bug**: `executeSwap` (lines 200–297) has **no branch for `SUB ↔ SUB` swaps** — clicking two substitutes silently cancels.
  - **Bug**: `handleFormationChange` (lines 88–123) immediately calls `PUT /tactics` with full-page spinner, discarding unsaved local lineup/instruction changes.
  - `handleAutoPick` (lines 357–369) fires double toast overwriting formation feedback.
  - Tiny role `<select>` inside `PitchBoard` (`text-[9px]`, `max-w-[85px]`).
  - No unsaved-changes warning or 409 auto-reload.
  - Pitch slots and bench/reserve rows are clickable `<div>`s (not keyboard-accessible).
- **Status**: `FUNCTIONAL_BUT_NEEDS_UX`

### 2.10 Training — `/career/[saveId]/training`
- **Source**: `apps/web/src/app/career/[saveId]/training/page.tsx` (236 lines).
- **Purpose**: Tactical familiarity, weekly Mon–Sun schedule + intensity, per-player individual focus.
- **Backend / Persistence**: `GET/POST .../training` (`expectedVersion`).
- **Key Findings**: Hardcoded `Navbar` club colors (`#10b981`/`#0f172a`) and `'Manager'` name. Full-page spinner flash on every mutation. Individual training intensity not editable. No tooltips for `XP Bank` / `Tactical Familiarity`. Raw enums.
- **Status**: `FUNCTIONAL_BUT_NEEDS_UX`

### 2.11 Staff — `/career/[saveId]/staff`
- **Source**: `apps/web/src/app/career/[saveId]/staff/page.tsx` (253 lines).
- **Purpose**: Aggregate staff modifiers, current staff (Renew/Release), scouting department (read-only), free agents (Hire).
- **Backend / Persistence**: `GET .../staff`, `POST .../hire`, `POST .../[id]/release`, `POST .../[id]/renew`.
- **Key Findings**: **Release fires immediately with no confirmation dialog** despite paying severance. Hire/renew hardcode terms (no negotiation). Free agents silently capped at `.slice(0, 12)` with no search/filter/pagination. Hardcoded `Navbar` props. Full-page spinner flash on every action. Jargon (`"ScoutingEngine"`, `"bounded gameplay modifiers"`).
- **Status**: `FUNCTIONAL_BUT_NEEDS_UX`

### 2.12 Youth Academy — `/career/[saveId]/academy`
- **Source**: `apps/web/src/app/career/[saveId]/academy/page.tsx` (193 lines).
- **Purpose**: Youth ratings, active prospects (Promote/Release), alumni history.
- **Backend / Persistence**: `GET .../academy`, `POST .../promote`, `POST .../release`.
- **Key Findings**: Promote and Release fire immediately with **no confirmation dialog**. No player profile inspection, sorting, or filtering. Hardcoded `Navbar` props. Full-page spinner flash on every action.
- **Status**: `FUNCTIONAL_BUT_NEEDS_UX`

### 2.13 Club Infrastructure & Facilities — `/career/[saveId]/infrastructure`
- **Source**: `apps/web/src/app/career/[saveId]/infrastructure/page.tsx` (266 lines).
- **Purpose**: Cash/stadium/effects overview, 6 facility levels, board upgrade requests, active projects, request history.
- **Backend / Persistence**: `GET .../infrastructure`, `POST .../request`.
- **Key Findings**: **Bug** — feedback banner (lines 93–98) is **always styled green/emerald** even when a request is *rejected*. Hardcoded request amounts with no confirmation dialog. `boardRequests.slice(0, 6)` truncates silently. Hardcoded `Navbar` props. Full-page spinner flash. Jargon (`"Fog of War preserved"`).
- **Status**: `FUNCTIONAL_BUT_NEEDS_UX`

### 2.14 Scouting & Recruitment — `/career/[saveId]/scouting`
- **Source**: `apps/web/src/app/career/[saveId]/scouting/page.tsx` (1,252 lines).
- **Purpose**: 3 tabs (`Player Database`, `Shortlist`, `Scouting Staff`) + 3 modals (`Player Detail / Scout Report`, `Assign Scout`, `Make Transfer/Loan Offer`).
- **Backend / Persistence**: `GET .../scouting`, `GET/POST/DELETE .../shortlist`, `GET .../network`, `GET .../players/[playerId]`, `POST/DELETE .../assign`, `POST .../transfers/offers`.
- **Key Findings**: **8 fetch/action handlers swallow errors to `console.error` only**. `loadingPlayerDetail` never rendered. Scouting Staff table lacks `overflow-x-auto`. Tab bar lacks horizontal scroll on narrow viewports. Shortlist priority hardcoded to `'MEDIUM'`. Detail modal truncates attributes via `.slice(0, 12)`. Offer fee slider has no numeric input. Hardcoded `"5,067 players"` and jargon (`"Fog of War (0%)"`, `"Simulation-Generated Staff"`).
- **Status**: `FUNCTIONAL_BUT_NEEDS_UX`

### 2.15 Transfer Hub — `/career/[saveId]/transfers`
- **Source**: `apps/web/src/app/career/[saveId]/transfers/page.tsx` (947 lines).
- **Purpose**: 3 tabs (`Active Negotiations`, `Transfer Feed`, `Installments & Ledger`) + 2 modals (`Counter-Offer`, `Contract Negotiation`).
- **Backend / Persistence**: `GET .../transfers`, `POST .../offers/[offerId]/respond`, `POST .../contracts`, `POST .../finalize`.
- **Key Findings**: **`error` state (lines 33, 67) is never rendered** (failed load shows empty shell with no retry). Both Transfer Feed and Installments tables lack `overflow-x-auto`. **Installments table renders raw `sellerClubId`/`buyerClubId` instead of club names** (line 759). Sliders lack numeric inputs. No signing bonus input on outgoing contract proposals. Cannot start a new bid from Transfers.
- **Status**: `FUNCTIONAL_BUT_NEEDS_UX`

### 2.16 Finances — `/career/[saveId]/finances`
- **Source**: `apps/web/src/app/career/[saveId]/finances/page.tsx` (349 lines).
- **Purpose**: KPI cards, 30/90-day forecasts, ticket pricing form, recent ledger, lazy-loaded archived ledger (10/page).
- **Backend / Persistence**: `GET/POST .../finances`, `GET .../archives?type=transactions`.
- **Key Findings**: Strongest secondary page. Minor gaps: silent failure in `loadArchivedLedger`, missing `<label htmlFor>` on ticket price input, hardcoded `Navbar` manager name, no ledger filter/search/charts.
- **Status**: `COMPLETE_AND_PLAYABLE`

### 2.17 Matchday Preparation — `/career/[saveId]/matchday/[fixtureId]`
- **Source**: `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/page.tsx` (381 lines), `components/matchday/{MatchHeader,OpponentIntelligenceCard,SquadAvailabilityAudit,MatchdayTacticsAndLineup,PreMatchValidationPanel}.tsx`.
- **Purpose**: 5-tab pre-match flow (`Overview`, `Opponent`, `Squad`, `Tactics & Selection`, `Validation`).
- **Backend / Persistence**: `GET .../matchday/next`, `GET .../availability`, `GET .../opponent-report`, `GET/PUT .../preparation`, `POST .../validate`, `POST .../ready`.
- **Key Findings**:
  - Uses blocking `window.alert()` for errors and ready confirmation (line 157 literally says `"primed for kickoff in Phase 5.5.3."`).
  - Fetches `/matchday/next` instead of `[fixtureId]` metadata.
  - Validation tab badge shows `'ERRORS'` even when `validationResults` is null/unrun.
  - **Bug in `MatchdayTacticsAndLineup`**: changing formation (line 239) does not remap `starters` slotIds — unmatched players stack at `{ x: 50, y: 50 }`.
  - `SquadAvailabilityAudit` accepts `onSelectPlayer` prop that parent never passes.
  - `PreMatchValidationPanel` hardcodes `"20 mandatory matchday criteria"`.
- **Status**: `FUNCTIONAL_BUT_NEEDS_UX`

### 2.18 Live Match & Post-Match Report — `/career/[saveId]/matchday/[fixtureId]/live`
- **Source**: `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/live/page.tsx` (1,379 lines), `components/matchday/{MatchPitchView,TacticalControlsDrawer,AssistantManagerPanel}.tsx`.
- **Purpose**: Pre-match kickoff/instant result, interactive server-authoritative playback (1x/2x/4x, HT/FT skip, live tactics/subs, assistant manager), full-time report (stats, home/away ratings, table impact, post-match consequences + atomic commit gate).
- **Backend / Persistence**: `simulation-status`, `report`, `post-match`, `session/*`, `simulate`, `preparation`, `matchday/next`.
- **Key Findings**: Strongest matchday experience. Minor issues: sticky header lacks mobile wrap / shows `"Engine Version: 1.0.0-matchsim"`; away team name `text-xl` (vs home `text-xs sm:text-xl`); `TacticalControlsDrawer` `draft` state never re-syncs if Assistant Manager changes tactics externally; fetches `/matchday/next` instead of `[fixtureId]` metadata.
- **Status**: `COMPLETE_AND_PLAYABLE`

---

## 3. Backend-Only / Partially Exposed Capabilities

| Endpoint | Status | Notes |
| --- | --- | --- |
| `GET /api/careers/[saveId]/archives?type=fixtures` | `BACKEND_ONLY` | Supported by `ArchivesService.query()`, zero UI callers |
| `GET /api/careers/[saveId]/archives?type=players` | `BACKEND_ONLY` | Supported by `ArchivesService.query()`, zero UI callers |
| `GET /api/careers/[saveId]/archives?type=stats` | `BACKEND_ONLY` | Supported by `ArchivesService.query()`, zero UI callers |
| `GET /api/careers/[saveId]/matches/[fixtureId]/statistics` | `BACKEND_ONLY` | Superseded by `/report` |
| `GET /api/careers/[saveId]/matches/[fixtureId]/events` | `BACKEND_ONLY` | Superseded by `/report` |

## 4. Missing Dedicated Product Surfaces

1. **Calendar / Schedule** (`NOT_IMPLEMENTED`) — players can advance day-by-day or jump to next match, but cannot view a monthly/season fixture & event calendar.
2. **Competitions / Standings / Fixtures Hub** (`NOT_IMPLEMENTED`) — standings appear only as a compact widget on Dashboard (top 6 + user row, expandable) with no dedicated league table/fixtures/other-competitions browser.
3. **Career History / Club Records & Archives** (`NOT_IMPLEMENTED`) — `ArchivesService` already stores historical fixtures and player records; only Profile shows brief stint summaries.
4. **Settings / Preferences** (`NOT_IMPLEMENTED`) — no UI for UI preferences, currency/unit formatting, match playback defaults, or save management options.
5. **Dedicated Player Profile Route** (`NOT_IMPLEMENTED`) — players are inspected via `PlayerProfileModal` on `/squad` and a truncated modal on `/scouting` (no linkable `/players/[playerId]` view).
