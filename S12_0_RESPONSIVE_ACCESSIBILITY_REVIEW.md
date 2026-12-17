# FBM_GAME — S12.0 Responsive & Accessibility Review

- **Scope**: Static source audit of responsive breakpoints, overflow risks, touch targets, keyboard navigation, ARIA semantics, modal focus management, and form labeling across `apps/web/src/`.
- **Live Browser Note**: Stage 11 verified `1440x900` desktop and `390x844` mobile in `s10-closure-browser-23.test.ts` (`S11_BROWSER_VERIFICATION.md`, zero horizontal overflow on tested scenarios). Fresh multi-viewport screenshot capture across `360 / 390 / 768 / 1024 / 1366 / 1920 px` is deferred until Stage 12 implementation verification so the live server does not contend with the uninterrupted `diagnose:baseline` run.

---

## 1. Viewport Readiness Matrix (Static Audit)

| Width | Class | Current Behavior & Risk Areas |
| ---: | --- | --- |
| `360 px` | Small phone | **High risk**: `Navbar` date pill hidden; `New Career` step 3 `grid-cols-2`/`grid-cols-3` crowds cards; `NextMatchCard` `grid-cols-3` cramps club names; `Scouting` Staff table & `Transfers` Feed/Installments tables lack `overflow-x-auto`; `Scouting`/`Transfers` tab bars lack `overflow-x-auto`; `Jobs` header flex row has no wrap; `Live Match` sticky header has fixed `px-6` + non-wrapping engine version badge. |
| `390 px` | Standard phone | Same table/tab overflow risks in `Scouting` and `Transfers`; `PitchBoard` role `<select>` (`text-[9px]`, `max-w-[85px]`) is well below comfortable 44×44 touch target; `Live Match` away club name `text-xl` mismatches home `text-xs sm:text-xl`. |
| `768 px` | Tablet portrait | Most card grids stack nicely (`md:grid-cols-2`), but `Navbar` stays collapsed into mobile hamburger menu. `Squad` 12-column roster requires horizontal scrolling. |
| `1024 px` | Tablet landscape / small laptop | **Poor desktop experience**: `Navbar` uses `xl:flex` (`>=1280px`), so `1024px` users see the mobile hamburger drawer instead of desktop navigation. |
| `1366 px` | Standard laptop | Full `Navbar` renders, though 15 top-bar destinations + club pill + calendar pill is tight horizontally. |
| `1920 px` | Wide desktop | Content uses centered max-width containers (`max-w-6xl` etc.), reads cleanly. No wide-screen layout breakage observed. |

### Specific Missing `overflow-x-auto` Wrappers
- `apps/web/src/app/career/[saveId]/scouting/page.tsx:818` — Scouting Staff table
- `apps/web/src/app/career/[saveId]/transfers/page.tsx:680` — Transfer Feed table
- `apps/web/src/app/career/[saveId]/transfers/page.tsx:732` — Installments & Ledger table
- `apps/web/src/app/career/[saveId]/scouting/page.tsx:341` — Tab bar (`gap-6`, no horizontal scroll)
- `apps/web/src/app/career/[saveId]/transfers/page.tsx:307` — Tab bar (`gap-6`, no horizontal scroll)

---

## 2. Accessibility Audit (WCAG 2.1 AA Targets)

### 2.1 Keyboard Navigation & Interactive Semantics
- **Clickable non-semantic elements (`<div>` / `<tr>`)**:
  - `New Career` stepper items (`career/new/page.tsx:124–151`), philosophy cards (`ManagerForm.tsx:127–135`), difficulty cards (`ManagerForm.tsx:169–177`).
  - `Squad` roster `<tr onClick>` (`squad/page.tsx:522`).
  - `Scouting` database `<tr onClick>` (`scouting/page.tsx:499`) and shortlist player name `<div>` (`scouting/page.tsx:686`).
  - `Tactics` pitch slots (`PitchBoard.tsx:146`), bench rows (`tactics/page.tsx:546`), reserve rows (`tactics/page.tsx:590`).
  - `MatchdayTacticsAndLineup` pitch slots.
- **Mobile Navbar active bug**: `Navbar.tsx:418` checks `item.active && pathname?.includes('dashboard')`, disabling active indication for all other routes.

### 2.2 Modals & Dialogs (Missing Shared Primitive)
Every modal checked (`Home` delete modal, `ClubDetailModal`, `PlayerProfileModal`, `Scouting` detail/assign/offer modals, `Transfers` counter/contract modals) is missing some or all of:
- `role="dialog"` and `aria-modal="true"`
- `Escape` key close handler
- Backdrop click-to-close (except where intentionally blocked during destructive submission)
- Focus trap & focus restoration to trigger element
- `aria-label="Close"` on icon-only close buttons

### 2.3 Form Labels & Controls
- `ManagerForm.tsx` `<label>`s (lines 58, 85, 116, 159) lack `htmlFor` / `id` binding.
- `ClubBrowser.tsx` filter `<select>`s (lines 140–199) lack labels / `aria-label`.
- `Jobs` offer inputs (`jobs/page.tsx:198–213`) and `Board` renewal inputs (`board/page.tsx:252–267`) lack **visible** labels/units (`aria-label` only).
- `Finances` ticket price `<input>` (`finances/page.tsx:225`) lacks `<label htmlFor>` / `aria-label`.
- `Training` intensity `<label>` (line 145) and day/player `<select>`s lack `htmlFor` / `aria-label`.
- `TacticalInstructionsPanel.tsx` counter-attack toggle (line 209) lacks `role="switch"` / `aria-checked` / `aria-label`.
- `TacticalControlsDrawer.tsx` substitution dropdowns lack `aria-label`.

### 2.4 ARIA Roles, Progress & Live Regions
- **Hamburger & Club dropdown (`Navbar.tsx`)**: missing `aria-label`, `aria-expanded`, `aria-haspopup`; dropdown closes on `onMouseLeave` only (broken for keyboard/touch).
- **Tab bars** (`Inbox`, `Squad`, `Scouting`, `Transfers`, `Matchday Prep`): missing `role="tablist"`, `role="tab"`, `aria-selected`.
- **Progress bars** (`Board` confidence bars, `Infrastructure` facility bars): missing `role="progressbar"` / `aria-valuenow`.
- **Dynamic updates** (error banners, toast notifications, `Live Match` commentary timeline): missing `aria-live="polite"` / `role="alert"`.
- **Icon-only buttons** (`Dashboard` dismiss `"✕"`, `Squad` refresh/sort/inspect/checkboxes, `Scouting` shortlist star, `Staff`/`Academy` repeated Hire/Renew/Release, `Live Match` play/pause): missing contextual `aria-label`s.
