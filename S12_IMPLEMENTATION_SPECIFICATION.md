# FBM_GAME — Stage 12 Implementation Specification

- **Status**: **Proposed — Awaiting User Authorization** (do NOT begin implementation until explicitly approved)
- **Frozen Base**: Branch `stage-11`, commit `4bb43af0d00401c20174ec65a301ea62beab365e` (`s11-final-closure-stable`), production commit `96b16728bc010299e1ac6eb7e1fee81785514d66`
- **Core Rule**: Refine and complete the **single-player football management product experience** on top of the frozen Stage 11 engine & persistence layer. Zero engine rewrites, zero database migrations unless strictly justified.

---

## 1. Consolidated Workstream Plan (S12.1–S12.10)

The provisional 12 workstreams are consolidated into **10 tightly scoped, parallel-friendly workstreams** with clear source boundaries:

| ID | Workstream | Scope | Key Backlog IDs | Source Boundaries |
| --- | --- | --- | --- | --- |
| **S12.1** | **Design System, Shared Primitives & App Shell** | Shared `Modal`, `ConfirmDialog`, `Toast`/`AlertBanner`, `Tabs`, `EmptyState`, `ErrorState`, `DualInput`, `formatEnum()`, `AppShell` layout (`app/career/[saveId]/layout.tsx`) with 7-item collapsible sidebar + slim top bar, remove hardcoded `Navbar` props & fix mobile active highlight. | P1-2, P1-3, P1-6, P1-8, P2-1 | `components/shared/*`, `components/layout/*`, `lib/formatting.ts`, `lib/constants.ts`, `app/career/[saveId]/layout.tsx` |
| **S12.2** | **Launch, Save Management & New Career Onboarding** | Paginated/searchable Career Saves list with `ClubBadge` + `clubName`; clean copy on `/` & `/career/new`; debounced club search; `ClubBrowser` error state; step 3 shows `difficulty` & dynamic start date; keyboard-accessible wizard controls. | P1-9, P1-8, P2-2, P2-5 | `app/page.tsx`, `app/career/new/page.tsx`, `components/manager/ManagerForm.tsx`, `components/club/*` |
| **S12.3** | **Dashboard, Inbox & Progression Loop** | Surface `suspendedCount` in `SquadConditionWidget`, clickable `ActivityFeed`, widget deep links, `StandingsWidget` legend; eliminate Inbox reload flicker, format enums, add confirmations for binding inbox decisions. | P1-3, P1-8, P2-3, P2-4 | `app/career/[saveId]/dashboard/*`, `components/dashboard/*`, `app/career/[saveId]/inbox/page.tsx` |
| **S12.4** | **Squad, Unified Player Profile & Tactics** | Fix `SUB ↔ SUB` swap; prevent formation change wiping unsaved edits; fix stale `PlayerProfileModal` morale; replace `alert()` & fix silent Registration/Dynamics errors; unify `TIKI_TAKA`/`POSSESSION` labels; larger touch targets & keyboard access on `PitchBoard`. | P0-4, P0-5, P1-1, P1-2, P1-4, P2-8 | `app/career/[saveId]/squad/page.tsx`, `components/squad/PlayerProfileModal.tsx`, `app/career/[saveId]/tactics/page.tsx`, `components/tactics/*` |
| **S12.5** | **Scouting & Transfers** | Fix 8 silent Scouting handlers & render Transfers `error` state; drop `.slice(0, 12)` attribute truncation; editable shortlist priority/notes; numeric fee/wage inputs + signing bonus input; resolve raw club IDs to names in Installments; wrap tables/tabs in `overflow-x-auto`. | P1-1, P1-8, P1-10, P2-6 | `app/career/[saveId]/scouting/page.tsx`, `app/career/[saveId]/transfers/page.tsx` |
| **S12.6** | **Training, Staff, Academy, Facilities, Board, Jobs & Profile** | Add `ConfirmDialog` to **Retire**, **Resign**, **Staff Release**, **Academy Release/Promote**; fix green rejection banner in Infrastructure; add visible labels on Jobs/Board counter inputs; resolve `vacancyId` to club name; fix `/100` vs `/99` reputation scale; remove free-agent `.slice(0, 12)` / request `.slice(0, 6)` silent caps; eliminate mutation spinner flashes. | P0-1, P0-2, P0-3, P1-3, P1-5, P1-8, P2-2, P2-9 | `training/`, `staff/`, `academy/`, `infrastructure/`, `board/`, `jobs/`, `profile/` |
| **S12.7** | **Matchday Preparation & Live Match Polish** | Replace `window.alert()` & `"Phase 5.5.3."` copy; fix `MatchdayTacticsAndLineup` formation slot remapping; fetch exact `[fixtureId]` metadata instead of `/matchday/next`; fix null validation badge; sync `TacticalControlsDrawer` draft; fix mobile header wrap & away club font size; drop engine version badge. | P0-6, P1-2, P1-8, P2-7 | `app/career/[saveId]/matchday/[fixtureId]/*`, `components/matchday/*` |
| **S12.8** | **Competitions, Calendar, History/Records & Finances Polish** | Add `/competitions` hub (Standings, Fixtures, Calendar, History & Records tabs powered by existing `ArchivesService?type=fixtures\|players`); add `/settings` minimal preferences; fix `Finances` archive error handling, ticket input `<label>`, category filter & lightweight SVG cash-flow trend. | P1-7, P2-2, P2-10 | New `app/career/[saveId]/competitions/page.tsx`, new `app/career/[saveId]/settings/page.tsx`, `app/career/[saveId]/finances/page.tsx` |
| **S12.9** | **Responsive, Accessibility & Copy Sweep** | Verify all 6 viewports (`360 / 390 / 768 / 1024 / 1366 / 1920 px`), zero horizontal overflow, WCAG 2.1 AA form/ARIA/keyboard audit, zero remaining `alert()`/`console.error`-only/raw-enum/jargon leaks. | P1-10, P2-1, P2-2 | Cross-cutting verification + small fixes across `apps/web/src` |
| **S12.10** | **Full Human Career Playthrough & Final Closure** | Execute 23-step browser walkthrough (launch → Season 1 → Season 2 transition), run uninterrupted `diagnose:baseline`, verify Stage 11 perf/storage guardrails + protected core DB SHA-256, freeze Stage 12 release candidate. | All gates | Verification reports & test updates only |

