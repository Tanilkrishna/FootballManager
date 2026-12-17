import type { SimPlayer } from '../types/index.js';
import { PersonalityEngine } from '../personality/personality-engine.js';
import type {
  ClubDynamicsState,
  DynamicsEvent,
  DynamicsEventType,
  HierarchyTier,
  SocialGroup,
} from './types.js';

const clamp = (val: number, min = 0, max = 100): number =>
  Math.max(min, Math.min(max, Math.round(val)));

const MAX_RECENT_EVENTS = 15;
const MAX_EVENT_KEYS = 80;

export class DynamicsEngine {
  /**
   * Computes a player's dressing-room influence score from leadership, tenure,
   * experience/age, captaincy, and teamwork (never directly equated with OVR).
   */
  public static computeInfluenceScore(
    player: SimPlayer,
    tenureDays: number,
    captainId?: string,
    viceCaptainId?: string
  ): number {
    const leadership =
      player.personality?.attributes.leadership ??
      player.attributes?.leadership ??
      50;
    const teamwork =
      player.personality?.attributes.teamwork ??
      player.attributes?.teamwork ??
      50;
    const age = player.age ?? 24;

    const ageBonus = age >= 28 ? 14 : age >= 24 ? 8 : age >= 21 ? 2 : -6;
    const tenureBonus = Math.min(18, Math.floor(tenureDays / 60) * 3);
    const captainBonus =
      captainId === player.id ? 26 : viceCaptainId === player.id ? 14 : 0;

    return Math.round(
      leadership * 0.55 + teamwork * 0.2 + ageBonus + tenureBonus + captainBonus
    );
  }

  /**
   * Initializes dressing-room dynamics for a club deterministically.
   */
  public static initializeClubDynamics(
    clubId: string,
    squad: SimPlayer[],
    currentDate: string,
    captainId?: string,
    viceCaptainId?: string
  ): ClubDynamicsState {
    const playerTenureDays: Record<string, number> = {};
    for (const p of squad) {
      if (!p.isRetired) {
        playerTenureDays[p.id] = 365;
      }
    }

    const state: ClubDynamicsState = {
      clubId,
      cohesion: 68,
      atmosphere: 68,
      managerialSupport: 65,
      leadershipStability: 75,
      hierarchy: {},
      playerTenureDays,
      socialGroups: [],
      activeTensions: [],
      recentEvents: [],
      processedEventKeys: [],
      lastEvaluatedDate: currentDate,
    };

    this.recomputeHierarchyAndGroups(state, squad, captainId, viceCaptainId);
    return state;
  }

