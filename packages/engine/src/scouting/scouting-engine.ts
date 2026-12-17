import { SimClub, SimPlayer, Position } from '../types/index.js';
import {
  Scout,
  ScoutingAssignment,
  ScoutingKnowledge,
  ShortlistEntry,
  SerializedScoutingState,
  ShortlistPriority,
} from './scouting-types.js';
import { FogOfWarEngine } from './fog-of-war.js';

export class ScoutingEngine {
  private _scouts: Map<string, Scout> = new Map();
  private _assignments: Map<string, ScoutingAssignment> = new Map();
  private _knowledge: Map<string, ScoutingKnowledge> = new Map(); // key: `${clubId}_${playerId}`
  private _shortlists: Map<string, ShortlistEntry[]> = new Map(); // key: clubId
  private _assignmentCounter = 0;
  private _shortlistCounter = 0;

  constructor(
    clubs: SimClub[] = [],
    serialized?: SerializedScoutingState,
    seed: number = 42
  ) {
    if (serialized) {
      for (const s of serialized.scouts || []) {
        this._scouts.set(s.id, { ...s });
      }
      for (const a of serialized.assignments || []) {
        this._assignments.set(a.id, { ...a });
      }
      for (const k of serialized.knowledge || []) {
        this._knowledge.set(`${k.clubId}_${k.playerId}`, { ...k });
      }
      for (const sh of serialized.shortlists || []) {
        const list = this._shortlists.get(sh.clubId) || [];
        list.push({ ...sh });
        this._shortlists.set(sh.clubId, list);
      }
      this._assignmentCounter = (serialized.assignments || []).length;
      this._shortlistCounter = (serialized.shortlists || []).length;
    } else {
      this.generateInitialScouts(clubs, seed);
    }
  }

  /**
   * Deterministically provisions realistic scouting networks for clubs based on reputation and tier.
   */
  private generateInitialScouts(clubs: SimClub[], seed: number): void {
    let idCounter = 1;
    for (const club of clubs) {
      const rep = club.reputation || 60;
      // Premier/top clubs get 3-5 scouts; lower tier clubs get 2-3 scouts
      const scoutCount = rep >= 80 ? 4 : rep >= 65 ? 3 : 2;

      for (let i = 1; i <= scoutCount; i++) {
        // Deterministic variation
        const hash = Math.abs(Math.sin(seed + idCounter * 73.13) * 10000);
        const abilityBase = Math.round(rep * 0.75 + (hash % 20));
        const judgingAbility = Math.max(40, Math.min(96, abilityBase));

        const potHash = Math.abs(Math.cos(seed + idCounter * 91.71) * 10000);
        const potBase = Math.round(rep * 0.70 + (potHash % 25));
        const judgingPotential = Math.max(40, Math.min(95, potBase));

        const adaptHash = Math.abs(Math.sin(seed + idCounter * 31.41) * 10000);
        const adaptability = Math.round(Math.max(40, Math.min(95, 50 + (adaptHash % 45))));

        const nat = (club as any).country || (club.competitionId === 'GB1' ? 'England' : club.competitionId === 'ES1' ? 'Spain' : club.competitionId === 'IT1' ? 'Italy' : club.competitionId === 'L1' ? 'Germany' : club.competitionId === 'FR1' ? 'France' : 'England');
        const salary = Math.round((judgingAbility * 40 + judgingPotential * 35) / 100) * 50;

        const scout: Scout = {
          id: `scout_${club.id}_${i}`,
          name: `${club.shortName || club.name} Scout ${i}`,
          clubId: club.id,
          judgingAbility,
          judgingPotential,
          adaptability,
          nationality: nat,
          salaryWeeklyEur: Math.max(500, salary),
          activeAssignmentId: null,
          isGeneratedStaff: true,
          provenance: 'SIMULATION_GENERATED_STAFF',
        };

        this._scouts.set(scout.id, scout);
        idCounter++;
      }
    }
  }

  public getScoutsForClub(clubId: string): Scout[] {
    const res: Scout[] = [];
    for (const s of this._scouts.values()) {
      if (s.clubId === clubId) res.push({ ...s });
    }
    return res;
  }

  public getScout(scoutId: string): Scout | undefined {
    const s = this._scouts.get(scoutId);
    return s ? { ...s } : undefined;
  }

  public getAssignmentsForClub(clubId: string): ScoutingAssignment[] {
    const res: ScoutingAssignment[] = [];
    for (const a of this._assignments.values()) {
      if (a.clubId === clubId) res.push({ ...a });
    }
    return res;
  }

  public getKnowledge(clubId: string, playerId: string): ScoutingKnowledge | undefined {
    const k = this._knowledge.get(`${clubId}_${playerId}`);
    return k ? { ...k } : undefined;
  }

  public setKnowledge(knowledge: ScoutingKnowledge): void {
    this._knowledge.set(`${knowledge.clubId}_${knowledge.playerId}`, { ...knowledge });
  }

