# S8.3 Historical Integrity Report — FBM_GAME

**Stage:** S8.3.1 — Historical Integrity & Lifecycle-Safe Compaction  
**Date:** 2026-12-06

---

## 1. Confirmed Defects Investigated

1. **Premature Retirement Payload Deletion (`packages/engine/src/world/football-world.ts`, `FootballWorld.advanceDay`):**
   - **Previous implementation:** Upon player retirement (`ret.shouldRetire`), S8.2 executed `p.attributes = {} as any;` and `(p as any).provenanceJson = undefined;` in memory without archiving the player's attributes or data provenance (`provenanceJson`).
   - **Impact:** Retired player technical/mental/physical attributes and academy provenance (`trainingHistory`, `developmentHistory`, `injuryHistory`) were permanently lost before persistence.
2. **Academy Promotion Compaction & Reference Sharing (`packages/engine/src/club/youth-academy-engine.ts`, `YouthAcademyEngine.promoteAcademyPlayer`):**
   - **Previous implementation:** Copied `attributes: yp.attributes` by reference, serialized `provenancePayload` before pushing the promotion `developmentHistory` entry, and then cleared `yp.trainingHistory = []` and `yp.attributes = {} as any`.
   - **Impact:** Direct academy record queries lost `trainingHistory` and `attributes`, used unsafe `{} as any` type assertions, and risked shared-reference mutation.

---

## 2. Revised Architecture & Data Flow

1. **New Durable Archive Table (`packages/db/src/repository.ts`, `SqliteWorldRepository.ensureArchiveTables`):**
   - Added `career_player_archives (career_id, player_id, record_type, name, club_id, primary_position, overall_rating, potential_rating, date_of_birth, nationality, retired_at, promoted_date, payload_json, archived_at)` with `PRIMARY KEY (career_id, player_id, record_type)` and index `idx_cpa_career_type_club`.
2. **Lifecycle-Safe TypeScript Types (`packages/engine/src/types/index.ts`, `packages/engine/src/world/types.ts`):**
   - Added `SimPlayer.isArchived?: boolean`, `ArchivedPlayerRecordType` (`'RETIRED_PLAYER' | 'ACADEMY_GRADUATE' | 'ACADEMY_RELEASED'`), and `ArchivedPlayerRecord`.
3. **Two-Phase Archival & Compaction (`packages/engine/src/world/football-world.ts`):**
   - `advanceDay()` no longer clears `p.attributes` or `p.provenanceJson` on retirement.
   - `serializeActiveWorld()` emits un-archived retired players (`recordType: 'RETIRED_PLAYER'`) and `RELEASED` / prior-season `PROMOTED` youth players (`ACADEMY_RELEASED` / `ACADEMY_GRADUATE`) into `archive.players`, while emitting compact `isArchived: true` retired stubs in `state.players` and omitting archived academy players from `state.clubOrgState.academyByClub`.
   - `commitArchivedState(archive)` marks `p.isArchived = true` and prunes archived academy records **only after** `SqliteWorldRepository.saveWorldWithArchive()` commits.
4. **Repository & Web API Access (`packages/db/src/repository.ts`, `apps/web/src/server/services/career.service.ts`, `apps/web/src/app/api/careers/[saveId]/players/[playerId]/route.ts`):**
   - Added `getArchivedPlayer()` and `getArchivedPlayers()`.
   - Updated `/api/careers/[saveId]/players/[playerId]` GET handler to fall back to `CareerService.getArchivedPlayer()` when a player is archived or retired from the active roster.

---

## 3. Regression Tests & Verification

- `packages/engine/test/s8-3-closure.test.ts`:
  - `S8.3-1`: Verifies retired player `attributes` and `provenanceJson` are losslessly written to `career_player_archives`, `isArchived` is only set after commit, and active snapshots remain compact on reload. (**PASS**)
  - `S8.3-2`: Verifies `YouthAcademyEngine.promoteAcademyPlayer` preserves `trainingHistory`, includes the promotion `developmentHistory` note in `provenanceJson`, and clones `attributes` without shared-reference mutation. (**PASS**)
- **Remaining Risk / Limitation:** Checkpoints generated under S8.2 prior to S8.3 (such as Season 26 `fbm_test_diag_sim_1796450468792.db`) had already cleared `attributes` and `provenanceJson` for players retired during Seasons 1–26; those pre-S8.3 retired records remain unrecoverable without replaying from Day 1, whereas all new careers and post-S8.3 retirements/promotions preserve 100% of historical data.
