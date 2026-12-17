# FBM_GAME — S12.0 First-Season Player Journey

- **Evaluation Mode**: Complete 23-step walkthrough from a first-time football manager's perspective, grounded in direct inspection of every route/component and cross-referenced with automated Stage 11 evidence (`S11_BROWSER_VERIFICATION.md`, `S11_HUMAN_CAREER_VERIFICATION.md`).
- **Distinction Note**: Interactive live browser click-through was intentionally **not** run concurrently with `diagnose:baseline` to avoid port/CPU/build contention (`next build`). Steps are evaluated by exact code-path walkthrough plus existing Stage 11 automated browser (`s10-closure-browser-23.test.ts`, 23 scenarios) and 3-season career (`s10-closure-human-career.test.ts`) verification. Fresh human-controlled live browser playthrough across all 23 steps is mandated in **S12.11**.

---

## 23-Step Journey Walkthrough

| # | Player Step | Screen(s) | Automated Coverage | Friction / Issues Observed |
| ---: | --- | --- | :---: | --- |
| 1 | Launch application | `/` | Browser suite | Flat grid of 219 saves with no search/pagination; dev jargon (`Mulberry32`, `SQLite`, `CC0`); save cards omit `clubName`/`ClubBadge`. |
| 2 | Create a manager | `/career/new` (Step 1) | Browser suite | Non-keyboard philosophy/difficulty `<div>` cards; `<label>`s unbound; jargon (`@fbm/engine`). |
| 3 | Select a club | `/career/new` (Step 2) | Browser suite | Search doesn't debounce (requires Enter/button); fetch errors show empty state instead of error; jargon (`SQLite`). |
| 4 | Start a career | `/career/new` (Step 3) | Browser suite | Chosen `difficulty` missing from summary; hardcoded start date `"16 August 2024"`; button reads `"Initializing Deterministic World..."`. |
| 5 | Understand initial dashboard | `/dashboard` | Browser suite | Strong central hub. `SquadConditionWidget` ignores `suspendedCount`; `ActivityFeed` items aren't clickable; no CL/relegation legend in `StandingsWidget`. |
| 6 | Read the inbox | `/inbox` | Browser suite | Raw uppercase enums (`TRANSFER_OFFER`, `actionStatus`); every Mark Read/action flashes full-page spinner and resets scroll; missing `Navbar` props. |
| 7 | Assess the squad | `/squad` | Browser suite | Rich 5-tab hub. `fetchRegistration`/`dynamics` fail silently; clicking player profile uses `alert()` on error; no loading state inside modal. |
| 8 | Identify strengths & weaknesses | `/squad` (`DEPTH` tab + Modal) | Browser suite | Depth tab works well. Stale `player` morale in modal header after interaction (`PlayerProfileModal.tsx:240,726`). |
| 9 | Select formation & tactics | `/tactics` | Browser suite | **`SUB ↔ SUB` swap silently fails**; changing formation immediately calls `PUT /tactics` and wipes unsaved local edits; tiny `text-[9px]` role `<select>` on pitch. |
| 10 | Configure training | `/training` | Browser suite | Buried in `Club` dropdown on desktop; hardcoded `Navbar` colors/`'Manager'`; full-page spinner flash on every change; no XP Bank / Familiarity explanations. |
| 11 | Scout potential signings | `/scouting` | Browser suite | 8 handlers fail silently (`console.error` only); player modal truncates attributes (`.slice(0, 12)`); shortlist priority hardcoded `'MEDIUM'`; Scouting Staff table lacks horizontal scroll. |
| 12 | Negotiate a transfer or contract | `/transfers` | Browser suite | Main `error` state never rendered; raw `sellerClubId`/`buyerClubId` in Installments table; sliders lack numeric inputs; no signing bonus input; tables lack `overflow-x-auto`. |
| 13 | Prepare for first competitive match | `/matchday/[fixtureId]` | Browser suite | Blocking `window.alert()` on errors & ready confirmation (`"Phase 5.5.3."`); fetches `/matchday/next` instead of `[fixtureId]`; formation change doesn't remap `starters` slotIds. |
| 14 | Play or simulate the match | `/matchday/[fixtureId]/live` | Browser suite | Strongest screen! Minor issues: sticky header wraps poorly on narrow phones & shows `"Engine Version: 1.0.0-matchsim"`; `TacticalControlsDrawer` draft state can drift from Assistant Manager changes. |
| 15 | Review match result & consequences | `/matchday/[fixtureId]/live` (FULL_TIME) | Browser suite | Great report (stats, ratings, table impact, morale deltas, atomic commit). Away team name font size mismatch (`text-xl` vs `text-xs sm:text-xl`). |
| 16 | Advance the calendar | `/dashboard` | Browser suite | Clear progression buttons. **Missing** a dedicated Calendar view to inspect upcoming schedule, windows, and breaks. |
| 17 | Manage subsequent fixtures & squad | `/dashboard`, `/squad`, `/tactics` | Engine + S9/S10 gate | No dedicated Competitions/Fixtures hub beyond compact Dashboard widget. |
| 18 | Experience the transfer window | `/transfers`, `/scouting`, `/inbox` | Browser + API gate | Window pill is clear in top bar; transfer feed/installments tables need scroll & club names. |
| 19 | Handle injuries, suspensions & availability | `/squad`, `/matchday/[fixtureId]` | Engine + API gate | `SquadConditionWidget` on Dashboard hides `suspendedCount`, making suspensions easy to miss until matchday prep. |
| 20 | Save, exit & reload the career | `/` → `/dashboard` | Browser + S11 parity | Persistence is rock solid. Returning to `/` shows all 219 saves with no search/filter/club badge. |
| 21 | Complete the season | `/dashboard`, `/board` | Engine 3-season test | Board objectives/confidence persist accurately; `Resign From Club` and `Retire From Management` are dangerous single-click actions with no confirm modal. |
| 22 | Review season achievements & history | `/profile` | Browser + Engine test | Only brief stint summary exists; **no Club Records / Archived Fixtures / Season History page** despite `ArchivesService` supporting it. |
| 23 | Enter the second season | `/dashboard` | Engine 3-season test | Season rollover preserves continuity and archives prior season; UI needs clear End-of-Season summary/celebration banner. |

---

## Top Journey Friction Themes
1. **Safety & Trust**: Single-click irreversible Retire/Resign/Release actions without confirmation dialogs.
2. **Broken Micro-Interactions**: `SUB ↔ SUB` swap in Tactics, formation-change wiping unsaved edits in Tactics, formation-change stacking players at center in Matchday Prep, stale modal morale after interactions.
3. **Hidden Errors & Flicker**: Silent fetch failures (Scouting, Transfers, Squad tabs, Finances archive), native `alert()` popups (Squad, Matchday Prep), full-page spinner flashes on mutations (Inbox, Training, Staff, Academy, Infrastructure).
4. **Immersion**: Developer jargon, raw uppercase enums, and raw database IDs (`sellerClubId`, `vacancyId`) visible to players.
5. **Missing Macro Views**: No dedicated Calendar, Competitions/Standings/Fixtures, History/Records (exposing `ArchivesService`), or Settings page.
