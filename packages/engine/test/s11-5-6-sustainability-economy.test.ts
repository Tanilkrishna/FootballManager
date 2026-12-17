import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FootballWorld,
  RoundRobinGenerator,
  SeasonCalendar,
} from '../dist/index.js';
import type { SimCompetition, SimClub, SimPlayer } from '../dist/index.js';

function createSustainabilityWorld(seed: number): FootballWorld {
  const comp: SimCompetition = {
    id: 'GB1', name: 'Premier League', code: 'PL', country: 'England',
    tier: 1, reputation: 90, format: 'LEAGUE', teamsCount: 6,
    relegationSlots: 1, promotionSlots: 0, continentalSlots: 2, active: true,
  };
  const clubs: SimClub[] = Array.from({ length: 6 }, (_, i) => ({
    id: `c_${i + 1}`, name: `Club ${i + 1}`, shortName: `C${i + 1}`,
    competitionId: 'GB1', reputation: 70 + i * 3,
    balanceEur: 25_000_000, transferBudgetEur: 10_000_000, weeklyWageBudgetEur: 500_000,
  }));
  const posList = ['GK', 'GK', 'CB', 'CB', 'LB', 'RB', 'CM', 'CM', 'CAM', 'LW', 'RW', 'ST', 'ST', 'CB', 'CM', 'ST'] as const;
  const players: SimPlayer[] = [];
  for (const club of clubs) {
    for (let j = 0; j < posList.length; j++) {
      players.push({
        id: `${club.id}_p_${j + 1}`,
        name: `${club.shortName} P${j + 1}`,
        primaryPosition: posList[j],
        overallRating: 72 + (j % 8),
        potentialRating: 80,
        condition: 100,
        morale: 70,
        clubId: club.id,
        age: 22 + (j % 8),
        dateOfBirth: `${2002 - (j % 8)}-05-12`,
        wageWeeklyEur: 8000,
        attributes: {
          ballControl: 70, crossing: 70, curve: 70, dribbling: 70, finishing: 70,
          freeKickAccuracy: 70, headingAccuracy: 70, longPassing: 70, longShots: 70,
          marking: 70, penalties: 70, shortPassing: 70, shotPower: 70,
          slidingTackle: 70, standingTackle: 70, volleys: 70,
          aggression: 65, anticipation: 70, composure: 70, concentration: 70,
          decisions: 70, determination: 74, flair: 70, leadership: 65,
          offTheBall: 70, positioning: 70, teamwork: 74, vision: 70,
          workRateAttacking: 70, workRateDefending: 70,
          acceleration: 70, agility: 70, balance: 70, jumpingReach: 70,
          naturalFitness: 74, pace: 70, stamina: 74, strength: 70,
          gkDiving: posList[j] === 'GK' ? 74 : 10, gkHandling: posList[j] === 'GK' ? 74 : 10,
          gkKicking: posList[j] === 'GK' ? 70 : 10, gkPositioning: posList[j] === 'GK' ? 74 : 10,
          gkReflexes: posList[j] === 'GK' ? 74 : 10, gkOneOnOnes: posList[j] === 'GK' ? 72 : 10,
          injuryProneness: 20, consistency: 72, bigMatchTemperament: 70,
          controversy: 20, ambition: 70, loyalty: 70,
        },
      });
    }
  }
  const calendar = new SeasonCalendar('2024/2025');
  const fixtures = RoundRobinGenerator.generateDoubleRoundRobin(
    'GB1', '2024/2025', clubs.map((c) => c.id), calendar, { seed }
  );
  return new FootballWorld([comp], clubs, players, fixtures, {
    seed,
    initialDate: new Date(Date.UTC(2024, 7, 1)),
    initialSeason: '2024/2025',
    initializationProfile: 'autonomous',
  });
}

test('S11.5: Outgoing AI transfer safeguard blocks GK/squad-shortage sales', async () => {
  const world = createSustainabilityWorld(1337);
  // Submit a massive offer from c_2 for c_1's GK (c_1 only has 2 GKs)
  const offer = world.transferMarket.negotiations.submitTransferOffer(
    {
      playerId: 'c_1_p_1',
      buyingClubId: 'c_2',
      sellingClubId: 'c_1',
      type: 'PERMANENT',
      offeredFeeEur: 50_000_000,
    },
    '2024-08-02'
  );
  await world.advanceDay();
  const gk = world.players.find((p) => p.id === 'c_1_p_1');
  assert.equal(gk?.clubId, 'c_1', 'AI club with only 2 GKs must retain GK and block outgoing transfer');
  assert.equal(
    (world.transferMarket as any).executions.getHistory().some((t: any) => t.playerId === 'c_1_p_1'),
    false,
    'Blocked GK transfer must not appear in transfer history'
  );
});

test('S11.6: Multi-season economy telemetry reports valid indicators with 0 ledger integrity errors', async () => {
  const world = createSustainabilityWorld(7777);
  await world.advanceSeason();
  const econ = world.computeWorldEconomySnapshot();
  assert.equal(econ.clubsCount, 6);
  assert.equal(econ.ledgerIntegrityErrors, 0);
  assert.ok(econ.medianPlayerWeeklyWageEur > 0);
  assert.ok(Number.isFinite(econ.clubCashDistribution.medianEur));
});
