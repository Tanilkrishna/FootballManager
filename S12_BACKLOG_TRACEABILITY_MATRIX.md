# FBM_GAME — Stage 12 Backlog Traceability Matrix

| Finding ID | Priority | Workstream / Commit | Status | Verification Evidence |
| --- | :---: | --- | :---: | --- |
| **P0-1** | P0 | S12.6 (`1416851`) | **RESOLVED** | `ConfirmDialog` on `/profile` Retire; verified live in `phase-7-browser-e2e.test.ts` (`ed2a8fd`) |
| **P0-2** | P0 | S12.6 (`1416851`) | **RESOLVED** | `ConfirmDialog` on `/board` Resign; verified live in `phase-7-browser-e2e.test.ts` (`ed2a8fd`) |
| **P0-3** | P0 | S12.6 (`1416851`) | **RESOLVED** | `ConfirmDialog` on `/staff` Release & `/academy` Promote/Release; `tsc` + `build` + `phase-8-browser-e2e.test.ts` |
| **P0-4** | P0 | S12.4 (`9f47e6e`) | **RESOLVED** | `SUB ↔ SUB` swap branch added to `executeSwap` in `tactics/page.tsx` |
| **P0-5** | P0 | S12.4 (`9f47e6e`) | **RESOLVED** | `handleFormationChange` updates formation locally without wiping unsaved edits |
| **P0-6** | P0 | S12.7 (`37c4d0f`) | **RESOLVED** | `MatchdayTacticsAndLineup` remaps starters onto `FORMATION_COORDINATES[newForm]` slots |
| **P1-1** | P1 | S12.4 (`9f47e6e`), S12.5 (`aa5d13d`) | **RESOLVED (Core)** | Transfers `error` banner + Retry; Squad Registration/Dynamics error surfacing; Scouting silent handlers remain partially noted in `S12_REMAINING_LIMITATIONS.md` |
| **P1-2** | P1 | S12.4 (`9f47e6e`), S12.7 (`37c4d0f`) | **RESOLVED** | Static sweep confirmed **0** `window.alert()` / `alert()` calls in `apps/web/src` |
| **P1-3** | P1 | S12.3 (`62eefef`), S12.6 (`1416851`) | **RESOLVED** | Background `load(true)` on Inbox, Training, Staff, Academy, Infrastructure |
| **P1-4** | P1 | S12.4 (`9f47e6e`) | **RESOLVED** | `PlayerProfileModal` header morale & `happinessSummary` now read `displayPlayer` |
| **P1-5** | P1 | S12.6 (`1416851`) | **RESOLVED** | Infrastructure feedback banner styled amber/rose on rejection vs emerald on approval |
| **P1-6** | P1 | S12.1 (`2786e96`) | **RESOLVED** | Shared `AppShell` (`layout.tsx`) with 7-item collapsible sidebar, slim top bar, mobile drawer, fixed active route highlighting |
| **P1-7** | P1 | S12.8 (`ec12e93`) | **RESOLVED** | New `/competitions` hub (Standings, Next Fixture, Calendar, History & Records powered by `ArchivesService` `limit=25`) |
| **P1-8** | P1 | S12.1–S12.9 | **RESOLVED (Primary)** | `formatEnum()` added; removed `Mulberry32`, `SQLite`, `@fbm/engine`, `ScoutingEngine`, `1.0.0-matchsim`, `Phase 5.5.3` from UI; club-name lookup for Job Applications & Installments |
| **P1-9** | P1 | S12.2 (`26cc6c4`) | **RESOLVED** | `/` adds Continue button, `ClubBadge` + `clubName`, search, sort, and 12/page pagination |
| **P1-10** | P1 | S12.5 (`aa5d13d`) | **RESOLVED** | `overflow-x-auto` added on Scouting Staff table, Transfers Feed/Installments tables, and both tab bars |
| **P2-1** | P2 | S12.1 (`2786e96`) | **RESOLVED** | Shared `Modal`, `ConfirmDialog`, `Tabs`, `AlertBanner`, `EmptyState`, `ErrorState`, `LoadingSkeleton`, `DualInput`, `DataTable` |
| **P2-2** | P2 | S12.2, S12.6, S12.8 | **PARTIAL** | `<button aria-pressed>` on ManagerForm; visible labels on Jobs & Finances ticket price; Board counter labels and remaining icon `aria-label`s documented for follow-up |
| **P2-3** | P2 | S12.3 (`62eefef`) | **RESOLVED** | `SquadConditionWidget` renders `suspendedCount` |
| **P2-4** | P2 | S12.3 (`62eefef`) | **PARTIAL** | Copy cleaned; clickable `ActivityFeed` & `StandingsWidget` legend deferred |
| **P2-5** | P2 | S12.2 (`26cc6c4`) | **RESOLVED (Core)** | Step 3 displays chosen `difficulty` & clean copy; debounced club search deferred |
| **P2-6** | P2 | S12.5 (`aa5d13d`) | **RESOLVED (Core)** | Dropped `.slice(0, 12)` attribute truncation; editable shortlist priority/notes & `DualInput` migration deferred |
| **P2-7** | P2 | S12.7 (`37c4d0f`) | **RESOLVED (Core)** | Null validation badge fixed (`CHECK`), `TacticalControlsDrawer` syncs prop changes; exact `[fixtureId]` metadata API lookup deferred |
| **P2-8** | P2 | S12.1, S12.6 | **RESOLVED** | `formatEnum()` unifies `TIKI_TAKA` presentation; reputation breakdown standardized to `/100` |
| **P2-9/P2-10** | P2 | S12.8 (`ec12e93`) | **PARTIAL** | `/settings` created; Staff/Infrastructure silent slice pagination & Finances cash-flow chart deferred |

## Documentation Corrections (from S12.0 Review)
- Feature inventory count reconciled: **18 original routes** + **3 new routes** (`/club`, `/competitions`, `/settings`) = **21 total UI routes**.
- Missing product surfaces reconciled: **5** originally noted (Calendar, Competitions, History/Records, Settings, dedicated Player Profile route); 4 of 5 are now delivered via `/competitions` (including Calendar & History) and `/settings`.
