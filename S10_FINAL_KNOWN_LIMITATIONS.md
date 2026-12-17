# S10 — Final Known Limitations

1. **ESLint in `@fbm/web`**: `pnpm diagnose:quick` reports `lint` as `FAIL` because ESLint is not configured for non-interactive CLI execution in `@fbm/web` (pre-existing Stage 9 baseline condition).
2. **Existing Test DB Accumulation**: `tools/diagnose` reports accumulated `fbm_test_*.db` artifacts in `data/` from prior test runs (read-only warning; `data/fbm_core.db` remains untouched).
3. **Endurance World Size**: `s10-10-endurance.test.ts` exercises an 8-club autonomous league across 10+10+30 seasons (50 total seasons) rather than all 119 clubs simultaneously to keep execution within single-machine limits (`i5-1135G7`, 8 GB RAM).
4. **In-App Promise Creation Outside Inbox**: Promises are created authoritatively via Inbox `PLAYER_COMPLAINT` decisions and engine APIs; standalone ad-hoc promise creation from the Player Profile modal is deferred to the post-S10 backlog.
