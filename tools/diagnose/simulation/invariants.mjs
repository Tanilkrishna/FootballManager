export class InvariantTracker {
  constructor() {
    this.findings = [];
    this.dedupKeys = new Set();
    this.checksPassed = 0;
    this.checksFailed = 0;
  }

  recordViolation({ ruleId, severity = 'CONFIRMED_INVARIANT_VIOLATION', season, date, competitionId = null, clubId = null, fixtureId = null, playerId = null, expected, actual }) {
    const dedupKey = `${ruleId}|${season}|${competitionId || ''}|${clubId || ''}`;
    if (this.dedupKeys.has(dedupKey)) return false;
    this.dedupKeys.add(dedupKey);
    this.checksFailed++;
    this.findings.push({
      id: `SIM-${String(this.findings.length + 1).padStart(3, '0')}`,
      ruleId,
      severity,
      season,
      date,
      competitionId,
      clubId,
      fixtureId,
      playerId,
      expected,
      actual,
    });
    return true;
  }

  recordPass() {
    this.checksPassed++;
  }
}

export function checkWorldInvariants(world, prevDateIso, tracker) {
  const dateIso = world.currentDate instanceof Date ? world.currentDate.toISOString().slice(0, 10) : String(world.currentDate).slice(0, 10);
  const season = world.currentSeason;

  // 1. Calendar monotonicity
  if (prevDateIso && dateIso < prevDateIso) {
    tracker.recordViolation({
      ruleId: 'CALENDAR_BACKWARD_DATE',
      season,
      date: dateIso,
      expected: `>= ${prevDateIso}`,
      actual: dateIso,
    });
  } else {
    tracker.recordPass();
  }

  // 2. Club map & finite financial values
  const clubIds = new Set();
  for (const club of world.clubs) {
    clubIds.add(club.id);
    if (
      (club.balanceEur !== undefined && !Number.isFinite(club.balanceEur)) ||
      (club.transferBudgetEur !== undefined && !Number.isFinite(club.transferBudgetEur)) ||
      (club.weeklyWageBudgetEur !== undefined && !Number.isFinite(club.weeklyWageBudgetEur))
    ) {
      tracker.recordViolation({
        ruleId: 'FINANCE_NON_FINITE',
        season,
        date: dateIso,
        clubId: club.id,
        expected: 'Finite numeric balances',
        actual: `balance=${club.balanceEur}, transfer=${club.transferBudgetEur}, wage=${club.weeklyWageBudgetEur}`,
      });
    }
  }

  // 3. Player ID uniqueness, bounds, and ownership
  const playerIds = new Set();
  for (const p of world.players) {
    if (playerIds.has(p.id)) {
      tracker.recordViolation({
        ruleId: 'PLAYER_DUPLICATE_ID',
        season,
        date: dateIso,
        playerId: p.id,
        expected: 'Unique player ID',
        actual: `Duplicate ID ${p.id}`,
      });
    }
    playerIds.add(p.id);

    if (!Number.isFinite(p.overallRating) || p.overallRating < 1 || p.overallRating > 100) {
      tracker.recordViolation({
        ruleId: 'PLAYER_OVR_OUT_OF_BOUNDS',
        season,
        date: dateIso,
        playerId: p.id,
        expected: 'overallRating in [1, 100]',
        actual: String(p.overallRating),
      });
    }
    if (!Number.isFinite(p.potentialRating) || p.potentialRating < 1 || p.potentialRating > 100) {
      tracker.recordViolation({
        ruleId: 'PLAYER_POT_OUT_OF_BOUNDS',
        season,
        date: dateIso,
        playerId: p.id,
        expected: 'potentialRating in [1, 100]',
        actual: String(p.potentialRating),
      });
    }
    if (p.condition !== undefined && (!Number.isFinite(p.condition) || p.condition < 0 || p.condition > 100)) {
      tracker.recordViolation({
        ruleId: 'PLAYER_CONDITION_OUT_OF_BOUNDS',
        season,
        date: dateIso,
        playerId: p.id,
        expected: 'condition in [0, 100]',
        actual: String(p.condition),
      });
    }
    if (p.clubId && !clubIds.has(p.clubId)) {
      tracker.recordViolation({
        ruleId: 'PLAYER_ORPHAN_CLUB',
        season,
        date: dateIso,
        playerId: p.id,
        clubId: p.clubId,
        expected: 'clubId exists in world.clubs',
        actual: `Missing club ${p.clubId}`,
      });
    }
  }
  tracker.recordPass();

  // 4. Fixture integrity
  const fixtureIds = new Set();
  for (const f of world.fixtures) {
    if (fixtureIds.has(f.id)) {
      tracker.recordViolation({
        ruleId: 'FIXTURE_DUPLICATE_ID',
        season,
        date: dateIso,
        competitionId: f.competitionId,
        fixtureId: f.id,
        expected: 'Unique fixture ID',
        actual: `Duplicate fixture ${f.id}`,
      });
    }
    fixtureIds.add(f.id);

    if (f.homeClubId === f.awayClubId) {
      tracker.recordViolation({
        ruleId: 'FIXTURE_SELF_PLAY',
        season,
        date: dateIso,
        competitionId: f.competitionId,
        fixtureId: f.id,
        expected: 'homeClubId !== awayClubId',
        actual: `${f.homeClubId} vs ${f.awayClubId}`,
      });
    }
    if (f.status === 'COMPLETED') {
      if (!Number.isInteger(f.homeScore) || f.homeScore < 0 || !Number.isInteger(f.awayScore) || f.awayScore < 0) {
        tracker.recordViolation({
          ruleId: 'FIXTURE_INVALID_SCORE',
          season,
          date: dateIso,
          competitionId: f.competitionId,
          fixtureId: f.id,
          expected: 'Non-negative integer scores',
          actual: `${f.homeScore} - ${f.awayScore}`,
        });
      }
    }
  }
  tracker.recordPass();

  // 5. League standings mathematical integrity
  for (const comp of world.competitions) {
    if (comp.format !== 'LEAGUE' || !comp.active) continue;
    const standings = world.getStandings(comp.id);
    if (!Array.isArray(standings) || standings.length === 0) continue;

    let sumGf = 0;
    let sumGa = 0;
    let sumWon = 0;
    let sumLost = 0;
    const pWin = comp.rules?.pointsForWin ?? 3;
    const pDraw = comp.rules?.pointsForDraw ?? 1;

    for (const row of standings) {
      if (row.played !== row.won + row.drawn + row.lost) {
        tracker.recordViolation({
          ruleId: 'STANDINGS_PLAYED_MISMATCH',
          season,
          date: dateIso,
          competitionId: comp.id,
          clubId: row.clubId,
          expected: `played=${row.won + row.drawn + row.lost}`,
          actual: `played=${row.played}`,
        });
      }
      if (row.points !== row.won * pWin + row.drawn * pDraw) {
        tracker.recordViolation({
          ruleId: 'STANDINGS_POINTS_MISMATCH',
          season,
          date: dateIso,
          competitionId: comp.id,
          clubId: row.clubId,
          expected: `points=${row.won * pWin + row.drawn * pDraw}`,
          actual: `points=${row.points}`,
        });
      }
      if (row.goalDifference !== row.goalsFor - row.goalsAgainst) {
        tracker.recordViolation({
          ruleId: 'STANDINGS_GD_MISMATCH',
          season,
          date: dateIso,
          competitionId: comp.id,
          clubId: row.clubId,
          expected: `gd=${row.goalsFor - row.goalsAgainst}`,
          actual: `gd=${row.goalDifference}`,
        });
      }
      sumGf += row.goalsFor;
      sumGa += row.goalsAgainst;
      sumWon += row.won;
      sumLost += row.lost;
    }

    if (sumGf !== sumGa || sumWon !== sumLost) {
      tracker.recordViolation({
        ruleId: 'STANDINGS_LEAGUE_BALANCE',
        season,
        date: dateIso,
        competitionId: comp.id,
        expected: `sumGf===sumGa and sumWon===sumLost`,
        actual: `gf=${sumGf}, ga=${sumGa}, w=${sumWon}, l=${sumLost}`,
      });
    }
  }
  tracker.recordPass();

  // 6. Club squad goalkeeper & minimum size check
  const playersByClub = new Map();
  for (const p of world.players) {
    if (!p.clubId || p.isRetired || p.retired) continue;
    if (!playersByClub.has(p.clubId)) playersByClub.set(p.clubId, []);
    playersByClub.get(p.clubId).push(p);
  }
  for (const club of world.clubs) {
    const squad = playersByClub.get(club.id) || [];
    const gks = squad.filter((p) => p.primaryPosition === 'GK').length;
    if (squad.length < 11 || gks < 1) {
      tracker.recordViolation({
        ruleId: 'CLUB_SQUAD_SHORTAGE',
        severity: 'GAME_BALANCE_OBSERVATION',
        season,
        date: dateIso,
        clubId: club.id,
        expected: '>= 11 active players and >= 1 GK',
        actual: `players=${squad.length}, GKs=${gks}`,
      });
    }
  }
}

