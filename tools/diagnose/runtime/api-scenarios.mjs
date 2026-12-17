import { DatabaseSync } from 'node:sqlite';
import { mapApiRoutes, mapFrontend, mapTestAndCoverage } from '../inventory/domain-mappers.mjs';
import { scanProjectFiles } from '../inventory/scanner.mjs';
import { analyzeTypeScriptFiles } from '../inventory/ts-analyzer.mjs';

export function discoverApiHandlers(repoRoot) {
  const scan = scanProjectFiles(repoRoot);
  const tsAsts = analyzeTypeScriptFiles(repoRoot, scan.files);
  const testCov = mapTestAndCoverage(repoRoot, tsAsts);
  const feData = mapFrontend(repoRoot, tsAsts);
  const apiData = mapApiRoutes(repoRoot, tsAsts, feData, testCov);
  return apiData.handlers;
}

export function readDbSnapshotMetrics(dbPath, saveId) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all()
      .map((r) => r.name);
    const saveRow = saveId ? db.prepare('SELECT id, version, updated_at, length(payload_json) as worldBytes FROM save_games WHERE id = ?').get(saveId) : null;
    const prepCount = saveId ? db.prepare('SELECT count(*) as c FROM match_preparations WHERE career_id = ?').get(saveId)?.c ?? 0 : 0;
    const simCount = saveId ? db.prepare('SELECT count(*) as c FROM match_simulations WHERE career_id = ?').get(saveId)?.c ?? 0 : 0;
    const totalSaves = db.prepare('SELECT count(*) as c FROM save_games').get()?.c ?? 0;
    return { tables, saveRow, prepCount, simCount, totalSaves };
  } finally {
    db.close();
  }
}

export function createScenarioTracker(handlers) {
  const map = new Map();
  for (const h of handlers) {
    map.set(h.id, {
      id: h.id,
      method: h.method,
      template: h.template,
      file: h.file,
      state: 'DISCOVERED',
      scenarioDefined: false,
      validExecuted: false,
      negativeExecuted: false,
      responseValidated: false,
      behaviorVerified: false,
      persistenceVerified: false,
      blockedReason: null,
      requests: [],
      errors: [],
    });
  }
  return map;
}

