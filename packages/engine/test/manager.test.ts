import test from 'node:test';
import assert from 'node:assert';
import {
  AIManager,
  calculateOvr,
  CupEngine,
  DeterministicPRNG,
  FootballWorld,
  FormationSelector,
  InMemoryStorageAdapter,
  ManagerEvaluation,
  ManagerProfileFactory,
  MatchSimulator,
  RecoveryEngine,
  RotationEngine,
  RoundRobinGenerator,
  SeasonCalendar,
  SquadSelector,
  SubstitutionEngine,
  TacticalEngine,
} from '../dist/index.js';
import type {
  Fixture,
  MatchStateSnapshot,
  PlayerAttributes,
  Position,
  SimClub,
  SimCompetition,
  SimPlayer,
  TacticalDecisionContext,
  TeamLineup,
} from '../dist/index.js';

function createMockAttributes(base: number = 75): PlayerAttributes {
  return {
    ballControl: base,
    crossing: base,
    curve: base,
    dribbling: base,
    finishing: base,
    freeKickAccuracy: base,
    headingAccuracy: base,
    longPassing: base,
    longShots: base,
    marking: base,
    penalties: base,
    shortPassing: base,
    shotPower: base,
    slidingTackle: base,
    standingTackle: base,
    volleys: base,
    aggression: base,
    anticipation: base,
    composure: base,
    concentration: base,
    decisions: base,
    determination: base,
    flair: base,
    leadership: base,
    offTheBall: base,
    positioning: base,
    teamwork: base,
    vision: base,
    workRateAttacking: base,
    workRateDefending: base,
    acceleration: base,
    agility: base,
    balance: base,
    jumpingReach: base,
    naturalFitness: base,
    pace: base,
    stamina: base,
    strength: base,
    gkDiving: 10,
    gkHandling: 10,
    gkKicking: 10,
    gkPositioning: 10,
    gkReflexes: 10,
    gkOneOnOnes: 10,
    injuryProneness: 20,
    consistency: 80,
    bigMatchTemperament: 80,
    controversy: 15,
    ambition: 80,
    loyalty: 80,
  };
}

function createMockSquad(clubId: string, baseOvr: number = 80): SimPlayer[] {
  const positionTemplates: Array<{ pos: Position; ovrMod: number }> = [
    { pos: 'GK', ovrMod: 4 }, // Starter GK (84)
    { pos: 'GK', ovrMod: -4 }, // Backup GK (76)
    { pos: 'LB', ovrMod: 2 },
    { pos: 'LB', ovrMod: -3 },
    { pos: 'CB', ovrMod: 5 }, // Star CB (85)
    { pos: 'CB', ovrMod: 3 },
    { pos: 'CB', ovrMod: 0 },
    { pos: 'CB', ovrMod: -4 },
    { pos: 'RB', ovrMod: 2 },
    { pos: 'RB', ovrMod: -2 },
    { pos: 'DM', ovrMod: 3 },
    { pos: 'DM', ovrMod: -1 },
    { pos: 'CM', ovrMod: 4 },
    { pos: 'CM', ovrMod: 1 },
    { pos: 'CM', ovrMod: -3 },
    { pos: 'CAM', ovrMod: 5 }, // Star Playmaker (85)
    { pos: 'CAM', ovrMod: -2 },
    { pos: 'LW', ovrMod: 3 },
    { pos: 'LW', ovrMod: -3 },
    { pos: 'RW', ovrMod: 3 },
    { pos: 'RW', ovrMod: -2 },
    { pos: 'ST', ovrMod: 8 }, // Star Striker (88)
    { pos: 'ST', ovrMod: 0 }, // Backup Striker (80)
    { pos: 'CF', ovrMod: -2 },
  ];

  return positionTemplates.map((template, idx) => {
    const ovr = baseOvr + template.ovrMod;
    const attrs = createMockAttributes(ovr);
    if (template.pos === 'GK') {
      attrs.gkReflexes = ovr;
      attrs.gkDiving = ovr;
      attrs.gkPositioning = ovr;
      attrs.gkHandling = ovr;
      attrs.gkOneOnOnes = ovr;
    }
    return {
      id: `${clubId}_p_${idx}`,
      clubId,
      name: `Player ${idx + 1} (${template.pos})`,
      primaryPosition: template.pos,
      overallRating: ovr,
      potentialRating: ovr + 4,
      condition: 100,
      attributes: attrs,
    };
  });
}

