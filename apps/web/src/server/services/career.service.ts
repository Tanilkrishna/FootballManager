import {
  FootballWorld,
  InboxEngine,
  ManagerProfileFactory,
  AIManager,
  DifficultyConfigEngine,
} from '@fbm/engine';
import type {
  ManagerProfile,
  DayAdvanceResult,
} from '@fbm/engine';
import { prisma, worldRepository } from '../db/client.ts';
import { WorldDataLoader } from '../engine/world-loader.ts';
import type { CreateCareerDto } from '../../lib/validation.ts';

export interface CareerMetadata {
  managerName: string;
  managerNationality: string;
  tacticalPhilosophy: string;
  clubId: string | null;
  createdAt: string;
  updatedAt: string;
  version?: number;
}

export type CareerProgressionStatus =
  | 'READY_TO_ADVANCE'
  | 'MATCHDAY_READY'
  | 'MATCH_PREPARATION_REQUIRED'
  | 'MATCH_IN_PROGRESS'
  | 'POST_MATCH_PENDING'
  | 'DECISION_REQUIRED'
  | 'NO_UPCOMING_FIXTURE'
  | 'RETIRED';

export type CareerProgressionAction =
  | 'ADVANCE_DAY'
  | 'ADVANCE_TO_MATCH'
  | 'PREPARE_MATCH'
  | 'PLAY_MATCH'
  | 'RESUME_MATCH'
  | 'COMPLETE_POST_MATCH'
  | 'RESOLVE_DECISION'
  | 'OPEN_JOB_CENTRE';

export interface CareerProgressionState {
  status: CareerProgressionStatus;
  canAdvance: boolean;
  stopReason: string | null;
  blockingReason: string | null;
  fixtureId: string | null;
  decisionMessageId?: string | null;
  mandatoryDecisionCount?: number;
  currentDate: string;
  currentSeason: string;
  version: number;
  permittedActions: CareerProgressionAction[];
}

export interface CareerSaveSummary {
  id: string;
  name: string;
  season: string;
  currentDate: string;
  clubId: string;
  clubName: string;
  managerName: string;
  updatedAt: string;
}

export interface CareerInitResult {
  saveId: string;
  manager: {
    name: string;
    nationality: string;
    tacticalPhilosophy: string;
  };
  club: {
    id: string;
    name: string;
    shortName: string;
  };
  currentDate: string;
  currentSeason: string;
}

function safeJsonStringify(obj: any): string {
  return JSON.stringify(obj, (_key, value) =>
    typeof value === 'bigint' ? Number(value) : value
  );
}

// In-memory mutex map to serialize advance-day requests per career save
const saveLocks = new Map<string, Promise<any>>();

export class CareerService {
  /**
   * Returns the active clubId or throws a domain error when the manager is unemployed/retired.
   */
  public static requireClubId(metadata: CareerMetadata): string {
    if (!metadata.clubId) {
      throw new Error('ManagerUnemployed: This action requires an active club appointment.');
    }
    return metadata.clubId;
  }

