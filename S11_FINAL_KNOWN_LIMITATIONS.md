# Stage 11 — Final Known Limitations

1. **Full-World 50-Season Endurance (119 Clubs, Seeds 1337 / 4242 / 7777)**:
   - Seed `1337` completed `8/10` seasons (`24,588` legal matches, **`0` blocked/postponed fixtures**, `6.21 MiB` active snapshot) before hitting the 900s runner timeout; subsequent retry on battery-throttled CPU (~5.5x slower clock) timed out at `1/10` seasons. Seeds `4242` (`10` seasons) and `7777` (`30` checkpointed seasons) remain to be executed on AC power before creating the `s11-final-closure-stable` tag.
2. **ESLint Hook Warnings**:
   - `pnpm --filter @fbm/web run lint` runs non-interactively and exits `0` (`0` errors), with pre-existing `react-hooks/exhaustive-deps` warnings in existing page components.
3. **Human Multi-Season Endurance**:
   - Verified via 3-season `s10-closure-human-career.test.ts` (50 daily ticks + 3 `advanceSeason()` transitions) and full-season `s9-10-release-gate.test.ts`; full 3-season day-by-day manual/browser playthrough was not separately scripted.
