# FBM_GAME — S12.0 UI & UX Assessment

- **Scope**: Design system, visual hierarchy, typography, color palette, spacing, forms, tables, modals, notifications, pitch visualization, player presentation, terminology, and interaction consistency across `apps/web/src/`.
- **Design Direction Target**: Clean football management interface, minimal sidebar, accessible inbox, uncrowded dashboard, meaningful football statistics, manager-focused language, progressive disclosure.

---

## 1. Existing Design System Audit

### Palette & Theme (`apps/web/tailwind.config.js`, `apps/web/src/app/globals.css`)
- **Theme**: Dark-only (`<html lang="en" className="dark">`), background `#0a0d14`, card `#10141e` (hover `#161c2c`, active `#1c2438`), border `#1f293d` (subtle `#162030`, accent `#2f3d5c`), primary accent emerald `#10b981` / `#059669`, secondary cyan `#06b6d4` / `#0891b2`.
- **Verdict**: Strong, cohesive, football-management-appropriate dark theme with good surface separation and crisp contrast on primary text (`#f1f5f9`).
- **Gap**: No centralized semantic status tokens for **warning / danger / info / injured / suspended / morale** — components mix `amber-*`, `yellow-*`, `orange-*`, `rose-*`, and `red-*` inconsistently.

### Typography
- **Font**: `Inter, system-ui, -apple-system, sans-serif` (clean, legible). Monospace used effectively for dates, ratings, currency, and match clocks.
- **Gap**: Heavy overuse of tiny uppercase `text-[9px]`–`text-[10px]` labels and `font-mono` for non-tabular UI prose (e.g., `"Engine Official Table"`, badges, sublabels). Micro-text below `11px` hurts readability, especially on mobile.

### Shared Primitives (`apps/web/src/components/shared/`)
Currently only **3** shared UI primitives exist:
- `ClubBadge.tsx` (good, clean, reusable)
- `FormBadge.tsx` (good, clean, W/D/L badges)
- `RatingBadge.tsx` (good, clean, color-coded rating pill)

**Missing essential shared primitives** (causing repeated bugs & inconsistencies across 18 pages):
- `Modal` / `Dialog` (Escape key, backdrop click, focus trap, `role="dialog"`, `aria-modal`, `aria-label` on close button)
- `ConfirmDialog` (missing on Retire, Resign, Staff Release, Academy Release/Promote, Transfer Reject/Accept)
- `Toast` / `AlertBanner` (currently reimplemented per page; Infrastructure renders rejections green; Matchday Prep/Squad still use `window.alert()`)
- `Tabs` (proper `role="tablist"`, `role="tab"`, `aria-selected`, mobile `overflow-x-auto`)
- `EmptyState` / `ErrorState` / `LoadingSkeleton` (prevents silent fetch failures and full-page spinner flashes on mutation)
- `EnumLabel` / `formatEnum()` helper (prevents raw uppercase `TRANSFER_OFFER`, `KEY_PLAYER`, `VERY_DEFENSIVE` leaking into UI)
- `AppShell` / unified `Navbar` hydration (prevents 4 pages hardcoding `#10b981`/`#0f172a` and `'Manager'`)
- `DualInput` (number input paired with slider for transfer fees/wages)
- `DataTable` wrapper (guaranteed `overflow-x-auto`, sticky header, keyboard-accessible row action)

---

## 2. Major UX Defects

