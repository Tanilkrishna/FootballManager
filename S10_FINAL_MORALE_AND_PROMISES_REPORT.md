# S10 — Final Morale and Promises Report

- **Multi-Dimensional Morale (`MoraleEngine`)**: Extends `PostMatchConsequenceEngine.applyMatchMorale` and `SimPlayer.morale` with `longTermHappiness`, `clubSatisfaction`, `playingTimeSatisfaction`, `contractSatisfaction`, `managerRelationshipScore`, and `dressingRoomSatisfaction`.
- **Safeguards**: Event deduplication (`eventKey`), bounded deltas (`[-12, +12]` short-term, `[-8, +8]` long-term), date-based reason expiration, and daily equilibrium drift prevent permanent zero-morale traps and 100-morale inflation.
- **Playing-Time & Promises (`PromiseEngine`)**: Idempotent fixture tracking (`recordedFixtureIds`) distinguishes unavailable (injured/suspended) players from omitted players. Promises follow `ACTIVE -> FULFILLED / BROKEN / CANCELLED / EXPIRED` with immutable terminal states and Inbox complaint resolution (`PLAYER_COMPLAINT`).
- **Interactions (`InteractionEngine`)**: 10 contextual conversation types gated by player situation and simulation-date cooldowns (14–21 days).
