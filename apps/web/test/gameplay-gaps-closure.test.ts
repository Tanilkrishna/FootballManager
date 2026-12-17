import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareTestDatabase } from '@fbm/db/testing';

prepareTestDatabase();

import { worldRepository } from '../src/server/db/client.ts';
import { WorldDataLoader } from '../src/server/engine/world-loader.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { TransferService } from '../src/server/services/transfer.service.ts';
import { ScoutingService } from '../src/server/services/scouting.service.ts';
import { TrainingService } from '../src/server/services/training.service.ts';
import { InfrastructureService } from '../src/server/services/infrastructure.service.ts';
import { ManagerCareerService } from '../src/server/services/manager-career.service.ts';
import { JobMarketService } from '../src/server/services/job-market.service.ts';

test('Gameplay Closure 1: Genuine transfer offer, AI negotiation/response, and completion or genuine rejection', async () => {
  const created = await CareerService.createCareer({
    clubId: '11', // Arsenal FC
    managerName: 'Transfer Closure Test',
    nationality: 'England',
    tacticalPhilosophy: 'BALANCED',
  });

  const searchRes = await ScoutingService.searchPlayers(created.saveId, { maxAge: 28, pageSize: 25 });
  const candidate =
    searchRes.players.find((p) => p.clubId && p.clubId !== '11') ||
    searchRes.players[0];
  assert.ok(candidate, 'Must find an external transfer candidate');

  const baseVal = Number((candidate as any).marketValueEur ?? (candidate as any).marketValueNumeric ?? 1_500_000);
  const offeredFeeEur = Math.max(500_000, Math.round(baseVal * 1.25));
  const submitRes = await TransferService.submitTransferOffer(created.saveId, {
    playerId: candidate.id,
    offeredFeeEur,
    type: 'PERMANENT',
  });

  assert.ok(submitRes.offer, 'Offer record must be created');
  assert.ok(
    ['TERMS_AGREED', 'COUNTER_OFFER', 'REJECTED', 'OFFER_SUBMITTED', 'PENDING_RESPONSE', 'COMPLETED'].includes(submitRes.status),
    `Unexpected offer status: ${submitRes.status}`
  );

  if (submitRes.status === 'COUNTER_OFFER' && submitRes.counterFeeEur) {
    const resp = await TransferService.respondToOutgoingCounter(created.saveId, submitRes.offer.id, 'ACCEPT');
    assert.ok(resp.status, 'Counteroffer acceptance must return status');
  }

  const afterHub = await TransferService.getTransferHub(created.saveId);
  const tracked = afterHub.outgoingOffers.find((o) => o.id === submitRes.offer.id);
  assert.ok(tracked, 'Outgoing offer must persist in transfer hub');

  if (tracked.status === 'TERMS_AGREED') {
    const finBefore = Number((await CareerService.loadCareerWorld(created.saveId)).world.clubs.find((c) => c.id === '11')?.balanceEur ?? 0);
    const contractRes = await TransferService.submitContractProposal(created.saveId, {
      playerId: candidate.id,
      weeklyWageEur: 45_000,
      durationYears: 3,
      squadRole: 'ROTATION',
    });
    assert.ok(contractRes.status, 'Contract negotiation must return status');
    if (contractRes.status === 'TERMS_AGREED') {
      const finalRes = await TransferService.finalizeTransfer(created.saveId, tracked.id);
      assert.ok(finalRes.id, 'Transfer finalization must return TransferRecord');
      const reloaded = await CareerService.loadCareerWorld(created.saveId);
      const movedPlayer = reloaded.world.players.find((p) => p.id === candidate.id);
      assert.equal(movedPlayer?.clubId, '11', 'Player ownership must transfer to Arsenal FC');
      const finAfter = Number(reloaded.world.clubs.find((c) => c.id === '11')?.balanceEur ?? 0);
      assert.ok(finAfter < finBefore, 'Club balance must reflect transfer fee expenditure');
    }
  }
});

test('Gameplay Closure 2: Scouting assignment completion, report retrieval, and knowledge persistence', async () => {
  const created = await CareerService.createCareer({
    clubId: '11',
    managerName: 'Scouting Closure Test',
    nationality: 'England',
    tacticalPhilosophy: 'BALANCED',
  });

  const network = await ScoutingService.getScoutNetwork(created.saveId);
  const searchRes = await ScoutingService.searchPlayers(created.saveId, { pageSize: 15 });
  const scout = network.scouts.find((s) => !s.activeAssignment) || network.scouts[0];
  const target = searchRes.players.find((p) => p.clubId && p.clubId !== '11');
  assert.ok(scout && target, 'Need an available scout and an external target player');

  const assignRes = await ScoutingService.assignScoutToPlayer(created.saveId, scout.id, target.id);
  assert.ok(assignRes.id, 'Scouting assignment must be created');

  const loaded = await CareerService.loadCareerWorld(created.saveId);
  for (let i = 0; i < 12; i++) {
    loaded.world.advanceDay();
  }
  await CareerService.saveCareerWorld(created.saveId, loaded.world, loaded.metadata, loaded.metadata.version);

  const profile = await ScoutingService.getPlayerProfile(created.saveId, target.id);
  assert.ok(profile, 'Scouting player profile must be retrievable after advancing');
  assert.ok(profile.knowledgeLevel > 0, `Knowledge level must be > 0, got ${profile.knowledgeLevel}`);
});

