# FBM_GAME — S12.0 Product Information Architecture

## 1. Existing Navigation Structure (Problems)

Current navigation (`apps/web/src/components/layout/Navbar.tsx`) places **15 destinations** in a single `64px` top horizontal bar:
- Brand + Club/Manager pill + Calendar/Window pill
- 8 primary links: `Dashboard`, `Squad`, `Tactics`, `Scouting`, `Transfers`, `Board`, `Jobs`, `Profile`
- 1 dropdown (`Club`) hiding 5 core operations: `Finances`, `Staff`, `Training`, `Academy`, `Facilities`
- `Inbox` button + `Saves` button

**Problems**:
1. Top bar collapses into a mobile hamburger menu at `<1280px` (`xl:`), penalizing `1024px` laptops and `1280px` narrow windows.
2. High-frequency manager tasks (`Training`, `Finances`, `Staff`, `Academy`) are buried inside a generic `Club` dropdown, while lower-frequency items (`Jobs`, `Profile`) take prime top-bar real estate.
3. No clear path to **Calendar**, **Competitions**, or **History/Records**.
4. `Inbox`, `Profile`, `Jobs`, `Board`, `Training`, `Staff`, `Academy`, `Infrastructure`, `Finances`, `Transfers`, and `Matchday Prep` pass inconsistent or hardcoded props to `<Navbar>`.
5. Mobile active-state highlight is broken for every page except `Dashboard` (`Navbar.tsx:418`).

---

## 2. Proposed Information Architecture (Minimal Sidebar + Contextual Sub-Tabs)

Target: **7 primary sidebar destinations** grouped by daily manager workflow, with a slim persistent top bar for global context and the primary `Advance` / `Matchday` action.

```text
Persistent Slim Top Bar (All Career Pages)
├── Club Badge + Club Name + Manager Name (links to Club/Profile)
├── Current Date · Season · Window / Intl Break Pill (links to Calendar)
├── Global Inbox Button + Unread / Mandatory Decision Badge
└── Primary Contextual Action (Advance Day / Next Match / Live Match)

Collapsible Left Sidebar (7 Primary Destinations + Bottom Utility)
├── 1. Home            (/career/[saveId]/dashboard)        [Overview & Next Match]
├── 2. Inbox           (/career/[saveId]/inbox)            [Messages & Decisions]
├── 3. Squad           (/career/[saveId]/squad)
│      ├── Roster & Depth        (tab)
│      ├── Dynamics & Morale     (tab)
│      ├── Registration & Loans    (tab)
│      └── Tactics & Lineup        (/career/[saveId]/tactics — direct sub-link)
├── 4. Training        (/career/[saveId]/training)
│      ├── Schedule & Focus      (tab / route)
│      └── Youth Academy           (/career/[saveId]/academy — sub-link)
├── 5. Transfers       (/career/[saveId]/transfers)
│      ├── Negotiations & Feed   (tab / route)
│      └── Scouting & Shortlist    (/career/[saveId]/scouting — sub-link)
├── 6. Competitions    (/career/[saveId]/competitions)     [Standings, Fixtures & Calendar]
│      └── History & Records       (tab backed by ArchivesService)
└── 7. Club            (/career/[saveId]/club)
       ├── Finances                (/career/[saveId]/finances)
       ├── Board & Objectives      (/career/[saveId]/board)
       ├── Staff                   (/career/[saveId]/staff)
       └── Facilities              (/career/[saveId]/infrastructure)

Sidebar Footer (Utility)
├── Manager Profile & Jobs  (/career/[saveId]/profile · /jobs)
├── Settings                (/career/[saveId]/settings)
└── Career Saves            (/)
```

*Note*: Existing routes (`/squad`, `/tactics`, `/training`, `/academy`, `/scouting`, `/transfers`, `/finances`, `/board`, `/staff`, `/infrastructure`, `/jobs`, `/profile`, `/inbox`, `/matchday/[fixtureId]`) remain preserved as valid URLs so zero existing links or browser tests break during Stage 12.

---

## 3. Daily Manager Workflow Alignment

| Daily Manager Task | Current Clicks / Friction | Proposed Workflow |
| --- | --- | --- |
| Check urgent decisions | Top-right Inbox (ok, but no header consistency) | Global Inbox badge in top bar + Sidebar item #2 |
| Advance to next match | Dashboard only | Persistent top bar action (available from any screen) or Dashboard |
| Rotate tired/injured players | `Squad` → inspect → separate `Tactics` link | `Squad` group gives 1-click access to Roster, Dynamics, and Tactics |
| Check upcoming fixtures & league table | Only top-6 compact widget on Dashboard | `Competitions` (Standings + Calendar + Fixtures) in Sidebar #6 |
| Scout & buy a player | Two separate top-level links (`Scouting`, `Transfers`) | Unified `Transfers` group with Scouting, Shortlist, and Active Negotiations |
| Check finances / board / staff | Buried in generic `Club` dropdown on desktop | Organized `Club` section with clear sub-navigation |
| Review past seasons | Not possible in UI | `History & Records` tab under `Competitions` powered by `ArchivesService` |

---

## 4. Consolidation Rules
- **Do NOT** give every backend service its own top-level sidebar item.
- **Unify** the shell via a Next.js App Router layout (`app/career/[saveId]/layout.tsx`) that hydrates `club`, `manager`, `calendar`, `unreadInboxCount`, and `pendingDecisionCount` **once** — eliminating hardcoded `'Manager'` / `#10b981` props across 10+ pages.
- **Preserve** contextual deep links (e.g., clicking a match on Dashboard/Competitions jumps straight to `/matchday/[fixtureId]`; clicking a player name anywhere opens the unified player profile view).
