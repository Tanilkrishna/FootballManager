# FBM_GAME V1.0 — Complete Project Technical Reference

**Repository:** `C:\Projects\FBM_GAME`  
**Git HEAD:** `c19e382af19dce297f87c606ecf506a5c9a7667e`  
**Protected Core DB (`data/fbm_core.db`):** SHA-256 `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B` (`1,349,169,152` bytes, `219` saves)  
**Scope:** Source-verified technical reference covering all 8 implemented development phases (`301` project-owned code files, `963` functions/methods/constructors, `72` HTTP API endpoints, `18` UI pages + `1` root layout, `24` reusable React components, `20` backend services, `13` SQLite tables, `55` test files).

---

## Table of Contents

1. [Project Overview & Repository Structure](#1-project-overview--repository-structure)
2. [System Architecture & Technology Stack](#2-system-architecture--technology-stack)
3. [Frontend Implementation (`apps/web`)](#3-frontend-implementation-appsweb)
4. [Backend Services & HTTP API (`apps/web/src/server` & `api/`)](#4-backend-services--http-api)
5. [Simulation Engine (`packages/engine`)](#5-simulation-engine-packagesengine)
6. [Database, Repository & Snapshot Persistence (`packages/db`)](#6-database-repository--snapshot-persistence)
7. [Data Pipeline & Provenance (`apps/pipeline` & `data/`)](#7-data-pipeline--provenance)
8. [Algorithms, Workflows & State Machines](#8-algorithms-workflows--state-machines)
9. [Security, Concurrency, Performance & Testing](#9-security-concurrency-performance--testing)
10. [Configuration, Runtime, Limitations & Coverage](#10-configuration-runtime-limitations--coverage)

---

## 1. Project Overview & Repository Structure
FBM_GAME is a local, single-player, deterministic Football Manager simulation game built as a `pnpm` TypeScript monorepo (`@fbm/engine`, `@fbm/db`, `@fbm/web`) paired with a Python 3.11 CC0 data pipeline (`apps/pipeline`).
- Full details: [01_PROJECT_OVERVIEW.md](01_PROJECT_OVERVIEW.md) | [02_REPOSITORY_STRUCTURE.md](02_REPOSITORY_STRUCTURE.md) | [SOURCE_CODE_INVENTORY.json](SOURCE_CODE_INVENTORY.json)

## 2. System Architecture & Technology Stack
- **Stack:** TypeScript `^5.7.3`, Node.js `>=22`, Next.js `14.2.24`, React `^18.3.1`, Tailwind CSS `^3.4.17`, Zod `^3.24.2`, Prisma `^6.4.1`, SQLite (`WAL`), Python `3.11+`, `node --test`, `puppeteer-core`, `pytest`.
- **Architecture:** Browser UI → Next.js App Router API (Zod) → 20 Stateless Backend Services → `FootballWorld` (`@fbm/engine`) → `SqliteWorldRepository` (`@fbm/db`) → SQLite.
- Full details: [03_TECHNOLOGY_STACK.md](03_TECHNOLOGY_STACK.md) | [04_SYSTEM_ARCHITECTURE.md](04_SYSTEM_ARCHITECTURE.md) | [diagrams/system-architecture.mmd](diagrams/system-architecture.mmd)

## 3. Frontend Implementation (`apps/web`)
- `RootLayout` (`layout.tsx`, Server Component) wraps 18 `'use client'` pages (`/`, `/career/new`, `/career/[saveId]/{dashboard,squad,tactics,scouting,transfers,finances,training,academy,staff,infrastructure,board,inbox,jobs,profile,matchday/[fixtureId],matchday/[fixtureId]/live}`) and 24 reusable components.
- Full details: [05_FRONTEND_IMPLEMENTATION.md](05_FRONTEND_IMPLEMENTATION.md)

## 4. Backend Services & HTTP API
- **20 Static Services:** `CareerService`, `ClubService`, `DashboardService`, `SquadService`, `TacticsService`, `ScoutingService`, `TransferService`, `MatchdayService`, `MatchSimulationService`, `InteractiveMatchService`, `PostMatchProcessingService`, `AcademyService`, `BoardService`, `FinancesService`, `InboxService`, `InfrastructureService`, `JobMarketService`, `ManagerCareerService`, `StaffService`, `TrainingService`.
- **72 API Endpoints:** Documented in [07_API_REFERENCE.md](07_API_REFERENCE.md), [openapi.yaml](openapi.yaml), and [API_INVENTORY.json](API_INVENTORY.json).
- Full details: [06_BACKEND_IMPLEMENTATION.md](06_BACKEND_IMPLEMENTATION.md)

## 5. Simulation Engine (`packages/engine`)
- **Core & Matchday:** [08_SIMULATION_ENGINE.md](08_SIMULATION_ENGINE.md) | [09_MATCHDAY_AND_POST_MATCH.md](09_MATCHDAY_AND_POST_MATCH.md)
- **Competitions & AI:** [10_COMPETITIONS_AND_CALENDAR.md](10_COMPETITIONS_AND_CALENDAR.md) | [11_AI_MANAGER_SYSTEM.md](11_AI_MANAGER_SYSTEM.md)
- **Transfers, Scouting & Development:** [12_TRANSFERS_AND_SCOUTING.md](12_TRANSFERS_AND_SCOUTING.md) | [13_PLAYER_DEVELOPMENT.md](13_PLAYER_DEVELOPMENT.md)
- **Career, Finance & Club Org:** [14_MANAGER_CAREER_SYSTEM.md](14_MANAGER_CAREER_SYSTEM.md) | [15_FINANCIAL_ENGINE.md](15_FINANCIAL_ENGINE.md) | [16_STAFF_TRAINING_AND_ACADEMY.md](16_STAFF_TRAINING_AND_ACADEMY.md) | [17_INFRASTRUCTURE_AND_STADIUM.md](17_INFRASTRUCTURE_AND_STADIUM.md)

## 6. Database, Repository & Snapshot Persistence
- **13 SQLite Tables:** 7 static reference tables (`Competition`, `Stadium`, `Club`, `Player`, `PlayerPosition`, `PlayerAttributes`, `Fixture`) + 6 runtime tables (`save_games`, `match_preparations`, `match_simulations`, `post_match_processing`, `match_sessions`, `match_session_requests`).
- Full details: [18_DATABASE_ARCHITECTURE.md](18_DATABASE_ARCHITECTURE.md) | [19_DATABASE_DATA_DICTIONARY.md](19_DATABASE_DATA_DICTIONARY.md) | [20_CAREER_SNAPSHOT_STRUCTURE.md](20_CAREER_SNAPSHOT_STRUCTURE.md) | [21_DATABASE_REPOSITORY_REFERENCE.md](21_DATABASE_REPOSITORY_REFERENCE.md) | [DATABASE_INVENTORY.json](DATABASE_INVENTORY.json)

## 7. Data Pipeline & Provenance
- CC0 1.0 sources (`transfermarkt-datasets`, `openfootball`, `wikidata`) ingested by `apps/pipeline/` into `data/fbm_core.db`, with candidate enrichment in `enrich_candidate_v1.mjs` (`data/fbm_enriched_v1.db`).
- Full details: [22_DATA_PIPELINE_AND_PROVENANCE.md](22_DATA_PIPELINE_AND_PROVENANCE.md)

## 8. Algorithms, Workflows & State Machines
- **Complete Symbol Catalogs:** [23_FUNCTION_AND_METHOD_REFERENCE.md](23_FUNCTION_AND_METHOD_REFERENCE.md) (`963` symbols) | [24_CLASS_AND_TYPE_REFERENCE.md](24_CLASS_AND_TYPE_REFERENCE.md) | [FUNCTION_INVENTORY.json](FUNCTION_INVENTORY.json)
- **Formulas, Traces & States:** [25_ALGORITHMS_AND_FORMULAS.md](25_ALGORITHMS_AND_FORMULAS.md) | [26_END_TO_END_WORKFLOWS.md](26_END_TO_END_WORKFLOWS.md) | [27_STATE_MACHINES.md](27_STATE_MACHINES.md)

## 9. Security, Concurrency, Performance & Testing
- [28_SECURITY_AND_CONCURRENCY.md](28_SECURITY_AND_CONCURRENCY.md) | [29_ERROR_HANDLING_REFERENCE.md](29_ERROR_HANDLING_REFERENCE.md) | [30_PERFORMANCE_ARCHITECTURE.md](30_PERFORMANCE_ARCHITECTURE.md) | [31_TESTING_AND_TRACEABILITY.md](31_TESTING_AND_TRACEABILITY.md)

## 10. Configuration, Runtime, Limitations & Coverage
- [32_CONFIGURATION_REFERENCE.md](32_CONFIGURATION_REFERENCE.md) | [33_INSTALLATION_AND_RUNTIME.md](33_INSTALLATION_AND_RUNTIME.md) | [34_DEVELOPMENT_HISTORY.md](34_DEVELOPMENT_HISTORY.md) | [35_ARCHITECTURAL_DECISIONS.md](35_ARCHITECTURAL_DECISIONS.md) | [36_LIMITATIONS_AND_TECHNICAL_DEBT.md](36_LIMITATIONS_AND_TECHNICAL_DEBT.md) | [37_DEVELOPER_MAINTENANCE_GUIDE.md](37_DEVELOPER_MAINTENANCE_GUIDE.md) | [38_DOCUMENTATION_COVERAGE_REPORT.md](38_DOCUMENTATION_COVERAGE_REPORT.md)
