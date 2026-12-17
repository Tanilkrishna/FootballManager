# FBM_GAME — S9.3 Consequence Parity Matrix

**Date:** 2026-12-06

| Consequence | AI Batch (`FootballWorld.advanceDay`) | Instant (`MatchSimulationService` + `PostMatchProcessingService`) | Interactive (`InteractiveMatchService` + `PostMatchProcessingService`) | Shared Canonical Rule |
| :--- | :---: | :---: | :---: | :--- |
| **Fixture Result & Standings** | **Implemented** | **Implemented** | **Implemented** | `CompetitionManager.recordMatchResult` |
| **Player Ratings & MOTM** | **Implemented** | **Implemented** | **Implemented** | `MatchSimulationEngine` / `PerformanceTracker` |
| **Condition, Fatigue, Sharpness** | **Implemented** | **Implemented** | **Implemented** | `RecoveryEngine` |
| **XP & Attribute Progression** | **Implemented** | **Implemented** | **Implemented** | `PlayerProgressionEngine.applyMatchProgression` |
| **Player Morale** | **Implemented (S9.3)** | **Implemented (S9.3)** | **Implemented (S9.3)** | `PostMatchConsequenceEngine.applyMatchMorale` |
| **Gate Receipts (`MATCHDAY_INCOME`)** | **Implemented** | **Implemented (S9.3)** | **Implemented (S9.3)** | `PostMatchConsequenceEngine.applyMatchGateReceipts` -> `OrganizationFinanceEngine.processMatchdayGateReceipts` |
| **Injuries** | **Implemented** | **Implemented** | **Implemented** | `InjuryEngine.generateMatchInjury` |
| **Cards & Suspensions** | **Implemented** | **Implemented** | **Implemented** | `DisciplinaryEngine` |
| **Career History Stints** | **Implemented** | **Implemented** | **Implemented** | `CareerHistoryTracker.recordMatchForActiveStint` |
