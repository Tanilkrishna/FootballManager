import { MatchSimulator } from '../dist/index.js';
import type { PlayerAttributes, SimPlayer, TeamLineup } from '../dist/index.js';

function createAttributes(base: number): PlayerAttributes {
  return {
    ballControl: base, crossing: base, curve: base, dribbling: base, finishing: base,
    freeKickAccuracy: base, headingAccuracy: base, longPassing: base, longShots: base,
    marking: base, penalties: base, shortPassing: base, shotPower: base, slidingTackle: base,
    standingTackle: base, volleys: base, aggression: base, anticipation: base,
    composure: base, concentration: base, decisions: base, determination: base,
    flair: base, leadership: base, offTheBall: base, positioning: base, teamwork: base,
    vision: base, workRateAttacking: base, workRateDefending: base, acceleration: base,
    agility: base, balance: base, jumpingReach: base, naturalFitness: base, pace: base,
    stamina: base, strength: base, gkDiving: 10, gkHandling: 10, gkKicking: 10,
    gkPositioning: 10, gkReflexes: 10, gkOneOnOnes: 10, injuryProneness: 20,
    consistency: base, bigMatchTemperament: base, controversy: 15, ambition: 80, loyalty: 80,
  };
}

function createLineup(clubId: string, name: string, ovr: number): TeamLineup {
  const positions = ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'CM', 'CAM', 'LW', 'RW', 'ST'] as const;
  const starters: SimPlayer[] = positions.map((pos, idx) => {
    const attrs = createAttributes(ovr);
    if (pos === 'GK') {
      attrs.gkReflexes = ovr;
      attrs.gkDiving = ovr;
      attrs.gkPositioning = ovr;
      attrs.gkHandling = ovr;
    }
    return {
      id: `${clubId}_p${idx}`,
      name: `${name} Player ${idx + 1}`,
      primaryPosition: pos,
      overallRating: ovr,
      potentialRating: ovr + 2,
      condition: 100,
      attributes: attrs,
    };
  });

  return {
    clubId,
    clubName: name,
    tactics: {
      formation: '4-3-3',
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
    },
    starters,
    substitutes: [],
  };
}

function runBenchmark(n = 500) {
  const home = createLineup('home', 'Home Team (Balanced)', 80);
  const away = createLineup('away', 'Away Team (Balanced)', 80);

  let homeWins = 0;
  let draws = 0;
  let awayWins = 0;
  let totalGoals = 0;
  let totalYellows = 0;
  let totalReds = 0;
  let totalHomeXG = 0;
  let totalAwayXG = 0;

  for (let i = 0; i < n; i++) {
    const res = MatchSimulator.simulate(home, away, 1000 + i);
    const hG = res.stats.homeScore;
    const aG = res.stats.awayScore;

    totalGoals += hG + aG;
    totalYellows += res.stats.homeYellowCards + res.stats.awayYellowCards;
    totalReds += res.stats.homeRedCards + res.stats.awayRedCards;
    totalHomeXG += res.stats.homeXG;
    totalAwayXG += res.stats.awayXG;

    if (hG > aG) homeWins++;
    else if (hG === aG) draws++;
    else awayWins++;
  }

  console.log(`=== BALANCED MATCH BENCHMARK (${n} Matches, OVR 80 vs 80) ===`);
  console.log(`Avg Goals/Match: ${(totalGoals / n).toFixed(2)} (Target: 2.6 - 2.9)`);
  console.log(`Home Win %: ${((homeWins / n) * 100).toFixed(1)}% (Target: ~42% - 46%)`);
  console.log(`Draw %: ${((draws / n) * 100).toFixed(1)}% (Target: ~24% - 28%)`);
  console.log(`Away Win %: ${((awayWins / n) * 100).toFixed(1)}% (Target: ~28% - 32%)`);
  console.log(`Avg Yellow Cards/Match: ${(totalYellows / n).toFixed(2)} (Target: ~3.2 - 4.2)`);
  console.log(`Avg Red Cards/Match: ${(totalReds / n).toFixed(2)} (Target: ~0.08 - 0.15)`);
  console.log(`Avg Home xG: ${(totalHomeXG / n).toFixed(2)} | Avg Away xG: ${(totalAwayXG / n).toFixed(2)}`);

  // Strong vs Weak Benchmark
  const strongHome = createLineup('mci', 'Man City (Strong)', 86);
  const weakAway = createLineup('lut', 'Luton (Weak)', 72);

  let strongWins = 0;
  let strongDraws = 0;
  let weakWins = 0;

  for (let i = 0; i < n; i++) {
    const res = MatchSimulator.simulate(strongHome, weakAway, 5000 + i);
    if (res.stats.homeScore > res.stats.awayScore) strongWins++;
    else if (res.stats.homeScore === res.stats.awayScore) strongDraws++;
    else weakWins++;
  }

  console.log(`\n=== STRONG VS WEAK BENCHMARK (${n} Matches, OVR 86 vs 72) ===`);
  console.log(`Strong Win %: ${((strongWins / n) * 100).toFixed(1)}% (Target: ~72% - 85%)`);
  console.log(`Draw %: ${((strongDraws / n) * 100).toFixed(1)}%`);
  console.log(`Weak Upset %: ${((weakWins / n) * 100).toFixed(1)}% (Target: ~5% - 12%)`);
}

runBenchmark();
