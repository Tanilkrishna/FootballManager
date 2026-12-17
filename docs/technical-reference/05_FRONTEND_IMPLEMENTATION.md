# 05. Complete Frontend Implementation (`apps/web`)

## 1. Frontend Architecture

FBM_GAME's frontend is built with **Next.js `14.2.24` (App Router)** and **React `^18.3.1`** inside `apps/web/`.

- **Layout & Rendering Strategy:**
  - `apps/web/src/app/layout.tsx` (`RootLayout`) is the **only Server Component** in the UI layer. It sets `<html lang="en" className="dark">` and loads `globals.css`. There are no nested `layout.tsx`, `loading.tsx`, or `error.tsx` boundaries under `/career/`.
  - All **18 application pages** are **Client Components** (`'use client'`), fetching initial state via `fetch()` in `useEffect` against `/api/careers/**` (or `/api/clubs/**` during career creation) and rendering `<Navbar />` (except `MatchLiveSimulationPage`, which renders a dedicated sticky matchday `<header>`).
- **State Management:**
  - Purely local React state (`useState`, `useEffect`, `useMemo`, `useCallback`, `useRef`) with URL route parameters (`useParams()` for `saveId` and `fixtureId`). No Redux, Zustand, or React Context providers are used.
  - Optimistic concurrency `version` tokens are tracked in component state on `TacticsPage` (`currentVersion`) and `MatchLiveSimulationPage` (`sessionState.version`) and passed in `PUT`/`POST`/`PATCH` payloads.
  - Stale UI prevention: `MatchLiveSimulationPage` uses `inFlightAdvanceRef` to prevent overlapping `setInterval` ticks, and registers a `beforeunload` listener when `isPostMatchGateActive` is true.

---

## 2. Complete Page Inventory (18 Pages + 1 Root Layout)

| Route | Component | File Path | Primary API Endpoints |
| :--- | :--- | :--- | :--- |
| `/` | `HomePage` | `apps/web/src/app/page.tsx` | `GET /api/careers` |
| `/career/new` | `NewCareerPage` | `apps/web/src/app/career/new/page.tsx` | `GET /api/clubs`, `GET /api/clubs/[id]`, `POST /api/careers` |
| `/career/[saveId]/dashboard` | `CareerDashboardPage` | `apps/web/src/app/career/[saveId]/dashboard/page.tsx` | `GET .../dashboard`, `POST .../advance-day` |
| `/career/[saveId]/squad` | `SquadPage` | `apps/web/src/app/career/[saveId]/squad/page.tsx` | `GET .../squad`, `GET .../players/[playerId]` |
| `/career/[saveId]/tactics` | `TacticsPage` | `apps/web/src/app/career/[saveId]/tactics/page.tsx` | `GET/PUT .../tactics`, `PUT .../lineup` |
| `/career/[saveId]/scouting` | `ScoutingPage` | `apps/web/src/app/career/[saveId]/scouting/page.tsx` | `GET .../scouting`, `.../shortlist`, `.../network`, `.../assign`, `POST .../transfers/offers` |
| `/career/[saveId]/transfers` | `TransfersPage` | `apps/web/src/app/career/[saveId]/transfers/page.tsx` | `GET .../transfers`, `POST .../offers/[id]/respond`, `.../contracts`, `.../finalize` |
| `/career/[saveId]/finances` | `FinancesPage` | `apps/web/src/app/career/[saveId]/finances/page.tsx` | `GET/POST .../finances` |
| `/career/[saveId]/training` | `TrainingPage` | `apps/web/src/app/career/[saveId]/training/page.tsx` | `GET/POST .../training` |
| `/career/[saveId]/academy` | `AcademyPage` | `apps/web/src/app/career/[saveId]/academy/page.tsx` | `GET .../academy`, `POST .../academy/promote`, `.../release` |
| `/career/[saveId]/staff` | `StaffPage` | `apps/web/src/app/career/[saveId]/staff/page.tsx` | `GET .../staff`, `POST .../staff/hire`, `.../release`, `.../renew` |
| `/career/[saveId]/infrastructure` | `InfrastructurePage` | `apps/web/src/app/career/[saveId]/infrastructure/page.tsx` | `GET .../infrastructure`, `POST .../infrastructure/request` |
| `/career/[saveId]/board` | `BoardRoomPage` | `apps/web/src/app/career/[saveId]/board/page.tsx` | `GET .../board`, `POST .../board/contract/respond`, `POST .../manager/resign` |
| `/career/[saveId]/inbox` | `CareerInboxPage` | `apps/web/src/app/career/[saveId]/inbox/page.tsx` | `GET .../inbox`, `POST .../inbox/[messageId]/read` |
| `/career/[saveId]/jobs` | `JobCentrePage` | `apps/web/src/app/career/[saveId]/jobs/page.tsx` | `GET .../jobs`, `POST .../jobs/[vacancyId]/apply`, `POST .../jobs/offers/[offerId]/respond` |
| `/career/[saveId]/profile` | `ManagerProfilePage` | `apps/web/src/app/career/[saveId]/profile/page.tsx` | `GET .../manager`, `POST .../manager/retire` |
| `/career/[saveId]/matchday/[fixtureId]` | `MatchdayPreparationPage` | `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/page.tsx` | `GET .../matchday/next`, `.../availability`, `.../opponent-report`, `GET/PUT .../preparation`, `POST .../validate`, `POST .../ready` |
| `/career/[saveId]/matchday/[fixtureId]/live` | `MatchLiveSimulationPage` | `apps/web/src/app/career/[saveId]/matchday/[fixtureId]/live/page.tsx` | `GET .../simulation-status`, `.../report`, `GET/POST .../post-match`, `GET/POST .../session/*`, `POST .../simulate` |