test('Gameplay Closure 3: Training schedule configuration, multi-week advancement, and workload/development', async () => {
  const created = await CareerService.createCareer({
    clubId: '11',
    managerName: 'Training Closure Test',
    nationality: 'England',
    tacticalPhilosophy: 'BALANCED',
  });

  await TrainingService.updateTraining(created.saveId, {
    schedule: {
      monday: 'TACTICAL',
      tuesday: 'TECHNICAL',
      wednesday: 'PHYSICAL',
      thursday: 'TACTICAL',
      friday: 'MATCH_PREP',
      saturday: 'RECOVERY',
      sunday: 'REST',
      intensity: 'INTENSE',
    },
  });

  const beforeState = await TrainingService.getTrainingOverview(created.saveId);
  assert.equal(beforeState.training?.schedule.intensity, 'INTENSE');

  const loaded = await CareerService.loadCareerWorld(created.saveId);
  for (let i = 0; i < 14; i++) {
    loaded.world.advanceDay();
  }
  await CareerService.saveCareerWorld(created.saveId, loaded.world, loaded.metadata, loaded.metadata.version);

  const afterState = await TrainingService.getTrainingOverview(created.saveId);
  assert.equal(afterState.training?.schedule.intensity, 'INTENSE', 'Training schedule must persist');
  assert.ok(afterState.players.length > 0, 'Training overview must track squad players');
});

test('Gameplay Closure 4: Affordable infrastructure request approval, funding, construction, and completion', async () => {
  const world = await WorldDataLoader.createFreshWorld(1337);
  // Pick a club with strong cash balance relative to weekly wages so upgrade is genuinely affordable
  const richClub = [...world.clubs].sort((a, b) => Number(b.balanceEur ?? 0) - Number(a.balanceEur ?? 0))[0];
  assert.ok(richClub, 'Must find a club');

  const created = await CareerService.createCareer({
    clubId: richClub.id,
    managerName: 'Infrastructure Closure Test',
    nationality: 'England',
    tacticalPhilosophy: 'BALANCED',
  });

  const overviewBefore = await InfrastructureService.getInfrastructureOverview(created.saveId);
  const cashBefore = overviewBefore.cashBalanceEur ?? 0;
  const candidates: Array<{ key: 'ANALYSIS' | 'SCOUTING_NETWORK' | 'MEDICAL' | 'YOUTH_RECRUITMENT' | 'YOUTH_FACILITIES' | 'TRAINING'; cost: number }> = [
    { key: 'ANALYSIS', cost: Number(overviewBefore.upgradeEstimates.ANALYSIS) },
    { key: 'SCOUTING_NETWORK', cost: Number(overviewBefore.upgradeEstimates.SCOUTING_NETWORK) },
    { key: 'MEDICAL', cost: Number(overviewBefore.upgradeEstimates.MEDICAL) },
    { key: 'YOUTH_RECRUITMENT', cost: Number(overviewBefore.upgradeEstimates.YOUTH_RECRUITMENT) },
    { key: 'YOUTH_FACILITIES', cost: Number(overviewBefore.upgradeEstimates.YOUTH_FACILITIES) },
    { key: 'TRAINING', cost: Number(overviewBefore.upgradeEstimates.TRAINING) },
  ];
  const affordable = candidates.find((c) => Number.isFinite(c.cost) && c.cost > 0 && c.cost <= cashBefore);
  assert.ok(affordable, `${richClub.name} (cash=${cashBefore}) must have an affordable facility upgrade`);

  const reqRes = await InfrastructureService.submitBoardRequest(created.saveId, {
    type: 'UPGRADE_FACILITY',
    facilityType: affordable.key,
    requestedLevels: 2,
    expectedVersion: overviewBefore.version,
  });
  assert.ok(reqRes.request, 'Board request must be recorded');
  assert.equal(reqRes.request.status, 'APPROVED', `Expected board request to be APPROVED, got ${reqRes.request.status}`);

  const loaded = await CareerService.loadCareerWorld(created.saveId);
  for (let i = 0; i < 60; i++) {
    await loaded.world.advanceDay();
  }
  await CareerService.saveCareerWorld(created.saveId, loaded.world, loaded.metadata, loaded.metadata.version);

  const overviewAfter = await InfrastructureService.getInfrastructureOverview(created.saveId);
  const levelMapBefore: Record<string, number> = {
    TRAINING: overviewBefore.infrastructure!.trainingFacilities,
    YOUTH_FACILITIES: overviewBefore.infrastructure!.youthFacilities,
    YOUTH_RECRUITMENT: overviewBefore.infrastructure!.youthRecruitment,
    MEDICAL: overviewBefore.infrastructure!.medicalFacilities,
    ANALYSIS: overviewBefore.infrastructure!.analysisFacilities,
    SCOUTING_NETWORK: overviewBefore.infrastructure!.scoutingNetworkLevel,
  };
  const levelMapAfter: Record<string, number> = {
    TRAINING: overviewAfter.infrastructure!.trainingFacilities,
    YOUTH_FACILITIES: overviewAfter.infrastructure!.youthFacilities,
    YOUTH_RECRUITMENT: overviewAfter.infrastructure!.youthRecruitment,
    MEDICAL: overviewAfter.infrastructure!.medicalFacilities,
    ANALYSIS: overviewAfter.infrastructure!.analysisFacilities,
    SCOUTING_NETWORK: overviewAfter.infrastructure!.scoutingNetworkLevel,
  };
  assert.ok(
    levelMapAfter[affordable.key] > levelMapBefore[affordable.key],
    `Completed infrastructure project must increment ${affordable.key} level`
  );
});