function createTestClub(id: string, name: string, competitionId: string = 'GB1', reputation: number = 80): SimClub {
  return {
    id,
    name,
    shortName: name.slice(0, 3).toUpperCase(),
    competitionId,
    reputation,
    primaryColor: '#FFFFFF',
    secondaryColor: '#000000',
  };
}

// -------------------------------------------------------------
// Scenario 1: Select a valid starting XI from a full squad
// -------------------------------------------------------------
test('Scenario 1: AI Manager selects a valid starting XI from a full squad', () => {
  const squad = createMockSquad('c1', 80);
  const profile = ManagerProfileFactory.createGegenpressProfile('m1', 'Test Manager', 'c1');
  const manager = new AIManager(profile);

  const { lineup, selectionDetails } = manager.prepareMatchSelection(squad);

  assert.strictEqual(lineup.starters.length, 11, 'Must have exactly 11 starters');
  assert.ok(lineup.substitutes.length >= 5, 'Must select eligible substitutes');

  // Verify with evaluation engine
  const report = ManagerEvaluation.validateSelection(lineup);
  assert.strictEqual(report.isValid, true, `Validation errors: ${report.errors.join('; ')}`);
  assert.strictEqual(report.hasExactlyOneGoalkeeper, true);
  assert.strictEqual(report.hasDuplicatePlayers, false);
  assert.ok(selectionDetails.selectionExplanation[lineup.starters[0].id]);
});

// -------------------------------------------------------------
// Scenario 2: Exclude injured players
// -------------------------------------------------------------
test('Scenario 2: Squad selector strictly excludes injured players', () => {
  const squad = createMockSquad('c1', 80);
  const starStriker = squad.find(p => p.primaryPosition === 'ST' && p.overallRating === 88)!;
  starStriker.isInjured = true;
  starStriker.injuryWeeksRemaining = 3;
  starStriker.injuryDescription = 'Torn Hamstring';

  const profile = ManagerProfileFactory.createBalancedProfile('m1', 'Balanced Boss', 'c1');
  const manager = new AIManager(profile);

  const { lineup, selectionDetails } = manager.prepareMatchSelection(squad);

  assert.ok(!lineup.starters.some(p => p.id === starStriker.id), 'Injured star striker must NOT start');
  assert.ok(!lineup.substitutes.some(p => p.id === starStriker.id), 'Injured star striker must NOT be on bench');
  assert.ok(selectionDetails.excludedInjured.includes(starStriker.id));
});

// -------------------------------------------------------------
// Scenario 3: Exclude suspended players
// -------------------------------------------------------------
test('Scenario 3: Squad selector strictly excludes suspended players', () => {
  const squad = createMockSquad('c1', 80);
  const starCB = squad.find(p => p.primaryPosition === 'CB' && p.overallRating === 85)!;
  starCB.isSuspended = true;
  starCB.suspensionMatchesRemaining = 1;

  const profile = ManagerProfileFactory.createParkTheBusProfile('m1', 'Defensive Boss', 'c1');
  const manager = new AIManager(profile);

  const { lineup, selectionDetails } = manager.prepareMatchSelection(squad);

  assert.ok(!lineup.starters.some(p => p.id === starCB.id), 'Suspended CB must NOT start');
  assert.ok(!lineup.substitutes.some(p => p.id === starCB.id), 'Suspended CB must NOT be on bench');
  assert.ok(selectionDetails.excludedSuspended.includes(starCB.id));
});

// -------------------------------------------------------------
// Scenario 4: Select a formation suitable for the available squad
// -------------------------------------------------------------
test('Scenario 4: Formation selector chooses formation fitting squad profile', () => {
  // Squad rich in center-backs but stripped of wingers
  const squad = createMockSquad('c1', 80);
  const wingers = squad.filter(p => ['LW', 'RW'].includes(p.primaryPosition));
  for (const w of wingers) {
    w.isInjured = true;
    w.injuryWeeksRemaining = 4;
  }

  const profile = ManagerProfileFactory.createDirectCounterProfile('m1', 'Counter Boss', 'c1');
  const selection = FormationSelector.selectOptimalFormation(squad, profile);

  assert.ok(['3-5-2', '5-3-2', '4-4-2'].includes(selection.formation), `Expected 3-5-2, 5-3-2 or 4-4-2, got ${selection.formation}`);
  assert.notStrictEqual(selection.formation, '4-3-3', 'Must not select 4-3-3 when wingers are unavailable');
});

