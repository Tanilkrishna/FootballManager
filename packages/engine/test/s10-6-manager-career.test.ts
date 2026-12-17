import test from 'node:test';
import assert from 'node:assert/strict';
import { ManagerReputationEngine, JobMarketEngine } from '../dist/index.js';
import type { HumanManagerIdentity, SimClub, SimCompetition, ManagerJobVacancy } from '../dist/index.js';

function makeManager(reputation = 45): HumanManagerIdentity {
  return {
    id: 'mgr_1', name: 'Alex Manager', nationality: 'ENG', birthDate: '1985-01-01',
    age: 40, experienceYears: 2, reputation, tacticalPhilosophy: 'BALANCED',
    preferredFormations: ['4-3-3'], employmentStatus: 'EMPLOYED',
    currentClubId: 'club_1', jobSecurity: 'SECURE', retiredAt: null,
    isSimulated: true, dataSource: 'SIMULATION_INITIALIZED',
  };
}

test('S10.6 Manager Reputation & Career Progression Suite', async (t) => {
  await t.test('1. Lower-league wins cannot inflate reputation to elite 90+ levels', () => {
    const mgr = makeManager(40);
    const tier3Club: SimClub = { id: 'c3', name: 'Tier 3 FC', shortName: 'T3', competitionId: 'comp_t3', reputation: 45 };
    const tier3Comp: SimCompetition = {
      id: 'comp_t3', name: 'League One', code: 'L3', country: 'England',
      tier: 3, reputation: 45, format: 'LEAGUE', teamsCount: 24,
      relegationSlots: 4, promotionSlots: 3, continentalSlots: 0, active: true,
    };

    for (let i = 1; i <= 40; i++) {
      ManagerReputationEngine.updateOnMatch({
        manager: mgr, ownClub: tier3Club, competition: tier3Comp,
        goalsFor: 2, goalsAgainst: 0, currentDate: `2024-09-${String((i % 28) + 1).padStart(2, '0')}`,
      });
    }
    assert.ok(mgr.reputation <= 75);
    assert.ok(mgr.reputationBreakdown!.domesticReputation <= 65);
  });

  await t.test('2. Club interest explanations reflect manager reputation and history', () => {
    const mgr = makeManager(75);
    const vacancy: ManagerJobVacancy = {
      id: 'v1', clubId: 'c_big', clubName: 'Big FC', competitionId: 'PL',
      competitionName: 'Premier League', clubReputation: 80, minReputation: 65,
      offeredWeeklyWageMin: 25000, offeredWeeklyWageMax: 40000, reason: 'SACKED',
      openedDate: '2024-10-01', status: 'OPEN',
    };
    const reasons = ManagerReputationEngine.explainClubInterest(mgr, vacancy, []);
    assert.ok(reasons.length > 0);
    assert.ok(JobMarketEngine.computeSuitability(mgr, vacancy) >= 60);
  });
});