export function collectPopulationAndFinancialMetrics(world, label, snapshotBytes = null) {
  let activePlayers = 0;
  let retiredPlayers = 0;
  let freeAgents = 0;
  let contractedPlayers = 0;
  let gkCount = 0;
  let u21Count = 0;
  let prime21_29Count = 0;
  let vet30PlusCount = 0;
  let ovrSum = 0;
  let ageSum = 0;
  let ageCount = 0;
  let totalMarketValue = 0;
  const currentYear = world.currentDate instanceof Date ? world.currentDate.getUTCFullYear() : 2024;
  const squadSizesByClub = new Map();
  const gkCountByClub = new Map();
  for (const c of world.clubs) {
    squadSizesByClub.set(c.id, 0);
    gkCountByClub.set(c.id, 0);
  }

  for (const p of world.players) {
    if (p.isRetired || p.retired) {
      retiredPlayers++;
      continue;
    }
    activePlayers++;
    if (!p.clubId) freeAgents++;
    else {
      contractedPlayers++;
      squadSizesByClub.set(p.clubId, (squadSizesByClub.get(p.clubId) || 0) + 1);
      if (p.primaryPosition === 'GK') {
        gkCountByClub.set(p.clubId, (gkCountByClub.get(p.clubId) || 0) + 1);
      }
    }
    if (p.primaryPosition === 'GK') gkCount++;
    ovrSum += p.overallRating || 0;
    totalMarketValue += p.marketValueEur || 0;
    if (p.dateOfBirth && /^\d{4}/.test(p.dateOfBirth)) {
      const birthYear = Number(p.dateOfBirth.slice(0, 4));
      if (Number.isFinite(birthYear)) {
        const age = currentYear - birthYear;
        ageSum += age;
        ageCount++;
        if (age < 21) u21Count++;
        else if (age <= 29) prime21_29Count++;
        else vet30PlusCount++;
      }
    }
  }

  let academyActivePlayers = 0;
  let academyPromotedPlayers = 0;
  let academyReleasedPlayers = 0;
  const academyMap = world.clubOrgState?.academyByClub;
  if (academyMap) {
    for (const ac of Object.values(academyMap)) {
      for (const yp of ac.players || []) {
        if (yp.status === 'ACTIVE') academyActivePlayers++;
        else if (yp.status === 'PROMOTED') academyPromotedPlayers++;
        else if (yp.status === 'RELEASED') academyReleasedPlayers++;
      }
    }
  }

  let totalBalance = 0;
  let totalWageBudget = 0;
  const clubBalances = [];
  for (const c of world.clubs) {
    const bal = c.balanceEur || 0;
    totalBalance += bal;
    totalWageBudget += c.weeklyWageBudgetEur || 0;
    clubBalances.push({ id: c.id, name: c.name, balanceEur: bal });
  }
  clubBalances.sort((a, b) => a.balanceEur - b.balanceEur);
  const nClubs = clubBalances.length;
  const pct = (p) => (nClubs > 0 ? clubBalances[Math.min(nClubs - 1, Math.floor((nClubs - 1) * p))].balanceEur : 0);
  const cashDistribution = nClubs > 0 ? {
    min: clubBalances[0].balanceEur,
    p10: pct(0.1),
    median: pct(0.5),
    p90: pct(0.9),
    max: clubBalances[nClubs - 1].balanceEur,
    poorestClub: { id: clubBalances[0].id, name: clubBalances[0].name, balanceEur: clubBalances[0].balanceEur },
    wealthiestClub: { id: clubBalances[nClubs - 1].id, name: clubBalances[nClubs - 1].name, balanceEur: clubBalances[nClubs - 1].balanceEur },
  } : null;

  let totalCommittedWeeklyWagesEur = 0;
  let totalTransferBudgetEur = 0;
  let clubsInNegativeCashCount = 0;
  let clubsOverWageBudgetCount = 0;
  let totalTransactionsCount = 0;
  let totalRevenueEur = 0;
  let totalExpenditureEur = 0;
  let totalWagesPaidEur = 0;
  let totalPrizeMoneyEur = 0;

  const finEngine = world.transferMarket?.finances;
  if (finEngine && typeof finEngine.getAllFinances === 'function') {
    const allFin = finEngine.getAllFinances();
    for (const f of allFin) {
      totalCommittedWeeklyWagesEur += f.committedWeeklyWagesEur || 0;
      totalTransferBudgetEur += f.transferBudgetEur || 0;
      if ((f.balanceEur || 0) < 0) clubsInNegativeCashCount++;
      if ((f.committedWeeklyWagesEur || 0) > (f.weeklyWageBudgetEur || 0)) clubsOverWageBudgetCount++;
    }
    const txs = typeof finEngine.getTransactions === 'function' ? finEngine.getTransactions() : [];
    totalTransactionsCount = txs.length;
    for (const tx of txs) {
      if (tx.amountEur > 0) totalRevenueEur += tx.amountEur;
      else if (tx.amountEur < 0) totalExpenditureEur += Math.abs(tx.amountEur);
      if (tx.type === 'WAGE_PAYMENT' && tx.amountEur < 0) {
        totalWagesPaidEur += Math.abs(tx.amountEur);
      }
      if (tx.type === 'PRIZE_MONEY' && tx.amountEur > 0) {
        totalPrizeMoneyEur += tx.amountEur;
      }
    }
  }

  const completedFixtures = world.fixtures.filter((f) => f.status === 'COMPLETED').length;

  const squadArr = Array.from(squadSizesByClub.values()).sort((a, b) => a - b);
  const gkArr = Array.from(gkCountByClub.values()).sort((a, b) => a - b);
  const squadDistribution = squadArr.length > 0 ? {
    min: squadArr[0],
    median: squadArr[Math.floor((squadArr.length - 1) * 0.5)],
    p90: squadArr[Math.floor((squadArr.length - 1) * 0.9)],
    max: squadArr[squadArr.length - 1],
    clubsOver34: squadArr.filter((x) => x > 34).length,
    clubsUnder16: squadArr.filter((x) => x < 16).length,
    minGksPerClub: gkArr[0],
    clubsZeroGks: gkArr.filter((x) => x === 0).length,
  } : null;

  return {
    label,
    season: world.currentSeason,
    date: world.currentDate instanceof Date ? world.currentDate.toISOString().slice(0, 10) : String(world.currentDate),
    clubs: world.clubs.length,
    activePlayers,
    contractedPlayers,
    retiredPlayers,
    freeAgents,
    gkCount,
    squadDistribution,
    ageDistribution: { u21: u21Count, prime21_29: prime21_29Count, vet30Plus: vet30PlusCount },
    academyActivePlayers,
    academyPromotedPlayers,
    academyReleasedPlayers,
    avgOvr: activePlayers > 0 ? Number((ovrSum / activePlayers).toFixed(2)) : 0,
    avgAge: ageCount > 0 ? Number((ageSum / ageCount).toFixed(2)) : null,
    totalMarketValueEur: totalMarketValue,
    totalClubBalanceEur: totalBalance,
    cashDistribution,
    totalWeeklyWageBudgetEur: totalWageBudget,
    totalCommittedWeeklyWagesEur,
    totalTransferBudgetEur,
    clubsInNegativeCashCount,
    clubsOverWageBudgetCount,
    totalTransactionsCount,
    totalRevenueEur,
    totalExpenditureEur,
    totalWagesPaidEur,
    totalPrizeMoneyEur,
    completedFixtures,
    totalFixtures: world.fixtures.length,
    snapshotBytes,
    heapUsedBytes: process.memoryUsage().heapUsed,
    rssBytes: process.memoryUsage().rss,
  };
}