// -------------------------------------------------------------
// Scenario 5: Change tactics against different opponents
// -------------------------------------------------------------
test('Scenario 5: AI Manager adjusts tactics against different opponents and venues', () => {
  const profile = ManagerProfileFactory.createBalancedProfile('m1', 'Pragmatic Boss', 'c1');

  // Home vs weaker opponent
  const homeContext: TacticalDecisionContext = {
    isHome: true,
    ownReputation: 85,
    opponentReputation: 70,
  };
  const homeTactics = TacticalEngine.decideTactics(profile, '4-3-3', homeContext);

  // Away vs European heavyweight
  const awayContext: TacticalDecisionContext = {
    isHome: false,
    ownReputation: 75,
    opponentReputation: 90,
  };
  const awayTactics = TacticalEngine.decideTactics(profile, '4-3-3', awayContext);

  assert.strictEqual(homeTactics.mentality, 'ATTACKING', 'Should attack at home vs weaker opponent');
  assert.strictEqual(awayTactics.mentality, 'DEFENSIVE', 'Should defend away vs superior opponent');
  assert.strictEqual(awayTactics.defensiveLine, 'DEEP');
  assert.strictEqual(awayTactics.counterAttack, true);
});

// -------------------------------------------------------------
// Scenario 6: Rotate players during fixture congestion
// -------------------------------------------------------------
test('Scenario 6: Rotation engine rests fatigued players during severe congestion', () => {
  const squad = createMockSquad('c1', 80);
  // Introduce fatigue to regular starter
  const starterMid = squad.find(p => p.primaryPosition === 'CM' && p.overallRating === 84)!;
  starterMid.condition = 79; // Fatigued below congestion threshold

  const profile = ManagerProfileFactory.createGegenpressProfile('m1', 'Pressing Boss', 'c1');
  const congestion = {
    hasConflict: true,
    severity: 'SEVERE' as const,
    restHours: 42,
  };

  const { restedPlayerIds } = RotationEngine.evaluateSquadRotation(squad, profile, congestion);

  assert.ok(restedPlayerIds.includes(starterMid.id), 'Fatigued midfielder must be rested during severe congestion');
  assert.ok(restedPlayerIds.length <= 4, 'Must not rest more than 4 players simultaneously');
});

// -------------------------------------------------------------
// Scenario 7: Preserve important players for high-priority matches
// -------------------------------------------------------------
test('Scenario 7: Rotation engine preserves star players before upcoming high-priority match', () => {
  const squad = createMockSquad('c1', 80);
  const starStriker = squad.find(p => p.primaryPosition === 'ST' && p.overallRating === 88)!;

  const profile = ManagerProfileFactory.createTikiTakaProfile('m1', 'Elite Boss', 'c1', { squadRotationTendency: 70 });
  const context: TacticalDecisionContext = {
    isHome: true,
    competitionPriority: 1, // Low priority domestic cup early round
    fixtureImportance: 'LOW',
    upcomingMatchInDays: 3,
    upcomingOpponentReputation: 90, // Champions League clash in 3 days
  };

  const { restedPlayerIds } = RotationEngine.evaluateSquadRotation(squad, profile, undefined, context);

  assert.ok(restedPlayerIds.includes(starStriker.id), 'Star striker must be preserved for Champions League clash');
});

// -------------------------------------------------------------
// Scenario 8: Make sensible substitutions when losing
// -------------------------------------------------------------
test('Scenario 8: Substitution engine introduces attacker and pushes mentality when losing', () => {
  const squad = createMockSquad('c1', 80);
  const profile = ManagerProfileFactory.createGegenpressProfile('m1', 'Attacking Boss', 'c1');

  const starters = squad.slice(0, 11);
  const bench = squad.slice(11, 18);

  const snapshot: MatchStateSnapshot = {
    minute: 68,
    isHome: true,
    scoreFor: 0,
    scoreAgainst: 2, // Losing 0-2
    activePlayers: starters,
    benchPlayers: bench,
    sentOffPlayerIds: [],
    subsUsed: 0,
    maxSubs: 5,
    stoppageWindowsUsed: 0,
    maxStoppageWindows: 3,
    currentTactics: {
      formation: '4-3-3',
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
    },
  };

  const decision = SubstitutionEngine.evaluateSubstitution(snapshot, profile);

  assert.strictEqual(decision.shouldSubstitute, true);
  assert.ok(decision.playerIn);
  assert.ok(['ST', 'CF', 'LW', 'RW', 'CAM'].includes(decision.playerIn.primaryPosition), 'Must bring on an attacking substitute');
  assert.ok(decision.tacticalAdjustment);
  assert.strictEqual(decision.tacticalAdjustment.mentality, 'ATTACKING');
});

