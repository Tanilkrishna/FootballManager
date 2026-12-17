# FBM_GAME — S9 Revised Implementation Roadmap

**Date:** 2026-12-06  
**Supersedes:** `S9_IMPLEMENTATION_ROADMAP.md` (preserved for reference)  
**Baseline:** `s8-core-stable` (`7452fa580d1c3b1de57c606ecf506a5c9a7667e` -> `7452fa580d1c3b1de57c533a214456804d47df62`)

---

## 1. Revised S9 Stage Order & Priority

| Stage | Revised Implementation | Priority | Rationale |
| :--- | :--- | :---: | :--- |
| **S9.0** | S8 Git baseline freeze | **P0** | Reproducibly commit verified S8 source and tag `s8-core-stable` before any S9 edits. |
| **S9.2** | Human-controlled calendar and match lifecycle | **P0** | Prevent `advanceDay()` from silently simulating human fixtures; expose `advanceToNextMatch` and canonical progression states. |
| **S9.3** | Post-match consequence parity | **P0** | Ensure Interactive, Instant, and AI-batch paths produce equivalent consequences (morale, gate receipts, XP, fatigue, injuries, bans, history) with exactly-once persistence. |
| **S9.4** | Squad management, contracts, loans and registration | **P1** | Human player contract renewals (with negotiation/consent/affordability), loan offers/recalls, and manual squad registration UI/API. |
| **S9.5** | Inbox and actionable decisions | **P1** | Separate `read` vs `actionStatus` (`PENDING | ACCEPTED | REJECTED | COUNTERED | EXPIRED`) and inline decision handlers once S9.4 operations exist. |
| **S9.6** | Dashboard and navigation integration | **P1** | Compact standings (Top 6 + human club), `ActivityFeed` transfers/injuries, `Navbar` unread badge & consistent props, safe cascading save deletion. |
| **S9.7** | Match preparation and tactics unification | **P1** | Unify `/tactics` and `/matchday/[fixtureId]` editors, use competition-specific `maxNamedSubstitutes` (not `maxSubstitutions`), tactical presets & set pieces. |
| **S9.8** | Tactical engine integration and interactive matchday | **P1** | Wire `width`, `counterAttack`, `defensiveTransition`, `buildUp`, `tacticalFamiliarity`, and out-of-position suitability penalties into `match-kernel.ts`. |
| **S9.9** | Training, staff and facility integration | **P2** | Wire `MEDICAL`, `ANALYSIS`, `SCOUTING_NETWORK`, `injuryRecoveryReductionPct`, and `matchPrepInsightLevel` with bounded, non-explosive caps. |
| **S9.10** | Complete gameplay integration verification | **P0** | Full desktop & mobile playable career release gate across S9.0–S9.9 with zero S8 regressions. |

---

## 2. Key Technical Corrections Incorporated

1. **Competition-Specific Bench Limits (S9.7):** Do **not** conflate `maxSubstitutions` (players permitted to enter) with `maxNamedSubstitutes` (bench size). Use competition-specific named-substitute limits.
2. **Inbox Action vs Read State (S9.5):** Marking an inbox message read must not resolve its underlying decision. Maintain separate read and domain action states (`PENDING`, `ACCEPTED`, `REJECTED`, `COUNTERED`, `EXPIRED`) reusing existing domain states.
3. **Human Contract Renewals (S9.4):** Must go through player consent, wage/length negotiation, and budget/wage-headroom validation—never bypass negotiation via raw `ContractEngine.renewContract()`.
4. **Staff & Infrastructure Caps (S9.9):** Overlapping bonuses must be bounded with documented caps and tested at default, upgraded, and max levels.
5. **Safe Save Deletion (S9.6):** `DELETE /api/careers/[saveId]` must cascade-clean `save_generations`, archive tables (`career_*_archives`), `career_financial_idempotency`, `match_preparations`, `match_simulations`, `match_sessions`, `match_session_requests`, and `post_match_processing`—never leave orphaned career rows.
