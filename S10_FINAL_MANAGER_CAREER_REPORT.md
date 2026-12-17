# S10 — Final Manager Career Report

- **Manager Reputation (`ManagerReputationEngine`)**: Tracks `clubStanding`, `domesticReputation`, and `continentalReputation`, combined into `HumanManagerIdentity.reputation`. Tier-based ceilings prevent lower-league match farming from reaching elite 90+ reputation.
- **Job Centre**: `JobMarketService` projects `suitabilityScore` and `interestReasons` on every vacancy.
- **Board & Supporter Confidence (`BoardEngine`)**: Separates `boardState.supporterConfidence` (reactive to match results and club events) from `boardState.confidence` (weighted league, form, financial, and strategic evaluation with grace period).
- **Career Legacy & Hall of Fame (`LegacyAchievementsEngine`)**: Idempotent milestone unlocking (`ach_<key>`) and career-local Hall of Fame scoring (`EMERGING` → `HALL_OF_FAME_IMMORTAL`) without fabricated real-world comparisons.