  /**
   * Recomputes hierarchy tiers and sparse social groups in O(N log N) without quadratic pairs.
   */
  public static recomputeHierarchyAndGroups(
    state: ClubDynamicsState,
    squad: SimPlayer[],
    captainId?: string,
    viceCaptainId?: string
  ): void {
    const activeSquad = squad
      .filter((p) => !p.isRetired)
      .sort((a, b) => a.id.localeCompare(b.id));

    const scored = activeSquad.map((p) => {
      const tenure = state.playerTenureDays[p.id] ?? 365;
      const adaptability = p.personality?.attributes.adaptability ?? 55;
      const isNewArrival = tenure < 90 && !(adaptability >= 75 && tenure >= 45);
      return {
        player: p,
        tenure,
        isNewArrival,
        score: this.computeInfluenceScore(p, tenure, captainId, viceCaptainId),
      };
    });

    // Sort descending by influence score, tie-break by player.id for strict determinism
    scored.sort((a, b) => b.score - a.score || a.player.id.localeCompare(b.player.id));

    const hierarchy: Record<string, HierarchyTier> = {};
    let leaderCount = 0;
    let highInfCount = 0;
    let infCount = 0;

    for (const item of scored) {
      if (item.isNewArrival) {
        hierarchy[item.player.id] = 'NEW_ARRIVAL';
        continue;
      }
      if (leaderCount < 3 && item.score >= 62) {
        hierarchy[item.player.id] = 'TEAM_LEADER';
        leaderCount++;
      } else if (highInfCount < 4 && item.score >= 52) {
        hierarchy[item.player.id] = 'HIGHLY_INFLUENTIAL';
        highInfCount++;
      } else if (infCount < 6 && item.score >= 42) {
        hierarchy[item.player.id] = 'INFLUENTIAL';
        infCount++;
      } else if (item.tenure >= 120) {
        hierarchy[item.player.id] = 'ESTABLISHED';
      } else {
        hierarchy[item.player.id] = 'FRINGE';
      }
    }
    state.hierarchy = hierarchy;

    // Leadership stability depends on having >= 2 team leaders
    state.leadershipStability = clamp(
      leaderCount >= 2 ? 75 + leaderCount * 4 : leaderCount === 1 ? 58 : 40
    );

    // Sparse group-based social representation (avoids O(N^2) pairwise matrices)
    const leaders = scored.filter(
      (s) => hierarchy[s.player.id] === 'TEAM_LEADER' || hierarchy[s.player.id] === 'HIGHLY_INFLUENTIAL'
    );
    const youth = scored.filter((s) => (s.player.age ?? 24) <= 21 && !s.isNewArrival);
    const newArrivals = scored.filter((s) => s.isNewArrival);
    const core = scored.filter(
      (s) =>
        !leaders.some((l) => l.player.id === s.player.id) &&
        !youth.some((y) => y.player.id === s.player.id) &&
        !s.isNewArrival
    );

    const groups: SocialGroup[] = [];
    const buildGroup = (
      id: string,
      name: string,
      focus: SocialGroup['focus'],
      items: typeof scored
    ) => {
      if (items.length === 0) return;
      const anchor = items[0].player;
      let compatSum = 0;
      for (const item of items) {
        compatSum += PersonalityEngine.calculateCompatibility(
          anchor.personality,
          item.player.personality
        );
      }
      groups.push({
        id,
        name,
        focus,
        memberIds: items.map((i) => i.player.id),
        cohesion: clamp(compatSum / items.length, 25, 95),
        leaderId: anchor.id,
      });
    };

    buildGroup('grp_leaders', 'Leadership Core', 'LEADERSHIP_CORE', leaders);
    buildGroup('grp_core', 'First-Team Core', 'EXPERIENCED_CORE', core);
    buildGroup('grp_youth', 'Academy & Youth Cohort', 'YOUTH_COHORT', youth);
    buildGroup('grp_new', 'New Arrivals', 'NEW_ARRIVALS', newArrivals);

    state.socialGroups = groups;
  }

  /**
   * Daily dressing-room progression: advances tenure, integrates new arrivals,
   * and drifts metrics gently toward equilibrium.
   */
  public static processDailyTick(
    state: ClubDynamicsState,
    squad: SimPlayer[],
    currentDate: string,
    captainId?: string,
    viceCaptainId?: string
  ): void {
    if (state.lastEvaluatedDate === currentDate) return;

    const activeIds = new Set(squad.filter((p) => !p.isRetired).map((p) => p.id));
    for (const pid of Object.keys(state.playerTenureDays)) {
      if (!activeIds.has(pid)) {
        delete state.playerTenureDays[pid];
      }
    }
    let compositionChanged = false;
    for (const p of squad) {
      if (p.isRetired) continue;
      if (state.playerTenureDays[p.id] === undefined) {
        state.playerTenureDays[p.id] = 0;
        compositionChanged = true;
      } else {
        state.playerTenureDays[p.id] += 1;
        if (state.playerTenureDays[p.id] === 45 || state.playerTenureDays[p.id] === 90) {
          compositionChanged = true;
        }
      }
    }

    // Gentle equilibrium recovery (prevents permanent collapse)
    const driftToward = (val: number, target: number) =>
      val < target ? Math.min(target, val + 0.25) : val > target ? Math.max(target, val - 0.15) : val;

    state.atmosphere = Math.round(driftToward(state.atmosphere, 66) * 10) / 10;
    state.cohesion = Math.round(driftToward(state.cohesion, 68) * 10) / 10;
    state.managerialSupport = Math.round(driftToward(state.managerialSupport, 65) * 10) / 10;

    // Recompute hierarchy weekly (every 7 days) or when composition changes
    const dayNum = Number(currentDate.slice(8, 10)) || 1;
    if (compositionChanged || dayNum % 7 === 0) {
      this.recomputeHierarchyAndGroups(state, squad, captainId, viceCaptainId);
    }

    state.lastEvaluatedDate = currentDate;
  }

