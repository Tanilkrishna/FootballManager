# 25. Complete Algorithms & Mathematical Formulas Reference

Every formula below is extracted directly from `@fbm/engine` source code.

## 1. Positional OVR (`rating/ovr-calculator.ts:5-179`)
$$\text{OVR} = \text{clamp}_{1}^{100}\left(\text{round}\left(\sum_{k} w_{p,k} \cdot a_k\right)\right)$$
- **Example (`ST`):** `finishing: 0.22`, `offTheBall: 0.16`, `composure: 0.14`, `shotPower: 0.12`, `acceleration: 0.10`, `headingAccuracy: 0.09`, `pace: 0.09`, `dribbling: 0.08`.
- **Example (`GK`):** `gkReflexes: 0.25`, `gkDiving: 0.20`, `gkPositioning: 0.20`, `gkHandling: 0.15`, `gkOneOnOnes: 0.10`, `anticipation: 0.05`, `composure: 0.05`.

## 2. Deterministic PRNG (`simulation/prng.ts:5-70`)
Mulberry32 (`t = state += 0x6d2b79f5`, `t = imul(t ^ (t >>> 15), t | 1)`, `t ^= t + imul(t ^ (t >>> 7), t | 61)`, output `((t ^ (t >>> 14)) >>> 0) / 4294967296`).
- **Per-Fixture Seed (`world/football-world.ts`):** `fixtureSeed = (_seed + fixtureIdx * 1013 + fixture.round * 37) >>> 0`.

## 3. Match Simulation (`simulation/match-engine.ts` & `match/match-kernel.ts`)
- **Minute Condition Decay:** $\Delta c = \frac{0.28}{\max(0.5, \text{stamina}/100)} \cdot m_{\text{tempo}} \cdot m_{\text{press}}$, floored at `45`.
- **Possession Ratio:** $\text{mid}_H = \text{sector}(\text{CM,DM,LM,RM}) \cdot 1.10 \cdot m_{\text{line}}$, $\text{ratio} = \frac{\text{mid}_H}{\text{mid}_H + \text{mid}_A}$.
- **Shot Probability:** $P(\text{shot}) = \text{clamp}_{0.20}^{0.85}\left(0.54 + \frac{\text{att} - \text{def}}{100} \cdot 0.80 + b_{\text{mentality}}\right)$.
- **Expected Goals (xG):** $\text{shotQ} = \frac{0.45\text{FIN} + 0.30\text{COM} + 0.25\text{POW}}{100} \cdot \max(0.75, \frac{\text{cond}}{100})$; $\text{xG} = \text{clamp}_{0.04}^{0.65}\left((0.145 + \delta_{\text{line}}) \cdot \frac{\text{shotQ}}{\max(0.5, \text{def}/100)} \cdot (1.2 U + 0.4)\right)$.
- **Goal Probability (on target):** $P(\text{goal}) = \text{clamp}_{0.18}^{0.65}\left(0.36 \cdot \frac{\text{shotQ}}{\max(0.4, \text{gkQ})}\right)$.
- **Penalty Shootout (`match/penalty-shootout.ts`):** $P(\text{score}) = \text{clamp}_{0.55}^{0.92}\left(0.76 + \frac{\text{shooterR} - \text{gkR}}{100} \cdot 0.15\right)$.

## 4. Condition, Fatigue & Sharpness (`calendar/recovery-engine.ts`)
- **Condition Ceiling:** $\text{clamp}_{60}^{100}(100 - \text{round}(0.4 \cdot \text{fatigue}))$.
- **Daily Fatigue Dissipation:** $\text{clamp}_{3}^{12}(6 + (\text{NF} - 50) \cdot 0.08)$.
- **Daily Condition Recovery:** $\text{clamp}_{10}^{25}(18 + (\text{NF} - 50) \cdot 0.12)$, capped at ceiling.
- **Match Fatigue Accumulation:** $\text{clamp}_{1}^{35}\left(14 \cdot \frac{\min(120, \text{mins})}{90} \cdot m_{\text{congestion}} \cdot m_{\text{age}} \cdot m_{\text{fitness}}\right)$.

## 5. Player Progression (`progression/progression-engine.ts`)
- **Match XP:** `25 * ageMult * headroomMult * perfMult`; `100 XP` = `+1` weighted positional attribute (if resulting `OVR <= potentialRating`).
- **Annual Decline (`age >= 30`):** $P(\text{decline}) = \max(0.15, \min(0.90, 0.35 + (\text{age}-30)\cdot 0.12) - \min(0.85, \text{NF}/110))$.

## 6. Player Valuation & Wages (`transfer/player-valuation.ts`)
- **Base Market Value:** $V = 50000 \cdot \left(\frac{\text{OVR}}{50}\right)^{4.8} \cdot (1 + \max(0, \text{POT}-\text{OVR}) \cdot 0.035) \cdot f_{\text{age}} \cdot f_{\text{contract}} \cdot f_{\text{rep}} \cdot f_{\text{form}}$.
- **Wage Expectation:** $\text{clamp}_{500}^{650000}\left(\max\left(\left(\frac{\text{OVR}}{50}\right)^{4.2} \cdot 1250 \cdot \left(0.8 + \frac{\text{rep}}{250}\right), 1.15 \cdot w_{\text{cur}}\right)\right)$.

## 7. Board Confidence, Manager Salary & Infrastructure
- **Board Step (`career/board-engine.ts`):** $\Delta = \text{clamp}_{-\text{maxStep}}^{+\text{maxStep}}(\text{round}((\text{target} - \text{cur}) \cdot 0.45))$, `maxStep = 12` (monthly) or `18` (seasonal).
- **Manager Salary (`career/manager-contract-engine.ts`):** $\text{clamp}_{1500}^{250000}\left(\text{round}\left(\frac{(\max(30,\text{clubRep})/40)^3 \cdot 3500 \cdot (0.85 + \text{mgrRep}/250)}{100}\right) \cdot 100\right)$.
- **Facility Upgrade Cost (`club/infrastructure-engine.ts`):** $\text{round}((\text{cur} \cdot 28000 + 250000) \cdot (\Delta / 5))$.
- **Stadium Expansion Cost:** $\text{seats} \cdot 1800$.