> [!NOTE]
> Pages for `finances`, `training`, `academy`, `staff`, and `infrastructure` render an unemployed guard when `!data?.club`, and disable all mutating buttons when `busy || employmentStatus === 'RETIRED'`. `CareerDashboardPage` switches to an unemployed/retired view when `!dashboard.club`.

---

## 3. Reusable Components (`apps/web/src/components/`)

| Component | File Path | Purpose | Key Props / State |
| :--- | :--- | :--- | :--- |
| `Navbar` | `components/layout/Navbar.tsx` | Sticky top bar, Club dropdown, mobile drawer | `manager?`, `club?`, `calendar?`, `saveId?`; `mobileMenuOpen`, `clubMenuOpen` |
| `ClubBadge` | `components/shared/ClubBadge.tsx` | Dynamic club crest badge with kit colors | `name`, `shortName`, `primaryColor?`, `secondaryColor?`, `size?` |
| `FormBadge` | `components/shared/FormBadge.tsx` | `W`/`D`/`L` form pill | `result`, `score?`, `opponent?` |
| `RatingBadge` | `components/shared/RatingBadge.tsx` | Color-coded OVR/POT badge | `rating`, `label?`, `size?` |
| `ClubBrowser` | `components/club/ClubBrowser.tsx` | Filterable, paginated club selection grid | `selectedClub`, `onSelectClub`, `onBack`, `onNext` |
| `ClubDetailModal` | `components/club/ClubDetailModal.tsx` | Modal showing club finances, stadium, squad | `clubId`, `onClose`, `onSelectClub` |
| `ManagerForm` | `components/manager/ManagerForm.tsx` | Step 1 manager identity & philosophy selector | `name`, `nationality`, `philosophy`, `errors`, `onChange`, `onNext` |
| `DashboardHeader` | `components/dashboard/Header.tsx` | Club banner, league rank, `Advance Day` CTA | `club`, `manager`, `leaguePosition?`, `isAdvancing`, `onAdvanceDay` |
| `NextMatchCard` | `components/dashboard/NextMatchCard.tsx` | Next fixture card & link to matchday prep | `nextFixture`, `userClub`, `saveId?` |
| `StandingsWidget` | `components/dashboard/StandingsWidget.tsx` | Compact league table widget | `standings`, `competitionName` |
| `SquadConditionWidget` | `components/dashboard/SquadConditionWidget.tsx` | Avg condition, injuries, fatigued players | `squadCondition` |
| `FinancesWidget` | `components/dashboard/FinancesWidget.tsx` | Balance, budgets, wage utilization bar | `finances` |
| `ActivityFeed` | `components/dashboard/ActivityFeed.tsx` | Chronological career activity feed | `activities` |
| `PlayerProfileModal` | `components/squad/PlayerProfileModal.tsx` | 4-tab player inspector modal | `player`, `onClose`; `activeTab` |
| `PitchBoard` | `components/tactics/PitchBoard.tsx` | Interactive 2D tactical formation pitch | `formation`, `starters`, `captainId`, `onSelectSlot`, `onRoleChange` |
| `TacticalInstructionsPanel` | `components/tactics/TacticalInstructionsPanel.tsx` | 8 tactical dropdowns + counter-attack toggle | `tactics`, `onChange` |
| `MatchHeader` | `components/matchday/MatchHeader.tsx` | Matchday prep header & status badge | `saveId`, `fixture`, `managedClub`, `opponent?`, `preparationStatus` |
| `OpponentIntelligenceCard` | `components/matchday/OpponentIntelligenceCard.tsx` | Opponent tactical briefing & key threats | `briefing` |
| `SquadAvailabilityAudit` | `components/matchday/SquadAvailabilityAudit.tsx` | Filterable matchday eligibility table | `summary`, `players`, `onSelectPlayer?` |
| `MatchdayTacticsAndLineup` | `components/matchday/MatchdayTacticsAndLineup.tsx` | Pre-match XI/bench/tactics editor | `preparation`, `squadPlayers`, `isSaving`, `onSave` |
| `PreMatchValidationPanel` | `components/matchday/PreMatchValidationPanel.tsx` | Pre-match validation checks & `CONFIRM & MARK READY` | `validation`, `preparationStatus`, `onValidate`, `onMarkReady` |
| `MatchPitchView` | `components/matchday/MatchPitchView.tsx` | Live horizontal 2D pitch + ball zone | `homePlayers`, `awayPlayers`, `homePossessionPct`, `lastEvent?` |
| `TacticalControlsDrawer` | `components/matchday/TacticalControlsDrawer.tsx` | Live tactical changes & substitution queue | `tactics`, `activePlayers`, `benchPlayers`, `subsUsed`, `onApplyTactics`, `onApplySubstitutions` |
| `AssistantManagerPanel` | `components/matchday/AssistantManagerPanel.tsx` | Live AI assistant recommendations | `intelligence`, `isSubmitting`, `onApplyTactics`, `onApplySubstitutions` |

