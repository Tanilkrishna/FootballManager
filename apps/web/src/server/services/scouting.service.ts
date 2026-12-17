import { FogOfWarEngine } from '@fbm/engine';
import type {
  MaskedPlayerProfile,
  Scout,
  ScoutingAssignment,
  ScoutingKnowledge,
  ShortlistEntry,
  ShortlistPriority,
  Position,
  SimPlayer,
} from '@fbm/engine';
import { CareerService } from './career.service.ts';

export interface ScoutingSearchFilters {
  query?: string;
  position?: Position | 'ALL';
  minAge?: number;
  maxAge?: number;
  minValuation?: number;
  maxValuation?: number;
  maxWage?: number;
  nationality?: string;
  scoutingStatus?: 'ALL' | 'UNSCOUTED' | 'SCOUTED' | 'SHORTLISTED';
  sortField?: 'name' | 'value' | 'wage' | 'age' | 'ratingRange';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface ShortlistPlayerDto extends MaskedPlayerProfile {
  shortlistId: string;
  shortlistPriority: ShortlistPriority;
  shortlistNotes?: string;
  shortlistAddedDate: string;
  isShortlisted: true;
}

export interface ScoutingSearchResult {
  players: (MaskedPlayerProfile & { isShortlisted: boolean; activeAssignmentId?: string | null })[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ScoutNetworkDto {
  scouts: Array<Scout & { activeAssignment?: ScoutingAssignment | null }>;
  activeAssignments: Array<
    ScoutingAssignment & {
      scoutName: string;
      targetPlayerName?: string;
      percentComplete: number;
    }
  >;
  recentAssignments: ScoutingAssignment[];
}

export function calculatePlayerAge(birthDate: string | undefined | null, referenceDate: string = '2024-09-02'): number | null {
  if (!birthDate || birthDate === 'UNKNOWN') return null;
  const parts = birthDate.split('-');
  if (parts.length !== 3) return null;
  const birthYear = parseInt(parts[0], 10);
  const birthMonth = parseInt(parts[1], 10);
  const birthDay = parseInt(parts[2], 10);
  if (isNaN(birthYear) || isNaN(birthMonth) || isNaN(birthDay)) return null;

  const refParts = referenceDate.split('-');
  const refYear = parseInt(refParts[0], 10);
  const refMonth = parseInt(refParts[1], 10);
  const refDay = parseInt(refParts[2], 10);

  let age = refYear - birthYear;
  if (refMonth < birthMonth || (refMonth === birthMonth && refDay < birthDay)) {
    age--;
  }
  return age;
}

export class ScoutingService {
  /**
   * Search and filter all players in the simulation world.
   * Fog of War is strictly enforced: external players have their true attributes
   * physically masked on the server before JSON transmission.
   */
  public static async searchPlayers(
    saveId: string,
    filters: ScoutingSearchFilters = {}
  ): Promise<ScoutingSearchResult> {
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    const humanClubId = CareerService.requireClubId(metadata);
    const currentDate = world.currentDate.toISOString().split('T')[0];

    const page = Math.max(1, filters.page || 1);
    const pageSize = Math.min(100, Math.max(10, filters.pageSize || 25));

    // Fast clubs index
    const clubsMap = new Map<string, { id: string; name: string; shortName: string }>();
    for (const c of world.clubs) {
      clubsMap.set(c.id, { id: c.id, name: c.name, shortName: c.shortName || c.name });
    }

    const scoutingEngine = world.transferMarket.scouting;
    const shortlistEntries = scoutingEngine.getShortlist(humanClubId);
    const shortlistedSet = new Set(shortlistEntries.map(s => s.playerId));

    // Active assignments index
    const activeAssignments = scoutingEngine.getAssignmentsForClub(humanClubId)
      .filter(a => a.status === 'ACTIVE' && a.targetPlayerId);
    const activeAsgnMap = new Map<string, string>();
    for (const asgn of activeAssignments) {
      if (asgn.targetPlayerId) {
        activeAsgnMap.set(asgn.targetPlayerId, asgn.id);
      }
    }

    const queryLower = (filters.query || '').trim().toLowerCase();
    const posFilter = filters.position && filters.position !== 'ALL' ? filters.position : undefined;

    // Filter players
    const filteredPlayers: Array<{
      player: SimPlayer;
      effectiveVal: number;
      effectiveWage: number;
      effectiveOvr: number;
    }> = [];

    for (const p of world.players) {
      // 1. Name query filter
      if (queryLower.length > 0) {
        const nameMatch = p.name.toLowerCase().includes(queryLower);
        if (!nameMatch) continue;
      }

      // 2. Position filter
      if (posFilter && p.primaryPosition !== posFilter) {
        continue;
      }

      // 3. Age filter
      const rawDob = (p as any).dateOfBirth || (p as any).birthDate;
      const pAge = calculatePlayerAge(rawDob, currentDate);
      if (filters.minAge !== undefined) {
        if (pAge === null || pAge < filters.minAge) continue;
      }
      if (filters.maxAge !== undefined) {
        if (pAge === null || pAge > filters.maxAge) continue;
      }

      const isOwnPlayer = p.clubId === humanClubId;
      const isShortlisted = shortlistedSet.has(p.id);
      const knowledge = scoutingEngine.getKnowledge(humanClubId, p.id);
      const knowledgeLevel = isOwnPlayer ? 100 : (knowledge?.knowledgeLevel ?? 0);
      const isScouted = Boolean(knowledge && knowledge.knowledgeLevel >= 50);

      // 4. Valuation & Wage filters (S9.4.6: use Fog-of-War masked midpoints when knowledge < 100)
      const exactVal = Number((p as any).marketValueEur || 1_000_000);
      const exactWage = Number((p as any).wageWeeklyEur || 5_000);
      let effectiveVal = exactVal;
      let effectiveWage = exactWage;
      let effectiveOvr = p.overallRating;

      if (!isOwnPlayer && knowledgeLevel < 100) {
        const masked = FogOfWarEngine.maskPlayerProfile(
          p,
          knowledge,
          false,
          p.clubId ? (clubsMap.get(p.clubId)?.name || 'Unknown') : 'Free Agent',
          exactVal
        );
        effectiveVal = Math.round(
          (masked.estimatedMarketValueRangeEur.min + masked.estimatedMarketValueRangeEur.max) / 2
        );
        effectiveOvr = Math.round(
          (masked.overallRatingRange.min + masked.overallRatingRange.max) / 2
        );
        // Coarse bracketed wage prevents exact hidden wage discovery via sort/filter
        effectiveWage = Math.round(exactWage / 10_000) * 10_000;
      }

      if (filters.minValuation !== undefined && effectiveVal < filters.minValuation) continue;
      if (filters.maxValuation !== undefined && effectiveVal > filters.maxValuation) continue;
      if (filters.maxWage !== undefined && effectiveWage > filters.maxWage) continue;

      // 6. Nationality filter
      const nat = (p as any).nationality || 'England';
      if (filters.nationality && nat !== filters.nationality) continue;

      if (filters.scoutingStatus === 'SHORTLISTED' && !isShortlisted) continue;
      if (filters.scoutingStatus === 'SCOUTED' && !isScouted) continue;
      if (filters.scoutingStatus === 'UNSCOUTED' && isScouted) continue;

      filteredPlayers.push({ player: p, effectiveVal, effectiveWage, effectiveOvr });
    }

    const totalCount = filteredPlayers.length;
    const totalPages = Math.ceil(totalCount / pageSize);

    // Sorting (S9.4.6: sort using Fog-of-War effective masked values, never leaking exact hidden values)
    const sortField = filters.sortField || 'value';
    const sortOrder = filters.sortOrder || 'desc';
    const multiplier = sortOrder === 'asc' ? 1 : -1;

    filteredPlayers.sort((a, b) => {
      if (sortField === 'name') {
        return multiplier * a.player.name.localeCompare(b.player.name);
      }
      if (sortField === 'wage') {
        return multiplier * (a.effectiveWage - b.effectiveWage);
      }
      if (sortField === 'age') {
        const rawDobA = (a.player as any).dateOfBirth || (a.player as any).birthDate;
        const rawDobB = (b.player as any).dateOfBirth || (b.player as any).birthDate;
        const ageA = calculatePlayerAge(rawDobA, currentDate) ?? 999;
        const ageB = calculatePlayerAge(rawDobB, currentDate) ?? 999;
        return multiplier * (ageA - ageB);
      }
      if (sortField === 'ratingRange') {
        return multiplier * (a.effectiveOvr - b.effectiveOvr);
      }
      // default: value
      return multiplier * (a.effectiveVal - b.effectiveVal);
    });

    // Pagination slice
    const offset = (page - 1) * pageSize;
    const pagePlayers = filteredPlayers.slice(offset, offset + pageSize).map(entry => entry.player);

    // Apply Server-Authoritative Fog of War masking
    const maskedResults = pagePlayers.map(p => {
      const isOwnPlayer = p.clubId === humanClubId;
      const knowledge = scoutingEngine.getKnowledge(humanClubId, p.id);
      const club = p.clubId ? clubsMap.get(p.clubId) : undefined;
      const clubName = club?.name || 'Free Agent';
      const estValue = Number((p as any).marketValueEur || 1_000_000);

      const masked = FogOfWarEngine.maskPlayerProfile(
        p,
        knowledge,
        isOwnPlayer,
        clubName,
        estValue
      );

      return {
        ...masked,
        isShortlisted: shortlistedSet.has(p.id),
        activeAssignmentId: activeAsgnMap.get(p.id) || null,
      };
    });

    return {
      players: maskedResults,
      totalCount,
      page,
      pageSize,
      totalPages,
    };
  }

  /**
   * Retrieves full profile for a single player with server-authoritative fog of war.
   */
  public static async getPlayerProfile(
    saveId: string,
    playerId: string
  ): Promise<MaskedPlayerProfile & { isShortlisted: boolean; activeAssignment?: ScoutingAssignment | null }> {
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    const humanClubId = CareerService.requireClubId(metadata);

    const player = world.players.find(p => p.id === playerId);
    if (!player) {
      throw new Error(`Player with ID "${playerId}" not found in career save`);
    }

    const club = player.clubId ? world.clubs.find(c => c.id === player.clubId) : undefined;
    const isOwnPlayer = player.clubId === humanClubId;

    const scoutingEngine = world.transferMarket.scouting;
    const knowledge = scoutingEngine.getKnowledge(humanClubId, player.id);
    const isShortlisted = scoutingEngine.isPlayerOnShortlist(humanClubId, player.id);

    const activeAsgn = scoutingEngine.getAssignmentsForClub(humanClubId)
      .find(a => a.status === 'ACTIVE' && a.targetPlayerId === player.id) || null;

    const masked = FogOfWarEngine.maskPlayerProfile(
      player,
      knowledge,
      isOwnPlayer,
      club?.name || 'Free Agent',
      Number((player as any).marketValueEur || 1_000_000)
    );

    return {
      ...masked,
      isShortlisted,
      activeAssignment: activeAsgn,
    };
  }

  /**
   * Retrieves the club's scouting network: staff, active assignments, and recent reports.
   */
  public static async getScoutNetwork(saveId: string): Promise<ScoutNetworkDto> {
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    const humanClubId = CareerService.requireClubId(metadata);
    const scoutingEngine = world.transferMarket.scouting;

    const scouts = scoutingEngine.getScoutsForClub(humanClubId);
    const assignments = scoutingEngine.getAssignmentsForClub(humanClubId);

    const playersMap = new Map<string, string>();
    for (const p of world.players) {
      playersMap.set(p.id, p.name);
    }

    const scoutsMap = new Map<string, string>();
    for (const s of scouts) {
      scoutsMap.set(s.id, s.name);
    }

    const activeAssignments = assignments
      .filter(a => a.status === 'ACTIVE')
      .map(a => {
        const scoutName = scoutsMap.get(a.scoutId) || 'Scout';
        const targetPlayerName = a.targetPlayerId ? playersMap.get(a.targetPlayerId) : undefined;
        const percent = Math.min(100, Math.round((a.daysCompleted / a.durationDays) * 100));
        return {
          ...a,
          scoutName,
          targetPlayerName,
          percentComplete: percent,
        };
      });

    const recentAssignments = assignments
      .filter(a => a.status === 'COMPLETED' || a.status === 'CANCELLED')
      .slice(-10);

    const scoutsWithAssignments = scouts.map(s => {
      const activeAsgn = assignments.find(a => a.id === s.activeAssignmentId && a.status === 'ACTIVE') || null;
      return {
        ...s,
        activeAssignment: activeAsgn,
      };
    });

    return {
      scouts: scoutsWithAssignments,
      activeAssignments,
      recentAssignments,
    };
  }

  /**
   * Assigns a scout to scout an individual player.
   */
  public static async assignScoutToPlayer(
    saveId: string,
    scoutId: string,
    targetPlayerId: string,
    durationDays: number = 14
  ): Promise<ScoutingAssignment> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const humanClubId = CareerService.requireClubId(metadata);
    const scoutingEngine = world.transferMarket.scouting;

    const scout = scoutingEngine.getScout(scoutId);
    if (!scout || scout.clubId !== humanClubId) {
      throw new Error(`Scout "${scoutId}" does not belong to user's club`);
    }

    const player = world.players.find(p => p.id === targetPlayerId);
    if (!player) {
      throw new Error(`Target player "${targetPlayerId}" not found`);
    }

    const currentDate = world.currentDate.toISOString().split('T')[0];
    const asgn = scoutingEngine.assignScoutToPlayer(scoutId, targetPlayerId, currentDate, durationDays);

    await CareerService.saveCareerWorld(saveId, world, metadata, version);
    return asgn;
  }

  /**
   * Cancels an active scouting assignment.
   */
  public static async cancelAssignment(saveId: string, assignmentId: string): Promise<boolean> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const humanClubId = CareerService.requireClubId(metadata);
    const scoutingEngine = world.transferMarket.scouting;

    const asgns = scoutingEngine.getAssignmentsForClub(humanClubId);
    const found = asgns.find(a => a.id === assignmentId);
    if (!found) {
      throw new Error(`Assignment "${assignmentId}" not found for human club`);
    }

    const cancelled = scoutingEngine.cancelAssignment(assignmentId);
    await CareerService.saveCareerWorld(saveId, world, metadata, version);
    return cancelled;
  }

