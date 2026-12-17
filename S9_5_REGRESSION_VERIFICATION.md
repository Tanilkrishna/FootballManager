# S9.5 — Regression Verification & Walkthrough

## 1. Automated Verification
- `@fbm/engine` build: `pnpm --filter @fbm/engine run build` -> **PASS** (exit 0)
- `@fbm/web` TypeScript check: `pnpm --filter @fbm/web exec tsc --noEmit` -> **PASS** (exit 0)
- `apps/web/test/s9-5-inbox.test.ts`: **5/5 PASS** (`174.59 s`)
  1. Non-blocking unread informational message does not stop calendar progression.
  2. Incoming transfer offer in inbox: read/action state separation, `Accept`, duplicate-action guard (`DecisionAlreadyResolved`), CAS conflict guard (`ConcurrencyConflict`), and `Mark Unread` non-reopening.
  3. Mandatory manager renewal blocks `deriveProgressionState` (`DECISION_REQUIRED` / `MANDATORY_INBOX_DECISION`) and `advanceCareerDay` (`daysAdvanced === 0`) until resolved, then resumes advancement (`daysAdvanced === 1`).
  4. Expired decision (`deadlineDate < currentDate`) is rejected with `DecisionExpired` and marked `EXPIRED`.

## 2. Remaining Limitations (Deferred to S9.6+)
- Top-right Navbar unread inbox badge and `DECISION_REQUIRED` dashboard banner wiring will be unified across all career pages in **S9.6 — Dashboard and Navigation Integration**.