---

## 4. User Action Inventory & Known UI Gaps

All major user controls map cleanly to backend API endpoints (detailed end-to-end traces are in [26_END_TO_END_WORKFLOWS.md](26_END_TO_END_WORKFLOWS.md)). Specific **UI implementation gaps / dead or incomplete controls** observed in source:
1. **`transfers/page.tsx:33, 67`**: `error` state is set on `fetchHub` failure, but never rendered in JSX.
2. **`squad/page.tsx:44` & `scouting/page.tsx:65`**: `loadingProfile` and `loadingPlayerDetail` states are toggled during detail fetches without rendering any loading indicator.
3. **`matchday/[fixtureId]/page.tsx:346-350`**: `SquadAvailabilityAudit` is rendered without passing `onSelectPlayer`, making row clicks a no-op.
4. **Unused Imports**: `RatingBadge` is imported in `PitchBoard.tsx:5`, `MatchdayTacticsAndLineup.tsx:11`, and `PlayerProfileModal.tsx:5` but unused in JSX.
5. **Missing Tailwind Plugin**: `animate-in fade-in` classes are used in `dashboard/page.tsx:164`, `tactics/page.tsx:465,477`, `ClubDetailModal.tsx:48`, and `PlayerProfileModal.tsx:53`, while `tailwind.config.js` has `plugins: []` (no `tailwindcss-animate`).

---

## 5. Styling & Responsive Design

- **Global Styles (`apps/web/src/app/globals.css`):** Defines `--background: #0a0d14`, `--foreground: #f1f5f9`, `font-feature-settings: 'cv02', 'cv03', 'cv04', 'cv11'`, and custom 6px dark WebKit scrollbars.
- **Tailwind Config (`apps/web/tailwind.config.js`):** Extends `colors` (`background`, `card`, `border`, `accent.emerald`, `accent.cyan`) and `fontFamily.sans` (`Inter`). Note that newer Phase 7/8 pages use hardcoded `bg-[#07090e]` / `bg-[#070a10]`.
- **Responsive Breakpoints:** Mobile-first Tailwind breakpoints (`sm` 640px, `lg` 1024px, `xl` 1280px). `Navbar` switches to a mobile hamburger drawer below `xl`; multi-panel layouts (`Dashboard`, `Tactics`, `MatchdayTacticsAndLineup`) use `lg:grid-cols-12`; tables use `overflow-x-auto` and `hidden sm:table-cell`.