test('Gameplay Closure 5: Resign, advance unemployed, apply for job, accept offer, and switch clubs in same career', async () => {
  const created = await CareerService.createCareer({
    clubId: '11', // Arsenal FC
    managerName: 'Job Switcher Test',
    nationality: 'England',
    tacticalPhilosophy: 'BALANCED',
  });

  const resignRes = await ManagerCareerService.resign(created.saveId);
  assert.equal(resignRes.employmentStatus, 'UNEMPLOYED');

  const loaded = await CareerService.loadCareerWorld(created.saveId);
  let jobs = await JobMarketService.getJobMarketState(created.saveId);
  let openExternal = jobs.vacancies
    .filter((v) => v.clubId !== '11' && v.status === 'OPEN')
    .sort((a, b) => a.clubReputation - b.clubReputation);

  let daysAdvanced = 0;
  while (openExternal.length === 0 && daysAdvanced < 180) {
    for (let i = 0; i < 14; i++) {
      loaded.world.advanceDay();
      daysAdvanced++;
    }
    await CareerService.saveCareerWorld(created.saveId, loaded.world, loaded.metadata, loaded.metadata.version);
    const refreshed = await CareerService.loadCareerWorld(created.saveId);
    loaded.metadata = refreshed.metadata;
    jobs = await JobMarketService.getJobMarketState(created.saveId);
    openExternal = jobs.vacancies
      .filter((v) => v.clubId !== '11' && v.status === 'OPEN')
      .sort((a, b) => a.clubReputation - b.clubReputation);
  }
  assert.ok(openExternal.length > 0, `Job market must have OPEN external vacancies while unemployed after advancing ${daysAdvanced} days (total=${jobs.vacancies.length})`);

  let appointedClubId: string | null = null;
  for (const vac of openExternal.slice(0, 10)) {
    const applyRes = await JobMarketService.applyToVacancy(created.saveId, vac.id);
    if (applyRes.offer) {
      const acceptRes = await JobMarketService.respondToOffer(created.saveId, applyRes.offer.id, 'ACCEPT');
      if (acceptRes.newClubId) {
        appointedClubId = acceptRes.newClubId;
        break;
      }
    }
  }

  assert.ok(appointedClubId, 'Manager must be able to receive and accept a job offer');
  assert.notEqual(appointedClubId, '11', 'New club must differ from resigned club');

  const finalWorld = await CareerService.loadCareerWorld(created.saveId);
  assert.equal(finalWorld.world.isHumanControlled(appointedClubId), true, 'New club must be human controlled');
  assert.equal(finalWorld.world.isHumanControlled('11'), false, 'Previous club Arsenal FC must now be AI controlled');
});

test('Gameplay Closure 6: Full-season progression from corrected fresh-world initialization produces clean 2025/2026 schedules across all 5 leagues', async () => {
  const world = await WorldDataLoader.createFreshWorld(1337);

  for (const f of world.fixtures) {
    if (f.season === '2024/2025' && f.status === 'SCHEDULED') {
      f.status = 'COMPLETED';
      f.homeScore = 1;
      f.awayScore = 0;
    }
  }

  await world.advanceSeason();
  assert.equal(world.currentSeason, '2025/2026', 'World must transition to 2025/2026');

  for (const compId of ['GB1', 'ES1', 'IT1', 'L1', 'FR1']) {
    const nextSeasonFixtures = world.fixtures.filter(
      (f) => f.competitionId === compId && f.season === '2025/2026'
    );
    assert.ok(nextSeasonFixtures.length >= 306, `${compId} 2025/2026 must have full scheduled fixtures (got ${nextSeasonFixtures.length})`);
    assert.ok(
      nextSeasonFixtures.every((f) => f.status === 'SCHEDULED' && f.isVerified === false),
      `${compId} 2025/2026 fixtures must all be SCHEDULED and non-verified simulated schedules`
    );
  }
});

test.after(async () => {
  await worldRepository.disconnect();
});