---

## 2. Explicit Exclusions (Out of Scope)
- No simulation engine rewrites (`packages/engine` untouched unless a verified UI blocker requires a minimal read helper).
- No SQLite schema migrations or PostgreSQL migration.
- No multiplayer, auth, or microservices infrastructure.
- No 3D match engine.
- No native mobile packaging (iOS/Android).
- No speculative archive compression changes.

---

## 3. Data Compatibility & Rollback Strategy
- **Zero breaking API or DB changes**: All existing `/api/careers/[saveId]/**` endpoints and URL routes remain supported.
- **Minimal justified backend additions (read-only only)**:
  - Add club-name resolution to Transfer Installments and Job Applications responses (if not already present in payload) so UI never displays raw IDs.
  - Optional fixture-by-ID metadata endpoint (or parameter on `/matchday/next`) so Matchday Prep/Live reads exact `[fixtureId]` data.
- **Branching & Rollback**: Create branch `stage-12` directly from `s11-final-closure-stable` (`4bb43af0`). Stage 11 remains frozen and cleanly revertible via tag `s11-final-closure-stable`.

---

## 4. Recommended Execution Sequence
1. **S12.1** first (shared primitives + `layout.tsx` AppShell — unblocks everything else cleanly).
2. **S12.2 → S12.8** in parallel batches where file ownership does not overlap.
3. **S12.9** consolidated responsive/a11y/jargon sweep with live multi-viewport screenshots (`360–1920 px`).
4. **S12.10** complete 23-step human-controlled career walkthrough, full `diagnose:baseline`, Stage 11 guardrail check, protected DB check, and Stage 12 closure tag.