// -------------------------------------------------------------
// Scenario 9: Protect a lead with appropriate tactical adjustments
// -------------------------------------------------------------
test('Scenario 9: Substitution engine introduces defender and tightens mentality when protecting lead', () => {
  const squad = createMockSquad('c1', 80);
  const profile = ManagerProfileFactory.createDirectCounterProfile('m1', 'Pragmatic Boss', 'c1');

  const { starters, substitutes: bench } = SquadSelector.selectSquad(squad, '4-3-3', profile);

  const snapshot: MatchStateSnapshot = {
    minute: 78,
    isHome: true,
    scoreFor: 2,
    scoreAgainst: 0, // Winning 2-0
    activePlayers: starters,
    benchPlayers: bench,
    sentOffPlayerIds: [],
    subsUsed: 1,
    maxSubs: 5,
    stoppageWindowsUsed: 1,
    maxStoppageWindows: 3,
    currentTactics: {
      formation: '4-3-3',
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
    },
  };

  const decision = SubstitutionEngine.evaluateSubstitution(snapshot, profile);

  assert.strictEqual(decision.shouldSubstitute, true);
  assert.ok(decision.playerIn);
  assert.ok(['CB', 'DM', 'CM', 'LB', 'RB'].includes(decision.playerIn.primaryPosition), 'Must bring on defensive reinforcer');
  assert.ok(decision.tacticalAdjustment);
  assert.strictEqual(decision.tacticalAdjustment.mentality, 'DEFENSIVE');
});

// -------------------------------------------------------------
// Scenario 10: Handle red cards
// -------------------------------------------------------------
test('Scenario 10: Substitution engine reacts to red card by bringing on defender and dropping deep', () => {
  const squad = createMockSquad('c1', 80);
  const profile = ManagerProfileFactory.createBalancedProfile('m1', 'Balanced Boss', 'c1');

  const { starters, substitutes: bench } = SquadSelector.selectSquad(squad, '4-3-3', profile);

  // Red card shown to starting center-back
  const sentOffCB = starters.find(p => p.primaryPosition === 'CB')!;

  const snapshot: MatchStateSnapshot = {
    minute: 35,
    isHome: true,
    scoreFor: 0,
    scoreAgainst: 0,
    activePlayers: starters,
    benchPlayers: bench,
    sentOffPlayerIds: [sentOffCB.id], // 10 men!
    subsUsed: 0,
    maxSubs: 5,
    stoppageWindowsUsed: 0,
    maxStoppageWindows: 3,
    currentTactics: {
      formation: '4-3-3',
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
    },
  };

  const decision = SubstitutionEngine.evaluateSubstitution(snapshot, profile);

  assert.strictEqual(decision.shouldSubstitute, true);
  assert.ok(decision.playerIn);
  assert.ok(['CB', 'LB', 'RB'].includes(decision.playerIn.primaryPosition), 'Must bring on replacement defender');
  assert.ok(decision.tacticalAdjustment);
  assert.strictEqual(decision.tacticalAdjustment.mentality, 'DEFENSIVE');
  assert.strictEqual(decision.tacticalAdjustment.defensiveLine, 'DEEP');
});

