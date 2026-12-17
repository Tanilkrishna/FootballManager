import * as crypto from 'node:crypto';
import {
  InteractiveMatchSession,
  MatchIntelligenceEngine,
  PreMatchValidator,
  RecoveryEngine,
  CompetitionConfigRegistry,
} from '@fbm/engine';
import type {
  AIInMatchCallbacks,
  DetailedMatchEvent,
  DetailedMatchResult,
  GroupedSubstitutionItem,
  InteractiveMatchSnapshot,
  MatchCompetitionRules,
  MatchIntelligenceReport,
  SerializedInteractiveMatchSession,
  SimPlayer,
  TacticalDecisionContext,
  TacticalSetup,
  TeamLineup,
} from '@fbm/engine';
import { worldRepository, ConcurrencyConflictError } from '../db/client.ts';
import { CareerService } from './career.service.ts';
import { MatchdayService } from './matchday.service.ts';

export interface InteractiveSessionResponse {
  exists: boolean;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED' | 'NOT_STARTED';
  sessionVersion: number;
  baseWorldVersion: number;
  humanClubId: string;
  snapshot: InteractiveMatchSnapshot | null;
  intelligence: MatchIntelligenceReport | null;
  newEvents?: DetailedMatchEvent[];
  completedResult?: DetailedMatchResult | null;
}

function safeJsonStringify(obj: any): string {
  return JSON.stringify(obj, (_key, value) =>
    typeof value === 'bigint' ? Number(value) : value
  );
}

function hashRequestPayload(op: string, payload: unknown): string {
  return crypto
    .createHash('sha256')
    .update(`${op}:${JSON.stringify(payload ?? {})}`)
    .digest('hex');
}

async function checkIdempotentRequest(
  saveId: string,
  fixtureId: string,
  requestId: string | undefined,
  op: string,
  payload: unknown
): Promise<InteractiveSessionResponse | null> {
  if (!requestId) return null;
  const existing = await worldRepository.loadSessionRequest(saveId, fixtureId, requestId);
  if (!existing) return null;
  const incomingHash = hashRequestPayload(op, payload);
  if (existing.payloadHash !== incomingHash) {
    throw new ConcurrencyConflictError(
      `DuplicateRequestIdPayloadMismatch: Request ID "${requestId}" was already used with a different payload.`
    );
  }
  return JSON.parse(existing.responseJson) as InteractiveSessionResponse;
}

async function persistIdempotentResponse(
  saveId: string,
  fixtureId: string,
  requestId: string | undefined,
  op: string,
  payload: unknown,
  response: InteractiveSessionResponse
): Promise<InteractiveSessionResponse> {
  if (!requestId) return response;
  await worldRepository.saveSessionRequest(
    saveId,
    fixtureId,
    requestId,
    hashRequestPayload(op, payload),
    JSON.stringify(response)
  );
  return response;
}

export class InteractiveMatchService {
  /**
   * Read-only inspection of an interactive match session (never mutates or creates state).
   */
  public static async inspectSession(
    saveId: string,
    fixtureId: string
  ): Promise<InteractiveSessionResponse> {
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    const managedClubId = CareerService.requireClubId(metadata);

    const record = await worldRepository.loadMatchSession(saveId, fixtureId);
    if (!record) {
      const sim = await worldRepository.loadMatchSimulation(saveId, fixtureId);
      if (sim && sim.status === 'COMPLETED') {
        const parsed = JSON.parse(sim.payloadJson) as DetailedMatchResult;
        return {
          exists: false,
          status: 'COMPLETED',
          sessionVersion: 0,
          baseWorldVersion: metadata.version ?? 1,
          humanClubId: managedClubId,
          snapshot: null,
          intelligence: null,
          completedResult: parsed,
        };
      }
      return {
        exists: false,
        status: 'NOT_STARTED',
        sessionVersion: 0,
        baseWorldVersion: metadata.version ?? 1,
        humanClubId: managedClubId,
        snapshot: null,
        intelligence: null,
      };
    }

    const session = InteractiveMatchSession.deserialize(
      JSON.parse(record.payloadJson) as SerializedInteractiveMatchSession
    );
    const snapshot = session.getSnapshot();
    const intelligence = MatchIntelligenceEngine.analyze(snapshot, managedClubId);

    let completedResult: DetailedMatchResult | null = null;
    if (record.status === 'COMPLETED') {
      const sim = await worldRepository.loadMatchSimulation(saveId, fixtureId);
      completedResult = sim ? (JSON.parse(sim.payloadJson) as DetailedMatchResult) : session.toDetailedMatchResult();
    }

    return {
      exists: true,
      status: record.status,
      sessionVersion: record.version,
      baseWorldVersion: record.baseWorldVersion,
      humanClubId: managedClubId,
      snapshot,
      intelligence,
      completedResult,
    };
  }

