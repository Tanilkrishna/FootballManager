import type {
  Fixture,
  FootballWorld,
  SimPlayer,
  DetailedMatchResult,
  PlayerMatchPerformance,
  PlayerProgressionResult,
  PlayerContract,
} from '@fbm/engine';
import {
  RecoveryEngine,
  PlayerProgressionEngine,
  InjuryEngine,
  DisciplinaryEngine,
  PostMatchConsequenceEngine,
  PromiseEngine,
} from '@fbm/engine';
import {
  worldRepository,
  type PostMatchProcessingRecord,
  type MatchSimulationRecord,
  type SaveWorldSnapshotInTxParams,
  StaleFencingTokenError,
  ConcurrencyConflictError,
} from '../db/client.ts';
import { CareerService, type CareerMetadata } from './career.service.ts';

function safeJsonStringify(obj: any): string {
  return JSON.stringify(obj, (_key, value) =>
    typeof value === 'bigint' ? Number(value) : value
  );
}

export interface PostMatchStageData {
  processedAt: string;
  attemptCount: number;
  homeClubId: string;
  awayClubId: string;
  homeScore?: number | null;
  awayScore?: number | null;
  [key: string]: unknown;
}

export interface PostMatchPipelineContext {
  careerId: string;
  fixtureId: string;
  lockToken: string;
  fencingVersion: number;
  fixture: Fixture;
  simulation: MatchSimulationRecord;
  world: FootballWorld;
  metadata: CareerMetadata;
  saveVersion: number;
  stageData: PostMatchStageData;
}

export type PostMatchPipelineStep = (context: PostMatchPipelineContext) => Promise<void> | void;

export interface PostMatchExecutionResult {
  record: PostMatchProcessingRecord;
  reclaimed: boolean;
  alreadyCompleted: boolean;
  stageResults?: PostMatchStageData;
}

export class PostMatchProcessingService {
  private static registeredSteps: PostMatchPipelineStep[] = [];

  /**
   * Registers a processing step in the post-match pipeline (for future stages).
   */
  public static registerStep(step: PostMatchPipelineStep): void {
    this.registeredSteps.push(step);
  }

  /**
   * Clears registered steps (primarily for test isolation and controlled pipelines).
   */
  public static clearSteps(): void {
    this.registeredSteps = [];
  }