  /**
   * Ensures no interactive match session, batch simulation, or pending post-match
   * processing is active before performing club organizational mutations.
   */
  public static async assertNoActiveMatchOrPostMatch(saveId: string): Promise<void> {
    await worldRepository.ensureMatchSessionTable();
    await worldRepository.ensureMatchSimulationTable();
    await worldRepository.ensurePostMatchProcessingTable();

    const activeSessions = await prisma.$queryRawUnsafe<Array<{ fixture_id: string }>>(
      `SELECT fixture_id FROM match_sessions WHERE career_id = ? AND status = 'IN_PROGRESS' LIMIT 1`,
      saveId
    );
    if (activeSessions.length > 0) {
      throw new Error(
        `ActiveMatchSessionPending: Cannot mutate club state while interactive match session "${activeSessions[0].fixture_id}" is IN_PROGRESS.`
      );
    }

    const activeBatch = await prisma.$queryRawUnsafe<Array<{ fixture_id: string }>>(
      `SELECT fixture_id FROM match_simulations WHERE career_id = ? AND status = 'IN_PROGRESS' LIMIT 1`,
      saveId
    );
    if (activeBatch.length > 0) {
      throw new Error(
        `BatchSimulationInProgress: Cannot mutate club state while batch simulation "${activeBatch[0].fixture_id}" is IN_PROGRESS.`
      );
    }

    const pendingPost = await prisma.$queryRawUnsafe<Array<{ fixture_id: string }>>(
      `SELECT ms.fixture_id
       FROM match_simulations ms
       LEFT JOIN post_match_processing pmp
         ON pmp.career_id = ms.career_id AND pmp.fixture_id = ms.fixture_id
       WHERE ms.career_id = ?
         AND ms.status = 'COMPLETED'
         AND (pmp.status IS NULL OR pmp.status != 'COMPLETED')
       LIMIT 1`,
      saveId
    );
    if (pendingPost.length > 0) {
      throw new Error(
        `PostMatchProcessingPending: Cannot mutate club state while post-match processing is pending for fixture "${pendingPost[0].fixture_id}".`
      );
    }
  }