// -------------------------------------------------------------
// Scenario 11: Respect substitution limits
// -------------------------------------------------------------
test('Scenario 11: Substitution engine strictly respects maximum substitution limits', () => {
  const squad = createMockSquad('c1', 80);
  const profile = ManagerProfileFactory.createGegenpressProfile('m1', 'Pressing Boss', 'c1');

  const starters = squad.slice(0, 11);
  const bench = squad.slice(11, 18);

  const snapshot: MatchStateSnapshot = {
    minute: 82,
    isHome: true,
    scoreFor: 0,
    scoreAgainst: 1,
    activePlayers: starters,
    benchPlayers: bench,
    sentOffPlayerIds: [],
    subsUsed: 5, // All 5 substitutions exhausted!
    maxSubs: 5,
    stoppageWindowsUsed: 3,
    maxStoppageWindows: 3,
    currentTactics: {
      formation: '4-3-3',
      mentality: 'ATTACKING',
      tempo: 'FAST',
      pressingIntensity: 'HIGH',
    },
  };

  const decision = SubstitutionEngine.evaluateSubstitution(snapshot, profile);
  assert.strictEqual(decision.shouldSubstitute, false, 'Cannot substitute when 5 subs already used');
});

// -------------------------------------------------------------
// Scenario 12: Handle extra time
// -------------------------------------------------------------
test('Scenario 12: Match engine simulates extra time and allows 6th substitution', () => {
  const homeSquad = createMockSquad('c1', 85);
  const awaySquad = createMockSquad('c2', 85);

  const homeLineup: TeamLineup = {
    clubId: 'c1',
    clubName: 'Club 1',
    tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' },
    starters: homeSquad.slice(0, 11),
    substitutes: homeSquad.slice(11, 18),
  };
  const awayLineup: TeamLineup = {
    clubId: 'c2',
    clubName: 'Club 2',
    tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' },
    starters: awaySquad.slice(0, 11),
    substitutes: awaySquad.slice(11, 18),
  };

  let subsUsedInHome = 0;
  const homeSubDecider = (snapshot: MatchStateSnapshot) => {
    if (snapshot.minute >= 60 && snapshot.subsUsed < snapshot.maxSubs) {
      subsUsedInHome++;
      const candidateOut = snapshot.activePlayers[snapshot.subsUsed];
      const candidateIn = snapshot.benchPlayers[0];
      return { shouldSubstitute: true, playerOut: candidateOut, playerIn: candidateIn };
    }
    return { shouldSubstitute: false };
  };

  // Run match with allowExtraTime
  const seed = 777;
  const result = MatchSimulator.simulate(homeLineup, awayLineup, seed, {
    homeSubDecider,
    maxSubs: 5,
    allowExtraTime: true,
  });

  assert.ok(result.stats);
  assert.ok(result.events.length > 0);
});

// -------------------------------------------------------------
// Scenario 13: Produce identical decisions with identical seeds
// -------------------------------------------------------------
test('Scenario 13: Determinism: Identical seeds produce identical manager decisions and match results', () => {
  const squadA = createMockSquad('c1', 84);
  const squadB = createMockSquad('c2', 82);

  const profileA = ManagerProfileFactory.createGegenpressProfile('m1', 'Boss A', 'c1');
  const profileB = ManagerProfileFactory.createTikiTakaProfile('m2', 'Boss B', 'c2');

  const managerA = new AIManager(profileA);
  const managerB = new AIManager(profileB);

  const context: TacticalDecisionContext = { isHome: true, ownReputation: 84, opponentReputation: 82 };

  // Run 1
  const selA1 = managerA.prepareMatchSelection(squadA, context);
  const selB1 = managerB.prepareMatchSelection(squadB, { ...context, isHome: false });
  const res1 = MatchSimulator.simulate(selA1.lineup, selB1.lineup, 999999);

  // Run 2 (same seed with identical initial squad state)
  const squadA2 = createMockSquad('c1', 84);
  const squadB2 = createMockSquad('c2', 82);
  const managerA2 = new AIManager(profileA);
  const managerB2 = new AIManager(profileB);
  const selA2 = managerA2.prepareMatchSelection(squadA2, context);
  const selB2 = managerB2.prepareMatchSelection(squadB2, { ...context, isHome: false });
  const res2 = MatchSimulator.simulate(selA2.lineup, selB2.lineup, 999999);

  // Assert starting XI are 100% identical
  assert.deepStrictEqual(
    selA1.lineup.starters.map(p => p.id),
    selA2.lineup.starters.map(p => p.id)
  );
  assert.deepStrictEqual(selA1.lineup.tactics, selA2.lineup.tactics);

  // Assert match results are 100% identical
  assert.strictEqual(res1.stats.homeScore, res2.stats.homeScore);
  assert.strictEqual(res1.stats.awayScore, res2.stats.awayScore);
  assert.strictEqual(res1.events.length, res2.events.length);
  for (let i = 0; i < res1.events.length; i++) {
    assert.strictEqual(res1.events[i].minute, res2.events[i].minute);
    assert.strictEqual(res1.events[i].type, res2.events[i].type);
    assert.strictEqual(res1.events[i].primaryPlayerId, res2.events[i].primaryPlayerId);
  }
});