  /**
   * Assigns a scout to inspect a specific player over a calendar duration.
   */
  public assignScoutToPlayer(
    scoutId: string,
    playerId: string,
    currentDate: string = '2024-07-01',
    durationDays: number = 7
  ): ScoutingAssignment {
    const scout = this._scouts.get(scoutId);
    if (!scout) throw new Error(`Scout with ID "${scoutId}" not found`);

    // Cancel existing assignment if any
    if (scout.activeAssignmentId) {
      this.cancelAssignment(scout.activeAssignmentId);
    }

    this._assignmentCounter++;
    const assignment: ScoutingAssignment = {
      id: `asgn_${Date.now()}_${this._assignmentCounter}`,
      scoutId,
      clubId: scout.clubId,
      type: 'PLAYER',
      targetPlayerId: playerId,
      startDate: currentDate,
      durationDays: Math.max(3, durationDays),
      daysCompleted: 0,
      status: 'ACTIVE',
    };

    this._assignments.set(assignment.id, assignment);
    scout.activeAssignmentId = assignment.id;

    // Initialize or refresh baseline knowledge
    const existing = this.getKnowledge(scout.clubId, playerId);
    if (!existing) {
      this._knowledge.set(`${scout.clubId}_${playerId}`, {
        playerId,
        clubId: scout.clubId,
        knowledgeLevel: 25, // Initial preliminary inspection
        lastScoutedDate: currentDate,
        scoutId,
        pros: [],
        cons: [],
      });
    }

    return assignment;
  }

  /**
   * Assigns a scout to monitor a competition or region for talent.
   */
  public assignScoutToRegion(
    scoutId: string,
    competitionId: string,
    targetPosition?: Position,
    durationDays: number = 21,
    currentDate: string = '2024-07-01'
  ): ScoutingAssignment {
    const scout = this._scouts.get(scoutId);
    if (!scout) throw new Error(`Scout with ID "${scoutId}" not found`);

    if (scout.activeAssignmentId) {
      this.cancelAssignment(scout.activeAssignmentId);
    }

    this._assignmentCounter++;
    const assignment: ScoutingAssignment = {
      id: `asgn_${Date.now()}_${this._assignmentCounter}`,
      scoutId,
      clubId: scout.clubId,
      type: 'COMPETITION',
      targetCompetitionId: competitionId,
      targetPosition,
      startDate: currentDate,
      durationDays: Math.max(7, durationDays),
      daysCompleted: 0,
      status: 'ACTIVE',
    };

    this._assignments.set(assignment.id, assignment);
    scout.activeAssignmentId = assignment.id;

    return assignment;
  }

  public cancelAssignment(assignmentId: string): boolean {
    const asgn = this._assignments.get(assignmentId);
    if (!asgn) return false;

    asgn.status = 'CANCELLED';
    const scout = this._scouts.get(asgn.scoutId);
    if (scout && scout.activeAssignmentId === assignmentId) {
      scout.activeAssignmentId = null;
    }
    return true;
  }

  // ==========================================================================
  // Shortlist Operations (Career-Isolated)
  // ==========================================================================

  public getShortlist(clubId: string): ShortlistEntry[] {
    return (this._shortlists.get(clubId) || []).map(sh => ({ ...sh }));
  }

  public addToShortlist(
    clubId: string,
    playerId: string,
    priority: ShortlistPriority = 'MEDIUM',
    notes?: string,
    currentDate: string = '2024-07-01'
  ): ShortlistEntry {
    let list = this._shortlists.get(clubId);
    if (!list) {
      list = [];
      this._shortlists.set(clubId, list);
    }

    // Check if already on shortlist
    const existing = list.find(s => s.playerId === playerId);
    if (existing) {
      existing.priority = priority;
      if (notes !== undefined) existing.notes = notes;
      return { ...existing };
    }

    this._shortlistCounter++;
    const entry: ShortlistEntry = {
      id: `sh_${Date.now()}_${this._shortlistCounter}`,
      clubId,
      playerId,
      addedDate: currentDate,
      priority,
      notes,
    };

    list.push(entry);
    return { ...entry };
  }

  public removeFromShortlist(clubId: string, playerId: string): boolean {
    const list = this._shortlists.get(clubId);
    if (!list) return false;

    const initialLen = list.length;
    const filtered = list.filter(s => s.playerId !== playerId);
    this._shortlists.set(clubId, filtered);
    return filtered.length < initialLen;
  }

  public isPlayerOnShortlist(clubId: string, playerId: string): boolean {
    const list = this._shortlists.get(clubId);
    return Boolean(list && list.some(s => s.playerId === playerId));
  }

  // ==========================================================================
  // Calendar Progression
  // ==========================================================================