  /**
   * Pipeline step: Match condition decay, cumulative fatigue accumulation, and match sharpness.
   */
  public static createConditionFatigueSharpnessStep(): PostMatchPipelineStep {
    return async (context: PostMatchPipelineContext) => {
      let simResult: DetailedMatchResult;
      try {
        simResult = JSON.parse(context.simulation.payloadJson) as DetailedMatchResult;
      } catch {
        return;
      }

      if (!simResult || !Array.isArray(simResult.playerPerformances)) {
        return;
      }

      const updatedPlayers: Array<{
        playerId: string;
        minutesPlayed: number;
        conditionStart: number;
        conditionEnd: number;
        fatigueStart: number;
        fatigueEnd: number;
        sharpnessStart: number | null;
        sharpnessEnd: number | null;
      }> = [];

      for (const perf of simResult.playerPerformances) {
        const player = context.world.players.find((p: SimPlayer) => p.id === perf.playerId);
        if (!player) continue;

        const condStart = typeof player.condition === 'number' && Number.isFinite(player.condition)
          ? player.condition
          : 100;
        const fatigueStart = typeof player.cumulativeFatigue === 'number' && Number.isFinite(player.cumulativeFatigue)
          ? player.cumulativeFatigue
          : 0;
        const sharpnessStart = player.matchSharpness !== undefined ? player.matchSharpness : null;

        if (perf.minutesPlayed > 0) {
          // Tactical options for decay
          let tacticalOptions: { tempo?: 'SLOW' | 'NORMAL' | 'FAST'; pressingIntensity?: 'LOW' | 'BALANCED' | 'HIGH' } | undefined = undefined;
          const manager = (context.world as any).getManager?.(perf.clubId);
          if (manager?.currentTactics) {
            tacticalOptions = {
              tempo: manager.currentTactics.tempo,
              pressingIntensity: manager.currentTactics.pressingIntensity,
            };
          }

          // 1. Transient Condition Decay
          const conditionDecay = RecoveryEngine.calculateMatchConditionDecay(
            player,
            perf.minutesPlayed,
            tacticalOptions
          );
          let newCondition = Math.max(0, Math.min(100, Math.round(condStart - conditionDecay)));

          // 2. Chronic Fatigue Accumulation
          const fatigueGain = RecoveryEngine.calculateMatchFatigueAccumulation(
            player,
            perf.minutesPlayed,
            context.fixture.scheduledDate,
            context.world.fixtures
          );
          const newFatigue = Math.max(0, Math.min(100, fatigueStart + fatigueGain));
          player.cumulativeFatigue = newFatigue;

          // 3. Chronic Fatigue Condition Ceiling
          const ceiling = RecoveryEngine.getConditionCeiling(newFatigue);
          if (newCondition > ceiling) {
            newCondition = ceiling;
          }
          player.condition = newCondition;

          // 4. Match Sharpness Gain
          const sharpnessGain = RecoveryEngine.calculateMatchSharpnessGain(
            player,
            perf.minutesPlayed
          );
          if (sharpnessStart !== null && sharpnessStart !== undefined) {
            player.matchSharpness = Math.max(0, Math.min(100, sharpnessStart + sharpnessGain));
          } else {
            // First competitive involvement initializes sharpness from base 50
            player.matchSharpness = Math.max(0, Math.min(100, 50 + sharpnessGain));
          }
        }

        updatedPlayers.push({
          playerId: player.id,
          minutesPlayed: perf.minutesPlayed,
          conditionStart: condStart,
          conditionEnd: player.condition ?? 100,
          fatigueStart: fatigueStart,
          fatigueEnd: player.cumulativeFatigue ?? 0,
          sharpnessStart: sharpnessStart,
          sharpnessEnd: player.matchSharpness ?? null,
        });
      }

      context.stageData.conditionAndFatigue = {
        updatedCount: updatedPlayers.length,
        players: updatedPlayers,
      };
    };
  }

  /**
   * Pipeline step: Match-based player progression (XP banking & potential-gated attribute growth).
   */
  public static createProgressionStep(): PostMatchPipelineStep {
    return async (context: PostMatchPipelineContext) => {
      let simResult: DetailedMatchResult;
      try {
        simResult = JSON.parse(context.simulation.payloadJson) as DetailedMatchResult;
      } catch {
        return;
      }

      if (!simResult || !Array.isArray(simResult.playerPerformances)) {
        return;
      }

      const progressionResults: PlayerProgressionResult[] = [];

      for (const perf of simResult.playerPerformances) {
        if (perf.minutesPlayed <= 0) continue;

        const player = context.world.players.find((p: SimPlayer) => p.id === perf.playerId);
        if (!player) continue;

        const matchDateStr = context.fixture.scheduledDate instanceof Date
          ? context.fixture.scheduledDate.toISOString().split('T')[0]
          : String(context.fixture.scheduledDate).split('T')[0];

        const result = PlayerProgressionEngine.applyMatchProgression(
          player,
          perf,
          {
            matchDate: matchDateStr,
            seed: context.simulation.seed,
          }
        );
        progressionResults.push(result);
      }

      context.stageData.progression = {
        updatedCount: progressionResults.length,
        results: progressionResults,
      };
    };
  }

