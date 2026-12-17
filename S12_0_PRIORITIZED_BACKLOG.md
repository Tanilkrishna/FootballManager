# FBM_GAME — S12.0 Prioritized Backlog

Priorities reflect **actual player impact** grounded in verified source references. No speculative or unverified issues are included.

---

## P0 — Safety, Data-Action Risk & Broken Core Interactions

| ID | Finding | Location | Evidence | Fix | Acceptance Criteria |
| --- | --- | --- | --- | --- | --- |
| **P0-1** | Irreversible single-click **Retire From Management** with no confirmation | `app/career/[saveId]/profile/page.tsx:70–76` | Fires `POST .../manager/retire` immediately | Wrap in shared `ConfirmDialog` explaining permanent retirement | Clicking Retire opens modal; Cancel aborts; Confirm retires & shows feedback banner |
| **P0-2** | Irreversible single-click **Resign From Club** with no confirmation | `app/career/[saveId]/board/page.tsx:103–109` | Fires `POST .../manager/resign` immediately | Wrap in shared `ConfirmDialog` | Clicking Resign opens modal; Cancel aborts; Confirm resigns safely |
| **P0-3** | **Staff Release** & **Academy Release/Promote** fire immediately with no confirmation | `staff/page.tsx:197–204`, `academy/page.tsx` | Immediate `POST` including severance cost | Wrap in shared `ConfirmDialog` showing severance/roster impact | Every destructive club action requires explicit confirmation |
| **P0-4** | **`SUB ↔ SUB` swap silently fails** in Tactics | `tactics/page.tsx:200–297` | `executeSwap` lacks `SUB ↔ SUB` branch | Add `SUB ↔ SUB` swap branch in `executeSwap` | Clicking two substitutes swaps their bench positions immediately |
| **P0-5** | **Formation change wipes unsaved lineup/instruction edits** in Tactics | `tactics/page.tsx:88–123` | Immediately calls `PUT /tactics` + full-page spinner | Apply formation change locally until explicit Save (or confirm) + remap slots | Changing formation preserves unsaved edits and shows unsaved indicator |
| **P0-6** | **Formation change stacks unmatched players at center** in Matchday Prep | `components/matchday/MatchdayTacticsAndLineup.tsx:239` | Does not remap `starters` slotIds | Remap starters cleanly to new formation slots | Switching formations keeps 11 players cleanly positioned on pitch |

---

## P1 — Major Player Experience & Discoverability Defects

| ID | Finding | Location | Evidence | Fix | Acceptance Criteria |
| --- | --- | --- | --- | --- | --- |
| **P1-1** | **Silent fetch/mutation errors** across Scouting, Transfers, Squad, Finances | `scouting/page.tsx` (8 handlers), `transfers/page.tsx:33,67`, `squad/page.tsx:80–104`, `finances/page.tsx:23–39` | Errors logged to console or swallowed; Transfers `error` never rendered | Show inline `ErrorState` / `AlertBanner` with Retry button | Simulated/network failure always surfaces actionable error UI |
| **P1-2** | **Blocking `window.alert()` popups** | `squad/page.tsx:165`, `matchday/[fixtureId]/page.tsx:109,134,157,159` | Native browser alerts (including `"Phase 5.5.3."`) | Replace with shared `Toast`/`AlertBanner` | Zero `window.alert()` calls anywhere in `apps/web/src` |
| **P1-3** | **Full-page spinner flashes on mutations** | `inbox`, `training`, `staff`, `academy`, `infrastructure` | Handlers call `load()` which sets `loading=true` | Use optimistic/local patch or background `isRefreshing` state | Mutations preserve scroll position and keep UI visible |
| **P1-4** | **Stale `player` morale in `PlayerProfileModal`** after interactions | `components/squad/PlayerProfileModal.tsx:240,726` | Reads `player` instead of `displayPlayer` | Use `displayPlayer` consistently | Interaction updates modal header morale & summary immediately |
| **P1-5** | **Infrastructure rejection banner styled green** | `infrastructure/page.tsx:93–98` | Always emerald even on board rejection | Style by outcome (`accepted` emerald vs `rejected` amber/rose) | Rejected requests display clear warning/rejection styling |
| **P1-6** | **15-item crowded top Navbar + `xl:` collapse + broken mobile active highlight** | `components/layout/Navbar.tsx:257,418` | Desktop links hidden at `<1280px`; mobile checks `pathname.includes('dashboard')`; inconsistent/hardcoded props on 10+ pages | Build `app/career/[saveId]/layout.tsx` shared shell with minimal 7-item collapsible sidebar | All career pages share live hydrated shell; active route highlights on desktop & mobile |
| **P1-7** | **Missing dedicated Calendar, Competitions & History/Records views** | IA / `ArchivesService` | `archives?type=fixtures\|players\|stats` are `BACKEND_ONLY` | Add `/competitions` (Standings, Fixtures, Calendar, History tabs) | Players can browse schedule, full tables, and archived seasons/records |
| **P1-8** | **Raw IDs, raw uppercase enums & developer jargon** | Across all 18 routes | `sellerClubId`, `vacancyId`, `TRANSFER_OFFER`, `Mulberry32`, `SQLite`, `Phase 5.5.3` | Add shared `formatEnum()`, resolve club names, rewrite copy in manager language | Zero raw IDs/enums/engine jargon on player-facing screens |
| **P1-9** | **Career Save List unusable at 219 saves** | `app/page.tsx` | Flat grid, no search/filter/sort/pagination, missing `clubName`/`ClubBadge` | Add `ClubBadge`, `clubName`, search, sort & pagination | Home screen loads cleanly & locates any save in <2 s |
| **P1-10** | **Mobile table/tab overflow in Scouting & Transfers** | `scouting/page.tsx:341,818`, `transfers/page.tsx:307,680,732` | Missing `overflow-x-auto` | Wrap tables and tab bars in `overflow-x-auto` | Zero horizontal page overflow at `360px` and `390px` |

