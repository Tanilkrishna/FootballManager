# 14. Manager Career System (`packages/engine/src/career/`)

## 1. Employment State Machine
- **States:** `EMPLOYED`, `UNEMPLOYED`, `RETIRED`.
- **Transitions:**
  - `EMPLOYED → UNEMPLOYED`: Dismissal by `BoardEngine` (`shouldDismiss`), contract expiry (`curDate >= activeContract.endDate`), or resignation (`FootballWorld.resignHumanManager()`). Spawns an AI caretaker manager at the vacated club.
  - `UNEMPLOYED → EMPLOYED`: Accepting a job offer (`JobMarketService.respondToOffer` → `FootballWorld.switchHumanClub()`). Preserves the exact same `FootballWorld` universe.
  - `EMPLOYED | UNEMPLOYED → RETIRED`: `FootballWorld.retireHumanManager()`. Terminal state.
- **Atomic Persistence:** All employment mutations commit through `CareerService.commitEmploymentMutation()` → `SqliteWorldRepository.commitCareerEmploymentMutationTx()`, rejecting if any `match_sessions` (`IN_PROGRESS`), `match_simulations` (`IN_PROGRESS`), or uncompleted `post_match_processing` exists.

## 2. Board Governance & Confidence (`board-engine.ts`)
- **Default Category Weights:** `LEAGUE: 0.35`, `RECENT_FORM: 0.15`, `FINANCIAL: 0.20`, `CUP_CONTINENTAL: 0.15`, `YOUTH_SQUAD: 0.10`, `STRATEGIC: 0.05` (normalized across active categories).
- **Confidence Thresholds:** `SECURE >= 65`, `UNDER_REVIEW >= 45`, `UNDER_PRESSURE >= 30`, `AT_RISK >= 15`. Below `15` triggers dismissal if `matchesManagedInStint >= 8 && evaluations.length >= 2`.
- **Smoothing:** `clamp(-maxStep, +maxStep, round((target - cur) * 0.45))` where `maxStep = 12` (monthly) or `18` (seasonal).
- **Contract Renewals:** `createRenewalOfferIfEligible` triggers when `weeksRemaining <= 26 && confidence >= 55` (`+15%` wage if `confidence >= 75`, else `+5%`, 2y, `4x` weekly wage signing bonus).

## 3. Manager Contracts & Job Market (`manager-contract-engine.ts`, `job-market-engine.ts`)
- **Salary Formula:** `clamp(1500, 250000, round((max(30, clubRep)/40)^3 * 3500 * (0.85 + mgrRep/250) / 100) * 100)`.
- **Severance:** `min(26, weeksRemaining * 0.5) * weeklyWage` (unpaid shortfalls recorded in `outstandingObligations`).
- **AI Job Market:** Monthly AI sackings occur if `played >= 10 && rankIdx - expectedIdx >= 6` (`-18` confidence, sacked `< 20`). Open vacancies auto-fill after 28 days if not filled by human. Job offers support up to 2 counter-offer rounds.

## 4. Career History, Inbox & Legacy Hydration
- **`CareerHistoryTracker` (`career-history-tracker.ts`):** Tracks stints, idempotently records matches (`recordedMatchIds`), and applies bounded season-end reputation deltas (`+6` champion, `+4` promotion, `-5` relegation; clamped `[-8, +8]` in `[10, 99]`).
- **`InboxEngine` (`inbox-engine.ts`):** Idempotent message insertion via `eventKey`, capped at `200` messages.
- **`hydrateLegacyCareerState` (`legacy-hydrator.ts`):** Lazily hydrates `careerState` for legacy 219 saves on load.