  /**
   * Advances active scouting assignments by one calendar day.
   */
  public processDay(
    currentDate: string,
    allPlayers: SimPlayer[] = [],
    clubSpeedBonusPct?: Map<string, number>
  ): {
    completedAssignments: ScoutingAssignment[];
    newReports: ScoutingKnowledge[];
  } {
    const completedAssignments: ScoutingAssignment[] = [];
    const newReports: ScoutingKnowledge[] = [];

    if (this._assignments.size === 0) {
      return { completedAssignments, newReports };
    }

    const active = Array.from(this._assignments.values()).filter(a => a.status === 'ACTIVE');
    if (active.length === 0) {
      return { completedAssignments, newReports };
    }

    for (const asgn of active) {
      asgn.daysCompleted++;
      const scout = this._scouts.get(asgn.scoutId);

      if (asgn.type === 'PLAYER' && asgn.targetPlayerId) {
        const player = allPlayers.find(p => p.id === asgn.targetPlayerId);
        const key = `${asgn.clubId}_${asgn.targetPlayerId}`;
        const currentK = this._knowledge.get(key);

        // Daily knowledge increment scaled by scout ability + bounded Scouting Network/staff bonus [0, 40%]
        const ability = scout ? scout.judgingAbility : 70;
        const baseIncrement = Math.round(100 / asgn.durationDays) + Math.round(ability / 25);
        const speedBonusPct = Math.max(0, Math.min(40, clubSpeedBonusPct?.get(asgn.clubId) ?? 0));
        const dailyIncrement = Math.max(1, Math.round(baseIncrement * (1 + speedBonusPct / 100)));
        const currentLevel = currentK ? currentK.knowledgeLevel : 20;
        const newLevel = Math.min(100, currentLevel + dailyIncrement);

        const isFinished = asgn.daysCompleted >= asgn.durationDays || newLevel >= 100;
        const finalLevel = isFinished ? 100 : newLevel;

        const updatedK: ScoutingKnowledge = {
          playerId: asgn.targetPlayerId,
          clubId: asgn.clubId,
          knowledgeLevel: finalLevel,
          lastScoutedDate: currentDate,
          scoutId: asgn.scoutId,
          pros: player ? (finalLevel >= 50 ? FogOfWarEngine['derivePros'](player) : []) : [],
          cons: player ? (finalLevel >= 50 ? FogOfWarEngine['deriveCons'](player) : []) : [],
          recommendation: player && finalLevel >= 60 ? FogOfWarEngine['deriveRecommendation'](player) : undefined,
        };

        this._knowledge.set(key, updatedK);
        newReports.push(updatedK);

        if (isFinished) {
          asgn.status = 'COMPLETED';
          if (scout && scout.activeAssignmentId === asgn.id) {
            scout.activeAssignmentId = null;
          }
          completedAssignments.push({ ...asgn });
        }
      } else if (asgn.type === 'COMPETITION') {
        // Competition monitoring: periodically discover or boost knowledge of players
        if (asgn.daysCompleted % 3 === 0 && allPlayers.length > 0) {
          // Find candidates matching competition
          const candidates = allPlayers.filter(p => !asgn.targetPosition || p.primaryPosition === asgn.targetPosition);
          if (candidates.length > 0) {
            // Pick a candidate to generate a regional discovery report
            const idx = (asgn.daysCompleted * 13) % candidates.length;
            const targetP = candidates[idx];
            const key = `${asgn.clubId}_${targetP.id}`;
            const existing = this._knowledge.get(key);
            const level = existing ? Math.min(80, existing.knowledgeLevel + 25) : 40;

            const updatedK: ScoutingKnowledge = {
              playerId: targetP.id,
              clubId: asgn.clubId,
              knowledgeLevel: level,
              lastScoutedDate: currentDate,
              scoutId: asgn.scoutId,
              pros: level >= 50 ? FogOfWarEngine['derivePros'](targetP) : [],
              cons: level >= 50 ? FogOfWarEngine['deriveCons'](targetP) : [],
              recommendation: level >= 60 ? FogOfWarEngine['deriveRecommendation'](targetP) : undefined,
            };

            this._knowledge.set(key, updatedK);
            newReports.push(updatedK);
          }
        }

        if (asgn.daysCompleted >= asgn.durationDays) {
          asgn.status = 'COMPLETED';
          if (scout && scout.activeAssignmentId === asgn.id) {
            scout.activeAssignmentId = null;
          }
          completedAssignments.push({ ...asgn });
        }
      }
    }

    return { completedAssignments, newReports };
  }

  public serialize(): SerializedScoutingState {
    const allShortlists: ShortlistEntry[] = [];
    for (const list of this._shortlists.values()) {
      allShortlists.push(...list);
    }

    return {
      scouts: Array.from(this._scouts.values()).map(s => ({ ...s })),
      assignments: Array.from(this._assignments.values()).map(a => ({ ...a })),
      knowledge: Array.from(this._knowledge.values()).map(k => ({ ...k })),
      shortlists: allShortlists.map(sh => ({ ...sh })),
    };
  }
}
