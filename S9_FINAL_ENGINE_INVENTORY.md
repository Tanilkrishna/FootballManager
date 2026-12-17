# S9_FINAL_ENGINE_INVENTORY

Key `@fbm/engine` modules updated or connected in Stage 9:
- `packages/engine/src/world/football-world.ts`: `SKIP_HUMAN_FIXTURES` policy, inbox decision emission & expiry, mandatory decision stop in `advanceToNextMatchday`, medical & scouting network bonuses in `advanceDay`.
- `packages/engine/src/career/inbox-engine.ts` & `career-types.ts`: Actionable inbox model (`actionStatus`, `decisionType`, `operationId`, `mandatory`, `deadlineDate`, `markUnread`, `resolveDecision`, `expireStaleDecisions`, `findMandatoryBlockingDecisions`).
- `packages/engine/src/match/match-kernel.ts`, `match-simulation-engine.ts`, `interactive-match-session.ts`: Connected `width`, `buildUp`, `counterAttack`, `defensiveTransition`, `tacticalFamiliarity`, `activePosition` suitability (`SquadSelector.getPositionSuitability`), `roles`, and `setPieces`.
- `packages/engine/src/manager/squad-selector.ts` & `matchday/pre-match-validator.ts`: Competition-specific `maxBenchSubstitutes` & `SET_PIECE_TAKERS_IN_STARTERS` validation.
- `packages/engine/src/calendar/recovery-engine.ts`, `world-calendar.ts`, `matchday/opponent-intel-generator.ts`, `scouting/scouting-engine.ts`, `transfer/transfer-market.ts`: Connected bounded medical/physio recovery (`0–25%`), analyst insight (`0–100` -> `+0..25` capped at `95`), and scouting network speed (`0–40%`).