  /**
   * Starts a new interactive match session or resumes an existing IN_PROGRESS session.
   */
  public static async startOrResumeSession(
    saveId: string,
    fixtureId: string
  ): Promise<InteractiveSessionResponse> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const managedClubId = CareerService.requireClubId(metadata);

    const existing = await worldRepository.loadMatchSession(saveId, fixtureId);
    if (existing) {
      return this.inspectSession(saveId, fixtureId);
    }

    const existingSim = await worldRepository.loadMatchSimulation(saveId, fixtureId);
    if (existingSim && existingSim.status === 'COMPLETED') {
      throw new ConcurrencyConflictError(
        `FixtureAlreadySimulated: Fixture "${fixtureId}" is already completed.`
      );
    }
    if (existingSim && existingSim.status === 'IN_PROGRESS') {
      throw new ConcurrencyConflictError(
        `BatchSimulationInProgress: Cannot start interactive session while batch simulation is in progress.`
      );
    }

    const fixture = world.fixtures.find(f => f.id === fixtureId);
    if (!fixture) {
      throw new Error(`FixtureNotFound: Fixture "${fixtureId}" not found in career "${saveId}".`);
    }
    if (fixture.status !== 'SCHEDULED') {
      throw new Error(`InvalidFixtureStatus: Cannot start session for fixture with status "${fixture.status}".`);
    }

    const isHumanInvolved = fixture.homeClubId === managedClubId || fixture.awayClubId === managedClubId;
    if (!isHumanInvolved) {
      throw new Error(`UnauthorizedFixture: Club "${managedClubId}" is not participating in fixture "${fixtureId}".`);
    }

    const prep = await MatchdayService.getPreparation(saveId, fixtureId);
    if (prep.preparationStatus !== 'READY') {
      throw new Error(
        `PreMatchPreparationNotReady: Match preparation must be marked READY before kickoff (current status: "${prep.preparationStatus}").`
      );
    }

    const validation = PreMatchValidator.validate({
      saveId,
      world,
      fixtureId,
      clubId: managedClubId,
      preparation: prep,
      expectedVersion: prep.version,
    });
    if (!validation.valid) {
      throw new Error(`InvalidLineupState: Lineup validation failed: ${validation.errors.join('; ')}`);
    }

    const homeClub = world.clubs.find(c => c.id === fixture.homeClubId);
    const awayClub = world.clubs.find(c => c.id === fixture.awayClubId);
    const homePlayers = world.players.filter(p => p.clubId === fixture.homeClubId);
    const awayPlayers = world.players.filter(p => p.clubId === fixture.awayClubId);
    const isHumanHome = fixture.homeClubId === managedClubId;

