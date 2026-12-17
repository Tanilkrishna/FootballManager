# S10 — Final Architecture

## Overview

Stage 10 extends FBM_GAME's simulation engine, backend services, persistence layer, and Next.js frontend with deep managerial gameplay while preserving the Stage 9 baseline (`s9-gameplay-stable`), CAS concurrency, idempotent post-match processing, and deterministic PRNG.

## Architectural Principles

1. **Extension over Duplication**:
   - Morale (`MoraleEngine`) extends `PostMatchConsequenceEngine.applyMatchMorale` and `SimPlayer.morale`.
   - Board & Supporters extend `BoardEngine` and `BoardState` (`supporterConfidence`, `supporterReasons`).
   - Manager Reputation (`ManagerReputationEngine`) extends `HumanManagerIdentity` and `CareerHistoryTracker`.
   - Difficulty (`DifficultyConfigEngine`) modulates `BoardEngine.evaluate`, `InteractionEngine.executeInteraction`, and AI evaluation without manipulating match results or PRNG.
   - Scouting Fog of War (`FogOfWarEngine`) gates `VisiblePersonalitySummary` so raw hidden numbers never leak.
2. **Domain-Focused Modules**:
   - `packages/engine/src/personality/` — Deterministic initialization, normalization, classification, training/decision modifiers, compatibility, Fog-of-War summary, and bounded evolution.
   - `packages/engine/src/dynamics/` — Club hierarchy tiers, sparse social groups, team atmosphere/cohesion/support/stability, and deduplicated event propagation.
   - `packages/engine/src/morale/` — Multi-dimensional happiness (`club`, `playingTime`, `contract`, `managerRelationship`, `dressingRoom`), decay/recovery, and explainable reasons.
   - `packages/engine/src/promises/` — Playing-time tracking, promise lifecycle (`ACTIVE -> FULFILLED / BROKEN / CANCELLED / EXPIRED`), and manager-player interactions with cooldowns.
3. **Persistence Strategy**:
   - All new career-scoped state resides inside `SerializedWorldState` (`SimPlayer`, `SerializedCareerManagementState`, `SerializedTransferMarketState`), participating automatically in CAS save generations, transactions, and `deleteCareerSaveCompletely`.
   - Zero new SQLite tables were required; backward compatibility for all 219 Stage 9 saves is handled via lazy normalization and hydration.
