# S10 — Final API Inventory

| Method | Route | Service Method | Purpose | Validation / Concurrency |
|---|---|---|---|---|
| `GET` | `/api/careers/[saveId]/squad/dynamics` | `SquadService.getSquadDynamics` | Dressing-room hierarchy, social groups, atmosphere, cohesion, support, tensions, events | Read-only; requires employed club |
| `GET` | `/api/careers/[saveId]/promises` | `SquadService.getClubPromises` | List active and historical player promises for managed club | Read-only; requires employed club |
| `POST` | `/api/careers/[saveId]/players/[playerId]/interact` | `SquadService.interactWithPlayer` | Execute contextual manager-player conversation | Validates `InteractionType`, cooldowns, CAS `expectedVersion` |
| `GET` | `/api/careers/[saveId]/players/[playerId]` | `SquadService.getPlayerProfile` / `ScoutingService.getPlayerProfile` | Extended with `personalitySummary`, `happinessSummary`, `playingTime`, `activePromises`, `relationship` | Read-only; Fog of War enforced; raw hidden numbers omitted |
| `POST` | `/api/careers/[saveId]/inbox/[messageId]/action` | `InboxService.resolveDecision` | Extended with `PLAYER_COMPLAINT` actions (`PROMISE_PLAYING_TIME`, `PROMISE_LOAN`, `TRANSFER_LIST`, `REJECT`) | Action whitelist, deadline/terminal checks, CAS save |
| `POST` | `/api/careers` | `CareerService.createCareer` | Extended with `difficulty` (`BEGINNER` \| `STANDARD` \| `PROFESSIONAL` \| `EXPERT`) | Zod `createCareerSchema` |
| `GET` | `/api/careers/[saveId]/board` | `BoardService.getBoardState` | Extended with `supporterConfidence` and `supporterReasons` | Read-only |
| `GET` | `/api/careers/[saveId]/manager` | `ManagerCareerService.getManagerProfile` | Extended with `reputationBreakdown`, `difficulty`, and `hallOfFame` | Read-only |
| `GET` | `/api/careers/[saveId]/jobs` | `JobMarketService.getJobMarketState` | Extended with `suitabilityScore` and `interestReasons` per vacancy | Read-only |
