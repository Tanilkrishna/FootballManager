import {
  CompetitionConfigRegistry,
  SquadSelector,
  TacticalEngine,
  isPlayerSuspendedInCompetition,
} from '@fbm/engine';
import type {
  FootballWorld,
  Formation,
  Mentality,
  Tempo,
  PressingIntensity,
  DefensiveLine,
  Width,
  PassingStyle,
  SetPieceTakers,
  TacticalSetup,
  TeamLineup,
  SimPlayer,
  Position,
} from '@fbm/engine';
import { CareerService } from './career.service.ts';
import { SquadService } from './squad.service.ts';
import type { SquadPlayerDto } from './squad.service.ts';
import type { UpdateTacticsDto, UpdateLineupDto } from '../../lib/validation.ts';
import { SUPPORTED_FORMATIONS, TACTICAL_ROLES_BY_POSITION } from '../../lib/constants.ts';

export interface StartingPlayerSlotDto extends SquadPlayerDto {
  slotId: string;
  assignedPosition: Position;
  sector: 'GK' | 'DEF' | 'MID' | 'ATT';
  role: string;
}

export interface TacticsStateDto {
  formation: Formation;
  tactics: TacticalSetup;
  starters: StartingPlayerSlotDto[];
  substitutes: SquadPlayerDto[];
  captainId: string;
  viceCaptainId: string;
  setPieces: SetPieceTakers;
  roles: Record<string, string>;
  maxBenchSubstitutes: number;
  maxInMatchSubstitutions: number;
  supportedFormations: readonly string[];
  formationSlots: Array<{
    slotId: string;
    position: Position;
    sector: 'GK' | 'DEF' | 'MID' | 'ATT';
  }>;
  availableSquad: SquadPlayerDto[];
  version: number;
}

export class TacticsService {
  /**
   * Resolves the club's persisted human lineup or computes a deterministic in-memory
   * default from the given world instance without mutating persistent storage.
   */
  private static resolveOrInitHumanLineup(
    world: FootballWorld,
    metadata: { managerName: string; tacticalPhilosophy: string },
    clubId: string
  ): TeamLineup {
    const existing = world.getHumanLineup(clubId);
    if (existing) return existing;

    const club = world.clubs.find((c) => c.id === clubId);
    if (!club) {
      throw new Error(`Club "${clubId}" not found in career save.`);
    }

    const clubSquad = world.players.filter((p) => p.clubId === clubId);
    const manager = world.getManager(clubId);
    const preferredFormation: Formation =
      (manager?.profile.preferredFormations[0] as Formation) || '4-3-3';
    const profile = manager?.profile || {
      id: `mgr_${clubId}`,
      name: metadata.managerName,
      clubId,
      preferredFormations: [preferredFormation],
      tacticalPhilosophy: (metadata.tacticalPhilosophy as any) || 'BALANCED',
      attackingMentality: 'BALANCED',
      defensiveMentality: 'BALANCED',
      pressingIntensity: 'BALANCED',
      defensiveLinePreference: 'BALANCED',
      preferredPlayingStyle: { tempo: 'NORMAL', passingStyle: 'SHORT', width: 'BALANCED' },
      squadRotationTendency: 50,
      youthDevelopmentPreference: 50,
      riskTolerance: 50,
      substitutionTendency: { proactive: 50, aggression: 50, timingStartMinute: 65 },
    };

    const defaultTactics = TacticalEngine.decideTactics(profile, preferredFormation);
    const curDateStr = world.currentDate.toISOString().split('T')[0];
    const eligiblePool = world.getEligiblePlayersForMatch(
      clubId,
      club.competitionId,
      world.currentSeason,
      curDateStr
    );
    const selectionPool = eligiblePool.length >= 11 ? eligiblePool : clubSquad;
    const selection = SquadSelector.selectSquad(selectionPool, preferredFormation, profile, [], club.competitionId);

    const captain = [...selection.starters].sort(
      (a, b) => (b.attributes?.leadership ?? 50) - (a.attributes?.leadership ?? 50)
    )[0];

    const defaultRoles: Record<string, string> = {};
    const slots = SquadSelector.getFormationSlots(preferredFormation);
    selection.starters.forEach((p, idx) => {
      const slot = slots[idx];
      const availableRoles = TACTICAL_ROLES_BY_POSITION[slot?.position || p.primaryPosition] || ['Standard'];
      defaultRoles[p.id] = availableRoles[0];
    });

    const compConfig = CompetitionConfigRegistry.getConfig(club.competitionId, world.currentSeason);
    const maxBench = compConfig?.maxBenchSubstitutes ?? 7;

    return {
      clubId,
      clubName: club.name,
      tactics: defaultTactics,
      starters: selection.starters,
      substitutes: selection.substitutes.slice(0, maxBench),
      captainId: captain?.id || selection.starters[0]?.id || '',
      viceCaptainId:
        selection.starters.find((p) => p.id !== captain?.id)?.id || selection.starters[0]?.id || '',
      setPieces: {
        penaltyTakerId: selection.starters[selection.starters.length - 1]?.id || selection.starters[0]?.id,
        freeKickTakerId: selection.starters[selection.starters.length - 1]?.id || selection.starters[0]?.id,
        cornerTakerId: selection.starters[selection.starters.length - 2]?.id || selection.starters[0]?.id,
      },
      roles: defaultRoles,
    };
  }

