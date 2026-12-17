# 03. Technology Stack

Every technology documented below is verified directly against `package.json`, `apps/web/package.json`, `packages/db/package.json`, `packages/engine/package.json`, `tsconfig.base.json`, `apps/web/tsconfig.json`, `apps/web/next.config.mjs`, `apps/web/tailwind.config.js`, `packages/db/prisma/schema.prisma`, and `apps/pipeline/*.py`.

## 1. Core Languages & Runtime

| Technology | Version / Target | Where Used | Purpose & Integration |
| :--- | :--- | :--- | :--- |
| **TypeScript** | `^5.7.3` | `packages/engine`, `packages/db`, `apps/web` | Strict static typing (`strict: true`, `noImplicitAny: true`, `strictNullChecks: true`) across the monorepo. Target `ES2022`. |
| **Node.js** | `>=22` (`@types/node ^22.13.4`) | Monorepo runtime, Next.js server, `node --test`, `node:sqlite` | Executes Next.js server, backend services, and built-in `node --test --experimental-strip-types` test runner + `node:sqlite` `DatabaseSync` in `test-db.ts`. |
| **Python** | `3.11+` | `apps/pipeline/` | Offline ETL data ingestion (`openfootball`, `transfermarkt`), 1–100 attribute synthesis, data validation, and SQLite export. |
| **JavaScript (ESM)** | ES2022 | `apps/pipeline/enrich_candidate_v1.mjs`, `apps/web/next.config.mjs`, `apps/web/test/*.mjs` | Candidate DB enrichment scripts, Next.js configuration, and Puppeteer browser E2E runners. |

## 2. Monorepo & Package Management

| Technology | Configuration | Purpose |
| :--- | :--- | :--- |
| **pnpm Workspaces** | `pnpm-workspace.yaml` (`packages/*`, `apps/*`) | Workspace dependency resolution (`@fbm/db: workspace:*`, `@fbm/engine: workspace:*`) and filtered build/test execution (`pnpm --filter "@fbm/*" run build`). |
| **TypeScript Project References / Builds** | `tsconfig.base.json` (`NodeNext`), `packages/*/tsconfig.json` | `packages/db` and `packages/engine` compile to `dist/` via `tsc` with `.d.ts` declarations and source maps; `apps/web` uses `transpilePackages: ['@fbm/engine', '@fbm/db']` and `moduleResolution: "bundler"`. |

## 3. Frontend & Web Application (`apps/web`)

| Technology | Version | Where Used | Purpose |
| :--- | :--- | :--- | :--- |
| **Next.js** | `14.2.24` | `apps/web/src/app/**` | App Router full-stack framework serving React pages, layouts, and HTTP API Route Handlers (`/api/careers/**`). |
| **React & React DOM** | `^18.3.1` | `apps/web/src/app/**`, `apps/web/src/components/**` | Client-side interactive UI (`'use client'` pages and components) and root Server Component layout (`layout.tsx`). |
| **Tailwind CSS** | `^3.4.17` | `apps/web/tailwind.config.js`, `globals.css`, all TSX files | Utility-first dark-mode UI styling with custom CSS variables and responsive breakpoints. |
| **PostCSS & Autoprefixer** | `^8.5.2`, `^10.4.20` | `apps/web/postcss.config.js` | CSS processing pipeline for Tailwind CSS. |
| **Lucide React** | `^0.475.0` | `apps/web/src/components/**`, pages | Vector icon library across navigation, matchday, squad, club, and dashboard views. |
| **clsx & tailwind-merge** | `^2.1.1`, `^2.6.0` | `apps/web` UI utilities | Conditional and conflict-free Tailwind class composition. |

## 4. Backend, Validation & Persistence

| Technology | Version | Where Used | Purpose |
| :--- | :--- | :--- | :--- |
| **Zod** | `^3.24.2` | `apps/web/src/app/api/**` | Request payload validation in Next.js API Route Handlers. |
| **Prisma** | `^6.4.1` (`prisma`, `@prisma/client`) | `packages/db/prisma/schema.prisma`, `packages/db/src/repository.ts` | ORM for relational core tables (`Competition`, `Stadium`, `Club`, `Player`, `PlayerPosition`, `PlayerAttributes`, `Fixture`, `PostMatchProcessing`) plus `$queryRawUnsafe` / `$executeRawUnsafe` / `$transaction` for runtime SQLite tables. |
| **SQLite** | File-backed (`data/fbm_core.db`, `data/fbm_demo.db`, `data/fbm_test*.db`) | `packages/db`, `data/` | Embedded relational + JSON snapshot database with `WAL` journal mode, `busy_timeout = 5000`, and `foreign_keys = ON` on writable runtime databases. |

## 5. Testing & Browser Automation

| Technology | Version / Tool | Where Used | Purpose |
| :--- | :--- | :--- | :--- |
| **Node.js Test Runner** | Built-in `node --test --experimental-strip-types` | `packages/engine/test/*.test.ts`, `apps/web/test/*.test.ts` | Executes TypeScript unit, service, concurrency, and integration tests directly without a separate test bundler. |
| **Puppeteer Core** | `^25.17.0` | `apps/web/test/run_browser_closure.mjs` and browser E2E tests | Headless/headed Chromium automation for desktop and mobile end-to-end verification. |
| **pytest** | Python test runner | `apps/pipeline/tests/test_pipeline.py` | Verifies Python ETL pipeline normalization, rating synthesis, and validation. |

## 6. Technologies Mentioned in Legacy Plans but NOT Used in Active Code

- **PostgreSQL:** `packages/db/prisma/schema.prisma` contains a comment `"Dual SQLite & PostgreSQL compatible"`, and `README.md` mentions PostgreSQL, but `datasource db` is configured strictly with `provider = "sqlite"` and all runtime queries in `SqliteWorldRepository` use SQLite-specific SQL (`PRAGMA`, `julianday()`, `strftime()`, `ON CONFLICT(...) DO UPDATE`).
- **React Native / Expo / Fastify:** Mentioned in `README.md` architecture diagram as conceptual cross-platform clients, but **not implemented** in the repository. Only `apps/web` (Next.js 14) exists.