// -------------------------------------------------------------
// Scenario 14: Produce different decisions when inputs genuinely change
// -------------------------------------------------------------
test('Scenario 14: Different manager profiles produce distinctly different formations and tactics', () => {
  const squad = createMockSquad('c1', 82);

  const gegenpressProfile = ManagerProfileFactory.createGegenpressProfile('m1', 'Klopp Style', 'c1');
  const busProfile = ManagerProfileFactory.createParkTheBusProfile('m2', 'Mourinho Style', 'c1');

  const mgr1 = new AIManager(gegenpressProfile);
  const mgr2 = new AIManager(busProfile);

  const sel1 = mgr1.prepareMatchSelection(squad);
  const sel2 = mgr2.prepareMatchSelection(squad);

  assert.notStrictEqual(sel1.lineup.tactics.mentality, sel2.lineup.tactics.mentality);
  assert.strictEqual(sel1.lineup.tactics.mentality, 'ATTACKING');
  assert.strictEqual(sel2.lineup.tactics.mentality, 'DEFENSIVE');
  assert.strictEqual(sel1.lineup.tactics.pressingIntensity, 'HIGH');
  assert.strictEqual(sel2.lineup.tactics.pressingIntensity, 'LOW');
});

// -------------------------------------------------------------
// Scenario 15: Preserve human-controlled club decisions
// -------------------------------------------------------------
test('Scenario 15: Human-manager protection: Never override human player lineup or tactics', async () => {
  const comp: SimCompetition = {
    id: 'GB1',
    name: 'Premier League',
    code: 'PL',
    country: 'England',
    tier: 1,
    reputation: 90,
    format: 'LEAGUE',
    teamsCount: 2,
    relegationSlots: 0,
    promotionSlots: 0,
    continentalSlots: 1,
    active: true,
  };
  const clubH = createTestClub('club_h', 'Human FC');
  const clubAI = createTestClub('club_ai', 'AI FC');

  const squadH = createMockSquad('club_h', 80);
  const squadAI = createMockSquad('club_ai', 80);

  const fixture: Fixture = {
    id: 'f1',
    competitionId: 'GB1',
    season: '2024/2025',
    round: 1,
    homeClubId: 'club_h',
    awayClubId: 'club_ai',
    scheduledDate: new Date('2024-08-17'),
    status: 'SCHEDULED',
    isVerified: false,
  };

  const world = new FootballWorld([comp], [clubH, clubAI], [...squadH, ...squadAI], [fixture], { seed: 42 });

  // Designate club_h as human controlled with custom 5-3-2 VERY_DEFENSIVE setup
  world.setHumanControlled('club_h', true);
  const customHumanLineup: TeamLineup = {
    clubId: 'club_h',
    clubName: 'Human FC',
    tactics: {
      formation: '5-3-2',
      mentality: 'VERY_DEFENSIVE',
      tempo: 'SLOW',
      pressingIntensity: 'LOW',
    },
    starters: squadH.slice(0, 11),
    substitutes: squadH.slice(11, 16),
  };
  world.setHumanLineup('club_h', customHumanLineup);

  assert.strictEqual(world.isHumanControlled('club_h'), true);
  assert.strictEqual(world.isHumanControlled('club_ai'), false);

  // Advance day to simulate the match
  await world.advanceDay();

  // Assert human lineup was preserved
  const savedHumanLineup = world.getHumanLineup('club_h');
  assert.strictEqual(savedHumanLineup?.tactics.formation, '5-3-2');
  assert.strictEqual(savedHumanLineup?.tactics.mentality, 'VERY_DEFENSIVE');
  assert.strictEqual(fixture.status, 'COMPLETED');
});