---

## P2 — Usability, Accessibility & Polish

| ID | Finding | Location | Fix |
| --- | --- | --- | --- |
| **P2-1** | Shared accessible `Modal` / `ConfirmDialog` / `Tabs` primitives | `components/shared/` | Add `role="dialog"`, `aria-modal`, Escape, focus trap, `role="tablist"` |
| **P2-2** | Unbound/invisible form labels & icon-only button `aria-label`s | `ManagerForm`, `ClubBrowser`, `Jobs`, `Board`, `Finances`, `Training`, `Staff`, `Academy`, `Navbar` | Bind `htmlFor`/`id`, show visible wage/year labels, add contextual `aria-label`s |
| **P2-3** | `SquadConditionWidget` ignores `suspendedCount` | `components/dashboard/SquadConditionWidget.tsx:11` | Render suspended player count & link to Squad |
| **P2-4** | `ActivityFeed` non-clickable; `StandingsWidget` lacks legend | `components/dashboard/` | Add deep links & CL/relegation key |
| **P2-5** | `New Career` step 3 omits `difficulty` & hardcodes start date | `app/career/new/page.tsx:257–279` | Display chosen `difficulty` and dynamic date; debounce club search |
| **P2-6** | `Scouting` detail modal truncates attributes (`.slice(0, 12)`); hardcoded shortlist `'MEDIUM'`; slider-only offers | `scouting/page.tsx`, `transfers/page.tsx` | Show all revealed attributes, editable shortlist priority/notes, paired numeric inputs, signing bonus input |
| **P2-7** | `Matchday Prep` & `Live` fetch `/matchday/next` instead of `[fixtureId]` metadata; `TacticalControlsDrawer` stale draft | `matchday/[fixtureId]/*`, `TacticalControlsDrawer.tsx:61` | Fetch exact fixture metadata; sync drawer draft on prop change; fix validation `'ERRORS'` badge when null |
| **P2-8** | Unify `TIKI_TAKA` vs `POSSESSION` terminology & `/ 100` vs `/99` reputation scale | `constants.ts`, `tactical-presets.ts`, `profile/page.tsx` | Standardize labels and scales |
| **P2-9** | `Staff` free agents silently capped at `.slice(0, 12)`; `Infrastructure` history capped at `.slice(0, 6)` | `staff/page.tsx:229`, `infrastructure/page.tsx:247` | Add search/filter/pagination or "View all" toggle |
| **P2-10** | `Finances` cash-flow trend & ledger filtering; `Settings` minimal preferences | `finances/page.tsx`, new `/settings` | Add lightweight SVG cash-flow bar, ledger category filter, minimal settings drawer/page |

---

## P3 — Optional Cosmetic / Nice-to-Have
- Attribute comparison radar/bar graphics inside unified Player Profile.
- End-of-season recap banner/modal summarizing league finish, top scorer, trophies, and board verdict.
- Keyboard shortcuts (e.g., `Space` play/pause in Live Match, `Escape` closes active modal).

## DEFERRED (Explicitly Outside Stage 12)
- Physical SQLite footprint optimization (~895 MiB at S30) unless attribution demonstrates real need.
- Multi-seed endurance rerun (Seeds `4242`/`1337`) outside Stage 12 release gate unless backend engine code changes.
- Hosted multi-user concurrency / PostgreSQL / microservices migration.
- Native mobile packaging (iOS/Android app stores).
- 3D match engine & multiplayer.
