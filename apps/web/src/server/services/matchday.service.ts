import {
  CompetitionConfigRegistry,
  PreMatchValidator,
  OpponentIntelGenerator,
  SquadSelector,
  StaffEngine,
  isPlayerSuspendedInCompetition,
} from '@fbm/engine';
import type {
  MatchPreparation,
  PreMatchValidationResult,
  Formation,
  SetPieceTakers,
  TacticalSetup,
  Position,
  SimPlayer,
  Fixture,
  SimClub,
  StandingEntry,
  MatchdayStarterSlot,
} from '@fbm/engine';
import { prisma, worldRepository } from '../db/client.ts';
import { CareerService } from './career.service.ts';
import { SquadService } from './squad.service.ts';
import { TacticsService } from './tactics.service.ts';
import { TACTICAL_ROLES_BY_POSITION } from '../../lib/constants.ts';

export interface NextMatchdayResponse {
  hasFixture: boolean;
  message?: string;
  fixture?: {
    id: string;
    competitionId: string;
    competitionName: string;
    season: string;
    round: number;
    matchday?: number;
    scheduledDate: string;
    isHome: boolean;
    venue: string | null;
    status: string;
    importance: 'NORMAL' | 'HIGH' | 'CRITICAL' | 'DERBY';
  };
  managedClub?: {
    id: string;
    name: string;
    shortName: string;
    primaryColor: string;
    secondaryColor: string;
    reputation: number;
    standing?: StandingEntry | null;
    recentForm: Array<{ result: 'W' | 'D' | 'L'; score: string; opponentShortName: string }>;
  };
  opponent?: {
    id: string;
    name: string;
    shortName: string;
    primaryColor: string;
    secondaryColor: string;
    reputation: number;
    standing?: StandingEntry | null;
    recentForm: Array<{ result: 'W' | 'D' | 'L'; score: string; opponentShortName: string }>;
  };
  preparation?: MatchPreparation | null;
  maxBenchSubstitutes?: number;
  maxInMatchSubstitutions?: number;
}

export interface PlayerAvailabilityDto {
  id: string;
  name: string;
  primaryPosition: Position;
  secondaryPositions: Position[];
  age: number | null;
  overallRating: number;
  condition: number;
  fatigue: number;
  isInjured: boolean;
  injuryDescription?: string;
  injuryDaysRemaining?: number;
  isSuspended: boolean;
  suspensionMatchesRemaining?: number;
  isRegistered: boolean;
  registrationReason?: string;
  registrationCategory: string;
  isEligibleForSelection: boolean;
  ineligibilityReason?: string;
  selectionStatus: 'ELIGIBLE' | 'INJURED' | 'SUSPENDED' | 'UNREGISTERED' | 'AGE_VERIFICATION_REQUIRED';
}

export interface SquadAvailabilityResponse {
  fixtureId: string;
  clubId: string;
  competitionId: string;
  summary: {
    totalSquadCount: number;
    availableCount: number;
    injuredCount: number;
    suspendedCount: number;
    unregisteredCount: number;
    fatiguedCount: number;
  };
  players: PlayerAvailabilityDto[];
}

export interface SavePreparationDto {
  formationId: Formation;
  starters: Array<{
    slotId: string;
    playerId: string;
    assignedPosition: Position;
    role?: string;
  }>;
  substitutePlayerIds: string[];
  captainId: string;
  viceCaptainId: string;
  setPieces?: SetPieceTakers;
  teamInstructions: TacticalSetup;
  playerInstructions?: Record<string, any>;
  oppositionInstructions?: Record<string, any>;
  expectedVersion?: number;
}

export class MatchdayService {
  /**
   * Retrieves next scheduled fixture context, managed club, opponent, standings, and form.
   */
  public static async getNextFixtureContext(saveId: string): Promise<NextMatchdayResponse> {
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);

