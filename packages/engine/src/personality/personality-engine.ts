import type { SimPlayer } from '../types/index.js';
import type {
  PersonalityAttributes,
  PersonalityClassification,
  PersonalityEventType,
  PersonalityEvolutionEvent,
  PlayerPersonalityProfile,
  VisiblePersonalitySummary,
} from './types.js';

const clampAttr = (val: number, min = 1, max = 100): number =>
  Math.max(min, Math.min(max, Math.round(val)));

const clampFloat = (val: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, val));

/**
 * Pure deterministic hash -> [0, 1) float from string + seed.
 * Ensures identical seed + playerId always yields identical personality initialization
 * regardless of squad iteration order.
 */
function deterministicUnit(seed: number, key: string, salt: string): number {
  const input = `${seed}:${key}:${salt}`;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function jitter(base: number, seed: number, playerId: string, salt: string, spread = 12): number {
  const u = deterministicUnit(seed, playerId, salt);
  const delta = (u * 2 - 1) * spread;
  return clampAttr(base + delta);
}

const CLASSIFICATION_LABELS: Record<PersonalityClassification, string> = {
  MODEL_PROFESSIONAL: 'Model Professional',
  NATURAL_LEADER: 'Natural Leader',
  HIGHLY_AMBITIOUS: 'Highly Ambitious',
  LOYAL_SERVANT: 'Loyal Servant',
  TEAM_ORIENTED: 'Team-Oriented',
  COMPETITIVE: 'Competitive',
  BALANCED: 'Balanced',
  RESERVED: 'Reserved',
  TEMPERAMENTAL: 'Temperamental',
  INCONSISTENT: 'Inconsistent',
  ADAPTABLE: 'Adaptable',
};

export class PersonalityEngine {
  public static readonly MIN_ATTR = 1;
  public static readonly MAX_ATTR = 100;

  /**
   * Initializes a deterministic, simulation-generated personality profile for a player.
   * Uses existing football simulation attributes as anchors plus seeded deterministic variation.
   */
  public static initializePersonality(player: SimPlayer, seed: number): PlayerPersonalityProfile {
    const attrs = player.attributes || ({} as SimPlayer['attributes']);
    const id = player.id;

    const baseAmbition = typeof attrs.ambition === 'number' ? attrs.ambition : 55;
    const baseLoyalty = typeof attrs.loyalty === 'number' ? attrs.loyalty : 55;
    const baseDetermination = typeof attrs.determination === 'number' ? attrs.determination : 55;
    const baseLeadership = typeof attrs.leadership === 'number' ? attrs.leadership : 50;
    const baseTeamwork = typeof attrs.teamwork === 'number' ? attrs.teamwork : 55;
    const baseConsistency = typeof attrs.consistency === 'number' ? attrs.consistency : 55;
    const baseBigMatch = typeof attrs.bigMatchTemperament === 'number' ? attrs.bigMatchTemperament : 55;
    const baseControversy = typeof attrs.controversy === 'number' ? attrs.controversy : 25;
    const baseComposure = typeof attrs.composure === 'number' ? attrs.composure : 55;

    const professionalismBase = Math.round(baseDetermination * 0.45 + baseConsistency * 0.35 + (100 - baseControversy) * 0.2);
    const temperamentBase = Math.round((100 - baseControversy) * 0.55 + baseComposure * 0.45);
    const adaptabilityBase = Math.round(baseTeamwork * 0.4 + baseComposure * 0.35 + 25 * 0.25);
    const competitivenessBase = Math.round(baseDetermination * 0.55 + baseAmbition * 0.45);
    const mediaHandlingBase = Math.round(temperamentBase * 0.5 + professionalismBase * 0.5);

    const attributes: PersonalityAttributes = {
      ambition: jitter(baseAmbition, seed, id, 'ambition', 8),
      professionalism: jitter(professionalismBase, seed, id, 'professionalism', 10),
      determination: jitter(baseDetermination, seed, id, 'determination', 6),
      loyalty: jitter(baseLoyalty, seed, id, 'loyalty', 8),
      adaptability: jitter(adaptabilityBase, seed, id, 'adaptability', 12),
      leadership: jitter(baseLeadership, seed, id, 'leadership', 6),
      temperament: jitter(temperamentBase, seed, id, 'temperament', 10),
      pressureHandling: jitter(baseBigMatch, seed, id, 'pressureHandling', 8),
      teamwork: jitter(baseTeamwork, seed, id, 'teamwork', 6),
      competitiveness: jitter(competitivenessBase, seed, id, 'competitiveness', 10),
      consistency: jitter(baseConsistency, seed, id, 'consistency', 6),
      mediaHandling: jitter(mediaHandlingBase, seed, id, 'mediaHandling', 10),
    };

    return {
      attributes,
      classification: this.classifyPersonality(attributes),
      isSimulated: true,
      dataSource: 'SIMULATION_INITIALIZED',
    };
  }

  /**
   * Normalizes an existing player's personality profile (or initializes one if missing on legacy saves).
   * Always re-derives `classification` from `attributes` so they cannot contradict.
   */
  public static normalizePersonality(player: SimPlayer, seed: number): PlayerPersonalityProfile {
    if (!player.personality || !player.personality.attributes) {
      const created = this.initializePersonality(player, seed);
      player.personality = created;
      return created;
    }

    const raw = player.personality.attributes;
    const normalizedAttrs: PersonalityAttributes = {
      ambition: clampAttr(Number(raw.ambition ?? 55)),
      professionalism: clampAttr(Number(raw.professionalism ?? 55)),
      determination: clampAttr(Number(raw.determination ?? 55)),
      loyalty: clampAttr(Number(raw.loyalty ?? 55)),
      adaptability: clampAttr(Number(raw.adaptability ?? 55)),
      leadership: clampAttr(Number(raw.leadership ?? 50)),
      temperament: clampAttr(Number(raw.temperament ?? 55)),
      pressureHandling: clampAttr(Number(raw.pressureHandling ?? 55)),
      teamwork: clampAttr(Number(raw.teamwork ?? 55)),
      competitiveness: clampAttr(Number(raw.competitiveness ?? 55)),
      consistency: clampAttr(Number(raw.consistency ?? 55)),
      mediaHandling: clampAttr(Number(raw.mediaHandling ?? 55)),
    };

    const profile: PlayerPersonalityProfile = {
      attributes: normalizedAttrs,
      classification: this.classifyPersonality(normalizedAttrs),
      isSimulated: true,
      dataSource: 'SIMULATION_INITIALIZED',
      lastEvolvedDate: player.personality.lastEvolvedDate,
    };
    player.personality = profile;
    return profile;
  }

  /**
   * Derives a single coherent personality classification from bounded attributes.
   */
  public static classifyPersonality(attrs: PersonalityAttributes): PersonalityClassification {
    if (attrs.temperament <= 36) {
      return 'TEMPERAMENTAL';
    }
    if (attrs.professionalism >= 78 && attrs.determination >= 72 && attrs.temperament >= 65) {
      return 'MODEL_PROFESSIONAL';
    }
    if (attrs.leadership >= 78 && attrs.determination >= 65 && attrs.teamwork >= 60 && attrs.temperament >= 50) {
      return 'NATURAL_LEADER';
    }
    if (attrs.consistency <= 38) {
      return 'INCONSISTENT';
    }
    if (attrs.ambition >= 78 && attrs.loyalty <= 55) {
      return 'HIGHLY_AMBITIOUS';
    }
    if (attrs.loyalty >= 78 && attrs.teamwork >= 60) {
      return 'LOYAL_SERVANT';
    }
    if (attrs.teamwork >= 76 && attrs.temperament >= 60) {
      return 'TEAM_ORIENTED';
    }
    if (attrs.competitiveness >= 78 && attrs.determination >= 72) {
      return 'COMPETITIVE';
    }
    if (attrs.adaptability >= 76 && attrs.pressureHandling >= 65) {
      return 'ADAPTABLE';
    }
    if (attrs.mediaHandling <= 42 && attrs.leadership <= 45) {
      return 'RESERVED';
    }
    return 'BALANCED';
  }

  /**
   * Bounded training/development multiplier (0.85 to 1.15).
   * Ability & potential remain primary; personality modulates consistency of development.
   */
  public static calculateTrainingInfluence(personality?: PlayerPersonalityProfile): number {
    if (!personality) return 1.0;
    const { professionalism, determination, ambition } = personality.attributes;
    const composite = professionalism * 0.5 + determination * 0.35 + ambition * 0.15;
    // Center around 55 -> 1.0, range roughly [0.85, 1.15]
    return Number(clampFloat(1.0 + (composite - 55) / 300, 0.85, 1.15).toFixed(3));
  }

  /**
   * Bounded emotional sensitivity multiplier (0.75 to 1.30) for managerial events.
   */
  public static calculateDecisionResponse(
    personality: PlayerPersonalityProfile | undefined,
    eventType: PersonalityEventType
  ): number {
    if (!personality) return 1.0;
    const a = personality.attributes;

    let score = 55;
    switch (eventType) {
      case 'PRAISE':
        score = a.ambition * 0.4 + a.professionalism * 0.3 + a.competitiveness * 0.3;
        break;
      case 'CRITICISM':
        // High temperament & professionalism absorb criticism calmly; low temperament reacts strongly
        score = (100 - a.temperament) * 0.5 + a.competitiveness * 0.3 + (100 - a.professionalism) * 0.2;
        break;
      case 'DROPPED':
      case 'PROMOTED':
        score = a.ambition * 0.45 + a.competitiveness * 0.35 + (100 - a.loyalty) * 0.2;
        break;
      case 'CONTRACT_OFFER':
        score = a.ambition * 0.5 + (100 - a.loyalty) * 0.5;
        break;
      case 'TRANSFER_LISTED':
        score = a.loyalty * 0.5 + (100 - a.adaptability) * 0.3 + (100 - a.temperament) * 0.2;
        break;
      case 'PROMISE_BROKEN':
        score = (100 - a.temperament) * 0.4 + a.loyalty * 0.3 + a.competitiveness * 0.3;
        break;
      case 'PROMISE_FULFILLED':
        score = a.loyalty * 0.5 + a.professionalism * 0.3 + a.teamwork * 0.2;
        break;
      case 'TEAM_SETBACK':
        score = (100 - a.determination) * 0.5 + (100 - a.pressureHandling) * 0.5;
        break;
      case 'BIG_MATCH':
        score = a.pressureHandling * 0.6 + a.determination * 0.4;
        break;
    }

    return Number(clampFloat(0.75 + (score / 100) * 0.55, 0.75, 1.3).toFixed(3));
  }

  /**
   * Deterministic personality compatibility score (0 - 100) between two players.
   */
  public static calculateCompatibility(
    a?: PlayerPersonalityProfile,
    b?: PlayerPersonalityProfile
  ): number {
    if (!a || !b) return 60;
    const pa = a.attributes;
    const pb = b.attributes;

    const professionalismGap = Math.abs(pa.professionalism - pb.professionalism);
    const ambitionGap = Math.abs(pa.ambition - pb.ambition);
    const teamworkAvg = (pa.teamwork + pb.teamwork) / 2;
    const temperamentAvg = (pa.temperament + pb.temperament) / 2;

    const raw =
      50 +
      (teamworkAvg - 50) * 0.35 +
      (temperamentAvg - 50) * 0.3 -
      professionalismGap * 0.2 -
      ambitionGap * 0.15;

    return clampAttr(raw, 10, 95);
  }

  /**
   * Produces a Fog-of-War compliant visible personality summary without exposing raw numbers.
   */
  public static getVisibleSummary(
    player: SimPlayer,
    knowledgeLevel: number,
    isOwnClub: boolean,
    seed: number = 1337
  ): VisiblePersonalitySummary {
    const profile = player.personality || this.initializePersonality(player, seed);
    const a = profile.attributes;
    const effKnowledge = isOwnClub ? 100 : clampAttr(knowledgeLevel, 0, 100);

    const allKnownTraits: string[] = [];
    const tendencies: string[] = [];
    const observations: string[] = [];

    if (a.professionalism >= 72) {
      allKnownTraits.push('Dedicated trainer');
      tendencies.push('Maintains high training standards regardless of selection');
    } else if (a.professionalism <= 40) {
      allKnownTraits.push('Needs structure in training');
      tendencies.push('Training focus can dip when unmotivated');
    }

    if (a.leadership >= 72) {
      allKnownTraits.push('Vocal dressing-room presence');
      observations.push('Naturally commands respect among teammates.');
    }

    if (a.ambition >= 75) {
      allKnownTraits.push('Driven by silverware and progression');
      tendencies.push('Expects competitive ambition from the club');
    }

    if (a.loyalty >= 75) {
      allKnownTraits.push('Strong club attachment');
      tendencies.push('Values stability and long-term club commitment');
    }

    if (a.determination >= 75) {
      allKnownTraits.push('Resilient under adversity');
      observations.push('Responds to setbacks with increased effort.');
    }

    if (a.temperament <= 40) {
      allKnownTraits.push('Fiery temperament');
      tendencies.push('Reacts strongly to criticism or broken promises');
    } else if (a.temperament >= 75) {
      allKnownTraits.push('Even-tempered');
      tendencies.push('Handles managerial feedback calmly');
    }

    if (a.pressureHandling >= 75) {
      allKnownTraits.push('Composed in high-stakes fixtures');
    }

    if (a.teamwork >= 75) {
      allKnownTraits.push('Selfless squad contributor');
    }

    if (a.adaptability >= 74) {
      allKnownTraits.push('Settles quickly in new environments');
    }

    if (allKnownTraits.length === 0) {
      allKnownTraits.push('Measured squad demeanor');
      tendencies.push('Shows balanced reactions to routine squad decisions');
    }

    // Apply Fog of War visibility gating
    let visibleTraits: string[];
    let visibleTendencies: string[];
    let visibleObservations: string[];
    let unknownCount: number;

    if (effKnowledge >= 80) {
      visibleTraits = allKnownTraits.slice(0, 5);
      visibleTendencies = tendencies.slice(0, 4);
      visibleObservations = observations.slice(0, 3);
      unknownCount = 0;
    } else if (effKnowledge >= 45) {
      visibleTraits = allKnownTraits.slice(0, 2);
      visibleTendencies = tendencies.slice(0, 1);
      visibleObservations = [];
      unknownCount = Math.max(1, allKnownTraits.length - visibleTraits.length + 2);
    } else {
      visibleTraits = [];
      visibleTendencies = ['Insufficient scouting knowledge to assess behavioral tendencies'];
      visibleObservations = [];
      unknownCount = 4;
    }

    const leadershipTrait =
      effKnowledge < 45
        ? 'Unknown (requires scouting)'
        : a.leadership >= 75
          ? 'Strong leader'
          : a.leadership >= 55
            ? 'Constructive voice'
            : 'Quiet presence';

    const professionalAttitude =
      effKnowledge < 45
        ? 'Unknown (requires scouting)'
        : a.professionalism >= 75
          ? 'Exemplary'
          : a.professionalism >= 55
            ? 'Reliable'
            : 'Requires guidance';

    const label = effKnowledge >= 45 ? CLASSIFICATION_LABELS[profile.classification] : 'Unassessed';
    const summary =
      effKnowledge >= 45
        ? `${label} profile with ${leadershipTrait.toLowerCase()} and ${professionalAttitude.toLowerCase()} professional standards.`
        : 'Scout this player further to uncover personality and dressing-room tendencies.';

    return {
      classification: effKnowledge >= 45 ? profile.classification : 'BALANCED',
      classificationLabel: label,
      summary,
      leadershipTrait,
      professionalAttitude,
      behavioralTendencies: visibleTendencies,
      knownTraits: visibleTraits,
      unknownTraitsCount: unknownCount,
      managerObservations: visibleObservations,
      knowledgeLevel: effKnowledge,
      isSimulated: true,
      disclaimer: 'Simulation-initialized behavioural profile (fictional gameplay attributes).',
    };
  }

  /**
   * Bounded long-term personality evolution (max ±2 per event, gated by date).
   */
  public static evolvePersonality(
    player: SimPlayer,
    event: PersonalityEvolutionEvent,
    currentDate: string,
    seed: number = 1337
  ): boolean {
    const profile = this.normalizePersonality(player, seed);
    if (profile.lastEvolvedDate === currentDate) {
      return false;
    }

    const a = profile.attributes;
    switch (event) {
      case 'LEADERSHIP_GROWTH':
        a.leadership = clampAttr(a.leadership + 1);
        break;
      case 'MENTORING_BOOST':
        a.professionalism = clampAttr(a.professionalism + 1);
        a.determination = clampAttr(a.determination + 1);
        break;
      case 'BIG_MATCH_EXPERIENCE':
        a.pressureHandling = clampAttr(a.pressureHandling + 1);
        break;
      case 'SETBACK_RESILIENCE':
        a.determination = clampAttr(a.determination + 1);
        break;
      case 'DISCIPLINARY_CONCERN':
        a.temperament = clampAttr(a.temperament - 1);
        break;
    }

    profile.classification = this.classifyPersonality(a);
    profile.lastEvolvedDate = currentDate;
    return true;
  }
}
