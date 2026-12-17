# FBM_GAME — Stage 12 Final Acceptance Criteria

Stage 12 may only be marked **CLOSED** when every gate below passes on the final frozen commit.

---

## 1. Per-Workstream Gates

| Workstream | Mandatory Acceptance Criteria |
| --- | --- |
| **S12.1** | 7-item collapsible sidebar + persistent top bar via `app/career/[saveId]/layout.tsx`; zero hardcoded `'Manager'`/`#10b981` Navbar props; mobile active route highlights properly; shared `Modal`, `ConfirmDialog`, `Toast`, `Tabs`, `formatEnum()` exist and pass typecheck. |
| **S12.2** | `/` shows `ClubBadge` + `clubName` with search/sort/pagination across 219 saves; `/career/new` shows `difficulty` & live start date, debounces club search, surfaces fetch errors, zero dev jargon. |
| **S12.3** | Dashboard displays `suspendedCount`, clickable `ActivityFeed`, widget deep links, table legend; Inbox preserves scroll/list on read/action, formats enums, confirms binding choices. |
| **S12.4** | `SUB ↔ SUB` swap works; formation change preserves unsaved edits; `PlayerProfileModal` updates morale immediately after interactions; zero `alert()`; Registration/Dynamics errors visible. |
| **S12.5** | Zero silent error handlers in Scouting/Transfers; Transfers `error` state renders with Retry; Installments display club names (zero raw IDs); full attribute list shown; numeric fee/wage inputs paired with sliders; tables/tabs scroll cleanly on mobile. |
| **S12.6** | `ConfirmDialog` gates **Retire**, **Resign**, **Staff Release**, **Academy Release/Promote**; Infrastructure rejection banner styled non-green; visible labels on Jobs/Board counter inputs; Applications show club name; reputation scale consistent (`/ 100`). |
| **S12.7** | Zero `window.alert()` or `"Phase 5.5.3"` copy; Matchday Prep remaps `starters` on formation change; fetches exact `[fixtureId]` metadata; null validation badge no longer reads `'ERRORS'`; `TacticalControlsDrawer` syncs external changes. |
| **S12.8** | `/competitions` exposes Standings, Fixtures, Calendar, and `ArchivesService` History/Records (paginated `limit <= 50`); `/settings` exists; `Finances` handles archive errors and labels ticket input. |
| **S12.9** | Live screenshot verification across `360 / 390 / 768 / 1024 / 1366 / 1920 px` with **0** horizontal page overflow, WCAG 2.1 AA modal/form/ARIA checks passed, **0** `window.alert()` calls, **0** raw IDs/engine jargon strings on primary screens. |
| **S12.10** | Complete 23-step human-controlled Season 1 → Season 2 career walkthrough passed in live browser with **0** console errors, **0** failed HTTP requests, and full save/exit/reload persistence verified. |

---

## 2. Final Stage 12 Release Gates

1. **Uninterrupted Full Regression Suite**: `node tools/diagnose/cli.mjs baseline` exits `0` (build, typecheck, lint, engine tests, supplemental tests, python pipeline tests, web tests, coverage).
2. **Stage 11 Performance Guardrails Preserved**:
   - Season 30 Save `<= 5,000 ms`, Load `<= 8,000 ms`
   - Active snapshot `<= 25 MiB`, Encoded archive `<= 250 MiB`
   - `0` hard invariant violations, `0` fallback matches/players
3. **Frontend Performance & Stability**:
   - Zero console errors / unhandled rejections across all 23 journey steps
   - Zero full-page spinner flashes on local mutations
   - Archive queries strictly paginated (`limit <= 50`)
4. **Protected Core Database Untouched**:
   - `data/fbm_core.db` SHA-256 unchanged (`23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`)
   - `PRAGMA integrity_check` = `ok`, `PRAGMA foreign_key_check` = `0`, save count = `219`
5. **Release Tag Hygiene**:
   - `s11-final-closure-stable` preserved untouched
   - New `s12-final-closure-stable` tag created only after all gates pass
