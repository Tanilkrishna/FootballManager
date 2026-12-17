# S10 — Implementation Matrix

| Substage | Engine Modules | Backend Services & Routes | Frontend Surfaces | Checkpoint Tag |
|---|---|---|---|---|
| S10.0 | Inspection & docs | Inspection & docs | Inspection & docs | `s10-0-baseline-stable` |
| S10.1 | `personality/`, `FogOfWarEngine`, `PlayerProgressionEngine`, `TrainingEngine` | `SquadService`, `ScoutingService`, `/api/careers/[saveId]/players/[playerId]` | Player Profile modal/panel (personality summary, tendencies, Fog of War) | `s10-1-personality-stable` |
| S10.2 | `dynamics/`, `FootballWorld`, `TransferExecutionEngine` | `SquadService`, `/api/careers/[saveId]/squad/dynamics` | Squad page Dynamics tab (hierarchy, social groups, atmosphere, concerns) | `s10-2-dynamics-stable` |
| S10.3 | `PostMatchConsequenceEngine`, `FootballWorld`, `morale/` | `PostMatchProcessingService`, `SquadService` | Squad & Player Profile (morale vs happiness breakdown, reasons, concerns) | `s10-3-morale-stable` |
| S10.4 | `promises/`, `FootballWorld`, `InboxEngine`, `NegotiationEngine` | `SquadService`, `InboxService`, `/api/careers/[saveId]/promises` | Squad/Player Profile & Inbox (playing-time status, active promises, complaints) | `s10-4-promises-stable` |
| S10.5 | `promises/interaction-engine.ts`, `FootballWorld` | `SquadService`, `/api/careers/[saveId]/players/[playerId]/interact` | Player Profile & Inbox (contextual interactions, trust/respect/confidence, history) | `s10-5-relationships-stable` |
| S10.6 | `ManagerReputationEngine`, `JobMarketEngine`, `CareerHistoryTracker` | `ManagerCareerService`, `JobMarketService`, `/api/careers/[saveId]/manager`, `/jobs` | Manager Profile & Job Centre (reputation breakdown, employment history, club interest reasons) | `s10-6-manager-career-stable` |
| S10.7 | `BoardEngine`, `SupporterEngine`, `FootballWorld` | `BoardService`, `/api/careers/[saveId]/board` | Board Room (objectives, board confidence, supporter confidence, warnings) | `s10-7-board-supporters-stable` |
| S10.8 | `DifficultyConfig`, `AIManager`, `SquadSelector`, `RotationEngine`, `TacticalEngine`, `RecruitmentEngine` | `CareerService` (career creation difficulty), `CreateCareerDto` validation | New Career page (difficulty selector & descriptions) | `s10-8-difficulty-ai-stable` |
| S10.9 | `AchievementEngine`, `HallOfFameEngine`, `CareerHistoryTracker` | `ManagerCareerService`, `/api/careers/[saveId]/manager/legacy` | Manager Profile (career timeline, trophy cabinet, achievements, Hall of Fame) | `s10-9-career-legacy-stable` |
| S10.10 | Balancing, `tools/diagnose/`, endurance & browser E2E, 25 final docs | Full API & CAS verification | Desktop `1440x900` & Mobile `390x844` verification | `s10-gameplay-depth-stable` |
