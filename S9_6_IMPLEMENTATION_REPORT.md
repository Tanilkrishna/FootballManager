# S9.6 — Implementation Report: Dashboard & Navigation Integration

**Stage:** S9.6 — Dashboard and Navigation Integration  
**Previous Baseline:** `s9-5-inbox-stable` (`f9e521c8d7fa7dad4118e13f93dee6632a9bcf93`)  

---

## 1. Compact Standings (`apps/web/src/components/dashboard/StandingsWidget.tsx`)
- Defaults to **Compact (Top 6)** mode displaying the top 6 clubs plus the human-managed club (separated by `• • •` if outside top 6, and never duplicated if inside top 6).
- Added a **Show Full Table / Compact (Top 6)** toggle button while preserving authoritative engine standings order.

## 2. Navigation Consistency & Top-Right Inbox Badge (`apps/web/src/components/layout/Navbar.tsx`)
- Added `unreadInboxCount` and `pendingDecisionCount` props and a prominent top-right **Inbox** badge on desktop and mobile.
- When `Navbar` is rendered on subpages without explicit `club`/`calendar`/`unreadInboxCount` props (such as `inbox`, `matchday`, etc.), it hydrates once per `saveId` from `/api/careers/[saveId]/dashboard`; `dashboard/page.tsx` passes those props directly to avoid redundant requests.

## 3. Activity Feed & Progression Controls (`dashboard.service.ts`, `Header.tsx`)
- Extended `DashboardService.getDashboardData().recentActivity` to include persisted club transfers/loans (`world.transferMarket.executions.getHistory()`) and active squad injuries alongside completed matches, sorted chronologically.
- Integrated `DECISION_REQUIRED` / `RESOLVE_DECISION` into `DashboardHeader` with a **Resolve Mandatory Decision** button linking to `/career/[saveId]/inbox`.

## 4. Safe Career Save Deletion
- Added `SqliteWorldRepository.deleteCareerSaveCompletely()` in `packages/db/src/repository.ts`, executing atomic deletion across all 12 career-owned tables inside `prisma.$transaction` while guarding against `IN_PROGRESS` match sessions or post-match processing.
- Exposed `CareerService.deleteCareer(saveId)`, `DELETE /api/careers/[saveId]`, and a **Delete** confirmation modal on `apps/web/src/app/page.tsx`.