    const managedPlayers = isHumanHome ? homePlayers : awayPlayers;
    const starterMap = new Map(managedPlayers.map(p => [p.id, p]));
    const humanStarters = prep.startingXI
      .map(slot => (slot.playerId ? starterMap.get(slot.playerId) : undefined))
      .filter((p): p is SimPlayer => p !== undefined)
      .map(p => ({ ...p }));
    const humanSubs = prep.substitutePlayerIds
      .map(subId => starterMap.get(subId))
      .filter((p): p is SimPlayer => p !== undefined)
      .map(p => ({ ...p }));
    const humanRoles: Record<string, string> = {};
    const humanAssignedPositions: Record<string, any> = {};
    for (const slot of prep.startingXI) {
      if (slot.playerId && slot.role) {
        humanRoles[slot.playerId] = slot.role;
      }
      if (slot.playerId && slot.assignedPosition) {
        humanAssignedPositions[slot.playerId] = slot.assignedPosition;
      }
    }

    const humanLineup: TeamLineup = {
      clubId: managedClubId,
      clubName: (isHumanHome ? homeClub?.name : awayClub?.name) || 'Managed Club',
      tactics: prep.teamInstructions,
      starters: humanStarters,
      substitutes: humanSubs,
      captainId: prep.captainId,
      viceCaptainId: prep.viceCaptainId,
      roles: humanRoles,
      assignedPositions: humanAssignedPositions,
      setPieces: prep.setPieces,
      tacticalFamiliarity: (world as any).getClubTacticalFamiliarity?.(managedClubId) ?? 75,
    };

    const buildAILineup = (
      clubId: string,
      clubName: string,
      players: SimPlayer[],
      isHome: boolean,
      opponentClubId: string,
      opponentReputation: number
    ): TeamLineup => {
      const manager = world.getManager(clubId);
      if (manager) {
        const congestion = RecoveryEngine.checkCongestion(clubId, new Date(fixture.scheduledDate), world.fixtures);
        const context: TacticalDecisionContext = {
          isHome,
          opponentClubId,
          opponentReputation,
          ownReputation: (isHome ? homeClub?.reputation : awayClub?.reputation) || 75,
          fixtureImportance: 'NORMAL',
          competitionId: fixture.competitionId,
        };
        const { lineup } = manager.prepareMatchSelection(players, context, congestion);
        return {
          ...lineup,
          starters: lineup.starters.map(p => ({ ...p })),
          substitutes: lineup.substitutes.map(p => ({ ...p })),
        };
      }
      return {
        clubId,
        clubName,
        tactics: {
          formation: '4-3-3',
          mentality: 'BALANCED',
          tempo: 'NORMAL',
          pressingIntensity: 'BALANCED',
        },
        starters: players.slice(0, 11).map(p => ({ ...p })),
        substitutes: players.slice(11, 20).map(p => ({ ...p })),
      };
    };

    const homeLineup = isHumanHome
      ? humanLineup
      : buildAILineup(fixture.homeClubId, homeClub?.name || 'Home Club', homePlayers, true, fixture.awayClubId, awayClub?.reputation || 75);
    const awayLineup = isHumanHome
      ? buildAILineup(fixture.awayClubId, awayClub?.name || 'Away Club', awayPlayers, false, fixture.homeClubId, homeClub?.reputation || 75)
      : humanLineup;

    const compConfig = CompetitionConfigRegistry.getConfig(fixture.competitionId, fixture.season);
    const isKnockout = compConfig
      ? compConfig.format === 'KNOCKOUT' || compConfig.format === 'TWO_LEGGED_KNOCKOUT' || Boolean(compConfig.knockoutStages?.length)
      : false;

    const rules: Partial<MatchCompetitionRules> = {
      competitionId: fixture.competitionId,
      season: fixture.season,
      isKnockout,
      allowExtraTime: isKnockout,
      allowPenalties: isKnockout,
      maxSubstitutesBench: compConfig?.maxBenchSubstitutes || (compConfig?.competitionId === 'GB1' ? 9 : 7),
      maxSubstitutionsRegular: compConfig?.maxInMatchSubstitutions || 5,
      maxStoppageWindowsRegular: 3,
      extraTimeAdditionalSub: true,
      extraTimeAdditionalWindow: true,
    };