  /**
   * Pipeline step: Match-based injury lifecycle tracking.
   * If a match event produced an INJURY, ensures a GranularActiveInjury is generated and recorded.
   */
  public static createInjuryStep(): PostMatchPipelineStep {
    return async (context: PostMatchPipelineContext) => {
      let simResult: DetailedMatchResult;
      try {
        simResult = JSON.parse(context.simulation.payloadJson) as DetailedMatchResult;
      } catch {
        return;
      }

      if (!simResult || !Array.isArray(simResult.events)) {
        return;
      }

      const injuryEvents = simResult.events.filter((ev) => ev.type === 'INJURY');
      const recordedInjuries: Array<{
        playerId: string;
        injuryId: string;
        type: string;
        severity: string;
        daysRemaining: number;
        description: string;
      }> = [];

      for (const ev of injuryEvents) {
        if (!ev.primaryPlayerId) continue;
        const player = context.world.players.find((p: SimPlayer) => p.id === ev.primaryPlayerId);
        if (!player) continue;

        const currentOriginId = player.activeInjury && 'originEventId' in player.activeInjury
          ? player.activeInjury.originEventId
          : null;

        // If player does not already have this granular injury, generate it deterministically
        if (!player.activeInjury || currentOriginId !== `ev_${ev.minute}`) {
          const matchDateStr = context.fixture.scheduledDate instanceof Date
            ? context.fixture.scheduledDate.toISOString().split('T')[0]
            : String(context.fixture.scheduledDate).split('T')[0];

          InjuryEngine.generateMatchInjury(player, {
            eventMinute: ev.minute,
            matchDate: matchDateStr,
            seed: context.simulation.seed + ev.minute,
            detail: ev.detail,
            originEventId: `ev_${ev.minute}`,
          });
        }

        if (player.activeInjury && !player.activeInjury.isQuarantined && !player.activeInjury.isLegacyUnclassified) {
          recordedInjuries.push({
            playerId: player.id,
            injuryId: player.activeInjury.id,
            type: player.activeInjury.type,
            severity: player.activeInjury.severity,
            daysRemaining: player.activeInjury.daysRemaining,
            description: player.activeInjury.description,
          });
        }
      }

      context.stageData.injuries = {
        count: recordedInjuries.length,
        injuries: recordedInjuries,
      };
    };
  }

  /**
   * Pipeline step: Match-based disciplinary tracking and suspension servicing.
   * Decrements suspensions for non-participating players of home/away clubs,
   * and records new yellow/red cards and suspensions from match events.
   */
  public static createDisciplinaryStep(): PostMatchPipelineStep {
    return async (context: PostMatchPipelineContext) => {
      let simResult: DetailedMatchResult;
      try {
        simResult = JSON.parse(context.simulation.payloadJson) as DetailedMatchResult;
      } catch {
        return;
      }

      if (!simResult) {
        return;
      }

      const homeClubId = context.fixture.homeClubId;
      const awayClubId = context.fixture.awayClubId;
      const clubPlayers = context.world.players.filter(
        (p: SimPlayer) => p.clubId === homeClubId || p.clubId === awayClubId
      );

      const participatingIds = new Set<string>();
      if (Array.isArray(simResult.playerPerformances)) {
        for (const perf of simResult.playerPerformances) {
          if (perf.minutesPlayed > 0) {
            participatingIds.add(perf.playerId);
          }
        }
      }

      const matchDateStr = context.fixture.scheduledDate instanceof Date
        ? context.fixture.scheduledDate.toISOString().split('T')[0]
        : String(context.fixture.scheduledDate).split('T')[0];

      // 1. Serve suspensions for non-participating players of these clubs
      const servedResults = DisciplinaryEngine.serveSuspensionsForFixture(
        context.fixture,
        participatingIds,
        clubPlayers
      );

      // 2. Record new cards and suspensions from match events
      let recordedResults: any[] = [];
      if (Array.isArray(simResult.events)) {
        recordedResults = DisciplinaryEngine.recordMatchDisciplinaryEvents(
          clubPlayers,
          context.fixture,
          simResult.events,
          {
            matchDate: matchDateStr,
            seed: context.simulation.seed,
          }
        );
      }

      context.stageData.discipline = {
        servedCount: servedResults.length,
        served: servedResults,
        recordedCount: recordedResults.length,
        recorded: recordedResults,
      };
    };
  }