  /**
   * Applies a bounded, deduplicated dressing-room event.
   */
  public static applyDynamicsEvent(
    state: ClubDynamicsState,
    squad: SimPlayer[],
    type: DynamicsEventType,
    currentDate: string,
    params: {
      eventKey: string;
      summary: string;
      affectedPlayerId?: string;
      captainId?: string;
      viceCaptainId?: string;
    }
  ): DynamicsEvent | null {
    if (state.processedEventKeys.includes(params.eventKey)) {
      return null;
    }

    let deltaAtmosphere = 0;
    let deltaCohesion = 0;
    let deltaSupport = 0;

    switch (type) {
      case 'LEADER_SOLD':
        deltaAtmosphere = -8;
        deltaCohesion = -7;
        deltaSupport = -5;
        break;
      case 'CAPTAIN_REMOVED':
        deltaAtmosphere = -6;
        deltaCohesion = -4;
        deltaSupport = -7;
        break;
      case 'NEW_SIGNING':
        deltaAtmosphere = 3;
        deltaCohesion = -3;
        deltaSupport = 2;
        if (params.affectedPlayerId) {
          state.playerTenureDays[params.affectedPlayerId] = 0;
        }
        break;
      case 'PROMISE_BROKEN':
        deltaAtmosphere = -6;
        deltaCohesion = -3;
        deltaSupport = -9;
        break;
      case 'WIN_STREAK':
        deltaAtmosphere = 7;
        deltaCohesion = 5;
        deltaSupport = 6;
        break;
      case 'LOSS_STREAK':
        deltaAtmosphere = -7;
        deltaCohesion = -4;
        deltaSupport = -6;
        break;
      case 'ACADEMY_PROMOTED':
        deltaAtmosphere = 4;
        deltaCohesion = 2;
        deltaSupport = 3;
        if (params.affectedPlayerId) {
          state.playerTenureDays[params.affectedPlayerId] = 180; // Academy graduates know the club
        }
        break;
      case 'DISPUTE_RESOLVED':
        deltaAtmosphere = 5;
        deltaCohesion = 4;
        deltaSupport = 5;
        break;
      case 'INFLUENTIAL_DROPPED':
        deltaAtmosphere = -4;
        deltaCohesion = -2;
        deltaSupport = -4;
        break;
      case 'MANAGER_CHANGE':
        deltaAtmosphere = 2;
        deltaCohesion = -3;
        deltaSupport = 0;
        state.managerialSupport = 60;
        break;
    }

    state.atmosphere = clamp(state.atmosphere + deltaAtmosphere);
    state.cohesion = clamp(state.cohesion + deltaCohesion);
    state.managerialSupport = clamp(state.managerialSupport + deltaSupport);

    const ev: DynamicsEvent = {
      id: `dyn_${currentDate}_${state.recentEvents.length + 1}`,
      eventKey: params.eventKey,
      date: currentDate,
      type,
      summary: params.summary,
      deltaAtmosphere,
      deltaCohesion,
      deltaSupport,
      affectedPlayerId: params.affectedPlayerId,
    };

    state.recentEvents.unshift(ev);
    if (state.recentEvents.length > MAX_RECENT_EVENTS) {
      state.recentEvents.length = MAX_RECENT_EVENTS;
    }

    state.processedEventKeys.push(params.eventKey);
    if (state.processedEventKeys.length > MAX_EVENT_KEYS) {
      state.processedEventKeys.shift();
    }

    // Update active tensions summary
    const tensions: string[] = [];
    if (state.atmosphere < 45) tensions.push('Dressing-room atmosphere is tense after recent events.');
    if (state.managerialSupport < 45) tensions.push('Some influential players question recent managerial decisions.');
    if (state.cohesion < 48) tensions.push('Squad cohesion is settling following recent personnel changes.');
    state.activeTensions = tensions;

    this.recomputeHierarchyAndGroups(state, squad, params.captainId, params.viceCaptainId);
    return ev;
  }
}