### 2.1 Developer-Facing Copy & Raw Enums (High Impact on Immersion)
Representative examples verified in source:
- **Home (`/`)**: `"Mulberry32 Engine"`, `"PRNG / 100% Deterministic"`, `"SQL / Isolated Saves / Pristine Source DB"`, `"CC0 Public Domain Datasets"`, `"Save Slot(s) in SQLite"`.
- **Navbar**: Subtitle `"Deterministic Sim"`.
- **New Career (`/career/new`)**: `"in @fbm/engine"`, `"dedicated SQLite snapshot"`, `"Initializing Deterministic World..."`, `"Loading verified club dataset from SQLite..."`.
- **Dashboard**: `"Rehydrating simulation state from SQLite"`, `"Engine Official Table"`, `"Verified Balance"`, `"Post-Match Lifecycle Processing Pending"`.
- **Board**: `"Season Objectives (Simulated)"`.
- **Staff / Academy / Infrastructure**: `"ScoutingEngine"`, `"bounded gameplay modifiers"`, `"Annual deterministic youth intakes"`, `"Fog of War preserved"`.
- **Scouting / Transfers**: `"Search 5,067 players with server-authoritative fog of war"`, `"Double-entry verified transactions"`, `"Simulation-Generated Staff"`.
- **Matchday Prep / Live**: `"primed for kickoff in Phase 5.5.3."` (`window.alert`), `"Engine Version: 1.0.0-matchsim"`, `"Post-Match Lifecycle Committed Atomically"`.
- **Raw IDs**: Transfer Installments table shows raw `sellerClubId`/`buyerClubId` (`transfers/page.tsx:759`); Job Centre Applications shows raw `Vacancy {a.vacancyId}` (`jobs/page.tsx:236`).
- **Raw Enums**: Shown directly on Inbox, Profile, Jobs, Board, Squad, Training, Staff, Academy, Infrastructure, Scouting, Transfers, Finances, MatchHeader, and SquadAvailabilityAudit.

### 2.2 Destructive Actions Without Confirmation
1. `Retire From Management` (`/profile`) — permanently ends career on single click.
2. `Resign From Club` (`/board`) — leaves club immediately on single click.
3. `Release` staff (`/staff`) — triggers severance immediately on single click.
4. `Release` / `Promote` youth player (`/academy`) — irreversible roster change on single click.

### 2.3 Full-Page Spinner Flashes & Silent Failures
- **Mutation flicker**: Inbox, Training, Staff, Academy, and Infrastructure call `load()` with `setLoading(true)` after mutations, wiping scroll position and flashing the entire page to a spinner.
- **Silent errors**: Scouting (8 handlers), Finances archived ledger, Squad Registration & Dynamics tabs, and Transfers main fetch (`error` state never rendered).
- **Blocking native `alert()`**: Squad player profile fetch error and Matchday Prep save/validate/ready actions.

### 2.4 Terminology Inconsistency
- Tactical philosophy in `constants.ts` uses **`TIKI_TAKA`**, while tactical preset in `tactical-presets.ts` uses **`POSSESSION`**.
- Manager Profile displays overall reputation out of **`/ 100`**, while breakdown metrics display **`/99`**.
- Home page and New Career hardcode `"119 verified clubs"`, `"5,067 players"`, `"16 August 2024"` instead of reading live API values.

### 2.5 Pitch Visualization & Data Visualization
- **Strengths**: `PitchBoard` (tactics) and `MatchPitchView` (live match) are clean, honest, 2D formation-based pitches with clear condition/card indicators and no fake physics claims.
- **Gaps**:
  - `PitchBoard` per-player role `<select>` is too small (`text-[9px]`, `max-w-[85px]`).
  - `MatchdayTacticsAndLineup` doesn't remap `starters` slotIds on formation change (stacks unmatched players at center `{ x: 50, y: 50 }`).
  - No charts anywhere in Finances (cash-flow trend), Squad (attribute radar/grouped bars), or History (season position progression).

### 2.6 Navigation & Chrome Overload
- Top horizontal `Navbar` carries **15 destinations** (8 primary links + 5 Club dropdown items + Inbox + Saves), only displays desktop links at `xl:` (`>=1280px`), and has a mobile active-route bug (`Navbar.tsx:418`).
- Full proposal for a minimal sidebar is documented in [S12_0_INFORMATION_ARCHITECTURE.md](file:///c:/Projects/FBM_GAME/S12_0_INFORMATION_ARCHITECTURE.md).