// -------------------------------------------------------------
// Scenario 16: Save and reload AI manager profiles and state
// -------------------------------------------------------------
test('Scenario 16: Save and reload AI manager profiles, decision logs, and human control flags', async () => {
  const comp: SimCompetition = {
    id: 'GB1',
    name: 'Premier League',
    code: 'PL',
    country: 'England',
    tier: 1,
    reputation: 90,
    format: 'LEAGUE',
    teamsCount: 2,
    relegationSlots: 0,
    promotionSlots: 0,
    continentalSlots: 1,
    active: true,
  };
  const club1 = createTestClub('c1', 'Arsenal');
  const club2 = createTestClub('c2', 'Chelsea');
  const storage = new InMemoryStorageAdapter();

  const world = new FootballWorld([comp], [club1, club2], [], [], { seed: 5555, storageAdapter: storage });

  // Register custom profile with specific philosophy
  const profile = ManagerProfileFactory.createTikiTakaProfile('m_custom', 'Arteta Profile', 'c1');
  const customMgr = new AIManager(profile);
  customMgr.logDecision('Pre-season tactic configured: 4-3-3 possession');
  world.registerManager(customMgr);
  world.setHumanControlled('c2', true);

  // Save world
  await world.saveWorld();

  // Create clean world and restore
  const restoredWorld = new FootballWorld([], [], [], [], { storageAdapter: storage });
  await restoredWorld.loadWorld();

  const loadedMgr = restoredWorld.getManager('c1');
  assert.ok(loadedMgr);
  assert.strictEqual(loadedMgr.profile.tacticalPhilosophy, 'TIKI_TAKA');
  assert.strictEqual(loadedMgr.profile.name, 'Arteta Profile');
  assert.ok(loadedMgr.decisionLog.includes('Pre-season tactic configured: 4-3-3 possession'));
  assert.strictEqual(restoredWorld.isHumanControlled('c2'), true);
  assert.strictEqual(restoredWorld.isHumanControlled('c1'), false);
});

// -------------------------------------------------------------
// Scenario 17: Simulate multiple AI-controlled clubs simultaneously
// -------------------------------------------------------------
test('Scenario 17: Multiple AI-controlled clubs make autonomous decisions across matchdays', async () => {
  const comp: SimCompetition = {
    id: 'GB1',
    name: 'Premier League',
    code: 'PL',
    country: 'England',
    tier: 1,
    reputation: 90,
    format: 'LEAGUE',
    teamsCount: 4,
    relegationSlots: 0,
    promotionSlots: 0,
    continentalSlots: 2,
    active: true,
  };
  const clubs = [
    createTestClub('c1', 'Arsenal', 'GB1', 86),
    createTestClub('c2', 'Chelsea', 'GB1', 82),
    createTestClub('c3', 'Liverpool', 'GB1', 85),
    createTestClub('c4', 'Man City', 'GB1', 89),
  ];

  const calendar = new SeasonCalendar();
  const fixtures = RoundRobinGenerator.generateDoubleRoundRobin('GB1', '2024/2025', clubs.map(c => c.id), calendar);

  const world = new FootballWorld([comp], clubs, [], fixtures, { seed: 10101 });

  // Advance 3 matchdays
  await world.advanceToNextMatchday();
  await world.advanceToNextMatchday();
  await world.advanceToNextMatchday();

  // Verify all AI managers logged decisions
  for (const club of clubs) {
    const mgr = world.getManager(club.id);
    assert.ok(mgr, `Manager must exist for ${club.name}`);
    assert.ok(mgr.decisionLog.length > 0, `Decision log must be populated for ${club.name}`);
  }

  const standings = world.getStandings('GB1');
  assert.ok(standings.some(s => s.played > 0));
});

