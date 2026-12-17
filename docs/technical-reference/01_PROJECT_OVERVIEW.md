# 01. Project Overview

## 1. Identity & Purpose
- **Project Name:** FBM_GAME (Football Manager Simulation Engine & Web Application)
- **Version:** `1.0.0` (Development Phases 1–8 implemented; Version 1.0 remains unfrozen pending final user approval)
- **Repository:** `C:\Projects\FBM_GAME`
- **Purpose:** A realistic, deterministic, single-player local football management simulation game built with a shared TypeScript simulation engine (`@fbm/engine`), a Next.js 14 full-stack web application (`@fbm/web`), a Prisma/SQLite persistence layer (`@fbm/db`), and a Python 3.11 CC0 data ingestion & attribute synthesis pipeline (`apps/pipeline`).
- **Target Audience:** Single-player football management simulation players and developers/researchers studying deterministic sports simulation engines.

## 2. Implemented Scope vs. Conceptual Ambitions

| Capability | Status | Notes |
| :--- | :--- | :--- |
| Deterministic Simulation Engine (`@fbm/engine`) | **Fully Implemented** | Mulberry32 PRNG, tick-based match engine, 6 formations, AI managers, progression, injuries, discipline. |
| Next.js 14 Web Client & 72 API Routes (`@fbm/web`) | **Fully Implemented** | 18 pages covering career creation, dashboard, squad, tactics, matchday prep, live match, scouting, transfers, club ops, board, jobs, inbox, profile. |
| Interactive Live Matchday + Post-Match Gate | **Fully Implemented** | `InteractiveMatchSession` + `match_session_requests` idempotency + `post_match_processing` fenced leases. |
| Career Management & Club Operations (Phases 7–8) | **Fully Implemented** | Board confidence, contracts, vacancies, job applications, finances, staff, training, academy, infrastructure, abandoned knockout resolution. |
| Python ETL & Rating Pipeline (`apps/pipeline`) | **Fully Implemented** | Ingests `transfermarkt-datasets`, `openfootball`, `wikidata` (CC0 1.0) into SQLite. |
| Candidate Data Enrichment (`enrich_candidate_v1.mjs`) | **Implemented (Separate Artifact)** | Generated `data/fbm_enriched_v1.db`; `data/fbm_core.db` remains the untouched baseline. |
| PostgreSQL Production Runtime | **Unsupported / Not Implemented** | `schema.prisma` has a dual-compatibility comment, but runtime uses SQLite-specific SQL (`PRAGMA`, `julianday`, `strftime`). |
| React Native / Expo Mobile & Fastify Server | **Planned / Not Implemented** | Mentioned in `README.md` diagram only; no mobile or Fastify code exists in the repo. |
| Multi-user Auth & Public Hosting | **Unsupported** | Local single-user trust boundary only. |

## 3. All Eight Development Phases
1. **Phase 1 — Core Engine Foundation:** `FootballWorld`, `DeterministicPRNG`, `MatchSimulator`, `calculateOvr`.
2. **Phase 2 — World Calendar & Competition Engine:** `WorldCalendar`, `SeasonCalendar`, `RoundRobinGenerator`, `LeagueTable`, `CupEngine`, `PromotionRelegationManager`, `EuropeanQualificationResolver`.
3. **Phase 3 — AI Managers & Tactical Intelligence:** `AIManager`, `FormationSelector`, `SquadSelector`, `RotationEngine`, `SubstitutionEngine`, `TacticalEngine`.
4. **Phase 4 — Transfers, Contracts, Registration & Scouting:** `TransferMarket`, `NegotiationEngine`, `ContractEngine`, `LoanEngine`, `RegistrationEngine`, `ScoutingEngine`, `FogOfWarEngine`.
5. **Phase 5 — Career Gameplay & Application Integration:** Next.js 14 web app, `SqliteWorldRepository`, `MatchdayService`, `MatchSimulationService`, `PostMatchProcessingService`.
6. **Phase 6 — Advanced Matchday Experience:** `InteractiveMatchSession`, `MatchKernel`, `MatchPhaseEngine`, `MatchIntelligenceEngine`, `match_sessions` & `match_session_requests`.
7. **Phase 7 — Complete Career Management:** `BoardEngine`, `JobMarketEngine`, `ManagerContractEngine`, `CareerHistoryTracker`, `InboxEngine`, `commitCareerEmploymentMutationTx`.
8. **Phase 8 — Club Infrastructure, Financial Management & Release Readiness:** `OrganizationFinanceEngine`, `StaffEngine`, `TrainingEngine`, `YouthAcademyEngine`, `InfrastructureEngine`, `KnockoutResolutionEngine`.