  /**
   * Pipeline step: Shared canonical post-match player morale updates.
   */
  public static createMoraleStep(): PostMatchPipelineStep {
    return async (context: PostMatchPipelineContext) => {
      let simResult: DetailedMatchResult;
      try {
        simResult = JSON.parse(context.simulation.payloadJson) as DetailedMatchResult;
      } catch {
        return;
      }

      if (!simResult || !Array.isArray(simResult.playerPerformances)) {
        return;
      }

      const homeSquad = context.world.players.filter(
        (p: SimPlayer) => p.clubId === context.fixture.homeClubId
      );
      const awaySquad = context.world.players.filter(
        (p: SimPlayer) => p.clubId === context.fixture.awayClubId
      );

      const moraleResult = PostMatchConsequenceEngine.applyMatchMorale({
        fixture: context.fixture,
        homeScore: context.fixture.homeScore ?? simResult.homeScore ?? 0,
        awayScore: context.fixture.awayScore ?? simResult.awayScore ?? 0,
        homeSquad,
        awaySquad,
        performances: simResult.playerPerformances,
      });

      const contractsMap = new Map<string, PlayerContract>();
      for (const pl of [...homeSquad, ...awaySquad]) {
        const c = context.world.transferMarket.contracts.getActiveContract(pl.id);
        if (c) contractsMap.set(pl.id, c);
      }
      PromiseEngine.recordFixturePlayingTime({
        fixture: context.fixture,
        squad: [...homeSquad, ...awaySquad],
        performances: simResult.playerPerformances,
        contractsByPlayerId: contractsMap,
        currentDate: context.world.currentDate.toISOString().slice(0, 10),
      });

      const playerMap = new Map(context.world.players.map((p: SimPlayer) => [p.id, p]));
      context.stageData.morale = {
        updatedCount: moraleResult.updatedCount,
        players: moraleResult.players.map((m) => ({
          ...m,
          playerName: playerMap.get(m.playerId)?.name ?? m.playerId,
        })),
      };
    };
  }

  /**
   * Pipeline step: Idempotent matchday gate receipts via OrganizationFinanceEngine.
   */
  public static createGateReceiptsStep(): PostMatchPipelineStep {
    return async (context: PostMatchPipelineContext) => {
      const homeClub = context.world.clubs.find((c) => c.id === context.fixture.homeClubId);
      const awayClub = context.world.clubs.find((c) => c.id === context.fixture.awayClubId);
      const competition = context.world.competitions.find((c) => c.id === context.fixture.competitionId);
      const matchDateStr =
        context.fixture.scheduledDate instanceof Date
          ? context.fixture.scheduledDate.toISOString().split('T')[0]
          : String(context.fixture.scheduledDate).split('T')[0];

      const receipt = PostMatchConsequenceEngine.applyMatchGateReceipts({
        fixture: context.fixture,
        homeClub,
        awayClub,
        competition,
        clubOrgState: context.world.clubOrgState,
        financialEngine: context.world.transferMarket.finances,
        dateStr: matchDateStr,
        durableGuard: context.world.durableIdempotencyGuard,
      });

      if (receipt) {
        context.world.syncClubFinancesToWorldClubs();
      }

      context.stageData.gateReceipts = receipt ?? {
        processed: false,
        homeClubId: context.fixture.homeClubId,
        fixtureId: context.fixture.id,
        attendance: 0,
        individualPayingSpectators: 0,
        seasonTicketHoldersAttending: 0,
        grossTicketRevenueEur: 0,
        awayShareEur: 0,
        netMatchdayTicketRevenueEur: 0,
        ticketPriceEur: 0,
        effectiveCapacity: 0,
        occupancyPct: 0,
      };
    };
  }

  /**
   * Returns default pipeline steps for post-match processing.
   */
  public static getDefaultSteps(): PostMatchPipelineStep[] {
    return [
      this.createConditionFatigueSharpnessStep(),
      this.createProgressionStep(),
      this.createMoraleStep(),
      this.createInjuryStep(),
      this.createDisciplinaryStep(),
      this.createGateReceiptsStep(),
    ];
  }

