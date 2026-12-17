# FBM_GAME — S12.0 Gameplay Value Matrix

Evaluates every existing gameplay system against the core product loop: **Discover → Understand → Decide → World Effect → Explained Consequence → Persistence → Enjoyment**.

| System | Discoverable? | Understandable? | Meaningful Decision? | World Effect & Persistence? | Consequence Explained? | Disposition | Rationale & Action |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| **Career Creation & Onboarding** | Yes | Partial | Yes | Yes | Partial | `POLISH` | Clean 3-step wizard; add difficulty to step 3 summary, live start date, debounced search, remove jargon. |
| **Save Management (`/`)** | Yes | Partial | Yes | Yes | Yes | `POLISH` | Add club badge/name, search/filter/sort/pagination (219 saves in core DB), replace dev jargon. |
| **Dashboard & Progression** | Yes | Yes | Yes | Yes | Yes | `POLISH` | Core loop works well; surface `suspendedCount`, make ActivityFeed clickable, add deep links & table legend. |
| **Inbox & Decisions** | Yes | Partial | Yes | Yes | Partial | `POLISH` | Replace raw enums, eliminate spinner reload flash, add confirmation for binding choices, improve filtering. |
| **Squad Overview & Depth** | Yes | Yes | Yes | Yes | Partial | `POLISH` | Rich 5-tab hub; fix silent Registration/Dynamics errors, replace `alert()`, fix stale modal morale after interactions. |
| **Player Profiles, Morale & Promises** | Yes | Partial | Yes | Yes | Yes | `CONSOLIDATE` | Modal exists on `/squad`, truncated copy on `/scouting`. Unify into one full player drawer/route with attribute bars & all attributes. |
| **Tactics & Lineup** | Yes | Yes | Yes | Yes | Partial | `POLISH` | Strong tactical depth; fix `SUB ↔ SUB` swap bug, prevent formation change wiping unsaved edits, add keyboard controls & unsaved warning. |
| **Training & Development** | Partial (hidden in Club menu) | Partial | Yes | Yes | Weak | `POLISH` | Move into primary Squad/Training flow; explain XP Bank & Familiarity; allow individual intensity; stop full-page reload flash. |
| **Staff Management** | Partial (hidden in Club menu) | Partial | Weak (no negotiation) | Yes | Partial | `SIMPLIFY` | Add release confirmation, search/filter free agents (remove silent `.slice(0, 12)`), keep clean hiring/renewal UX. |
| **Youth Academy** | Partial (hidden in Club menu) | Partial | Yes | Yes | Weak | `POLISH` | Add Promote/Release confirmations, clickable prospect profile modal, basic sorting. |
| **Club Infrastructure & Facilities** | Partial (hidden in Club menu) | Partial | Partial (fixed amounts) | Yes | Buggy (rejections styled green) | `POLISH` | Fix rejection banner color, add confirmations, show full request history, remove jargon. |
| **Scouting & Recruitment** | Yes | Partial | Yes | Yes | Partial | `POLISH` | Fix 8 silent error handlers, show all attributes (drop `.slice(0, 12)`), add editable shortlist priority/notes & numeric fee input. |
| **Transfer Hub & Negotiations** | Yes | Partial | Yes | Yes | Partial | `POLISH` | Render `error` state, fix table mobile scroll, replace raw club IDs with club names, add numeric inputs & signing bonus input. |
| **Contracts & Loans** | Partial (split across Squad/Transfers/Inbox) | Partial | Yes | Yes | Yes | `CONSOLIDATE` | Keep contextual entry points, ensure loan recall & contract status are linked consistently from both Squad & Transfers. |
| **Registration** | Partial (tab in Squad) | Yes | Yes | Yes | Partial | `KEEP` | Works well inside Squad tab; fix silent fetch error and format raw `homegrownClassification` enum. |
| **Finances & Ledger** | Partial (hidden in Club menu) | Yes | Partial (ticket price) | Yes | Yes | `KEEP` | Best secondary screen (`COMPLETE_AND_PLAYABLE`); add cash-flow chart, ledger filter, ticket input label, error handling on archive fetch. |
| **Board Room & Contract** | Yes | Partial | Yes | Yes | Partial | `POLISH` | Add resignation confirmation, visible counter-offer labels, friendly objective/security labels, 409 conflict refresh. |
| **Job Centre & Manager Profile** | Yes | Partial | Yes | Yes | Partial | `POLISH` | Add retirement/offer-accept confirmations, club name in applications (replace `vacancyId`), fix `/100` vs `/99` scale mismatch. |
| **Matchday Preparation** | Yes | Partial | Yes | Yes | Partial | `POLISH` | Replace `window.alert()`, fetch `[fixtureId]` metadata instead of `/next`, fix formation slot remapping bug, drop `"Phase 5.5.3"` copy. |
| **Live Match & Post-Match Report** | Yes | Yes | Yes | Yes | Yes | `KEEP` | Best immersive experience; minor header mobile wrap, drop engine version string, re-sync `TacticalControlsDrawer` draft, add post-match links. |
| **Calendar / Fixture Schedule** | No | — | — | Yes (backend data exists) | — | `COMPLETE` | Add lightweight Calendar/Schedule view so managers can see upcoming fixtures, transfer windows & international breaks. |
| **Competitions / League Hub** | No | — | — | Yes (backend data exists) | — | `COMPLETE` | Add dedicated standings & fixtures view across competitions beyond Dashboard's compact widget. |
| **Historical Archives (Fixtures & Players)** | No | — | — | Yes (`ArchivesService`) | — | `EXPOSE_EXISTING_BACKEND` | `GET .../archives?type=fixtures\|players\|stats` already exists; expose in a new Club History & Records screen. |
| **Standalone Match Statistics / Events API** | No | — | — | Yes (via `/report`) | — | `DEFER` | Redundant with `/report`; keep API intact, no separate UI needed. |
| **Settings / Preferences** | No | — | — | N/A | — | `COMPLETE` | Minimal settings modal/page (playback speed default, compact tables, confirm dialogs toggle? no—always confirm irreversible actions). |

## Systems With High Technical Depth / Low Current Presentation Value
1. **Historical Archives (`ArchivesService`)** — 30-season binary-compressed archive engine exists, yet players can only see archived financial transactions inside `/finances`. Exposing archived fixtures & player records turns invisible engineering into genuine career storytelling.
2. **Training & Youth Academy** — real modifiers and development run daily, but players rarely understand *what changed* after changing focus or upgrading facilities. Better consequence summaries beat adding new simulation math.
3. **Squad Dynamics & Promises** — deep relationship/morale mechanics exist inside tabs/modals; surfacing key risks (unhappy players, expiring promises, suspended starters) directly on the Dashboard completes the decision loop.