  /**
   * Retrieves complete tactical state, lineup, starters, bench, and formation slots.
   */
  public static async getTactics(saveId: string): Promise<TacticsStateDto> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);
    const club = world.clubs.find((c) => c.id === clubId);

    if (!club) {
      throw new Error(`Club "${clubId}" not found in career save.`);
    }

    const squadOverview = await SquadService.getSquadOverview(saveId);
    const clubSquad = world.players.filter((p) => p.clubId === clubId);
    const lineup = this.resolveOrInitHumanLineup(world, metadata, clubId);

    const currentFormation: Formation = (lineup.tactics.formation as Formation) || '4-3-3';
    const slots = SquadSelector.getFormationSlots(currentFormation);

    // Map starter DTOs matched to formation slots
    const starterIds = new Set(lineup.starters.map((p) => p.id));
    const subIds = new Set(lineup.substitutes.map((p) => p.id));

    const startersDto: StartingPlayerSlotDto[] = slots.map((slot, idx) => {
      const player = lineup?.starters[idx] || clubSquad.find((p) => !starterIds.has(p.id)) || clubSquad[0];
      const playerOverview = squadOverview.players.find((p) => p.id === player.id)!;
      const role = lineup?.roles?.[player.id] || TACTICAL_ROLES_BY_POSITION[slot.position]?.[0] || 'Standard';

      return {
        ...playerOverview,
        slotId: slot.slotId,
        assignedPosition: slot.position,
        sector: slot.sector,
        role,
      };
    });

    const substitutesDto: SquadPlayerDto[] = lineup.substitutes.map((sub) => {
      return squadOverview.players.find((p) => p.id === sub.id)!;
    });

    const availableSquadDto: SquadPlayerDto[] = squadOverview.players.filter(
      (p) => !starterIds.has(p.id) && !subIds.has(p.id)
    );

    const compConfig = CompetitionConfigRegistry.getConfig(club.competitionId, world.currentSeason);
    const maxBenchSubstitutes = compConfig?.maxBenchSubstitutes ?? 7;
    const maxInMatchSubstitutions = compConfig?.maxInMatchSubstitutions ?? 5;
    const capId = lineup.captainId || lineup.starters[0]?.id || '';
    const vcId =
      lineup.viceCaptainId && lineup.viceCaptainId !== capId
        ? lineup.viceCaptainId
        : lineup.starters.find((p) => p.id !== capId)?.id || capId;

    return {
      formation: currentFormation,
      tactics: lineup.tactics,
      starters: startersDto,
      substitutes: substitutesDto.slice(0, maxBenchSubstitutes),
      captainId: capId,
      viceCaptainId: vcId,
      setPieces: lineup.setPieces || {
        penaltyTakerId: lineup.starters[lineup.starters.length - 1]?.id || capId,
        freeKickTakerId: lineup.starters[lineup.starters.length - 1]?.id || capId,
        cornerTakerId: lineup.starters[lineup.starters.length - 2]?.id || capId,
      },
      roles: lineup.roles || {},
      maxBenchSubstitutes,
      maxInMatchSubstitutions,
      supportedFormations: SUPPORTED_FORMATIONS,
      formationSlots: slots,
      availableSquad: availableSquadDto,
      version: metadata.version || version,
    };
  }

  /**
   * Updates tactical instructions and/or formation.
   */
  public static async updateTactics(saveId: string, dto: UpdateTacticsDto): Promise<TacticsStateDto> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);

    if (dto.expectedVersion !== undefined && dto.expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Save version mismatch. Expected ${dto.expectedVersion}, but save is at ${version}.`);
    }

    const clubId = CareerService.requireClubId(metadata);
    const club = world.clubs.find((c) => c.id === clubId);
    const lineup = this.resolveOrInitHumanLineup(world, metadata, clubId);

    // Update formation and tactical instructions
    const newFormation: Formation = dto.formation;
    const currentTactics = lineup.tactics;

    const updatedTactics: TacticalSetup = {
      ...currentTactics,
      formation: newFormation,
      mentality: dto.mentality ?? currentTactics.mentality,
      tempo: dto.tempo ?? currentTactics.tempo,
      pressingIntensity: dto.pressingIntensity ?? currentTactics.pressingIntensity,
      defensiveLine: dto.defensiveLine ?? currentTactics.defensiveLine,
      width: dto.width ?? currentTactics.width,
      passingStyle: dto.passingStyle ?? currentTactics.passingStyle,
      counterAttack: dto.counterAttack ?? currentTactics.counterAttack,
      defensiveTransition: dto.defensiveTransition ?? currentTactics.defensiveTransition,
      buildUp: dto.buildUp ?? currentTactics.buildUp,
    };

    lineup.tactics = updatedTactics;

    // If formation changed, rearrange starters to match new slot count if needed
    const slots = SquadSelector.getFormationSlots(newFormation);
    if (lineup.starters.length !== slots.length) {
      const clubSquad = world.players.filter((p) => p.clubId === clubId);
      const manager = world.getManager(clubId);
      const profile = manager?.profile || {
        id: `mgr_${clubId}`,
        name: metadata.managerName,
        clubId,
        preferredFormations: [newFormation],
        tacticalPhilosophy: (metadata.tacticalPhilosophy as any) || 'BALANCED',
        attackingMentality: updatedTactics.mentality,
        defensiveMentality: 'BALANCED',
        pressingIntensity: updatedTactics.pressingIntensity,
        defensiveLinePreference: updatedTactics.defensiveLine || 'BALANCED',
        preferredPlayingStyle: { tempo: updatedTactics.tempo, passingStyle: updatedTactics.passingStyle || 'SHORT', width: updatedTactics.width || 'BALANCED' },
        squadRotationTendency: 50,
        youthDevelopmentPreference: 50,
        riskTolerance: 50,
        substitutionTendency: { proactive: 50, aggression: 50, timingStartMinute: 65 },
      };

      const maxBench = club
        ? CompetitionConfigRegistry.getConfig(club.competitionId, world.currentSeason)?.maxBenchSubstitutes ?? 7
        : 7;
      const selection = SquadSelector.selectSquad(clubSquad, newFormation, profile, [], club?.competitionId);
      lineup.starters = selection.starters;
      lineup.substitutes = selection.substitutes.slice(0, maxBench);
    }

    world.setHumanLineup(clubId, lineup);

    // Persist changes
    await CareerService.saveCareerWorld(saveId, world, metadata, version);

    return this.getTactics(saveId);
  }

  /**
   * Updates the human manager's starting XI, bench, captain, and positional roles.
   * Performs rigorous eligibility and football constraint checks before applying.
   */
  public static async updateLineup(saveId: string, dto: UpdateLineupDto): Promise<TacticsStateDto> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);

    // 1. Optimistic locking verification
    if (dto.expectedVersion !== undefined && dto.expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Save version mismatch. Expected ${dto.expectedVersion}, but save is at ${version}.`);
    }

    const clubId = CareerService.requireClubId(metadata);
    const club = world.clubs.find((c) => c.id === clubId);
    if (!club) {
      throw new Error(`Club "${clubId}" not found in save.`);
    }

    const currentDateStr = world.currentDate.toISOString().split('T')[0];

    // 2. Validate exact starting count (must be exactly 11 players)
    if (dto.starters.length !== 11) {
      throw new Error(`InvalidLineup: Starting XI must contain exactly 11 players. Provided: ${dto.starters.length}`);
    }

    // 3. Check for duplicates in starters
    const starterSet = new Set<string>();
    for (const pId of dto.starters) {
      if (starterSet.has(pId)) {
        throw new Error(`DuplicatePlayer: Player "${pId}" is duplicated in starting XI.`);
      }
      starterSet.add(pId);
    }

    // 4. Check for duplicates between starters and substitutes
    for (const subId of dto.substitutes) {
      if (starterSet.has(subId)) {
        throw new Error(`DuplicatePlayer: Player "${subId}" cannot be both a starter and a substitute.`);
      }
    }

    // 5. Check duplicate substitutes
    const subSet = new Set<string>();
    for (const subId of dto.substitutes) {
      if (subSet.has(subId)) {
        throw new Error(`DuplicatePlayer: Player "${subId}" is duplicated on the substitutes bench.`);
      }
      subSet.add(subId);
    }

    // 6. Retrieve and validate player eligibility from real world
    const starters: SimPlayer[] = [];
    let hasGoalkeeper = false;

    for (const pId of dto.starters) {
      const player = world.players.find((p) => p.id === pId);
      if (!player) {
        throw new Error(`PlayerNotFound: Player "${pId}" does not exist in the simulation database.`);
      }

      if (player.clubId !== clubId) {
        throw new Error(`UnauthorizedSelection: Player "${player.name}" does not belong to your club.`);
      }

      // Check injury status
      if (player.isInjured || (player.injuryWeeksRemaining && player.injuryWeeksRemaining > 0) || (player.injuryDaysRemaining && player.injuryDaysRemaining > 0)) {
        throw new Error(`PlayerIneligible: Cannot select injured player "${player.name}" (${player.injuryDescription || 'Medical leave'}).`);
      }

      // Check suspension status
      const starterSusp = isPlayerSuspendedInCompetition(player, club.competitionId);
      if (starterSusp.suspended) {
        throw new Error(`PlayerIneligible: Cannot select suspended player "${player.name}" (${starterSusp.reason || `${player.suspensionMatchesRemaining ?? 1} match ban`}).`);
      }

      // Check competition registration eligibility
      const regStatus = world.transferMarket.registrations.isPlayerEligible(
        club.competitionId,
        world.currentSeason,
        clubId,
        player,
        currentDateStr
      );
      if (!regStatus.eligible) {
        throw new Error(`PlayerIneligible: Player "${player.name}" is not registered for competition "${club.competitionId}": ${regStatus.reason}`);
      }

      if (player.primaryPosition === 'GK') {
        hasGoalkeeper = true;
      }

      starters.push(player);
    }

    // 7. Verify Goalkeeper requirement
    if (!hasGoalkeeper) {
      throw new Error('InvalidLineup: Starting XI must contain at least one designated Goalkeeper (GK).');
    }

    // 8. Validate substitutes against competition bench limit
    const compConfig = CompetitionConfigRegistry.getConfig(club.competitionId, world.currentSeason);
    const maxBench = compConfig?.maxBenchSubstitutes ?? 7;
    if (dto.substitutes.length > maxBench) {
      throw new Error(
        `InvalidLineup: Substitutes (${dto.substitutes.length}) exceed competition limit of ${maxBench} for ${compConfig?.name || club.competitionId}.`
      );
    }
    const substitutes: SimPlayer[] = [];
    for (const subId of dto.substitutes) {
      const sub = world.players.find((p) => p.id === subId);
      if (!sub) {
        throw new Error(`PlayerNotFound: Substitute player "${subId}" not found.`);
      }
      if (sub.clubId !== clubId) {
        throw new Error(`UnauthorizedSelection: Substitute player "${sub.name}" does not belong to your club.`);
      }
      if (sub.isInjured) {
        throw new Error(`PlayerIneligible: Cannot place injured player "${sub.name}" on the bench.`);
      }
      const subSusp = isPlayerSuspendedInCompetition(sub, club.competitionId);
      if (subSusp.suspended) {
        throw new Error(`PlayerIneligible: Cannot place suspended player "${sub.name}" on the bench.`);
      }

      substitutes.push(sub);
    }

    // 9. Captain resolution
    let captainId = dto.captainId;
    if (!captainId || !dto.starters.includes(captainId)) {
      // Auto-assign to highest leadership among starters
      const cap = [...starters].sort(
        (a, b) => (b.attributes?.leadership ?? 50) - (a.attributes?.leadership ?? 50)
      )[0];
      captainId = cap?.id || starters[0].id;
    }

    // 10. Update tactics if provided
    let currentLineup = world.getHumanLineup(clubId);
    let tactics: TacticalSetup = currentLineup?.tactics || {
      formation: dto.formation,
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
    };

    tactics.formation = dto.formation;
    if (dto.tactics) {
      tactics = {
        ...tactics,
        ...dto.tactics,
        formation: dto.formation,
      };
    }

    const viceCaptainId =
      dto.viceCaptainId && dto.starters.includes(dto.viceCaptainId) && dto.viceCaptainId !== captainId
        ? dto.viceCaptainId
        : starters.find((p) => p.id !== captainId)?.id || captainId;

    // 11. Apply to engine via setHumanLineup
    const newLineup: TeamLineup = {
      clubId,
      clubName: club.name,
      tactics,
      starters,
      substitutes,
      captainId,
      viceCaptainId,
      setPieces: dto.setPieces || currentLineup?.setPieces,
      roles: dto.roles || currentLineup?.roles || {},
    };

    world.setHumanLineup(clubId, newLineup);

    // 12. Persist updated world snapshot atomically
    await CareerService.saveCareerWorld(saveId, world, metadata, version);

    // Return authoritative updated state
    return this.getTactics(saveId);
  }
}
