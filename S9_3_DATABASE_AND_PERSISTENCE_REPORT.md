# FBM_GAME — S9.3 Database & Persistence Report

**Date:** 2026-12-06

---

## 1. Schema & Snapshot Compatibility

- **Prisma Schema Changes:** None. Zero new tables or columns introduced.
- **Snapshot Compatibility:** `SimPlayer.morale?: number` is optional; legacy saves without `morale` default cleanly to `PostMatchConsequenceEngine.DEFAULT_MORALE` (`70`) on read/update. All `219` existing career saves remain 100% compatible.
- **Transaction Boundaries:** `PostMatchProcessingService.processPostMatch()` executes all 6 pipeline steps in memory inside a valid `post_match_processing` fenced lease (`lock_token`, `fencing_version`), then commits `save_games` (optimistic CAS on `expectedVersion`) + `post_match_processing` (`PROCESSING -> COMPLETED`) atomically via `worldRepository.commitPostMatchProcessing()`.
- **Core Database:** `data/fbm_core.db` SHA-256 verified unchanged (`23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`, 219 saves).