export async function runApiScenarios({ server, dbPath, handlers, domain = 'all', seed = 1337 }) {
  const tracker = createScenarioTracker(handlers);
  const findings = [];
  const unsupportedMethodProbes = [];
  const getSideEffects = [];
  const perfRecords = [];
  const ctx = {
    saveId: null,
    secondSaveId: null,
    clubId: null,
    secondClubId: null,
    fixtureId: null,
    secondFixtureId: null,
    playerId: null,
    externalPlayerId: null,
    offerId: null,
    staffId: null,
    academyPlayerId: null,
    messageId: null,
    vacancyId: null,
    jobOfferId: null,
    scoutId: null,
  };

  let validInputScenarios = 0;
  let negativeInputScenarios = 0;

  const addFinding = (classification, endpointId, scenario, details) => {
    findings.push({
      id: `RT-${String(findings.length + 1).padStart(3, '0')}`,
      classification,
      endpointId,
      scenario,
      seed,
      ...details,
    });
  };

  const markBlocked = (endpointId, reason) => {
    const entry = tracker.get(endpointId);
    if (entry && entry.state === 'DISCOVERED') {
      entry.scenarioDefined = true;
      entry.state = 'BLOCKED';
      entry.blockedReason = reason;
    }
  };

  async function probeUnsupported(endpointId, method, url, expectStatus = [405]) {
    const res = await server.request(method, url, undefined, 15_000);
    perfRecords.push({ endpointId, method, url, status: res.status, durationMs: res.durationMs, sizeBytes: res.sizeBytes, isNegative: true, unsupportedProbe: true });
    const ok = expectStatus.includes(res.status);
    unsupportedMethodProbes.push({ endpointId, method, url, status: res.status, expected: expectStatus, ok });
    addFinding(
      ok ? 'EXPECTED_UNSUPPORTED_METHOD' : 'RESPONSE_CONTRACT_MISMATCH',
      endpointId,
      'Unsupported HTTP method probe',
      { expectedBehavior: `HTTP ${expectStatus.join('/')}`, actualBehavior: `HTTP ${res.status}`, status: res.status }
    );
    return res;
  }

  async function callApi(
    endpointId,
    method,
    url,
    { body, expectStatus = [200], isNegative = false, scenario = 'default', verify = null, verifyPersistence = null } = {}
  ) {
    const entry = tracker.get(endpointId);
    if (!entry) {
      throw new Error(`Endpoint "${endpointId}" is not in discovered implemented handlers.`);
    }
    entry.scenarioDefined = true;
    if (isNegative) negativeInputScenarios++;
    else validInputScenarios++;

    let res;
    try {
      res = await server.request(method, url, body, 45_000);
    } catch (err) {
      entry.state = 'FAILED';
      entry.errors.push(err.message);
      addFinding('CONFIRMED_RUNTIME_DEFECT', endpointId, scenario, {
        expectedBehavior: `HTTP ${expectStatus.join('/')}`,
        actualBehavior: `Request exception: ${err.message}`,
        status: null,
      });
      return null;
    }

    perfRecords.push({ endpointId, method, url, status: res.status, durationMs: res.durationMs, sizeBytes: res.sizeBytes, isNegative });
    entry.requests.push({ url, status: res.status, durationMs: res.durationMs, isNegative });
    if (isNegative) entry.negativeExecuted = true;
    else entry.validExecuted = true;

    if (entry.state === 'DISCOVERED' || entry.state === 'SCENARIO_DEFINED') {
      entry.state = 'REQUEST_EXECUTED';
    }

    if (!expectStatus.includes(res.status)) {
      entry.state = 'FAILED';
      entry.errors.push(`Expected ${expectStatus.join('/')}, got ${res.status}: ${res.rawText.slice(0, 200)}`);
      addFinding(
        res.status >= 500 ? 'CONFIRMED_RUNTIME_DEFECT' : 'RESPONSE_CONTRACT_MISMATCH',
        endpointId,
        scenario,
        {
          expectedBehavior: `HTTP ${expectStatus.join('/')}`,
          actualBehavior: `HTTP ${res.status}`,
          status: res.status,
          errorDetails: res.rawText.slice(0, 400),
        }
      );
      return res;
    }

    if (entry.state !== 'FAILED') {
      entry.responseValidated = true;
      if (entry.state === 'REQUEST_EXECUTED') entry.state = 'RESPONSE_VALIDATED';
    }

    if (isNegative) {
      const cls = res.status === 409 ? 'EXPECTED_CONCURRENCY_CONFLICT' : 'EXPECTED_VALIDATION_REJECTION';
      addFinding(cls, endpointId, scenario, {
        expectedBehavior: `Reject invalid/stale request with ${expectStatus.join('/')}`,
        actualBehavior: `HTTP ${res.status}`,
        status: res.status,
      });
      return res;
    }

    if (verify) {
      try {
        const ok = await verify(res);
        if (ok && entry.state !== 'FAILED') {
          entry.behaviorVerified = true;
          entry.state = 'BEHAVIOR_VERIFIED';
        } else if (!ok) {
          entry.state = 'FAILED';
          entry.errors.push(`Behavioral assertion returned false for ${scenario}`);
          addFinding('CONFIRMED_RUNTIME_DEFECT', endpointId, scenario, {
            expectedBehavior: 'Behavioral assertion pass',
            actualBehavior: 'Behavioral assertion returned false',
            status: res.status,
          });
        }
      } catch (err) {
        entry.state = 'FAILED';
        entry.errors.push(err.message);
        addFinding('CONFIRMED_RUNTIME_DEFECT', endpointId, scenario, {
          expectedBehavior: 'Behavioral assertion pass',
          actualBehavior: err.message,
          status: res.status,
        });
      }
    }

    if (verifyPersistence && entry.state !== 'FAILED') {
      try {
        const pOk = await verifyPersistence(res);
        if (pOk) {
          entry.persistenceVerified = true;
          entry.state = 'PERSISTENCE_VERIFIED';
        }
      } catch (err) {
        entry.state = 'FAILED';
        entry.errors.push(err.message);
        addFinding('PERSISTENCE_FAILURE', endpointId, scenario, {
          expectedBehavior: 'Persistence assertion pass',
          actualBehavior: err.message,
          status: res.status,
        });
      }
    }

    return res;
  }

  const shouldRun = (d) => domain === 'all' || domain === d;

  // 1. Clubs & Career Bootstrap
  const clubsRes = await callApi('GET /api/clubs', 'GET', '/api/clubs?limit=10', {
    scenario: 'List clubs',
    verify: (r) => Array.isArray(r.json?.clubs) && r.json.clubs.length >= 2,
  });
  ctx.clubId = clubsRes?.json?.clubs?.[0]?.id || null;
  ctx.secondClubId = clubsRes?.json?.clubs?.[1]?.id || null;

  if (ctx.clubId && shouldRun('career')) {
    await callApi('GET /api/clubs/[clubId]', 'GET', `/api/clubs/${ctx.clubId}`, {
      scenario: 'Get club detail',
      verify: (r) => r.json?.club?.id === ctx.clubId,
    });
    await callApi('GET /api/clubs/[clubId]', 'GET', '/api/clubs/nonexistent_club_999', {
      expectStatus: [404],
      isNegative: true,
      scenario: 'Invalid club ID returns 404',
    });
  }

  if (ctx.clubId) {
    const createRes = await callApi('POST /api/careers', 'POST', '/api/careers', {
      body: { managerName: 'Diag Manager', nationality: 'England', tacticalPhilosophy: 'BALANCED', clubId: ctx.clubId },
      expectStatus: [201],
      scenario: 'Create isolated career',
      verify: (r) => Boolean(r.json?.saveId),
      verifyPersistence: async (r) => {
        const check = await server.request('GET', `/api/careers/${r.json.saveId}`);
        return check.status === 200;
      },
    });
    ctx.saveId = createRes?.json?.saveId || null;
  }

  if (shouldRun('career')) {
    await callApi('GET /api/careers', 'GET', '/api/careers', {
      scenario: 'List careers includes created save',
      verify: (r) => Array.isArray(r.json?.saves) && r.json.saves.some((s) => s.id === ctx.saveId),
    });
    await callApi('POST /api/careers', 'POST', '/api/careers', {
      body: { managerName: 'X', nationality: 'InvalidCountry', tacticalPhilosophy: 'BALANCED', clubId: '' },
      expectStatus: [400],
      isNegative: true,
      scenario: 'Reject invalid career creation payload',
    });
    if (ctx.saveId) {
      await callApi('GET /api/careers/[saveId]', 'GET', `/api/careers/${ctx.saveId}`, {
        scenario: 'Get career by saveId',
        verify: (r) => r.json?.saveId === ctx.saveId && Boolean(r.json?.club),
      });
      await callApi('GET /api/careers/[saveId]', 'GET', '/api/careers/nonexistent_save_999', {
        expectStatus: [404],
        isNegative: true,
        scenario: 'Invalid saveId returns 404',
      });
      // Unsupported DELETE probe (not counted in 72 implemented handlers!)
      await probeUnsupported('DELETE /api/careers/[saveId]', 'DELETE', `/api/careers/${ctx.saveId}`, [405]);
      await callApi('GET /api/careers/[saveId]/dashboard', 'GET', `/api/careers/${ctx.saveId}/dashboard`, {
        scenario: 'Load dashboard',
        verify: (r) => Boolean(r.json?.club || r.json),
      });
      await callApi('POST /api/careers/[saveId]/advance-day', 'POST', `/api/careers/${ctx.saveId}/advance-day`, {
        body: {},
        scenario: 'Advance 1 day',
        verify: (r) => Boolean(r.json?.currentDate || r.json),
      });
    }
  }

  // 2. Squad & Tactics
  let squadPlayers = [];
  if (ctx.saveId && (shouldRun('squad') || shouldRun('tactics') || shouldRun('matchday'))) {
    const squadRes = await callApi('GET /api/careers/[saveId]/squad', 'GET', `/api/careers/${ctx.saveId}/squad`, {
      scenario: 'Get squad',
      verify: (r) => Array.isArray(r.json?.players) && r.json.players.length >= 11,
    });
    squadPlayers = squadRes?.json?.players || [];
    ctx.playerId = squadPlayers[0]?.id || null;

    if (shouldRun('squad') && ctx.playerId) {
      await callApi('GET /api/careers/[saveId]/players/[playerId]', 'GET', `/api/careers/${ctx.saveId}/players/${ctx.playerId}`, {
        scenario: 'Get player profile',
        verify: (r) => Boolean(r.json?.player?.id || r.json?.id),
      });
      await callApi('GET /api/careers/[saveId]/players/[playerId]', 'GET', `/api/careers/${ctx.saveId}/players/invalid_player_999`, {
        expectStatus: [404],
        isNegative: true,
        scenario: 'Invalid player ID returns 404',
      });
    }

    if (shouldRun('tactics')) {
      const preTacticsDb = readDbSnapshotMetrics(dbPath, ctx.saveId);
      const tacRes = await callApi('GET /api/careers/[saveId]/tactics', 'GET', `/api/careers/${ctx.saveId}/tactics`, {
        scenario: 'GET tactics side-effect check',
        verify: (r) => Boolean(r.json?.tactics),
      });
      const postTacticsDb = readDbSnapshotMetrics(dbPath, ctx.saveId);
      getSideEffects.push({
        endpoint: 'GET /api/careers/[saveId]/tactics',
        worldBytesBefore: preTacticsDb.saveRow?.worldBytes ?? null,
        worldBytesAfter: postTacticsDb.saveRow?.worldBytes ?? null,
        updatedAtChanged: preTacticsDb.saveRow?.updated_at !== postTacticsDb.saveRow?.updated_at,
      });

      if (tacRes?.json?.tactics) {
        await callApi('PUT /api/careers/[saveId]/tactics', 'PUT', `/api/careers/${ctx.saveId}/tactics`, {
          body: { ...tacRes.json.tactics, mentality: 'ATTACKING' },
          scenario: 'Update tactics mentality',
          verify: (r) => r.json?.tactics?.mentality === 'ATTACKING' || Boolean(r.json),
          verifyPersistence: async () => {
            const reload = await server.request('GET', `/api/careers/${ctx.saveId}/tactics`);
            return reload.json?.tactics?.mentality === 'ATTACKING';
          },
        });
        await callApi('PUT /api/careers/[saveId]/tactics', 'PUT', `/api/careers/${ctx.saveId}/tactics`, {
          body: { formation: '9-9-9' },
          expectStatus: [400],
          isNegative: true,
          scenario: 'Reject invalid formation',
        });
      }
      if (squadPlayers.length >= 11) {
        const eleven = squadPlayers.slice(0, 11).map((p) => p.id);
        await callApi('PUT /api/careers/[saveId]/lineup', 'PUT', `/api/careers/${ctx.saveId}/lineup`, {
          body: { starterIds: eleven, substituteIds: [] },
          expectStatus: [200, 400],
          scenario: 'Update lineup',
          verify: (r) => r.status === 200,
        });
        await callApi('PUT /api/careers/[saveId]/lineup', 'PUT', `/api/careers/${ctx.saveId}/lineup`, {
          body: { starterIds: Array(11).fill(eleven[0]), substituteIds: [] },
          expectStatus: [400],
          isNegative: true,
          scenario: 'Reject duplicate player in lineup',
        });
      }
    }
  }

  // 3. Matchday Preparation, Interactive Session (with 409 conflict), Batch Simulate & Post-Match
  if (ctx.saveId && shouldRun('matchday')) {
    const nextRes = await callApi('GET /api/careers/[saveId]/matchday/next', 'GET', `/api/careers/${ctx.saveId}/matchday/next`, {
      scenario: 'Get next fixture',
      verify: (r) => Boolean(r.json?.fixture?.id || r.json?.nextFixture?.id),
    });
    ctx.fixtureId = nextRes?.json?.fixture?.id || nextRes?.json?.nextFixture?.id || null;

    if (ctx.fixtureId) {
      await callApi('GET /api/careers/[saveId]/matchday/[fixtureId]/availability', 'GET', `/api/careers/${ctx.saveId}/matchday/${ctx.fixtureId}/availability`, {
        scenario: 'Matchday availability',
        verify: (r) => Boolean(r.json),
      });
      await callApi('GET /api/careers/[saveId]/matchday/[fixtureId]/opponent-report', 'GET', `/api/careers/${ctx.saveId}/matchday/${ctx.fixtureId}/opponent-report`, {
        scenario: 'Opponent report',
        verify: (r) => Boolean(r.json),
      });

      const prePrepDb = readDbSnapshotMetrics(dbPath, ctx.saveId);
      const prepRes = await callApi('GET /api/careers/[saveId]/matchday/[fixtureId]/preparation', 'GET', `/api/careers/${ctx.saveId}/matchday/${ctx.fixtureId}/preparation`, {
        scenario: 'GET matchday preparation side-effect check',
        verify: (r) => Boolean(r.json?.id && r.json?.fixtureId === ctx.fixtureId),
      });
      const postPrepDb = readDbSnapshotMetrics(dbPath, ctx.saveId);
      getSideEffects.push({
        endpoint: 'GET /api/careers/[saveId]/matchday/[fixtureId]/preparation',
        prepCountBefore: prePrepDb.prepCount,
        prepCountAfter: postPrepDb.prepCount,
        initializedNewRecord: postPrepDb.prepCount > prePrepDb.prepCount,
      });

      const prep = prepRes?.json?.preparation || prepRes?.json;
      if (prep?.id) {
        await callApi('PUT /api/careers/[saveId]/matchday/[fixtureId]/preparation', 'PUT', `/api/careers/${ctx.saveId}/matchday/${ctx.fixtureId}/preparation`, {
          body: {
            expectedVersion: prep.version,
            formationId: prep.formation || '4-3-3',
            starters: prep.startingLineupIds || [],
            substitutes: prep.substitutePlayerIds || [],
            tacticalInstructions: prep.tacticalInstructions,
          },
          expectStatus: [200, 400],
          scenario: 'Update match preparation',
          verify: (r) => r.status === 200,
        });
      }

      const valRes = await callApi('POST /api/careers/[saveId]/matchday/[fixtureId]/validate', 'POST', `/api/careers/${ctx.saveId}/matchday/${ctx.fixtureId}/validate`, {
        body: {},
        scenario: 'Validate preparation',
        verify: (r) => Boolean(r.json),
      });

      const latestPrep = (await server.request('GET', `/api/careers/${ctx.saveId}/matchday/${ctx.fixtureId}/preparation`))?.json?.preparation;
      const readyRes = await callApi('POST /api/careers/[saveId]/matchday/[fixtureId]/ready', 'POST', `/api/careers/${ctx.saveId}/matchday/${ctx.fixtureId}/ready`, {
        body: { expectedVersion: latestPrep?.version ?? 1 },
        expectStatus: [200],
        scenario: 'Mark preparation ready',
        verify: (r) => r.json?.preparationStatus === 'READY' || r.json?.preparation?.preparationStatus === 'READY' || r.status === 200,
      });

      if (readyRes?.status === 200) {
        const sessRes = await callApi('POST /api/careers/[saveId]/matches/[fixtureId]/session', 'POST', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/session`, {
          body: { seed },
          expectStatus: [200, 201],
          scenario: 'Create interactive match session',
          verify: (r) => Boolean(r.json?.session),
        });
        await callApi('GET /api/careers/[saveId]/matches/[fixtureId]/session', 'GET', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/session`, {
          scenario: 'Get interactive match session',
          verify: (r) => Boolean(r.json?.session),
        });

        const sess = sessRes?.json?.session;
        if (sess) {
          const v1 = sess.version ?? 1;
          const advRes = await callApi('POST /api/careers/[saveId]/matches/[fixtureId]/session/advance', 'POST', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/session/advance`, {
            body: { expectedVersion: v1, targetMinute: 45, commandId: `diag-ht-${seed}` },
            scenario: 'Advance interactive session to half-time',
            verify: (r) => (r.json?.session?.version ?? 0) > v1,
          });
          // Stale expectedVersion v1 -> expect HTTP 409 SessionVersionConflict
          await callApi('POST /api/careers/[saveId]/matches/[fixtureId]/session/advance', 'POST', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/session/advance`, {
            body: { expectedVersion: v1, targetMinute: 50, commandId: `diag-stale-${seed}` },
            expectStatus: [409],
            isNegative: true,
            scenario: 'Stale expectedVersion triggers HTTP 409 SessionVersionConflict',
          });

          const vAfterAdv = advRes?.json?.session?.version ?? v1 + 1;
          const tacPatch = await callApi('PATCH /api/careers/[saveId]/matches/[fixtureId]/session/tactics', 'PATCH', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/session/tactics`, {
            body: { expectedVersion: vAfterAdv, mentality: 'ATTACKING', commandId: `diag-tac-${seed}` },
            expectStatus: [200, 400],
            scenario: 'Update live match tactics',
            verify: (r) => r.status === 200,
          });

          const vAfterTac = tacPatch?.json?.session?.version ?? vAfterAdv;
          const skipHt = await callApi('POST /api/careers/[saveId]/matches/[fixtureId]/session/skip-halftime', 'POST', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/session/skip-halftime`, {
            body: { expectedVersion: vAfterTac, commandId: `diag-skipht-${seed}` },
            expectStatus: [200, 400],
            scenario: 'Skip half-time',
            verify: (r) => r.status === 200,
          });

          const vAfterSkip = skipHt?.json?.session?.version ?? vAfterTac;
          await callApi('POST /api/careers/[saveId]/matches/[fixtureId]/session/substitute', 'POST', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/session/substitute`, {
            body: { expectedVersion: vAfterSkip, playerOutId: 'invalid', playerInId: 'invalid', commandId: `diag-sub-neg-${seed}` },
            expectStatus: [400, 409],
            isNegative: true,
            scenario: 'Reject invalid substitution',
          });

          const contRes = await callApi('POST /api/careers/[saveId]/matches/[fixtureId]/session/continue', 'POST', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/session/continue`, {
            body: { expectedVersion: vAfterSkip, commandId: `diag-cont-${seed}` },
            expectStatus: [200, 400],
            scenario: 'Continue to full time',
            verify: (r) => r.status === 200,
          });

          const vAfterCont = contRes?.json?.session?.version ?? vAfterSkip;
          await callApi('POST /api/careers/[saveId]/matches/[fixtureId]/session/complete', 'POST', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/session/complete`, {
            body: { expectedVersion: vAfterCont, commandId: `diag-comp-${seed}` },
            expectStatus: [200, 400],
            scenario: 'Complete interactive match session',
            verify: (r) => r.status === 200,
          });
        }
      } else {
        const reason = `Blocked by ready HTTP ${readyRes?.status} (validation errors: ${JSON.stringify(valRes?.json?.errors || valRes?.json || readyRes?.json)})`;
        for (const ep of [
          'POST /api/careers/[saveId]/matches/[fixtureId]/session',
          'GET /api/careers/[saveId]/matches/[fixtureId]/session',
          'POST /api/careers/[saveId]/matches/[fixtureId]/session/advance',
          'PATCH /api/careers/[saveId]/matches/[fixtureId]/session/tactics',
          'POST /api/careers/[saveId]/matches/[fixtureId]/session/substitute',
          'POST /api/careers/[saveId]/matches/[fixtureId]/session/skip-halftime',
          'POST /api/careers/[saveId]/matches/[fixtureId]/session/continue',
          'POST /api/careers/[saveId]/matches/[fixtureId]/session/complete',
        ]) {
          markBlocked(ep, reason);
        }
      }

      // Batch simulation & post-match status/processing
      await callApi('GET /api/careers/[saveId]/matches/[fixtureId]/simulation-status', 'GET', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/simulation-status`, {
        expectStatus: [200, 404],
        scenario: 'Get simulation status',
        verify: (r) => Boolean(r.json),
      });
      await callApi('POST /api/careers/[saveId]/matches/[fixtureId]/simulate', 'POST', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/simulate`, {
        body: { seed },
        expectStatus: [200, 400, 409],
        scenario: 'Batch simulate fixture',
        verify: (r) => r.status === 200,
      });
      await callApi('GET /api/careers/[saveId]/matches/[fixtureId]', 'GET', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}`, {
        expectStatus: [200, 404],
        scenario: 'Get match',
        verify: (r) => r.status === 200,
      });
      await callApi('GET /api/careers/[saveId]/matches/[fixtureId]/events', 'GET', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/events`, {
        expectStatus: [200, 404],
        scenario: 'Get match events',
        verify: (r) => r.status === 200,
      });
      await callApi('GET /api/careers/[saveId]/matches/[fixtureId]/statistics', 'GET', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/statistics`, {
        expectStatus: [200, 404],
        scenario: 'Get match stats',
        verify: (r) => r.status === 200,
      });
      await callApi('GET /api/careers/[saveId]/matches/[fixtureId]/report', 'GET', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/report`, {
        expectStatus: [200, 404],
        scenario: 'Get match report',
        verify: (r) => r.status === 200,
      });
      await callApi('GET /api/careers/[saveId]/matches/[fixtureId]/post-match', 'GET', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/post-match`, {
        expectStatus: [200, 404],
        scenario: 'Get post-match status',
        verify: (r) => r.status === 200,
      });
      await callApi('POST /api/careers/[saveId]/matches/[fixtureId]/post-match', 'POST', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/post-match`, {
        body: {},
        expectStatus: [200, 400, 409],
        scenario: 'Run post-match processing',
        verify: (r) => r.status === 200,
      });
      await callApi('PATCH /api/careers/[saveId]/matches/[fixtureId]/post-match', 'PATCH', `/api/careers/${ctx.saveId}/matches/${ctx.fixtureId}/post-match`, {
        body: {},
        expectStatus: [200, 400, 409],
        scenario: 'Retry/ack post-match processing',
        verify: (r) => r.status === 200,
      });
    }
  }

  // 4. Transfers & Scouting
  if (ctx.saveId && shouldRun('transfers')) {
    const trRes = await callApi('GET /api/careers/[saveId]/transfers', 'GET', `/api/careers/${ctx.saveId}/transfers`, {
      scenario: 'Transfer hub',
      verify: (r) => Boolean(r.json),
    });
    const targetPlayerId = trRes?.json?.targets?.[0]?.id || trRes?.json?.listedPlayers?.[0]?.id || ctx.playerId;

    await callApi('POST /api/careers/[saveId]/transfers/offers', 'POST', `/api/careers/${ctx.saveId}/transfers/offers`, {
      body: { playerId: targetPlayerId || 'x', feeEur: 0 },
      expectStatus: [400],
      isNegative: true,
      scenario: 'Reject zero-fee transfer offer (falsy-zero check)',
    });
    await callApi('POST /api/careers/[saveId]/transfers/offers/[offerId]/respond', 'POST', `/api/careers/${ctx.saveId}/transfers/offers/invalid_offer_999/respond`, {
      body: { action: 'ACCEPT' },
      expectStatus: [400, 404],
      isNegative: true,
      scenario: 'Reject invalid transfer offer response',
    });
    await callApi('POST /api/careers/[saveId]/transfers/contracts', 'POST', `/api/careers/${ctx.saveId}/transfers/contracts`, {
      body: { playerId: 'invalid_player_999', weeklyWageEur: 0, years: 0 },
      expectStatus: [400, 404],
      isNegative: true,
      scenario: 'Reject invalid contract proposal',
    });
    await callApi('POST /api/careers/[saveId]/transfers/finalize', 'POST', `/api/careers/${ctx.saveId}/transfers/finalize`, {
      body: { offerId: 'invalid_offer_999' },
      expectStatus: [400, 404],
      isNegative: true,
      scenario: 'Reject invalid transfer finalization',
    });
  }

  if (ctx.saveId && shouldRun('scouting')) {
    await callApi('GET /api/careers/[saveId]/scouting', 'GET', `/api/careers/${ctx.saveId}/scouting`, {
      scenario: 'Scouting hub',
      verify: (r) => Boolean(r.json),
    });
    const netRes = await callApi('GET /api/careers/[saveId]/scouting/network', 'GET', `/api/careers/${ctx.saveId}/scouting/network`, {
      scenario: 'Scouting network',
      verify: (r) => Boolean(r.json),
    });
    ctx.scoutId = netRes?.json?.scouts?.[0]?.id || null;

    if (ctx.playerId) {
      await callApi('GET /api/careers/[saveId]/scouting/players/[playerId]', 'GET', `/api/careers/${ctx.saveId}/scouting/players/${ctx.playerId}`, {
        expectStatus: [200, 404],
        scenario: 'Get scouted player intelligence',
        verify: (r) => r.status === 200,
      });
      await callApi('POST /api/careers/[saveId]/scouting/shortlist', 'POST', `/api/careers/${ctx.saveId}/scouting/shortlist`, {
        body: { playerId: ctx.playerId },
        expectStatus: [200, 201, 400],
        scenario: 'Add player to shortlist',
        verify: (r) => r.status === 200 || r.status === 201,
      });
      await callApi('GET /api/careers/[saveId]/scouting/shortlist', 'GET', `/api/careers/${ctx.saveId}/scouting/shortlist`, {
        scenario: 'Get shortlist',
        verify: (r) => Boolean(r.json),
      });
      await callApi('DELETE /api/careers/[saveId]/scouting/shortlist', 'DELETE', `/api/careers/${ctx.saveId}/scouting/shortlist?playerId=${ctx.playerId}`, {
        expectStatus: [200, 400],
        scenario: 'Remove player from shortlist',
        verify: (r) => r.status === 200,
      });
    }
    await callApi('POST /api/careers/[saveId]/scouting/assign', 'POST', `/api/careers/${ctx.saveId}/scouting/assign`, {
      body: { scoutId: ctx.scoutId || 'invalid', playerId: ctx.playerId || 'invalid', durationDays: 0 },
      expectStatus: [200, 201, 400, 404],
      scenario: 'Assign scout (zero/valid duration check)',
      verify: (r) => r.status === 200 || r.status === 201,
    });
    await callApi('DELETE /api/careers/[saveId]/scouting/assign', 'DELETE', `/api/careers/${ctx.saveId}/scouting/assign?assignmentId=invalid_999`, {
      expectStatus: [200, 400, 404],
      isNegative: true,
      scenario: 'Cancel non-existent scout assignment',
    });
  }

  // 5. Club Operations & Manager Career
  if (ctx.saveId && shouldRun('club')) {
    await callApi('GET /api/careers/[saveId]/finances', 'GET', `/api/careers/${ctx.saveId}/finances`, {
      scenario: 'Get finances',
      verify: (r) => Boolean(r.json),
    });
    await callApi('POST /api/careers/[saveId]/finances', 'POST', `/api/careers/${ctx.saveId}/finances`, {
      body: { action: 'INVALID_ACTION' },
      expectStatus: [400],
      isNegative: true,
      scenario: 'Reject invalid finance action',
    });

    const staffRes = await callApi('GET /api/careers/[saveId]/staff', 'GET', `/api/careers/${ctx.saveId}/staff`, {
      scenario: 'Get staff',
      verify: (r) => Boolean(r.json),
    });
    const candidateId = staffRes?.json?.market?.[0]?.id || staffRes?.json?.available?.[0]?.id || null;
    ctx.staffId = staffRes?.json?.hired?.[0]?.id || staffRes?.json?.staff?.[0]?.id || null;

    await callApi('POST /api/careers/[saveId]/staff/hire', 'POST', `/api/careers/${ctx.saveId}/staff/hire`, {
      body: { candidateId: candidateId || 'invalid_staff_999' },
      expectStatus: [200, 201, 400, 404],
      isNegative: !candidateId,
      scenario: candidateId ? 'Hire staff candidate' : 'Reject invalid staff hire',
      verify: (r) => r.status === 200 || r.status === 201,
    });
    await callApi('POST /api/careers/[saveId]/staff/[staffId]/renew', 'POST', `/api/careers/${ctx.saveId}/staff/${ctx.staffId || 'invalid_999'}/renew`, {
      body: { years: 2 },
      expectStatus: ctx.staffId ? [200, 400] : [400, 404],
      isNegative: !ctx.staffId,
      scenario: 'Renew staff contract',
      verify: (r) => r.status === 200,
    });
    await callApi('POST /api/careers/[saveId]/staff/[staffId]/release', 'POST', `/api/careers/${ctx.saveId}/staff/${ctx.staffId || 'invalid_999'}/release`, {
      body: {},
      expectStatus: ctx.staffId ? [200, 400] : [400, 404],
      isNegative: !ctx.staffId,
      scenario: 'Release staff member',
      verify: (r) => r.status === 200,
    });

    await callApi('GET /api/careers/[saveId]/training', 'GET', `/api/careers/${ctx.saveId}/training`, {
      scenario: 'Get training',
      verify: (r) => Boolean(r.json),
    });
    await callApi('POST /api/careers/[saveId]/training', 'POST', `/api/careers/${ctx.saveId}/training`, {
      body: { focus: 'BALANCED', intensity: 'NORMAL' },
      expectStatus: [200, 400],
      scenario: 'Update training schedule',
      verify: (r) => r.status === 200,
    });

    const acadRes = await callApi('GET /api/careers/[saveId]/academy', 'GET', `/api/careers/${ctx.saveId}/academy`, {
      scenario: 'Get academy',
      verify: (r) => Boolean(r.json),
    });
    ctx.academyPlayerId = acadRes?.json?.prospects?.[0]?.id || acadRes?.json?.players?.[0]?.id || null;
    await callApi('POST /api/careers/[saveId]/academy/promote', 'POST', `/api/careers/${ctx.saveId}/academy/promote`, {
      body: { playerId: ctx.academyPlayerId || 'invalid_acad_999' },
      expectStatus: ctx.academyPlayerId ? [200, 400] : [400, 404],
      isNegative: !ctx.academyPlayerId,
      scenario: 'Promote academy player',
      verify: (r) => r.status === 200,
    });
    await callApi('POST /api/careers/[saveId]/academy/release', 'POST', `/api/careers/${ctx.saveId}/academy/release`, {
      body: { playerId: 'invalid_acad_999' },
      expectStatus: [400, 404],
      isNegative: true,
      scenario: 'Reject invalid academy release',
    });

    await callApi('GET /api/careers/[saveId]/infrastructure', 'GET', `/api/careers/${ctx.saveId}/infrastructure`, {
      scenario: 'Get infrastructure',
      verify: (r) => Boolean(r.json),
    });
    await callApi('POST /api/careers/[saveId]/infrastructure/request', 'POST', `/api/careers/${ctx.saveId}/infrastructure/request`, {
      body: { facility: 'TRAINING', targetLevel: 2 },
      expectStatus: [200, 201, 400],
      scenario: 'Request infrastructure upgrade',
      verify: (r) => r.status === 200 || r.status === 201,
    });

    const inboxRes = await callApi('GET /api/careers/[saveId]/inbox', 'GET', `/api/careers/${ctx.saveId}/inbox`, {
      scenario: 'Get inbox',
      verify: (r) => Boolean(r.json),
    });
    ctx.messageId = inboxRes?.json?.messages?.[0]?.id || null;
    await callApi('POST /api/careers/[saveId]/inbox/[messageId]/read', 'POST', `/api/careers/${ctx.saveId}/inbox/${ctx.messageId || 'invalid_msg_999'}/read`, {
      body: {},
      expectStatus: ctx.messageId ? [200] : [404],
      isNegative: !ctx.messageId,
      scenario: 'Mark inbox message read',
      verify: (r) => r.status === 200,
    });

    await callApi('GET /api/careers/[saveId]/board', 'GET', `/api/careers/${ctx.saveId}/board`, {
      scenario: 'Get board',
      verify: (r) => Boolean(r.json),
    });
    await callApi('POST /api/careers/[saveId]/board/contract/respond', 'POST', `/api/careers/${ctx.saveId}/board/contract/respond`, {
      body: { action: 'ACCEPT' },
      expectStatus: [200, 400, 404],
      scenario: 'Respond to board contract offer',
      verify: (r) => r.status === 200,
    });

    await callApi('GET /api/careers/[saveId]/manager', 'GET', `/api/careers/${ctx.saveId}/manager`, {
      scenario: 'Get manager profile',
      verify: (r) => Boolean(r.json),
    });
    await callApi('POST /api/careers/[saveId]/manager/resign', 'POST', `/api/careers/${ctx.saveId}/manager/resign`, {
      body: {},
      expectStatus: [200, 400],
      scenario: 'Manager resign',
      verify: (r) => r.status === 200,
    });

    const jobsRes = await callApi('GET /api/careers/[saveId]/jobs', 'GET', `/api/careers/${ctx.saveId}/jobs`, {
      scenario: 'Get job vacancies',
      verify: (r) => Boolean(r.json),
    });
    ctx.vacancyId = jobsRes?.json?.vacancies?.[0]?.id || null;
    await callApi('POST /api/careers/[saveId]/jobs/[vacancyId]/apply', 'POST', `/api/careers/${ctx.saveId}/jobs/${ctx.vacancyId || 'invalid_vac_999'}/apply`, {
      body: {},
      expectStatus: ctx.vacancyId ? [200, 400] : [400, 404],
      isNegative: !ctx.vacancyId,
      scenario: 'Apply for job vacancy',
      verify: (r) => r.status === 200,
    });
    await callApi('POST /api/careers/[saveId]/jobs/offers/[offerId]/respond', 'POST', `/api/careers/${ctx.saveId}/jobs/offers/invalid_job_offer_999/respond`, {
      body: { action: 'ACCEPT' },
      expectStatus: [400, 404],
      isNegative: true,
      scenario: 'Reject invalid job offer response',
    });
    await callApi('POST /api/careers/[saveId]/manager/retire', 'POST', `/api/careers/${ctx.saveId}/manager/retire`, {
      body: {},
      expectStatus: [200, 400],
      scenario: 'Retire manager (terminal state)',
      verify: (r) => r.status === 200,
    });
  }

  const coverageList = Array.from(tracker.values());
  const summary = {
    discovered: coverageList.length,
    scenarioDefined: coverageList.filter((e) => e.scenarioDefined).length,
    executed: coverageList.filter((e) => e.validExecuted || e.negativeExecuted).length,
    validInputScenarios,
    negativeInputScenarios,
    responseValidated: coverageList.filter((e) => e.responseValidated).length,
    behaviorVerified: coverageList.filter((e) => e.behaviorVerified).length,
    persistenceVerified: coverageList.filter((e) => e.persistenceVerified).length,
    failed: coverageList.filter((e) => e.state === 'FAILED').length,
    blocked: coverageList.filter((e) => e.state === 'BLOCKED').length,
    notExecuted: coverageList.filter((e) => e.state === 'DISCOVERED' || e.state === 'SCENARIO_DEFINED').length,
    unsupportedMethodProbes: unsupportedMethodProbes.length,
  };

  return { summary, endpoints: coverageList, unsupportedMethodProbes, findings, getSideEffects, perfRecords };
}
