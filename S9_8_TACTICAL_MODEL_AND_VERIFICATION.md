# S9.8 — Tactical Model, Input-to-Effect Matrix & Verification

**Stage:** S9.8 — Tactical Engine and Interactive Matchday  
**Previous Baseline:** `s9-7-tactics-preparation-stable` (`d34b0ad1cc126bf18c6ffb65ca947fe9598ebe1d`)  

---

## 1. Tactical Input-to-Effect Matrix (`packages/engine/src/match/match-kernel.ts`)

| Parameter | Allowed Values | Neutral / Default | Simulation Effect & Bounds | Tradeoffs |
| --- | --- | --- | --- | --- |
| `mentality` | `VERY_DEFENSIVE` .. `VERY_ATTACKING` | `BALANCED` (`1.0`) | Preserved `getMentalityAttackMod` (`0.80`–`1.20`), `getMentalityDefMod` (`0.82`–`1.22`), `getMentalityShotBonus` (`-0.10`–`+0.10`) | Attack vs defensive exposure |
| `pressingIntensity` | `LOW \| BALANCED \| HIGH` | `BALANCED` (`1.0`) | Preserved foul weight (`0.70`–`1.30`) & condition decay (`0.90`–`1.12`) | Foul risk & stamina drain |
| `defensiveLine` | `DEEP \| BALANCED \| HIGH` | `BALANCED` (`1.0`) | Preserved mid control (`0.96`–`1.04`) & xG modifier (`-0.015`–`+0.02`) | Midfield control vs space behind |
| `tempo` | `SLOW \| NORMAL \| FAST` | `NORMAL` (`1.0`) | Preserved condition decay (`0.85`–`1.15`) | Fatigue vs intensity |
| `passingStyle` | `SHORT \| MIXED \| DIRECT` | `MIXED` (`1.0`) | Preserved possession split (`0.95`–`1.05`) & pass completion | Retention vs directness |
| `width` | `NARROW \| BALANCED \| WIDE` | `BALANCED` (`1.0`) | `WIDE`: `att * 1.04`, `mid * 0.98`, `def * 0.98`; `NARROW`: `mid * 1.04`, `def * 1.03`, `att * 0.97` | Central compactness vs flank threat |
| `counterAttack` | `boolean` | `false` (`0` / `1.0`) | `shotProb +0.03` (`+0.045` vs `HIGH` line), `xG +0.015`, `mid * 0.97` | Transition threat vs possession |
| `buildUp` | `PATIENT \| MIXED \| FAST_TRANSITION` | `MIXED` (`1.0` / `0`) | `PATIENT`: `mid * 1.04`, `shotProb -0.03`; `FAST_TRANSITION`: `mid * 0.96`, `shotProb +0.04` | Ball retention vs shot volume |
| `defensiveTransition` | `REGROUP \| COUNTER_PRESS` | `undefined` (`1.0` / `0`) | `COUNTER_PRESS`: `mid * 1.03`, `shotProb +0.02`, `foul * 1.08`, `decay * 1.06`; `REGROUP`: `def * 1.02` | Pressing turnovers vs fouls/fatigue |
| `tacticalFamiliarity` | `0–100` (default `75`) | `75` (`1.0`) | `clamp(0.94, 1.04, 1 + (fam - 75) * 0.001)` | Bounded team cohesion |
| `activePosition` / Suitability | `SquadSelector.getPositionSuitability` (`0.0–1.0`) | Natural (`1.0`) | `1.0` (`>=0.95`), `0.93` (`>=0.75`), `0.82` (`>=0.45`), `0.65` (`>=0.25`), `0.45` (`<0.25`, e.g. GK in MID) | Penalizes out-of-position assignments |
| `roles` | Position role strings | `1.0` | Bounded `+2%` (`1.02`) on matching sector (`DEF`/`MID`/`ATT`) | Specialization without stacking |
| `setPieces` | `penaltyTakerId`, `freeKickTakerId`, `cornerTakerId` | Fallback to `pickAttacker`/`pickCreator` | Nominated active on-field players prioritized in `pickAttacker` / `pickCreator` | Falls back if subbed/sent off |
