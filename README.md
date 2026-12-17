# ⚽ Football Manager Simulation Engine & Data Architecture

A realistic, cross-platform football management simulation platform. Built with a **TypeScript deterministic simulation engine** (`@fbm/engine`) running across Web, Mobile, and Backend, coupled with a **Python statistical data pipeline** (`apps/pipeline`) ingesting open-source public-domain (CC0) football datasets into **PostgreSQL (Prisma)** and local **SQLite**.

---

## 🏗️ Architecture Overview

```mermaid
flowchart TD
    subgraph DataPipeline ["Data & Rating Pipeline (Python 3.11)"]
        TM["dcaribou/transfermarkt-datasets (CC0)"]
        OF["openfootball/football.json (CC0)"]
        WD["Wikidata (CC0)"]
        ETL["Ingestion & Normalizer"]
        RATING["1-100 Attribute Synthesizer"]
        VALID["Quality & Provenance Gatekeeper"]
        SQLITE_OUT[("data/fbm_core.db\n(Embedded SQLite Engine)")]
    end

    subgraph CoreEngine ["Shared Simulation Core (@fbm/engine)"]
        MODELS["Data Models & TypeScript Interfaces"]
        PRNG["Deterministic PRNG (Mulberry32)"]
        SIM["Tick-based Match Simulator\n(xG, Events, Fatigue, Injuries)"]
        OVR["Positional 1-100 OVR Calculator"]
    end

    subgraph ClientLayers ["Cross-Platform Clients"]
        WEB["Next.js Web Client"]
        MOBILE["React Native + Expo Mobile"]
        SERVER["Node.js + Fastify API"]
    end

    TM & OF & WD --> ETL --> RATING --> VALID --> SQLITE_OUT
    SQLITE_OUT --> MODELS
    MODELS --> SIM
    PRNG --> SIM
    OVR --> SIM
    SIM --> WEB & MOBILE & SERVER
```

---

## 📦 Monorepo Structure

- **`apps/web/`**: Next.js 14 presentation & interaction web client (Phase 5.1 & 5.2 dashboard, career wizard, club browser).
- **`packages/engine/`**: Shared TypeScript deterministic match engine, PRNG, and positional 1–100 OVR calculator.
- **`packages/db/`**: Prisma schema with dual SQLite/PostgreSQL support, migrations, and database client.
- **`apps/pipeline/`**: Python 3.11 ETL pipeline, CC0 provenance registry, and statistical 1–100 rating synthesizer.
- **`data/`**:
  - `data/fbm_core.db`: Active SQLite database containing 5,000+ real players and 119 clubs.
  - `data/LICENSE_PROVENANCE.json`: Cryptographic SHA-256 audit manifest and CC0 provenance declarations.
  - `data/sample_datapack.json`: Reference JSON data pack for community roster modding.

---

## ⚡ Quickstart

### 1. Build and Test TypeScript Simulation Engine
```bash
# Install workspace dependencies
pnpm install

# Build the shared engine
pnpm --filter @fbm/engine run build

# Run deterministic simulation unit tests
pnpm --filter @fbm/engine run test
```

### 2. Run Next.js Web Interface (Phase 5.1 & 5.2)
```bash
# Run backend service & UI integration tests
pnpm --filter @fbm/web run test

# Launch web client in development mode
pnpm --filter @fbm/web run dev

# Or build and run production server
pnpm --filter @fbm/web run build
pnpm --filter @fbm/web run start -p 3000
```

### 3. Run Python Data Ingestion & Rating Pipeline
```bash
# Ingest active leagues, generate 1-100 ratings, and build SQLite core database
python apps/pipeline/main.py --scope small

# Run pipeline integrity and balancing tests
pytest apps/pipeline/tests/test_pipeline.py
```

### 3. Community Data Packs & Modding
Export or import custom community rosters without modifying core datasets:
```bash
python apps/pipeline/normalizers/mod_manager.py
```

---

## 📜 Licensing & Trademark Notice
- Player biographical facts and match statistics are sourced from public-domain mirrors licensed under **CC0 1.0 Universal**.
- **CC0 does NOT convey trademark rights** for official club crests, corporate emblems, or competition logos.
- All visual emblems and non-public domain cosmetic assets are decoupled into the **Community Data Pack Layer**.

---

## 📚 Version 1.0 Documentation
- [Installation & Configuration Guide](docs/INSTALLATION.md)
- [User Gameplay Guide](docs/USER_GUIDE.md)
- [Data Provenance & Licensing](docs/DATA_PROVENANCE_AND_LICENSES.md)
- [Backup & Restore Guide](docs/BACKUP_AND_RESTORE.md)
- [Performance & Memory Report](docs/PERFORMANCE_REPORT.md)
- [Changelog](CHANGELOG.md)
- [Phase 8 Completion Report](phase_8_club_infrastructure_financial_management_completion_report.md)
- [Version 1.0 Final Release Acceptance Report](FBM_GAME_V1_FINAL_RELEASE_ACCEPTANCE_REPORT.md)
