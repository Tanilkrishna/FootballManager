# 🌐 Football Manager Web Interface (`@fbm/web`)

Modern, responsive web interface for the Football Manager simulation engine (`@fbm/engine`). Built with **Next.js 14 (App Router)**, **TypeScript**, and **Tailwind CSS**.

Implements **Phase 5.1 (Manager Identity & Club Selection)** and **Phase 5.2 (Main Dashboard)**.

---

## 🏛️ Architectural Principles

1. **Strictly a Presentation & Interaction Layer**:
   - Zero duplicated game logic in React components.
   - Ratings, finances, valuations, match scheduling, standings, player fatigue, injuries, and calendar advancement are strictly delegated to `@fbm/engine` and `packages/db`.
2. **100% Real Football Data**:
   - Backed by the 119-club, 5,067-player SQLite database (`data/fbm_core.db`).
   - No mock records, fabricated results, or hardcoded numbers.
3. **Save Isolation & Immutability**:
   - Career saves are isolated records within the `save_games` table.
   - Base football data remains completely pristine and immutable.
4. **Deterministic Simulation & Concurrency Safety**:
   - Calendar progression is deterministic and serialized via per-save in-memory mutexes to prevent concurrent advance race conditions.

---

## 📁 Directory Structure

```
apps/web/
├── src/
│   ├── app/                                 # Next.js App Router
│   │   ├── api/                             # Server REST API Route Handlers
│   │   │   ├── careers/
│   │   │   │   ├── route.ts                 # List careers (GET), Initialize career (POST)
│   │   │   │   └── [saveId]/
│   │   │   │       ├── route.ts             # Get career snapshot & status (GET)
│   │   │   │       ├── dashboard/
│   │   │   │       │   └── route.ts         # Live dashboard aggregated data (GET)
│   │   │   │       └── advance-day/
│   │   │   │           └── route.ts         # Mutex-locked calendar advancement (POST)
│   │   │   └── clubs/
│   │   │       ├── route.ts                 # Filter/search/paginate 119 clubs (GET)
│   │   │       └── [clubId]/
│   │   │           └── route.ts             # Club details & full real squad (GET)
│   │   ├── career/
│   │   │   ├── new/
│   │   │   │   └── page.tsx                 # 3-Step Wizard: Manager -> Club -> Confirmation
│   │   │   └── [saveId]/
│   │   │       └── dashboard/
│   │   │           └── page.tsx             # Main Human Manager Dashboard
│   │   ├── globals.css                      # Tailwind base & dark theme colors
│   │   ├── layout.tsx                       # Root layout & dark background
│   │   └── page.tsx                         # Welcome Hub & Saved Careers Browser
│   ├── components/                          # Pure Presentation React Components
│   │   ├── club/                            # Club Browser, Cards, & Squad Detail Modal
│   │   ├── dashboard/                       # Match Card, Standings, Squad Condition, Finances
│   │   ├── layout/                          # Sticky Navbar with Club Badge & Date Tracker
│   │   ├── manager/                         # Manager Identity & Tactical Philosophy Form
│   │   └── shared/                          # ClubBadge, RatingBadge, FormBadge
│   ├── lib/                                 # Shared Client/Server Utilities
│   │   ├── constants.ts                     # Nationalities, Formations, Philosophies
│   │   ├── formatting.ts                    # Currency, Dates, & Number formatting
│   │   └── validation.ts                    # Zod schemas for ManagerProfile & ClubQuery
│   └── server/                              # Server-Authoritative Engine Services
│       ├── db/
│       │   └── client.ts                    # Prisma singleton & SqliteWorldRepository
│       ├── engine/
│       │   └── world-loader.ts              # SQLite-to-Engine Type Mapper
│       └── services/
│           ├── career.service.ts            # Career initialization, load, advance & mutex
│           ├── club.service.ts              # Real club queries & squad valuation aggregation
│           └── dashboard.service.ts         # Dashboard view aggregation from @fbm/engine
├── test/                                    # Integration & E2E Validation Tests
│   ├── career-backend.test.ts               # Backend service integration test suite (10 tests)
│   ├── smoke.test.ts                        # Monorepo import & engine integration test
│   ├── capture_screenshots.js               # Puppeteer automated UI capture
│   └── capture_real_madrid.js               # Multi-club verification script
├── .env                                     # Local environment configuration
├── next.config.mjs                          # Next.js configuration
├── tailwind.config.js                       # Tailwind custom color palette
└── tsconfig.json                            # TypeScript configuration
```

---

## ⚙️ Environment Variables

Create `.env` in `apps/web/`:

```env
DATABASE_URL="file:C:/Projects/FBM_GAME/data/fbm_core.db"
```

---

## 📡 REST API Contracts

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/clubs` | Filter (`country`, `competitionId`), search (`search`), sort, and paginate clubs. |
| `GET` | `/api/clubs/:clubId` | Retrieve full club profile, stadium, and real squad roster with ratings and valuations. |
| `GET` | `/api/careers` | List all saved career games stored in SQLite. |
| `POST` | `/api/careers` | Initialize a new human manager career, set club control, and save snapshot. |
| `GET` | `/api/careers/:saveId` | Fetch career metadata and human manager status. |
| `GET` | `/api/careers/:saveId/dashboard` | Aggregated dashboard: next fixture, standings, squad health, finances, and activity feed. |
| `POST` | `/api/careers/:saveId/advance-day` | Advance simulation world by 1 day (thread-safe with Mutex lock). |

---

## 🚀 Running Instructions

From the root repository or inside `apps/web`:

```bash
# Install workspace dependencies
pnpm install

# Run backend integration tests
pnpm --filter @fbm/web run test

# Run Next.js in development mode (port 3000)
pnpm --filter @fbm/web run dev

# Build production bundle
pnpm --filter @fbm/web run build

# Start production server
pnpm --filter @fbm/web run start -p 3000
```