  /**
   * Retrieves the career-isolated shortlist with masked player profiles.
   */
  public static async getShortlist(saveId: string): Promise<ShortlistPlayerDto[]> {
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    const humanClubId = CareerService.requireClubId(metadata);
    const scoutingEngine = world.transferMarket.scouting;

    const entries = scoutingEngine.getShortlist(humanClubId);
    const clubsMap = new Map<string, string>();
    for (const c of world.clubs) {
      clubsMap.set(c.id, c.name);
    }

    const results: ShortlistPlayerDto[] = [];

    for (const entry of entries) {
      const player = world.players.find(p => p.id === entry.playerId);
      if (!player) continue;

      const knowledge = scoutingEngine.getKnowledge(humanClubId, player.id);
      const isOwnPlayer = player.clubId === humanClubId;
      const clubName = player.clubId ? (clubsMap.get(player.clubId) || 'Unknown Club') : 'Free Agent';
      const estValue = Number((player as any).marketValueEur || 1_000_000);

      const masked = FogOfWarEngine.maskPlayerProfile(
        player,
        knowledge,
        isOwnPlayer,
        clubName,
        estValue
      );

      results.push({
        ...masked,
        shortlistId: entry.id,
        shortlistPriority: entry.priority,
        shortlistNotes: entry.notes,
        shortlistAddedDate: entry.addedDate,
        isShortlisted: true,
      });
    }

    return results;
  }

  /**
   * Adds or updates a player on the career-isolated shortlist.
   */
  public static async addToShortlist(
    saveId: string,
    playerId: string,
    priority: ShortlistPriority = 'MEDIUM',
    notes?: string
  ): Promise<ShortlistEntry> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const humanClubId = CareerService.requireClubId(metadata);
    const currentDate = world.currentDate.toISOString().split('T')[0];

    const player = world.players.find(p => p.id === playerId);
    if (!player) {
      throw new Error(`Player with ID "${playerId}" not found`);
    }

    const entry = world.transferMarket.scouting.addToShortlist(
      humanClubId,
      playerId,
      priority,
      notes,
      currentDate
    );

    await CareerService.saveCareerWorld(saveId, world, metadata, version);
    return entry;
  }

  /**
   * Removes a player from the career-isolated shortlist.
   */
  public static async removeFromShortlist(saveId: string, playerId: string): Promise<boolean> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const humanClubId = CareerService.requireClubId(metadata);

    const removed = world.transferMarket.scouting.removeFromShortlist(humanClubId, playerId);
    await CareerService.saveCareerWorld(saveId, world, metadata, version);
    return removed;
  }
}
