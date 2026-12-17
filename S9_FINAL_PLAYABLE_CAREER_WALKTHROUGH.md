# S9_FINAL_PLAYABLE_CAREER_WALKTHROUGH

Verified end-to-end across [s9-10-release-gate.test.ts](file:///c:/Projects/FBM_GAME/apps/web/test/s9-10-release-gate.test.ts) (API/service-driven full-season & match loop) and live Edge/Puppeteer browser automation (`scratch/s9_10_browser_e2e.mjs` against production `next start`):
1. Created isolated career (`Leicester City`) and disposable career; verified safe career deletion removes only the target save.
2. Verified mandatory inbox decision blocks calendar advancement (`DECISION_REQUIRED`), then resolves via `InboxService.resolveDecision` and advances to matchday.
3. Prepared matchday squad with set-piece takers and extended tactics (`counterAttack`, `buildUp`), started & modified tactics mid-match in interactive matchday, completed match, and committed `PostMatchProcessingService` (`COMPLETED`).
4. Simulated full season through rollover (`2024/2025 -> 2025/2026`), confirmed scheduled next-season fixtures, save/reload consistency, and `PRAGMA integrity_check = ok`.