    const fixtureSeed = (world.seed + (fixture.round || 1) * 73 + (fixture.matchday || 1) * 197) >>> 0;
    const session = InteractiveMatchSession.create(homeLineup, awayLineup, {
      seed: fixtureSeed,
      careerId: saveId,
      fixtureId: fixture.id,
      competitionId: fixture.competitionId,
      season: fixture.season,
      rules,
    });

    const serialized = session.serialize();
    const { record } = await worldRepository.createMatchSessionIfAbsent({
      careerId: saveId,
      fixtureId,
      phase: serialized.phase,
      minute: serialized.minute,
      payloadJson: JSON.stringify(serialized),
      schemaVersion: serialized.schemaVersion,
      engineVersion: serialized.engineVersion,
      baseWorldVersion: version,
    });

    const finalSession = InteractiveMatchSession.deserialize(
      JSON.parse(record.payloadJson) as SerializedInteractiveMatchSession
    );
    const snapshot = finalSession.getSnapshot();

    return {
      exists: true,
      status: record.status,
      sessionVersion: record.version,
      baseWorldVersion: record.baseWorldVersion,
      humanClubId: managedClubId,
      snapshot,
      intelligence: MatchIntelligenceEngine.analyze(snapshot, managedClubId),
    };
  }

  private static async loadForCommand(saveId: string, fixtureId: string) {
    const record = await worldRepository.loadMatchSession(saveId, fixtureId);
    if (!record) {
      throw new Error(`MatchSessionNotFound: No interactive session found for fixture "${fixtureId}".`);
    }
    if (record.status !== 'IN_PROGRESS') {
      throw new ConcurrencyConflictError(
        `MatchSessionNotActive: Session for fixture "${fixtureId}" is "${record.status}".`
      );
    }
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    const session = InteractiveMatchSession.deserialize(
      JSON.parse(record.payloadJson) as SerializedInteractiveMatchSession
    );
    return { record, session, world, metadata };
  }

  private static buildAICallbacks(
    world: any,
    managedClubId: string,
    homeClubId: string,
    awayClubId: string
  ): AIInMatchCallbacks {
    const homeManager = homeClubId !== managedClubId ? world.getManager(homeClubId) : undefined;
    const awayManager = awayClubId !== managedClubId ? world.getManager(awayClubId) : undefined;

    return {
      homeSubDecider: homeManager ? s => homeManager.makeSubstitutionDecision(s) : undefined,
      awaySubDecider: awayManager ? s => awayManager.makeSubstitutionDecision(s) : undefined,
      homeTacticsAdapter: homeManager ? (s, opp) => homeManager.evaluateInMatchAdaptation(s, opp) : undefined,
      awayTacticsAdapter: awayManager ? (s, opp) => awayManager.evaluateInMatchAdaptation(s, opp) : undefined,
    };
  }

  private static async finalizeCompletedSession(
    saveId: string,
    fixtureId: string,
    session: InteractiveMatchSession,
    expectedSessionVersion: number,
    baseWorldVersion: number
  ): Promise<InteractiveSessionResponse> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    if (version !== baseWorldVersion) {
      // Reloaded world has a newer version; verify fixture is still SCHEDULED before applying
      const fixCheck = world.fixtures.find(f => f.id === fixtureId);
      if (!fixCheck || fixCheck.status === 'COMPLETED') {
        throw new ConcurrencyConflictError(
          `FixtureAlreadyCompleted: Fixture "${fixtureId}" was already completed in career world.`
        );
      }
    }

    const result = session.toDetailedMatchResult();
    const fixture = world.fixtures.find(f => f.id === fixtureId);
    if (!fixture) {
      throw new Error(`FixtureNotFound: Fixture "${fixtureId}" not found in career "${saveId}".`);
    }

    const isAbandoned = result.status === 'ABANDONED';
    fixture.homeScore = result.homeScore;
    fixture.awayScore = result.awayScore;
    fixture.status = isAbandoned ? 'ABANDONED' : 'COMPLETED';
    fixture.matchEventsJson = JSON.stringify(result.events);
    if (result.extraTimePlayed) fixture.extraTime = true;
    if (result.penaltyShootoutPlayed) {
      fixture.penaltyHomeScore = result.penaltyHomeScore;
      fixture.penaltyAwayScore = result.penaltyAwayScore;
    }

    if (!isAbandoned) {
      world.competitionManager.recordMatchResult(fixture, result.homeScore, result.awayScore);
    }

    const serializedWorld = world.serializeWorld();
    metadata.updatedAt = new Date().toISOString();
    const worldPayloadJson = safeJsonStringify({
      ...serializedWorld,
      careerMetadata: metadata,
    });
    const club = world.clubs.find(c => c.id === CareerService.requireClubId(metadata));
    const saveName = `${metadata.managerName} - ${club?.name || 'Club'}`;

    const serializedSession = session.serialize();
    const finalRes = await worldRepository.finalizeInteractiveMatchTx({
      careerId: saveId,
      fixtureId,
      expectedSessionVersion,
      sessionPhase: serializedSession.phase,
      sessionMinute: serializedSession.minute,
      sessionPayloadJson: JSON.stringify(serializedSession),
      finalStatus: isAbandoned ? 'ABANDONED' : 'COMPLETED',
      simulation: {
        id: result.simulationId,
        homeClubId: result.homeClubId,
        awayClubId: result.awayClubId,
        seed: result.seed,
        engineVersion: result.engineVersion,
        inputFingerprint: result.inputFingerprint,
        homeScore: result.homeScore,
        awayScore: result.awayScore,
        regularTimeHomeScore: result.regularTimeHomeScore,
        regularTimeAwayScore: result.regularTimeAwayScore,
        extraTimePlayed: result.extraTimePlayed,
        extraTimeHomeScore: result.extraTimeHomeScore,
        extraTimeAwayScore: result.extraTimeAwayScore,
        penaltyShootoutPlayed: result.penaltyShootoutPlayed,
        penaltyHomeScore: result.penaltyHomeScore,
        penaltyAwayScore: result.penaltyAwayScore,
        winnerClubId: result.winnerClubId,
        payloadJson: JSON.stringify(result),
      },
      worldSnapshot: {
        saveId,
        name: saveName,
        season: world.currentSeason,
        currentDate: world.currentDate instanceof Date
          ? world.currentDate.toISOString().split('T')[0]
          : String(world.currentDate).split('T')[0],
        payloadJson: worldPayloadJson,
        expectedVersion: version,
      },
    });

    const snapshot = session.getSnapshot();
    return {
      exists: true,
      status: finalRes.session.status,
      sessionVersion: finalRes.session.version,
      baseWorldVersion: finalRes.session.baseWorldVersion,
      humanClubId: CareerService.requireClubId(metadata),
      snapshot,
      intelligence: MatchIntelligenceEngine.analyze(snapshot, CareerService.requireClubId(metadata)),
      completedResult: result,
    };
  }

  private static async persistSessionStep(
    saveId: string,
    fixtureId: string,
    session: InteractiveMatchSession,
    expectedVersion: number,
    baseWorldVersion: number,
    managedClubId: string,
    newEvents?: DetailedMatchEvent[]
  ): Promise<InteractiveSessionResponse> {
    const phase = session.currentPhase;
    if (phase === 'COMPLETED' || phase === 'ABANDONED') {
      const res = await this.finalizeCompletedSession(saveId, fixtureId, session, expectedVersion, baseWorldVersion);
      return { ...res, newEvents };
    }

    const serialized = session.serialize();
    const updated = await worldRepository.updateMatchSessionCAS({
      careerId: saveId,
      fixtureId,
      expectedVersion,
      phase: serialized.phase,
      minute: serialized.minute,
      payloadJson: JSON.stringify(serialized),
    });

    const snapshot = session.getSnapshot();
    return {
      exists: true,
      status: updated.status,
      sessionVersion: updated.version,
      baseWorldVersion: updated.baseWorldVersion,
      humanClubId: managedClubId,
      snapshot,
      intelligence: MatchIntelligenceEngine.analyze(snapshot, managedClubId),
      newEvents,
    };
  }

  public static async advanceSession(
    saveId: string,
    fixtureId: string,
    minutes: number,
    expectedVersion: number,
    requestId?: string
  ): Promise<InteractiveSessionResponse> {
    const payload = { minutes, expectedVersion };
    const cached = await checkIdempotentRequest(saveId, fixtureId, requestId, 'adv', payload);
    if (cached) return cached;

    const { record, session, world, metadata } = await this.loadForCommand(saveId, fixtureId);
    if (record.version !== expectedVersion) {
      throw new ConcurrencyConflictError(
        `SessionVersionConflict: Expected version ${expectedVersion}, current is ${record.version}.`
      );
    }

    const snap = session.getSnapshot();
    const aiCallbacks = this.buildAICallbacks(world, CareerService.requireClubId(metadata), snap.homeClub.id, snap.awayClub.id);
    const { newEvents } = session.advanceMinutes(minutes, aiCallbacks);

    const res = await this.persistSessionStep(
      saveId,
      fixtureId,
      session,
      expectedVersion,
      record.baseWorldVersion,
      CareerService.requireClubId(metadata),
      newEvents
    );
    return persistIdempotentResponse(saveId, fixtureId, requestId, 'adv', payload, res);
  }

  public static async continueFromBreak(
    saveId: string,
    fixtureId: string,
    expectedVersion: number,
    requestId?: string
  ): Promise<InteractiveSessionResponse> {
    const payload = { expectedVersion };
    const cached = await checkIdempotentRequest(saveId, fixtureId, requestId, 'cont', payload);
    if (cached) return cached;

    const { record, session, metadata } = await this.loadForCommand(saveId, fixtureId);
    if (record.version !== expectedVersion) {
      throw new ConcurrencyConflictError(
        `SessionVersionConflict: Expected version ${expectedVersion}, current is ${record.version}.`
      );
    }

    const prevCount = session.getSnapshot().events.length;
    session.continueFromBreak();
    const newEvents = session.getSnapshot().events.slice(prevCount);

    const res = await this.persistSessionStep(
      saveId,
      fixtureId,
      session,
      expectedVersion,
      record.baseWorldVersion,
      CareerService.requireClubId(metadata),
      newEvents
    );
    return persistIdempotentResponse(saveId, fixtureId, requestId, 'cont', payload, res);
  }

  public static async skipToHalfTime(
    saveId: string,
    fixtureId: string,
    expectedVersion: number,
    requestId?: string
  ): Promise<InteractiveSessionResponse> {
    const payload = { expectedVersion };
    const cached = await checkIdempotentRequest(saveId, fixtureId, requestId, 'skipht', payload);
    if (cached) return cached;

    const { record, session, world, metadata } = await this.loadForCommand(saveId, fixtureId);
    if (record.version !== expectedVersion) {
      throw new ConcurrencyConflictError(
        `SessionVersionConflict: Expected version ${expectedVersion}, current is ${record.version}.`
      );
    }

    const snap = session.getSnapshot();
    const aiCallbacks = this.buildAICallbacks(world, CareerService.requireClubId(metadata), snap.homeClub.id, snap.awayClub.id);
    const { newEvents } = session.skipToHalfTime(aiCallbacks);

    const res = await this.persistSessionStep(
      saveId,
      fixtureId,
      session,
      expectedVersion,
      record.baseWorldVersion,
      CareerService.requireClubId(metadata),
      newEvents
    );
    return persistIdempotentResponse(saveId, fixtureId, requestId, 'skipht', payload, res);
  }

  public static async applyTactics(
    saveId: string,
    fixtureId: string,
    adjustment: Partial<TacticalSetup>,
    expectedVersion: number,
    requestId?: string
  ): Promise<InteractiveSessionResponse> {
    const payload = { adjustment, expectedVersion };
    const cached = await checkIdempotentRequest(saveId, fixtureId, requestId, 'tac', payload);
    if (cached) return cached;

    const { record, session, metadata } = await this.loadForCommand(saveId, fixtureId);
    if (record.version !== expectedVersion) {
      throw new ConcurrencyConflictError(
        `SessionVersionConflict: Expected version ${expectedVersion}, current is ${record.version}.`
      );
    }

    const prevCount = session.getSnapshot().events.length;
    session.applyTacticalChange(CareerService.requireClubId(metadata), adjustment);
    const newEvents = session.getSnapshot().events.slice(prevCount);

    const res = await this.persistSessionStep(
      saveId,
      fixtureId,
      session,
      expectedVersion,
      record.baseWorldVersion,
      CareerService.requireClubId(metadata),
      newEvents
    );
    return persistIdempotentResponse(saveId, fixtureId, requestId, 'tac', payload, res);
  }

  public static async applySubstitutions(
    saveId: string,
    fixtureId: string,
    substitutions: GroupedSubstitutionItem[],
    expectedVersion: number,
    requestId?: string
  ): Promise<InteractiveSessionResponse> {
    const payload = { substitutions, expectedVersion };
    const cached = await checkIdempotentRequest(saveId, fixtureId, requestId, 'sub', payload);
    if (cached) return cached;

    const { record, session, metadata } = await this.loadForCommand(saveId, fixtureId);
    if (record.version !== expectedVersion) {
      throw new ConcurrencyConflictError(
        `SessionVersionConflict: Expected version ${expectedVersion}, current is ${record.version}.`
      );
    }

    const prevCount = session.getSnapshot().events.length;
    session.applyGroupedSubstitutions(CareerService.requireClubId(metadata), substitutions);
    const newEvents = session.getSnapshot().events.slice(prevCount);

    const res = await this.persistSessionStep(
      saveId,
      fixtureId,
      session,
      expectedVersion,
      record.baseWorldVersion,
      CareerService.requireClubId(metadata),
      newEvents
    );
    return persistIdempotentResponse(saveId, fixtureId, requestId, 'sub', payload, res);
  }

  public static async completeMatch(
    saveId: string,
    fixtureId: string,
    expectedVersion: number,
    requestId?: string
  ): Promise<InteractiveSessionResponse> {
    const payload = { expectedVersion };
    const cached = await checkIdempotentRequest(saveId, fixtureId, requestId, 'comp', payload);
    if (cached) return cached;

    const { record, session, world, metadata } = await this.loadForCommand(saveId, fixtureId);
    if (record.version !== expectedVersion) {
      throw new ConcurrencyConflictError(
        `SessionVersionConflict: Expected version ${expectedVersion}, current is ${record.version}.`
      );
    }

    const snap = session.getSnapshot();
    const prevCount = snap.events.length;
    const aiCallbacks = this.buildAICallbacks(world, CareerService.requireClubId(metadata), snap.homeClub.id, snap.awayClub.id);
    session.completeToFullTime(aiCallbacks);
    const newEvents = session.getSnapshot().events.slice(prevCount);

    const res = await this.finalizeCompletedSession(
      saveId,
      fixtureId,
      session,
      expectedVersion,
      record.baseWorldVersion
    );
    return persistIdempotentResponse(saveId, fixtureId, requestId, 'comp', payload, { ...res, newEvents });
  }
}