    const managedClub = world.clubs.find((c) => c.id === clubId);
    if (!managedClub) {
      throw new Error(`Managed club "${clubId}" not found in career save.`);
    }

    const scheduled = world.fixtures
      .filter((f) => (f.homeClubId === clubId || f.awayClubId === clubId) && f.status === 'SCHEDULED')
      .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());

    if (scheduled.length === 0) {
      return {
        hasFixture: false,
        message: 'No upcoming fixtures scheduled for this season.',
      };
    }

    const fixture = scheduled[0];
    const isHome = fixture.homeClubId === clubId;
    const oppClubId = isHome ? fixture.awayClubId : fixture.homeClubId;
    const opponentClub = world.clubs.find((c) => c.id === oppClubId);
    const competition = world.competitions.find((c) => c.id === fixture.competitionId);

    // Fetch venue if home club has stadium
    let venueName: string | null = null;
    if (isHome) {
      const dbClub = await prisma.club.findUnique({
        where: { id: clubId },
        include: { stadium: true },
      });
      venueName = dbClub?.stadium?.name ?? null;
    } else if (opponentClub) {
      const dbOpp = await prisma.club.findUnique({
        where: { id: opponentClub.id },
        include: { stadium: true },
      });
      venueName = dbOpp?.stadium?.name ?? null;
    }

    // Standings context
    const standings = world.getStandings(fixture.competitionId) || [];
    const userStanding = standings.find((s) => s.clubId === clubId) || null;
    const oppStanding = standings.find((s) => s.clubId === oppClubId) || null;

    // Form context
    const userFixtures = world.fixtures.filter(
      (f) => f.homeClubId === clubId || f.awayClubId === clubId
    );
    const userClubForm = this.calculateRecentForm(userFixtures, clubId, world.clubs);

    const oppFixtures = world.fixtures.filter(
      (f) => f.homeClubId === oppClubId || f.awayClubId === oppClubId
    );
    const oppClubForm = this.calculateRecentForm(oppFixtures, oppClubId, world.clubs);

    // Match importance derivation
    let importance: 'NORMAL' | 'HIGH' | 'CRITICAL' | 'DERBY' = 'NORMAL';
    if (managedClub.reputation >= 85 && (opponentClub?.reputation ?? 0) >= 85) {
      importance = 'CRITICAL';
    } else if (managedClub.competitionId === opponentClub?.competitionId && (opponentClub?.reputation ?? 0) >= 75) {
      importance = 'HIGH';
    }

    // Load any saved preparation record for this fixture
    let preparation: MatchPreparation | null = null;
    const savedPrep = await worldRepository.loadMatchPreparation(saveId, fixture.id);
    if (savedPrep) {
      try {
        preparation = JSON.parse(savedPrep.payload_json);
      } catch {
        preparation = null;
      }
    }

    const scheduledDateStr =
      typeof fixture.scheduledDate === 'string'
        ? fixture.scheduledDate
        : (fixture.scheduledDate as Date).toISOString();

    const compConfig = CompetitionConfigRegistry.getConfig(fixture.competitionId, fixture.season);
    const maxBenchSubstitutes = compConfig?.maxBenchSubstitutes ?? 7;
    const maxInMatchSubstitutions = compConfig?.maxInMatchSubstitutions ?? 5;

    return {
      hasFixture: true,
      maxBenchSubstitutes,
      maxInMatchSubstitutions,
      fixture: {
        id: fixture.id,
        competitionId: fixture.competitionId,
        competitionName: competition?.name || fixture.competitionId,
        season: fixture.season,
        round: fixture.round,
        matchday: fixture.matchday,
        scheduledDate: scheduledDateStr,
        isHome,
        venue: venueName,
        status: fixture.status,
        importance,
      },
      managedClub: {
        id: managedClub.id,
        name: managedClub.name,
        shortName: managedClub.shortName,
        primaryColor: managedClub.primaryColor || '#FFFFFF',
        secondaryColor: managedClub.secondaryColor || '#000000',
        reputation: managedClub.reputation,
        standing: userStanding,
        recentForm: userClubForm,
      },
      opponent: opponentClub
        ? {
            id: opponentClub.id,
            name: opponentClub.name,
            shortName: opponentClub.shortName,
            primaryColor: opponentClub.primaryColor || '#FFFFFF',
            secondaryColor: opponentClub.secondaryColor || '#000000',
            reputation: opponentClub.reputation,
            standing: oppStanding,
            recentForm: oppClubForm,
          }
        : undefined,
      preparation,
    };
  }

  /**
   * Retrieves authoritative squad availability and eligibility for the upcoming match.
   */
  public static async getSquadAvailability(
    saveId: string,
    fixtureId: string
  ): Promise<SquadAvailabilityResponse> {
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);

    const fixture = world.fixtures.find((f) => f.id === fixtureId);
    if (!fixture) {
      throw new Error(`Fixture "${fixtureId}" not found in career save.`);
    }

    if (fixture.homeClubId !== clubId && fixture.awayClubId !== clubId) {
      throw new Error(`Unauthorized: Fixture "${fixtureId}" does not involve managed club "${clubId}".`);
    }

    const currentDateStr = world.currentDate.toISOString().split('T')[0];
    const squadPlayers = world.players.filter((p) => p.clubId === clubId);

    const playerList: PlayerAvailabilityDto[] = [];
    let injuredCount = 0;
    let suspendedCount = 0;
    let unregisteredCount = 0;
    let fatiguedCount = 0;
    let availableCount = 0;

    for (const player of squadPlayers) {
      let isEligible = true;
      let ineligibilityReason: string | undefined = undefined;
      let selectionStatus: PlayerAvailabilityDto['selectionStatus'] = 'ELIGIBLE';

      // 1. Injury
      const isInjured =
        Boolean(player.isInjured) ||
        Boolean(player.injuryDaysRemaining && player.injuryDaysRemaining > 0) ||
        Boolean(player.injuryWeeksRemaining && player.injuryWeeksRemaining > 0);

      if (isInjured) {
        injuredCount++;
        isEligible = false;
        selectionStatus = 'INJURED';
        ineligibilityReason = `Injured: ${player.injuryDescription || 'Medical leave'} (${player.injuryDaysRemaining || 7} days remaining)`;
      }

      // 2. Suspension
      const suspensionCheck = isPlayerSuspendedInCompetition(player, fixture.competitionId);
      const isSuspended = suspensionCheck.suspended;

      if (isSuspended) {
        suspendedCount++;
        isEligible = false;
        selectionStatus = 'SUSPENDED';
        ineligibilityReason = suspensionCheck.reason || `Suspended (${player.suspensionMatchesRemaining ?? 1} match ban active)`;
      }

      // 3. Registration
      const regStatus = world.transferMarket.registrations.isPlayerEligible(
        fixture.competitionId,
        fixture.season,
        clubId,
        player,
        currentDateStr
      );

      const isRegistered = regStatus.eligible;
      let regCategory: PlayerAvailabilityDto['registrationCategory'] = 'SENIOR_REGISTERED';
      if (regStatus.status === 'U21_EXEMPT') {
        regCategory = 'YOUTH_EXEMPT';
      } else if (!regStatus.eligible) {
        if (regStatus.status === 'AGE_VERIFICATION_REQUIRED' || ((player as any).birthDate === 'UNKNOWN')) {
          regCategory = 'AGE_VERIFICATION_REQUIRED';
          selectionStatus = 'AGE_VERIFICATION_REQUIRED';
        } else {
          regCategory = 'UNREGISTERED';
          selectionStatus = 'UNREGISTERED';
        }
        unregisteredCount++;
        isEligible = false;
        ineligibilityReason = ineligibilityReason || `Registration: ${regStatus.reason}`;
      }

      const condition = player.condition ?? 100;
      const fatigue = 100 - condition;
      if (condition < 80) {
        fatiguedCount++;
      }

      if (isEligible) {
        availableCount++;
      }

      const rawDob = (player as any).dateOfBirth || (player as any).birthDate;
      const birthDate = rawDob && rawDob !== 'UNKNOWN' ? rawDob : null;
      const age = (player as any).age ?? (birthDate ? 2024 - parseInt(birthDate.split('-')[0], 10) : null);

      playerList.push({
        id: player.id,
        name: player.name,
        primaryPosition: player.primaryPosition,
        secondaryPositions: player.secondaryPositions || [],
        age,
        overallRating: player.overallRating,
        condition,
        fatigue,
        isInjured,
        injuryDescription: player.injuryDescription,
        injuryDaysRemaining: player.injuryDaysRemaining,
        isSuspended,
        suspensionMatchesRemaining: player.suspensionMatchesRemaining,
        isRegistered,
        registrationReason: regStatus.reason,
        registrationCategory: regCategory,
        isEligibleForSelection: isEligible,
        ineligibilityReason,
        selectionStatus,
      });
    }

    return {
      fixtureId,
      clubId,
      competitionId: fixture.competitionId,
      summary: {
        totalSquadCount: squadPlayers.length,
        availableCount,
        injuredCount,
        suspendedCount,
        unregisteredCount,
        fatiguedCount,
      },
      players: playerList,
    };
  }

  /**
   * Retrieves Fog-of-War gated tactical intelligence briefing on the opponent.
   */
  public static async getOpponentReport(saveId: string, fixtureId: string) {
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);

    const fixture = world.fixtures.find((f) => f.id === fixtureId);
    if (!fixture) {
      throw new Error(`Fixture "${fixtureId}" not found in career save.`);
    }

    const isHome = fixture.homeClubId === clubId;
    const oppClubId = isHome ? fixture.awayClubId : fixture.homeClubId;
    const opponentClub = world.clubs.find((c) => c.id === oppClubId);

    if (!opponentClub) {
      throw new Error(`Opponent club "${oppClubId}" not found.`);
    }

    const opponentManager = world.getManager(oppClubId);
    const opponentPlayers = world.players.filter((p) => p.clubId === oppClubId);

    // Retrieve any scouting knowledge gathered by the managed club on the opponent
    const scoutingNetwork = world.transferMarket?.scouting;
    const scoutingKnowledge = scoutingNetwork && opponentPlayers.length > 0
      ? scoutingNetwork.getKnowledge(clubId, opponentPlayers[0].id)
      : undefined;

    const currentDateStr = world.currentDate.toISOString().split('T')[0];
    const org = world.clubOrgState;
    const infra = org?.infrastructureByClub?.[clubId];
    const staff = org?.staffByClub?.[clubId] ?? [];
    const analystInsightLevel = infra ? StaffEngine.computeStaffEffects(staff, infra).matchPrepInsightLevel : 0;

    return OpponentIntelGenerator.generateBriefing(
      opponentClub,
      opponentManager,
      opponentPlayers,
      scoutingKnowledge,
      currentDateStr,
      analystInsightLevel
    );
  }

  /**
   * Loads the existing saved match preparation, or creates an initial draft from current tactics.
   */
  public static async getPreparation(saveId: string, fixtureId: string): Promise<MatchPreparation> {
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);

    const fixture = world.fixtures.find((f) => f.id === fixtureId);
    if (!fixture) {
      throw new Error(`Fixture "${fixtureId}" not found in career save.`);
    }

    if (fixture.homeClubId !== clubId && fixture.awayClubId !== clubId) {
      throw new Error(`Unauthorized: Fixture "${fixtureId}" does not involve managed club "${clubId}".`);
    }

    // Try to load existing preparation
    const saved = await worldRepository.loadMatchPreparation(saveId, fixtureId);
    if (saved) {
      try {
        const prep = JSON.parse(saved.payload_json) as MatchPreparation;
        prep.version = saved.version;
        prep.preparationStatus = saved.status as any;
        // Re-validate against current world state to ensure injuries/bans haven't invalidated it
        const validation = PreMatchValidator.validate({
          saveId,
          world,
          fixtureId,
          clubId,
          preparation: prep,
          expectedVersion: prep.version,
        });
        prep.validationResults = validation;
        if (!validation.valid && prep.preparationStatus === 'READY') {
          prep.preparationStatus = 'INVALID';
        }
        return prep;
      } catch {
        // Fall back to initializing a clean draft
      }
    }

    // Initialize fresh draft preparation from current squad & tactics
    return this.initializeDraftPreparation(saveId, fixture, world, clubId);
  }

  /**
   * Saves or updates a match preparation record in SQLite with optimistic concurrency protection.
   */
  public static async savePreparation(
    saveId: string,
    fixtureId: string,
    dto: SavePreparationDto
  ): Promise<MatchPreparation> {
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);

    const fixture = world.fixtures.find((f) => f.id === fixtureId);
    if (!fixture) {
      throw new Error(`Fixture "${fixtureId}" not found in career save.`);
    }

    if (fixture.homeClubId !== clubId && fixture.awayClubId !== clubId) {
      throw new Error(`Unauthorized: Fixture "${fixtureId}" does not belong to your managed club.`);
    }

    if (fixture.status !== 'SCHEDULED') {
      throw new Error(`Cannot prepare fixture with status "${fixture.status}". Only SCHEDULED fixtures can be prepared.`);
    }

    const isHome = fixture.homeClubId === clubId;
    const opponentClubId = isHome ? fixture.awayClubId : fixture.homeClubId;
    const opponentClub = world.clubs.find((c) => c.id === opponentClubId);

    const subIds = Array.isArray(dto.substitutePlayerIds) ? dto.substitutePlayerIds : [];

    // Build starters slot mapping
    const starters: MatchdayStarterSlot[] = (dto.starters || []).map((s) => {
      const player = world.players.find((p) => p.id === s.playerId);
      const sector = this.getSector(s.assignedPosition);
      return {
        slotId: s.slotId,
        assignedPosition: s.assignedPosition,
        sector,
        playerId: s.playerId,
        playerName: player?.name || 'Unknown Player',
        role: s.role || TACTICAL_ROLES_BY_POSITION[s.assignedPosition]?.[0] || 'Standard',
        condition: player?.condition ?? 100,
        overallRating: player?.overallRating,
      };
    });

    const availability = await this.getSquadAvailability(saveId, fixtureId);
    const opponentBriefing = await this.getOpponentReport(saveId, fixtureId);

    const now = new Date().toISOString();
    const prepId = `prep_${saveId}_${fixtureId}`;

    const candidatePrep: MatchPreparation = {
      id: prepId,
      careerId: saveId,
      fixtureId,
      clubId,
      opponentClubId,
      formationId: dto.formationId,
      startingXI: starters,
      substitutePlayerIds: subIds,
      captainId: dto.captainId,
      viceCaptainId: dto.viceCaptainId,
      setPieces: dto.setPieces,
      teamInstructions: dto.teamInstructions,
      playerInstructions: dto.playerInstructions || {},
      oppositionInstructions: dto.oppositionInstructions || {},
      opponentBriefing,
      availabilitySnapshot: availability.summary,
      validationResults: {
        valid: false,
        errors: [],
        warnings: [],
        checks: [],
        checkedAt: now,
        preparationVersion: dto.expectedVersion ?? 1,
      },
      preparationStatus: 'DRAFT',
      createdAt: now,
      updatedAt: now,
      version: dto.expectedVersion ?? 1,
    };

    // Run authoritative server-side validation
    const validation = PreMatchValidator.validate({
      saveId,
      world,
      fixtureId,
      clubId,
      preparation: candidatePrep,
      expectedVersion: dto.expectedVersion,
    });

    candidatePrep.validationResults = validation;
    candidatePrep.preparationStatus = validation.valid ? 'DRAFT' : 'INVALID';

    if (dto.expectedVersion !== undefined) {
      candidatePrep.version = dto.expectedVersion + 1;
    }

    // Capture previous snapshot for rollback safety
    const previousSaved = await worldRepository.loadMatchPreparation(saveId, fixtureId);

    // Persist to match_preparations table
    const payloadJson = JSON.stringify(candidatePrep);
    const { version: newVersion } = await worldRepository.saveMatchPreparation(
      {
        id: prepId,
        careerId: saveId,
        fixtureId,
        clubId,
        opponentClubId,
        formationId: dto.formationId,
        status: candidatePrep.preparationStatus,
        payloadJson,
      },
      dto.expectedVersion
    );

    candidatePrep.version = newVersion;
    candidatePrep.validationResults.preparationVersion = newVersion;

    // Sync human lineup in world state so future simulation uses this validated lineup
    const starterPlayers = dto.starters
      .map((s) => world.players.find((p) => p.id === s.playerId))
      .filter(Boolean) as SimPlayer[];
    const subPlayers = subIds
      .map((id) => world.players.find((p) => p.id === id))
      .filter(Boolean) as SimPlayer[];

    const rolesMap: Record<string, string> = {};
    for (const s of dto.starters) {
      if (s.role) rolesMap[s.playerId] = s.role;
    }

    const previousHumanLineup = world.getHumanLineup(clubId);

    world.setHumanLineup(clubId, {
      clubId,
      clubName: metadata.managerName,
      tactics: dto.teamInstructions,
      starters: starterPlayers,
      substitutes: subPlayers,
      captainId: dto.captainId,
      viceCaptainId: dto.viceCaptainId,
      setPieces: dto.setPieces,
      roles: rolesMap,
    });

    // Save world state atomically with rollback protection
    try {
      await CareerService.saveCareerWorld(saveId, world, metadata, metadata.version);
    } catch (saveError: any) {
      if (previousHumanLineup) {
        world.setHumanLineup(clubId, previousHumanLineup);
      } else {
        (world as any)._humanLineups?.delete(clubId);
      }

      if (previousSaved) {
        await worldRepository.restoreMatchPreparation({
          id: previousSaved.id,
          careerId: previousSaved.career_id,
          fixtureId: previousSaved.fixture_id,
          clubId: previousSaved.club_id,
          opponentClubId: previousSaved.opponent_club_id,
          formationId: previousSaved.formation_id,
          status: previousSaved.status,
          payloadJson: previousSaved.payload_json,
          version: previousSaved.version,
        });
      } else {
        await worldRepository.deleteMatchPreparation(saveId, fixtureId);
      }
      throw new Error(`AtomicConsistencyFailure: Failed to persist career lineup (${saveError.message}). Match preparation and in-memory world state rolled back.`);
    }

    return candidatePrep;
  }

  /**
   * Recalculates authoritative pre-match validation report.
   */
  public static async validatePreparation(
    saveId: string,
    fixtureId: string
  ): Promise<PreMatchValidationResult> {
    const prep = await this.getPreparation(saveId, fixtureId);
    const { world } = await CareerService.loadCareerWorld(saveId);

    const validation = PreMatchValidator.validate({
      saveId,
      world,
      fixtureId,
      clubId: prep.clubId,
      preparation: prep,
      expectedVersion: prep.version,
    });

    // If status changed due to new injury/suspension, persist updated status
    if (!validation.valid && prep.preparationStatus === 'READY') {
      prep.preparationStatus = 'INVALID';
      prep.validationResults = validation;
      await worldRepository.saveMatchPreparation({
        id: prep.id,
        careerId: saveId,
        fixtureId,
        clubId: prep.clubId,
        opponentClubId: prep.opponentClubId,
        formationId: prep.formationId,
        status: 'INVALID',
        payloadJson: JSON.stringify(prep),
      });
    }

    return validation;
  }

  /**
   * Marks a match preparation record as READY if and only if all mandatory checks pass.
   * FIXTURE STATUS REMAINS "SCHEDULED". No match is simulated.
   */
  public static async markPreparationReady(
    saveId: string,
    fixtureId: string,
    expectedVersion?: number
  ): Promise<MatchPreparation> {
    const prep = await this.getPreparation(saveId, fixtureId);
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);

    const validation = PreMatchValidator.validate({
      saveId,
      world,
      fixtureId,
      clubId: prep.clubId,
      preparation: prep,
      expectedVersion,
    });

    if (!validation.valid) {
      throw new Error(
        `Cannot mark preparation READY: ${validation.errors.length} validation error(s) present. First error: ${validation.errors[0]}`
      );
    }

    const previousSaved = await worldRepository.loadMatchPreparation(saveId, fixtureId);

    prep.preparationStatus = 'READY';
    prep.validationResults = validation;
    prep.updatedAt = new Date().toISOString();

    const expVer = previousSaved ? (expectedVersion ?? prep.version) : undefined;
    prep.version = (expVer ?? 0) + 1;
    const payloadJson = JSON.stringify(prep);
    const { version: newVersion } = await worldRepository.saveMatchPreparation(
      {
        id: prep.id,
        careerId: saveId,
        fixtureId,
        clubId: prep.clubId,
        opponentClubId: prep.opponentClubId,
        formationId: prep.formationId,
        status: 'READY',
        payloadJson,
      },
      expVer
    );

    prep.version = newVersion;
    prep.validationResults.preparationVersion = newVersion;

    // Sync validated human lineup to career save
    const starterPlayers = prep.startingXI
      .map((s) => world.players.find((p) => p.id === s.playerId))
      .filter(Boolean) as SimPlayer[];
    const subPlayers = (prep.substitutePlayerIds || [])
      .map((id) => world.players.find((p) => p.id === id))
      .filter(Boolean) as SimPlayer[];

    const rolesMap: Record<string, string> = {};
    for (const s of prep.startingXI) {
      if (s.role) rolesMap[s.playerId] = s.role;
    }

    const previousHumanLineup = world.getHumanLineup(prep.clubId);

    world.setHumanLineup(prep.clubId, {
      clubId: prep.clubId,
      clubName: metadata.managerName,
      tactics: prep.teamInstructions,
      starters: starterPlayers,
      substitutes: subPlayers,
      captainId: prep.captainId,
      roles: rolesMap,
    });

    try {
      await CareerService.saveCareerWorld(saveId, world, metadata, metadata.version);
    } catch (saveError: any) {
      if (previousHumanLineup) {
        world.setHumanLineup(prep.clubId, previousHumanLineup);
      } else {
        (world as any)._humanLineups?.delete(prep.clubId);
      }

      if (previousSaved) {
        await worldRepository.restoreMatchPreparation({
          id: previousSaved.id,
          careerId: previousSaved.career_id,
          fixtureId: previousSaved.fixture_id,
          clubId: previousSaved.club_id,
          opponentClubId: previousSaved.opponent_club_id,
          formationId: previousSaved.formation_id,
          status: previousSaved.status,
          payloadJson: previousSaved.payload_json,
          version: previousSaved.version,
        });
      } else {
        await worldRepository.deleteMatchPreparation(saveId, fixtureId);
      }
      throw new Error(`AtomicConsistencyFailure: Failed to persist career lineup (${saveError.message}). Match preparation and in-memory world state rolled back.`);
    }

    return prep;
  }

  /**
   * Helper to initialize draft preparation from existing TacticsService state.
   */
  private static async initializeDraftPreparation(
    saveId: string,
    fixture: Fixture,
    world: any,
    clubId: string
  ): Promise<MatchPreparation> {
    const tacticsState = await TacticsService.getTactics(saveId);
    const isHome = fixture.homeClubId === clubId;
    const opponentClubId = isHome ? fixture.awayClubId : fixture.homeClubId;

    const starters: MatchdayStarterSlot[] = tacticsState.starters.map((s) => ({
      slotId: s.slotId,
      assignedPosition: s.assignedPosition,
      sector: s.sector,
      playerId: s.id,
      playerName: s.name,
      role: s.role,
      condition: s.condition,
      overallRating: s.overallRating,
    }));

    const subIds = tacticsState.substitutes.map((s) => s.id);
    const now = new Date().toISOString();
    const prepId = `prep_${saveId}_${fixture.id}`;

    const availability = await this.getSquadAvailability(saveId, fixture.id);
    const opponentBriefing = await this.getOpponentReport(saveId, fixture.id);

    const candidate: MatchPreparation = {
      id: prepId,
      careerId: saveId,
      fixtureId: fixture.id,
      clubId,
      opponentClubId,
      formationId: tacticsState.formation,
      startingXI: starters,
      substitutePlayerIds: subIds,
      captainId: tacticsState.captainId || starters[0]?.playerId || '',
      viceCaptainId:
        starters.find((s) => s.playerId !== (tacticsState.captainId || starters[0]?.playerId))?.playerId || '',
      teamInstructions: tacticsState.tactics,
      playerInstructions: {},
      oppositionInstructions: {},
      opponentBriefing,
      availabilitySnapshot: availability.summary,
      validationResults: {
        valid: false,
        errors: [],
        warnings: [],
        checks: [],
        checkedAt: now,
        preparationVersion: 1,
      },
      preparationStatus: 'DRAFT',
      createdAt: now,
      updatedAt: now,
      version: 1,
    };

    const validation = PreMatchValidator.validate({
      saveId,
      world,
      fixtureId: fixture.id,
      clubId,
      preparation: candidate,
    });

    candidate.validationResults = validation;
    candidate.preparationStatus = validation.valid ? 'DRAFT' : 'INVALID';

    // Pure read-only initialization on GET: do not persist to match_preparations until PUT or READY
    return candidate;
  }

  private static calculateRecentForm(
    fixtures: Fixture[],
    clubId: string,
    allClubs: SimClub[]
  ): Array<{ result: 'W' | 'D' | 'L'; score: string; opponentShortName: string }> {
    const completed = fixtures
      .filter((f) => f.status === 'COMPLETED' && f.homeScore !== null && f.awayScore !== null)
      .sort((a, b) => new Date(b.scheduledDate).getTime() - new Date(a.scheduledDate).getTime())
      .slice(0, 5);

    return completed.map((f) => {
      const isHome = f.homeClubId === clubId;
      const ownScore = isHome ? (f.homeScore ?? 0) : (f.awayScore ?? 0);
      const oppScore = isHome ? (f.awayScore ?? 0) : (f.homeScore ?? 0);
      const oppId = isHome ? f.awayClubId : f.homeClubId;
      const oppClub = allClubs.find((c) => c.id === oppId);

      let result: 'W' | 'D' | 'L' = 'D';
      if (ownScore > oppScore) result = 'W';
      else if (ownScore < oppScore) result = 'L';

      return {
        result,
        score: `${ownScore}-${oppScore}`,
        opponentShortName: oppClub?.shortName || oppId.substring(0, 3).toUpperCase(),
      };
    });
  }

  private static getSector(pos: Position): 'GK' | 'DEF' | 'MID' | 'ATT' {
    if (pos === 'GK') return 'GK';
    if (['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(pos)) return 'DEF';
    if (['DM', 'CM', 'LM', 'RM', 'CAM'].includes(pos)) return 'MID';
    return 'ATT';
  }
}
