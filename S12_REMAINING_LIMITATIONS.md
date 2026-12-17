# FBM_GAME — Stage 12 Remaining Limitations & Honest Follow-Ups

1. **Uninterrupted Single-Command `diagnose:baseline` on `ed2a8fd`**:
   - Production build, lint, typecheck, and all **5/5 browser E2E suites** passed directly on the final Stage 12 build; pure engine (`234/234` + `49/49`), Python (`5/5`), and non-browser web tests (`45/45`) passed in `S12.G0` with zero changes to `packages/engine/` or `packages/db/`.
   - A fresh single uninterrupted `diagnose:baseline` run on `ed2a8fd` should be executed before creating any public release tag `s12-final-closure-stable`.
2. **Multi-Viewport Visual Screenshot Audit (`360 / 768 / 1024 / 1366 / 1920 px`)**:
   - Automated headless browser checks passed at `1440x900` desktop and `390x844` mobile in `s10-10-release-gate` and `s10-closure-browser-23`. Dedicated manual visual inspection across `360 / 768 / 1024 / 1366 / 1920 px` remains a quick follow-up.
3. **Partial P2 Polish Items Explicitly Carried Forward**:
   - Full `Modal`/`Tabs`/`DualInput` migration across every secondary modal inside `Scouting`, `Transfers`, and `PlayerProfileModal` (shared primitives are built and ready under `components/shared/`).
   - Scouting 8-handler inline error surfacing, Staff free-agent search/pagination, Infrastructure full request history toggle, clickable `ActivityFeed`, `StandingsWidget` legend, exact `[fixtureId]` metadata API lookup, and dedicated Season Recap modal.
   - Standalone `/players/[playerId]` linkable route (existing `PlayerProfileModal` serves owned players cleanly; scouting shows full revealed attributes).
4. **Stage 11 Carried-Forward Non-Blocking Items**:
   - Physical SQLite footprint (~`895 MiB` at S30), intermediate save/load latency distributions (median/P95), and final-candidate multi-seed rerun (`4242`/`1337`).
   - Preserved diagnostic test DB artifacts (`48` files, `4.08 GB`) can be safely reclaimed later via `pnpm diagnose:cleanup --execute`.