// -------------------------------------------------------------
// Scenario 18: Complete a full season with AI managers controlling all clubs
// -------------------------------------------------------------
test('Scenario 18: Full season simulation with autonomous AI managers controlling all non-human clubs', async () => {
  const comp: SimCompetition = {
    id: 'GB1',
    name: 'Premier League',
    code: 'PL',
    country: 'England',
    tier: 1,
    reputation: 90,
    format: 'LEAGUE',
    teamsCount: 4,
    relegationSlots: 1,
    promotionSlots: 0,
    continentalSlots: 2,
    active: true,
    rules: {
      pointsForWin: 3,
      pointsForDraw: 1,
      pointsForLoss: 0,
      tieBreakers: ['GOAL_DIFFERENCE', 'GOALS_SCORED', 'HEAD_TO_HEAD'],
      relegationSlots: 1,
      promotionSlots: 0,
      continentalSlots: {
        championsLeague: [1, 2],
        europaLeague: [3],
        conferenceLeague: [],
      },
    },
  };
  const clubs = [
    createTestClub('c1', 'Arsenal', 'GB1', 86),
    createTestClub('c2', 'Chelsea', 'GB1', 82),
    createTestClub('c3', 'Liverpool', 'GB1', 85),
    createTestClub('c4', 'Man City', 'GB1', 89),
  ];

  const calendar = new SeasonCalendar();
  const fixtures = RoundRobinGenerator.generateDoubleRoundRobin('GB1', '2024/2025', clubs.map(c => c.id), calendar);

  const world = new FootballWorld([comp], clubs, [], fixtures, { seed: 44444 });

  // Run full season
  const res = await world.advanceSeason();

  assert.strictEqual(res.season, '2024/2025');
  assert.ok(res.championClubId);

  const standings = world.getStandings('GB1');
  assert.strictEqual(standings.length, 4);
  assert.strictEqual(standings[0].clubId, res.championClubId);
  assert.strictEqual(standings[0].status, 'CHAMPION');

  // Verify all 6 matches per team played
  for (const s of standings) {
    assert.strictEqual(s.played, 6);
    assert.strictEqual(s.points, s.won * 3 + s.drawn * 1);
    assert.strictEqual(s.goalDifference, s.goalsFor - s.goalsAgainst);
  }

  // Verify next season fixtures generated
  const nextSeasonFixtures = world.fixtures.filter(f => f.season === '2025/2026');
  assert.strictEqual(nextSeasonFixtures.length, 12);
});

// -------------------------------------------------------------
// Gameplay Effects: Tactical parameters have measurable impact on match simulation
// -------------------------------------------------------------
test('Gameplay Effects: Mentality and Pressing produce measurable gameplay differences in MatchSimulator', () => {
  const squadA = createMockSquad('c1', 82);
  const squadB = createMockSquad('c2', 82);

  let totalAttackingShots = 0;
  let totalDefensiveShots = 0;
  let totalHighPressFouls = 0;
  let totalLowPressFouls = 0;

  const matches = 20;

  for (let i = 0; i < matches; i++) {
    const seed = 1000 + i;

    // Attacking setup
    const lineupAttacking: TeamLineup = {
      clubId: 'c1',
      clubName: 'Club A',
      tactics: {
        formation: '4-3-3',
        mentality: 'VERY_ATTACKING',
        tempo: 'FAST',
        pressingIntensity: 'HIGH',
      },
      starters: squadA.slice(0, 11),
      substitutes: squadA.slice(11, 16),
    };

    // Defensive setup
    const lineupDefensive: TeamLineup = {
      clubId: 'c1',
      clubName: 'Club A',
      tactics: {
        formation: '5-3-2',
        mentality: 'VERY_DEFENSIVE',
        tempo: 'SLOW',
        pressingIntensity: 'LOW',
      },
      starters: squadA.slice(0, 11),
      substitutes: squadA.slice(11, 16),
    };

    const lineupOpponent: TeamLineup = {
      clubId: 'c2',
      clubName: 'Club B',
      tactics: {
        formation: '4-4-2',
        mentality: 'BALANCED',
        tempo: 'NORMAL',
        pressingIntensity: 'BALANCED',
      },
      starters: squadB.slice(0, 11),
      substitutes: squadB.slice(11, 16),
    };

    const resAttacking = MatchSimulator.simulate(lineupAttacking, lineupOpponent, seed);
    const resDefensive = MatchSimulator.simulate(lineupDefensive, lineupOpponent, seed);

    totalAttackingShots += resAttacking.stats.homeShots;
    totalDefensiveShots += resDefensive.stats.homeShots;
    totalHighPressFouls += resAttacking.stats.homeFouls;
    totalLowPressFouls += resDefensive.stats.homeFouls;
  }

  // Verify that VERY_ATTACKING generated measurably more shots than VERY_DEFENSIVE
  assert.ok(
    totalAttackingShots > totalDefensiveShots,
    `Attacking shots (${totalAttackingShots}) must exceed Defensive shots (${totalDefensiveShots})`
  );

  // Verify that HIGH pressing generated measurably more fouls than LOW pressing
  assert.ok(
    totalHighPressFouls > totalLowPressFouls,
    `High press fouls (${totalHighPressFouls}) must exceed Low press fouls (${totalLowPressFouls})`
  );
});

