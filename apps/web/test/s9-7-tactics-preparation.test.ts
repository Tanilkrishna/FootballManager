import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot } from '@fbm/db';
import { prepareTestDatabase } from '@fbm/db/testing';
import { CompetitionConfigRegistry, SquadSelector } from '@fbm/engine';

const repoRoot = findRepoRoot();
const TEST_DB = path.join(repoRoot, 'data', 'fbm_test_s9_7_tactics.db');
process.env.DATABASE_URL = `file:${TEST_DB.replace(/\\/g, '/')}`;
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
prepareTestDatabase();

const { prisma } = await import('../src/server/db/client.ts');
const { CareerService } = await import('../src/server/services/career.service.ts');
const { TacticsService } = await import('../src/server/services/tactics.service.ts');
const { MatchdayService } = await import('../src/server/services/matchday.service.ts');

test.after(() => {
  for (const suffix of ['', '-wal', '-shm']) {
    const p = `${TEST_DB}${suffix}`;
    if (fs.existsSync(p)) {
      try { fs.unlinkSync(p); } catch {}
    }
  }
});

test('S9.7: Tactics Unification, Competition Bench Limits & Set-Piece Takers', async (t) => {
  let saveId = '';

  await t.test('1. TacticsService exposes competition-specific bench limits and rejects excess subs', async () => {
    const club = await prisma.club.findFirst({ where: { competitionId: 'GB1' } });
    assert.ok(club);
    const created = await CareerService.createCareer({
      managerName: 'Tactics S97',
      nationality: 'England',
      tacticalPhilosophy: 'GEGENPRESS',
      clubId: club.id,
    });
    saveId = created.saveId;

    const tactics = await TacticsService.getTactics(saveId);
    const expectedBench = CompetitionConfigRegistry.getConfig('GB1')?.maxBenchSubstitutes ?? 7;
    assert.equal(tactics.maxBenchSubstitutes, expectedBench);
    assert.ok(tactics.substitutes.length <= expectedBench);

    const starterIds = tactics.starters.map((s) => s.id);
    const tooManySubs = [
      ...tactics.substitutes.map((s) => s.id),
      ...tactics.availableSquad.map((p) => p.id),
    ].slice(0, expectedBench + 1);

    if (tooManySubs.length > expectedBench) {
      await assert.rejects(
        () =>
          TacticsService.updateLineup(saveId, {
            formation: tactics.formation,
            starters: starterIds,
            substitutes: tooManySubs,
            captainId: tactics.captainId,
            expectedVersion: tactics.version,
          }),
        /exceed competition limit/
      );
    }
  });

  await t.test('2. Vice-captain and set-piece takers persist across save/reload', async () => {
    const tactics = await TacticsService.getTactics(saveId);
    const starterIds = tactics.starters.map((s) => s.id);
    const captainId = starterIds[0];
    const viceCaptainId = starterIds[1];
    const penaltyTakerId = starterIds[10];
    const freeKickTakerId = starterIds[9];
    const cornerTakerId = starterIds[8];

    const updated = await TacticsService.updateLineup(saveId, {
      formation: tactics.formation,
      starters: starterIds,
      substitutes: tactics.substitutes.map((s) => s.id),
      captainId,
      viceCaptainId,
      setPieces: { penaltyTakerId, freeKickTakerId, cornerTakerId },
      expectedVersion: tactics.version,
    });

    assert.equal(updated.captainId, captainId);
    assert.equal(updated.viceCaptainId, viceCaptainId);
    assert.equal(updated.setPieces.penaltyTakerId, penaltyTakerId);
    assert.equal(updated.setPieces.freeKickTakerId, freeKickTakerId);
    assert.equal(updated.setPieces.cornerTakerId, cornerTakerId);

    const reloaded = await TacticsService.getTactics(saveId);
    assert.equal(reloaded.setPieces.penaltyTakerId, penaltyTakerId);
  });

  await t.test('3. Matchday preparation validates set-piece takers against starting XI', async () => {
    const next = await MatchdayService.getNextFixtureContext(saveId);
    assert.ok(next.hasFixture && next.fixture);
    assert.equal(
      next.maxBenchSubstitutes,
      CompetitionConfigRegistry.getConfig(next.fixture.competitionId, next.fixture.season)?.maxBenchSubstitutes ?? 7
    );

    const tactics = await TacticsService.getTactics(saveId);
    const slots = SquadSelector.getFormationSlots(tactics.formation);
    const starters = slots.map((slot, i) => ({
      slotId: slot.slotId,
      playerId: tactics.starters[i].id,
      assignedPosition: slot.position,
      role: tactics.starters[i].role,
    }));
    const benchIds = tactics.substitutes.map((s) => s.id);
    const invalidTaker = benchIds[0] || tactics.availableSquad[0]?.id;

    if (invalidTaker) {
      const invalidPrep = await MatchdayService.savePreparation(saveId, next.fixture.id, {
        formationId: tactics.formation,
        starters,
        substitutePlayerIds: benchIds,
        captainId: tactics.captainId,
        viceCaptainId: tactics.viceCaptainId,
        setPieces: { penaltyTakerId: invalidTaker },
        teamInstructions: tactics.tactics,
      });
      assert.equal(invalidPrep.validationResults.valid, false);
      assert.ok(
        invalidPrep.validationResults.errors.some((e) => e.includes('Penalty Taker'))
      );
    }

    const validPrep = await MatchdayService.savePreparation(saveId, next.fixture.id, {
      formationId: tactics.formation,
      starters,
      substitutePlayerIds: benchIds,
      captainId: tactics.captainId,
      viceCaptainId: tactics.viceCaptainId,
      setPieces: {
        penaltyTakerId: starters[10].playerId,
        freeKickTakerId: starters[9].playerId,
        cornerTakerId: starters[8].playerId,
      },
      teamInstructions: tactics.tactics,
    });
    assert.equal(validPrep.validationResults.valid, true);
  });
});
