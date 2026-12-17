# S10 — Final Gameplay Balancing Report

## Observed Balancing Measurements

1. **Morale & Happiness Equilibrium**: Across 10-season and 30-season endurance runs (2,800 matches), squad morale settled cleanly in `[53, 75]` with averages of `67.3`, `67.5`, and `68.3` — confirming daily equilibrium drift prevents both permanent zero-morale traps and 100-morale inflation.
2. **Personality Bounds**: Training XP influence is bounded to `[0.85, 1.15]` and emotional decision sensitivity to `[0.75, 1.30]`, ensuring football ability (`overallRating`, `potentialRating`) remains primary.
3. **Manager Reputation Ceilings**: Tier-3 clubs cap `domesticReputation` at `65` (verified in `s10-6-manager-career.test.ts`), preventing lower-league match farming from unlocking elite Tier-1 jobs immediately.
4. **Difficulty Scaling**: `BoardEngine.evaluate` scales negative confidence penalties and dismissal thresholds via `boardPatienceMultiplier` (`Beginner: 1.25`, `Standard: 1.0`, `Professional: 0.85`, `Expert: 0.72`) without altering match simulation RNG.
5. **Anti-Exploit Protections**: Simulation-date interaction cooldowns (14–21 days), `eventKey` deduplication on morale/dynamics/supporters, and terminal-state immutability on promises.
