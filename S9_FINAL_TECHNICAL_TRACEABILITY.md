# S9_FINAL_TECHNICAL_TRACEABILITY

See stage-specific traceability reports for full symbol-level mappings:
- [S9_4_FRONTEND_BACKEND_DATABASE_TRACEABILITY.md](file:///c:/Projects/FBM_GAME/S9_4_FRONTEND_BACKEND_DATABASE_TRACEABILITY.md)
- [S9_5_API_CONTRACTS.md](file:///c:/Projects/FBM_GAME/S9_5_API_CONTRACTS.md)
- [S9_6_DELETION_AND_TRACEABILITY.md](file:///c:/Projects/FBM_GAME/S9_6_DELETION_AND_TRACEABILITY.md)
- [S9_7_IMPLEMENTATION_REPORT.md](file:///c:/Projects/FBM_GAME/S9_7_IMPLEMENTATION_REPORT.md)
- [S9_8_TACTICAL_MODEL_AND_VERIFICATION.md](file:///c:/Projects/FBM_GAME/S9_8_TACTICAL_MODEL_AND_VERIFICATION.md)
- [S9_9_IMPLEMENTATION_AND_EFFECTS.md](file:///c:/Projects/FBM_GAME/S9_9_IMPLEMENTATION_AND_EFFECTS.md)

```mermaid
flowchart LR
  UI["Next.js App Router Pages"] --> API["/api/careers/[saveId]/*"]
  API --> SVC["Web Services (Career, Inbox, SquadOps, Tactics, Matchday, Match, Infra)"]
  SVC --> ENG["@fbm/engine (FootballWorld, MatchKernel, Negotiation, Registration, Staff, Infra)"]
  SVC --> DB["@fbm/db SqliteWorldRepository (CAS save_generations + 12 career tables)"]
```