  /**
   * Orchestrates post-match processing with strict idempotency and fencing token enforcement.
   */
  public static async processPostMatch(
    careerId: string,
    fixtureId: string,
    options?: {
      lockTimeoutMs?: number;
      customSteps?: PostMatchPipelineStep[];
      skipSnapshotPersistence?: boolean;
    }
  ): Promise<PostMatchExecutionResult> {
    // 1. Idempotency Check: if already completed, return immediately without side effects
    const existing = await worldRepository.loadPostMatchProcessing(careerId, fixtureId);
    if (existing && existing.status === 'COMPLETED') {
      let parsedStageData: PostMatchStageData | undefined;
      try {
        if (existing.payloadJson) {
          parsedStageData = JSON.parse(existing.payloadJson)?.stageData;
        }
      } catch {}
      return {
        record: existing,
        reclaimed: false,
        alreadyCompleted: true,
        stageResults: parsedStageData,
      };
    }

    // 2. Validate Match Simulation Record (lightweight precheck — no mutation risk; safe before lock)
    const simRecord = await worldRepository.loadMatchSimulation(careerId, fixtureId);
    if (!simRecord || simRecord.status !== 'COMPLETED') {
      throw new Error(
        `MatchSimulationNotCompleted: No completed simulation found for career "${careerId}" and fixture "${fixtureId}".`
      );
    }

    // 3. Atomic Lock Acquisition with Fencing Token (before world load — eliminates TOCTOU window)
    const lockResult = await worldRepository.acquirePostMatchLock({
      careerId,
      fixtureId,
      lockTimeoutMs: options?.lockTimeoutMs,
    });

    if (lockResult.status === 'ALREADY_COMPLETED') {
      let parsedStageData: PostMatchStageData | undefined;
      try {
        if (lockResult.record.payloadJson) {
          parsedStageData = JSON.parse(lockResult.record.payloadJson)?.stageData;
        }
      } catch {}
      return {
        record: lockResult.record,
        reclaimed: false,
        alreadyCompleted: true,
        stageResults: parsedStageData,
      };
    }

    if (lockResult.status === 'CONCURRENT_IN_PROGRESS') {
      throw new ConcurrencyConflictError(
        `ConcurrentProcessingConflict: Post-match processing for fixture "${fixtureId}" in career "${careerId}" is currently in progress by another worker (attempt ${lockResult.record.attemptCount}, fencing version ${lockResult.record.fencingVersion}).`
      );
    }

    const { record } = lockResult;
    const lockToken = record.lockToken!;
    const fencingVersion = record.fencingVersion;

    try {
      // 4. Load Authoritative World Snapshot inside the valid lease boundary.
      // The version captured here is the version the CAS commit will validate against.
      // Any concurrent world mutation between this load and commitPostMatchProcessing
      // will be rejected by the CAS check in saveWorldSnapshotInTx.
      const { world, metadata, version } = await CareerService.loadCareerWorld(careerId);

      // 5. Validate Career and Fixture Completion within the lease boundary
      const fixture = world.fixtures.find((f: Fixture) => f.id === fixtureId);
      if (!fixture) {
        throw new Error(`FixtureNotFound: Fixture "${fixtureId}" not found in career "${careerId}".`);
      }

      if (fixture.status !== 'COMPLETED') {
        throw new Error(
          `FixtureNotCompleted: Cannot process post-match for fixture "${fixtureId}" with status "${fixture.status}". Fixture must be COMPLETED.`
        );
      }

      const pipelineContext: PostMatchPipelineContext = {
        careerId,
        fixtureId,
        lockToken,
        fencingVersion,
        fixture,
        simulation: simRecord,
        world,
        metadata,
        saveVersion: version,
        stageData: {
          processedAt: new Date().toISOString(),
          attemptCount: record.attemptCount,
          homeClubId: fixture.homeClubId,
          awayClubId: fixture.awayClubId,
          homeScore: fixture.homeScore,
          awayScore: fixture.awayScore,
        },
      };

      // 6. Execute Pipeline Steps (modular and extensible)
      const stepsToRun = options?.customSteps ?? (this.registeredSteps.length > 0 ? this.registeredSteps : this.getDefaultSteps());

      // Transition from ACQUIRED to PROCESSING state before running pipeline steps
      await worldRepository.startPostMatchProcessing({
        careerId,
        fixtureId,
        lockToken,
        fencingVersion,
      });

      for (const step of stepsToRun) {
        await step(pipelineContext);
      }

      if (world.careerState) {
        world.recordCompletedMatchForCareer(
          fixture.id,
          fixture.homeClubId,
          fixture.awayClubId,
          fixture.homeScore ?? 0,
          fixture.awayScore ?? 0
        );
      }

      // 7. Atomically Commit within Transaction with Fencing Token & Active Lease Verification
      // If a stale worker lost ownership or lease expired, commitPostMatchProcessing throws StaleFencingTokenError
      const payloadJson = JSON.stringify({
        summary: `Post-match processing completed for ${fixture.homeClubId} vs ${fixture.awayClubId}`,
        stageData: pipelineContext.stageData,
        completedAt: new Date().toISOString(),
      });

      let worldSnapshotParams: SaveWorldSnapshotInTxParams | undefined = undefined;
      if (!options?.skipSnapshotPersistence) {
        const serializedWorld = pipelineContext.world.serializeWorld();
        pipelineContext.metadata.updatedAt = new Date().toISOString();
        const worldPayload = {
          ...serializedWorld,
          careerMetadata: pipelineContext.metadata,
        };
        const worldPayloadJson = safeJsonStringify(worldPayload);
        const club = pipelineContext.world.clubs.find((c) => c.id === pipelineContext.metadata.clubId);
        const saveName = `${pipelineContext.metadata.managerName} - ${club?.name || 'Club'}`;

        worldSnapshotParams = {
          saveId: careerId,
          name: saveName,
          season: pipelineContext.world.currentSeason,
          currentDate: pipelineContext.world.currentDate instanceof Date
            ? pipelineContext.world.currentDate.toISOString().split('T')[0]
            : String(pipelineContext.world.currentDate).split('T')[0],
          payloadJson: worldPayloadJson,
          expectedVersion: pipelineContext.saveVersion,
        };
      }

      const completedRecord = await worldRepository.commitPostMatchProcessing({
        careerId,
        fixtureId,
        lockToken,
        fencingVersion,
        payloadJson,
        worldSnapshotParams,
      });

      return {
        record: completedRecord,
        reclaimed: lockResult.status === 'RECLAIMED',
        alreadyCompleted: false,
        stageResults: pipelineContext.stageData,
      };
    } catch (error: any) {
      if (error instanceof StaleFencingTokenError) {
        // Worker was superseded or lease expired: do not attempt to update status to FAILED, as ownership is invalid
        throw error;
      }

      // Record failure and release lock safely
      try {
        await worldRepository.failPostMatchProcessing({
          careerId,
          fixtureId,
          lockToken,
          fencingVersion,
          error: error.message || String(error),
        });
      } catch {
        // Safe fallback if failure update cannot be recorded
      }

      throw error;
    }
  }

  /**
   * Extends the lease for an in-flight post-match processing task without incrementing fencing_version.
   */
  public static async renewLease(
    careerId: string,
    fixtureId: string,
    lockToken: string,
    fencingVersion: number,
    extendMs: number = 30000
  ): Promise<PostMatchProcessingRecord> {
    return worldRepository.renewPostMatchLease({
      careerId,
      fixtureId,
      lockToken,
      fencingVersion,
      extendMs,
    });
  }

  /**
   * Retrieves current post-match processing status for a fixture in a career.
   */
  public static async getProcessingStatus(
    careerId: string,
    fixtureId: string
  ): Promise<PostMatchProcessingRecord | null> {
    return worldRepository.loadPostMatchProcessing(careerId, fixtureId);
  }
}