  /**
   * Initializes a brand new single-player career save.
   */
  public static async createCareer(dto: CreateCareerDto): Promise<CareerInitResult> {
    // 1. Validate club existence
    const club = await prisma.club.findUnique({
      where: { id: dto.clubId },
      select: { id: true, name: true, shortName: true, reputation: true },
    });

    if (!club) {
      throw new Error(`Club with ID "${dto.clubId}" not found in database.`);
    }

    // 2. Generate a unique save identifier
    const timestamp = Date.now();
    const randomSuffix = Math.random().toString(36).substring(2, 8);
    const saveId = `career_${timestamp}_${randomSuffix}`;

    // 3. Instantiate fresh deterministic FootballWorld from SQLite database
    const world = await WorldDataLoader.createFreshWorld(1337);

    // 4. Attach human control strictly to the chosen club
    world.setHumanControlled(dto.clubId, true);

    // 5. Generate ManagerProfile configured with the chosen Tactical Philosophy
    let managerProfile: ManagerProfile;
    const mgrId = `mgr_human_${timestamp}`;

    switch (dto.tacticalPhilosophy) {
      case 'GEGENPRESS':
        managerProfile = ManagerProfileFactory.createGegenpressProfile(
          mgrId,
          dto.managerName,
          dto.clubId
        );
        break;
      case 'TIKI_TAKA':
      case 'POSSESSION_CONTROL':
        managerProfile = ManagerProfileFactory.createTikiTakaProfile(
          mgrId,
          dto.managerName,
          dto.clubId
        );
        break;
      case 'DIRECT_COUNTER':
        managerProfile = ManagerProfileFactory.createDirectCounterProfile(
          mgrId,
          dto.managerName,
          dto.clubId
        );
        break;
      case 'WING_PLAY':
        managerProfile = ManagerProfileFactory.createWingPlayProfile(
          mgrId,
          dto.managerName,
          dto.clubId
        );
        break;
      case 'BALANCED':
      default:
        managerProfile = ManagerProfileFactory.createBalancedProfile(
          mgrId,
          dto.managerName,
          dto.clubId
        );
        break;
    }

    // Register manager in the world
    world.registerManager(new AIManager(managerProfile));

    // Initialize Phase 7 persistent career management state
    const cs = world.getOrHydrateCareerState({
      managerName: dto.managerName,
      managerNationality: dto.nationality,
      tacticalPhilosophy: dto.tacticalPhilosophy as any,
      clubId: dto.clubId,
    });
    cs.difficulty = DifficultyConfigEngine.normalizeLevel(dto.difficulty);

    // S3: Initialize club organization, staff, training, academy, and stadium state for all clubs
    world.initializeAllClubsOrgState();

    // 6. Serialize initial active world state (S7 hybrid v2.0.0 format)
    const { state: serializedWorld, archive } = world.serializeActiveWorld();

    // 7. Embed career metadata
    const careerMetadata: CareerMetadata = {
      managerName: dto.managerName,
      managerNationality: dto.nationality,
      tacticalPhilosophy: dto.tacticalPhilosophy,
      clubId: dto.clubId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const payload = {
      ...serializedWorld,
      careerMetadata,
    };

    const payloadJson = safeJsonStringify(payload);
    const saveName = `${dto.managerName} - ${club.name}`;

    // 8. Persist snapshot atomically into save_games + S7 archive tables
    await worldRepository.saveWorldWithArchive({
      id: saveId,
      name: saveName,
      season: world.currentSeason,
      currentDate: world.currentDate.toISOString().split('T')[0],
      payloadJson,
      archive,
    });
    world.commitArchivedState(archive);

    // 9. Verify reloadability
    const verifiedWorld = await this.loadCareerWorld(saveId);
    if (!verifiedWorld.world.isHumanControlled(dto.clubId)) {
      throw new Error('Save persistence verification failed: human control was not preserved.');
    }

    return {
      saveId,
      manager: {
        name: dto.managerName,
        nationality: dto.nationality,
        tacticalPhilosophy: dto.tacticalPhilosophy,
      },
      club: {
        id: club.id,
        name: club.name,
        shortName: club.shortName,
      },
      currentDate: world.currentDate.toISOString(),
      currentSeason: world.currentSeason,
    };
  }

  /**
   * Loads a career and returns the rehydrated FootballWorld instance, metadata, and current version.
   */
  public static async loadCareerWorld(
    saveId: string
  ): Promise<{ world: FootballWorld; metadata: CareerMetadata; version: number }> {
    const rawSnapshotWithMeta = await worldRepository.loadWorldSnapshotWithMeta(saveId);
    if (!rawSnapshotWithMeta) {
      throw new Error(`Career save with ID "${saveId}" not found.`);
    }

    const { payload_json: rawSnapshot, version } = rawSnapshotWithMeta;
    const parsedState = JSON.parse(rawSnapshot);

    // Reconstruct FootballWorld from serialized state without duplicate initial pass
    const world = new FootballWorld(
      [],
      [],
      [],
      [],
      {
        seed: parsedState.seed,
        initialDate: new Date(parsedState.calendar.currentDate),
        initialSeason: parsedState.calendar.currentSeason,
        humanClubs: parsedState.humanClubs,
      }
    );

    // Restore full state via custom loader
    await world.loadWorld({
      save: async () => {},
      load: async () => parsedState,
    });

    const metadata: CareerMetadata = parsedState.careerMetadata || {
      managerName: parsedState.managers?.[0]?.name || 'Manager',
      managerNationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: parsedState.humanClubs?.[0] || parsedState.clubs[0]?.id,
      createdAt: parsedState.savedAt,
      updatedAt: parsedState.savedAt,
      version,
    };
    metadata.version = version;

    return { world, metadata, version };
  }

  /**
   * Atomically saves the world state with version tracking and mutex serialization.
   */
  public static async saveCareerWorld(
    saveId: string,
    world: FootballWorld,
    metadata: CareerMetadata,
    expectedVersion?: number,
    options?: { requireNoActiveMatch?: boolean }
  ): Promise<{ version: number }> {
    // Acquire mutex lock
    while (saveLocks.has(saveId)) {
      await saveLocks.get(saveId);
    }

    let releaseLock: () => void = () => {};
    const lockPromise = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    saveLocks.set(saveId, lockPromise);

    try {
      const { state: serializedWorld, archive } = world.serializeActiveWorld();
      metadata.updatedAt = new Date().toISOString();

      const payload = {
        ...serializedWorld,
        careerMetadata: metadata,
      };

      const payloadJson = safeJsonStringify(payload);
      const club = metadata.clubId ? world.clubs.find((c) => c.id === metadata.clubId) : null;
      const saveName = `${metadata.managerName} - ${club?.name || 'Free Agent'}`;

      let newVersion: number;
      if (expectedVersion !== undefined) {
        const res = options?.requireNoActiveMatch
          ? await worldRepository.commitCareerEmploymentMutationTx({
              saveId,
              name: saveName,
              season: world.currentSeason,
              currentDate: world.currentDate.toISOString().split('T')[0],
              payloadJson,
              expectedVersion,
              archive,
            })
          : await worldRepository.saveWorldWithArchive({
              id: saveId,
              name: saveName,
              season: world.currentSeason,
              currentDate: world.currentDate.toISOString().split('T')[0],
              payloadJson,
              expectedVersion,
              archive,
            });
        newVersion = res.version;
      } else {
        const existing = await worldRepository.loadWorldSnapshotWithMeta(saveId);
        if (existing) {
          const res = options?.requireNoActiveMatch
            ? await worldRepository.commitCareerEmploymentMutationTx({
                saveId,
                name: saveName,
                season: world.currentSeason,
                currentDate: world.currentDate.toISOString().split('T')[0],
                payloadJson,
                expectedVersion: existing.version,
                archive,
              })
            : await worldRepository.saveWorldWithArchive({
                id: saveId,
                name: saveName,
                season: world.currentSeason,
                currentDate: world.currentDate.toISOString().split('T')[0],
                payloadJson,
                expectedVersion: existing.version,
                archive,
              });
          newVersion = res.version;
        } else {
          const res = await worldRepository.saveWorldWithArchive({
            id: saveId,
            name: saveName,
            season: world.currentSeason,
            currentDate: world.currentDate.toISOString().split('T')[0],
            payloadJson,
            archive,
          });
          newVersion = res.version;
        }
      }

      world.commitArchivedState(archive);

      metadata.version = newVersion;
      return { version: newVersion };
    } finally {
      saveLocks.delete(saveId);
      releaseLock();
    }
  }

  /**
   * Atomically persists an authoritative Phase 7 employment mutation (club switch,
   * resignation, dismissal, retirement, contract renewal) with DB-level session/post-match guards.
   */
  public static async commitEmploymentMutation(
    saveId: string,
    world: FootballWorld,
    metadata: CareerMetadata,
    expectedVersion: number
  ): Promise<{ version: number }> {
    while (saveLocks.has(saveId)) {
      await saveLocks.get(saveId);
    }

    let releaseLock: () => void = () => {};
    const lockPromise = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    saveLocks.set(saveId, lockPromise);

    try {
      const { state: serializedWorld, archive } = world.serializeActiveWorld();
      metadata.updatedAt = new Date().toISOString();
      metadata.clubId = world.careerState?.humanManager.currentClubId ?? null;

      const payload = {
        ...serializedWorld,
        careerMetadata: metadata,
      };
      const payloadJson = safeJsonStringify(payload);
      const club = metadata.clubId ? world.clubs.find((c) => c.id === metadata.clubId) : null;
      const saveName = `${metadata.managerName} - ${club?.name || 'Free Agent'}`;

      const res = await worldRepository.commitCareerEmploymentMutationTx({
        saveId,
        name: saveName,
        season: world.currentSeason,
        currentDate: world.currentDate.toISOString().split('T')[0],
        payloadJson,
        expectedVersion,
        archive,
      });

      world.commitArchivedState(archive);
      metadata.version = res.version;
      return { version: res.version };
    } finally {
      saveLocks.delete(saveId);
      releaseLock();
    }
  }

  /**
   * Derives the authoritative progression state for a career save from existing
   * world, match session, match preparation, and post-match lifecycle records.
   */
  public static async deriveProgressionState(
    saveId: string,
    world: FootballWorld,
    version: number,
    prechecked?: {
      activeSessionFixtureId?: string | null;
      pendingFixtureId?: string | null;
    }
  ): Promise<CareerProgressionState> {
    const activeSessionFixtureId =
      prechecked?.activeSessionFixtureId !== undefined
        ? prechecked.activeSessionFixtureId
        : await worldRepository.findActiveMatchSession(saveId);

    const currentDate = world.currentDate.toISOString();
    const currentSeason = world.currentSeason;

    if (activeSessionFixtureId) {
      return {
        status: 'MATCH_IN_PROGRESS',
        canAdvance: false,
        stopReason: 'ACTIVE_MATCH_SESSION',
        blockingReason: 'An interactive match session is in progress. Resume and finish the match before advancing.',
        fixtureId: activeSessionFixtureId,
        currentDate,
        currentSeason,
        version,
        permittedActions: ['RESUME_MATCH'],
      };
    }

    const pendingFixtureId =
      prechecked?.pendingFixtureId !== undefined
        ? prechecked.pendingFixtureId
        : await worldRepository.findPendingPostMatchFixture(saveId);

    if (pendingFixtureId) {
      return {
        status: 'POST_MATCH_PENDING',
        canAdvance: false,
        stopReason: 'POST_MATCH_PENDING',
        blockingReason: 'Post-match lifecycle processing is pending. Complete it before advancing.',
        fixtureId: pendingFixtureId,
        currentDate,
        currentSeason,
        version,
        permittedActions: ['COMPLETE_POST_MATCH'],
      };
    }

    const empStatus = world.careerState?.humanManager.employmentStatus ?? 'EMPLOYED';
    if (empStatus === 'RETIRED') {
      return {
        status: 'RETIRED',
        canAdvance: false,
        stopReason: 'MANAGER_RETIRED',
        blockingReason: 'This manager has retired from football management.',
        fixtureId: null,
        currentDate,
        currentSeason,
        version,
        permittedActions: [],
      };
    }

    const dueFixtures = world.findDueHumanFixtures();
    if (dueFixtures.length > 0) {
      const dueFixture = dueFixtures[0];
      const prep = await worldRepository.loadMatchPreparation(saveId, dueFixture.id);
      const isReady = prep?.status === 'READY';
      return {
        status: isReady ? 'MATCHDAY_READY' : 'MATCH_PREPARATION_REQUIRED',
        canAdvance: false,
        stopReason: 'HUMAN_MATCHDAY_DUE',
        blockingReason: isReady
          ? 'Matchday is ready. Kick off your scheduled fixture before advancing the calendar.'
          : 'A competitive fixture is due. Complete match preparation and play your match before advancing.',
        fixtureId: dueFixture.id,
        currentDate,
        currentSeason,
        version,
        permittedActions: isReady ? ['PREPARE_MATCH', 'PLAY_MATCH'] : ['PREPARE_MATCH'],
      };
    }

    if (empStatus === 'UNEMPLOYED') {
      return {
        status: 'READY_TO_ADVANCE',
        canAdvance: true,
        stopReason: null,
        blockingReason: null,
        fixtureId: null,
        currentDate,
        currentSeason,
        version,
        permittedActions: ['ADVANCE_DAY', 'OPEN_JOB_CENTRE'],
      };
    }

    // S9.5: Mandatory inbox decisions block calendar advancement after active match/post-match/matchday guards
    if (world.careerState) {
      const curDateStr = currentDate.slice(0, 10);
      const blockingDecisions = InboxEngine.findMandatoryBlockingDecisions(
        world.careerState.inbox,
        curDateStr
      ).filter((msg) => {
        if (!msg.operationId) return true;
        if (msg.decisionType === 'MANAGER_RENEWAL') {
          const ren = world.careerState?.boardState?.pendingRenewalOffer;
          return Boolean(ren && ren.id === msg.operationId && (ren.status === 'PENDING' || ren.status === 'COUNTERED'));
        }
        if (
          msg.decisionType === 'TRANSFER_INCOMING' ||
          msg.decisionType === 'TRANSFER_COUNTER' ||
          msg.decisionType === 'LOAN_INCOMING' ||
          msg.decisionType === 'LOAN_COUNTER'
        ) {
          const offer = world.transferMarket.negotiations.getOffer(msg.operationId);
          return Boolean(offer && (offer.status === 'OFFER_SUBMITTED' || offer.status === 'COUNTER_OFFER'));
        }
        if (msg.decisionType === 'JOB_OFFER') {
          const jo = world.careerState?.jobMarket.offers.find((o) => o.id === msg.operationId);
          return Boolean(jo && (jo.status === 'PENDING' || jo.status === 'NEGOTIATING'));
        }
        return true;
      });

      if (blockingDecisions.length > 0) {
        return {
          status: 'DECISION_REQUIRED',
          canAdvance: false,
          stopReason: 'MANDATORY_INBOX_DECISION',
          blockingReason: `You have ${blockingDecisions.length} mandatory decision${blockingDecisions.length > 1 ? 's' : ''} awaiting your response in the Inbox.`,
          fixtureId: null,
          decisionMessageId: blockingDecisions[0].id,
          mandatoryDecisionCount: blockingDecisions.length,
          currentDate,
          currentSeason,
          version,
          permittedActions: ['RESOLVE_DECISION'],
        };
      }
    }

    const hasUpcomingFixture = world.fixtures.some(
      (f) =>
        f.status === 'SCHEDULED' &&
        (world.isHumanControlled(f.homeClubId) || world.isHumanControlled(f.awayClubId))
    );

    if (!hasUpcomingFixture) {
      return {
        status: 'NO_UPCOMING_FIXTURE',
        canAdvance: true,
        stopReason: null,
        blockingReason: null,
        fixtureId: null,
        currentDate,
        currentSeason,
        version,
        permittedActions: ['ADVANCE_DAY'],
      };
    }

    return {
      status: 'READY_TO_ADVANCE',
      canAdvance: true,
      stopReason: null,
      blockingReason: null,
      fixtureId: null,
      currentDate,
      currentSeason,
      version,
      permittedActions: ['ADVANCE_DAY', 'ADVANCE_TO_MATCH'],
    };
  }

  /**
   * Advances the simulation by one day or until the next human matchday,
   * always stopping before simulating any human-controlled fixture.
   */
  public static async advanceCareerDay(
    saveId: string,
    expectedVersion?: number,
    options?: {
      mode?: 'DAY' | 'NEXT_MATCH';
      maxDaysAhead?: number;
      humanMatchPolicy?: 'SIMULATE_ALL' | 'SKIP_HUMAN_FIXTURES';
    }
  ): Promise<{
    success: boolean;
    currentDate: string;
    currentSeason: string;
    version: number;
    daysAdvanced: number;
    stoppedForHumanMatchday: boolean;
    advanceResult: DayAdvanceResult | null;
    progression: CareerProgressionState;
  }> {
    const mode = options?.mode ?? 'DAY';
    if (mode !== 'DAY' && mode !== 'NEXT_MATCH') {
      throw new Error(`InvalidProgressionMode: Unsupported progression mode "${String(mode)}".`);
    }
    // Safe-by-default: human career progression never auto-simulates human fixtures unless explicitly requested
    const humanMatchPolicy = options?.humanMatchPolicy ?? 'SKIP_HUMAN_FIXTURES';

    // Acquire mutex lock
    while (saveLocks.has(saveId)) {
      await saveLocks.get(saveId);
    }

    let releaseLock: () => void = () => {};
    const lockPromise = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    saveLocks.set(saveId, lockPromise);

    try {
      // 0. Guard against advancing calendar while any match session is active or post-match processing is pending
      const activeSessionFixtureId = await worldRepository.findActiveMatchSession(saveId);
      if (activeSessionFixtureId) {
        throw new Error(
          `ActiveMatchSessionPending: Cannot advance career day while an interactive match session is in progress for fixture "${activeSessionFixtureId}".`
        );
      }

      const pendingFixtureId = await worldRepository.findPendingPostMatchFixture(saveId);
      if (pendingFixtureId) {
        throw new Error(
          `PostMatchProcessingPending: Cannot advance career day while post-match lifecycle processing is incomplete for fixture "${pendingFixtureId}".`
        );
      }

      // 1. Load current career state
      const { world, metadata, version } = await this.loadCareerWorld(saveId);

      // Validate version if provided
      if (expectedVersion !== undefined && expectedVersion !== version) {
        throw new Error(`ConcurrencyConflict: Save version mismatch. Expected ${expectedVersion}, but save is at ${version}.`);
      }

      if (world.careerState?.humanManager.employmentStatus === 'RETIRED') {
        throw new Error('ManagerRetired: Retired managers cannot advance the career calendar.');
      }

      // 1b. S9.2: In human-interactive mode, stop immediately if a human-controlled fixture is already due
      if (humanMatchPolicy === 'SKIP_HUMAN_FIXTURES') {
        const dueBefore = world.findDueHumanFixtures();
        if (dueBefore.length > 0) {
          const progression = await this.deriveProgressionState(saveId, world, version, {
            activeSessionFixtureId: null,
            pendingFixtureId: null,
          });
          return {
            success: true,
            currentDate: world.currentDate.toISOString(),
            currentSeason: world.currentSeason,
            version,
            daysAdvanced: 0,
            stoppedForHumanMatchday: true,
            advanceResult: null,
            progression,
          };
        }
        const preProgression = await this.deriveProgressionState(saveId, world, version, {
          activeSessionFixtureId: null,
          pendingFixtureId: null,
        });
        if (preProgression.status === 'DECISION_REQUIRED') {
          return {
            success: true,
            currentDate: world.currentDate.toISOString(),
            currentSeason: world.currentSeason,
            version,
            daysAdvanced: 0,
            stoppedForHumanMatchday: false,
            advanceResult: null,
            progression: preProgression,
          };
        }
      }

      // 2. Advance simulation according to progression policy
      let daysAdvanced = 0;
      let stoppedForHumanMatchday = false;
      let advanceResult: DayAdvanceResult | null = null;

      if (mode === 'NEXT_MATCH') {
        const hasUpcoming = world.fixtures.some(
          (f) =>
            f.status === 'SCHEDULED' &&
            (world.isHumanControlled(f.homeClubId) || world.isHumanControlled(f.awayClubId))
        );
        if (!hasUpcoming) {
          throw new Error('NoUpcomingFixture: No upcoming scheduled fixture found for the managed club.');
        }

        const maxDaysAhead = Math.min(Math.max(Number(options?.maxDaysAhead ?? 60), 1), 120);
        const adv = await world.advanceToNextMatchday(maxDaysAhead, {
          humanMatchPolicy,
        });
        daysAdvanced = adv.daysAdvanced;
        stoppedForHumanMatchday = Boolean(adv.stoppedForHumanMatchday);
        advanceResult = adv.result;
      } else {
        advanceResult = await world.advanceDay({ humanMatchPolicy });
        daysAdvanced = 1;
        stoppedForHumanMatchday =
          humanMatchPolicy === 'SKIP_HUMAN_FIXTURES' && world.findDueHumanFixtures().length > 0;
      }

      if (world.careerState) {
        metadata.clubId = world.careerState.humanManager.currentClubId;
      }

      // 3. Serialize active world state & extract S7 archive delta
      const { state: serializedWorld, archive } = world.serializeActiveWorld();
      metadata.updatedAt = new Date().toISOString();

      const payload = {
        ...serializedWorld,
        careerMetadata: metadata,
      };

      const payloadJson = safeJsonStringify(payload);
      const club = metadata.clubId ? world.clubs.find((c) => c.id === metadata.clubId) : null;
      const saveName = `${metadata.managerName} - ${club?.name || 'Free Agent'}`;

      // 4. Persist active snapshot + archive delta atomically with optimistic locking
      const { version: newVersion } = await worldRepository.saveWorldWithArchive({
        id: saveId,
        name: saveName,
        season: world.currentSeason,
        currentDate: world.currentDate.toISOString().split('T')[0],
        payloadJson,
        expectedVersion: version,
        archive,
      });
      world.commitArchivedState(archive);

      const progression = await this.deriveProgressionState(saveId, world, newVersion, {
        activeSessionFixtureId: null,
        pendingFixtureId: null,
      });

      return {
        success: true,
        currentDate: world.currentDate.toISOString(),
        currentSeason: world.currentSeason,
        version: newVersion,
        daysAdvanced,
        stoppedForHumanMatchday,
        advanceResult,
        progression,
      };
    } finally {
      // Release mutex lock
      saveLocks.delete(saveId);
      releaseLock();
    }
  }

  /**
   * Lists available saved careers from the save_games table.
   */
  public static async listCareers(): Promise<CareerSaveSummary[]> {
    await worldRepository.ensureSaveGameTable();
    const rows = await prisma.$queryRawUnsafe<
      Array<{
        id: string;
        name: string;
        season: string;
        current_date: string;
        updated_at: string;
        meta_club_id: string | null;
        meta_manager_name: string | null;
        emp_status: string | null;
        legacy_club_id: string | null;
      }>
    >(`
      SELECT
        id,
        name,
        season,
        current_date,
        updated_at,
        json_extract(payload_json, '$.careerMetadata.clubId') AS meta_club_id,
        json_extract(payload_json, '$.careerMetadata.managerName') AS meta_manager_name,
        json_extract(payload_json, '$.careerState.humanManager.employmentStatus') AS emp_status,
        json_extract(payload_json, '$.humanClubs[0]') AS legacy_club_id
      FROM save_games
      ORDER BY updated_at DESC
    `);

    const clubs = await prisma.club.findMany({ select: { id: true, name: true } });
    const clubNameMap = new Map(clubs.map((c) => [c.id, c.name]));

    return rows.map((row) => {
      const clubId = row.meta_club_id ?? row.legacy_club_id ?? '';
      const managerName = row.meta_manager_name || 'Manager';
      let clubName = clubId ? clubNameMap.get(clubId) ?? '' : '';
      if (!clubName) {
        if (row.emp_status === 'RETIRED') clubName = 'Retired';
        else if (row.meta_manager_name) clubName = 'Free Agent';
        else clubName = row.name;
      }

      return {
        id: row.id,
        name: row.name,
        season: row.season,
        currentDate: row.current_date,
        clubId,
        clubName,
        managerName,
        updatedAt: row.updated_at,
      };
    });
  }

  /**
   * Retrieves an archived retired player or academy graduate/released record for historical inspection.
   */
  public static async getArchivedPlayer(saveId: string, playerId: string, recordType?: string) {
    return worldRepository.getArchivedPlayer(saveId, playerId, recordType);
  }

  /**
   * Lists archived players / academy graduates for a career.
   */
  public static async getArchivedPlayers(
    saveId: string,
    options?: { recordType?: string; clubId?: string; limit?: number; offset?: number }
  ) {
    return worldRepository.getArchivedPlayers(saveId, options);
  }

  /**
   * Atomically deletes a career save and all career-owned records while preserving shared source data.
   */
  public static async deleteCareer(saveId: string): Promise<{ deleted: boolean }> {
    return worldRepository.deleteCareerSaveCompletely(saveId);
  }
}
