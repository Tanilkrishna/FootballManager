import { SimPlayer } from '../types/index.js';
import { AttributeRange, MaskedPlayerProfile, ScoutingKnowledge } from './scouting-types.js';
import { PersonalityEngine } from '../personality/personality-engine.js';

function calculateAge(birthDate: string | null | undefined, referenceDate: string = '2024-09-02'): number | null {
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

export class FogOfWarEngine {
  /**
   * Applies server-authoritative fog-of-war masking to a player profile.
   *
   * SECURITY INVARIANT:
   * When isOwnClub is false and knowledgeLevel < 100:
   * - exactAttributes MUST be undefined (omitted from serialized JSON).
   * - overallRating and potentialRating MUST be null.
   * - Only uncertainty intervals (AttributeRange) are provided.
   * - Hidden personality traits are omitted unless knowledgeLevel >= 80.
   */
  public static maskPlayerProfile(
    player: SimPlayer,
    knowledge: ScoutingKnowledge | undefined,
    isOwnClub: boolean,
    clubName: string = 'Unknown Club',
    estimatedValueEur: number = 1_000_000,
    referenceDate: string = '2024-09-02'
  ): MaskedPlayerProfile {
    const knowledgeLevel = isOwnClub ? 100 : (knowledge ? Math.max(0, Math.min(100, knowledge.knowledgeLevel)) : 0);
    const isFullyScouted = isOwnClub || knowledgeLevel >= 100;

    const rawDob = (player as any).dateOfBirth || (player as any).birthDate;
    const birthDate = rawDob && rawDob !== 'UNKNOWN' ? rawDob : null;
    const age = (player as any).age ?? calculateAge(birthDate, referenceDate);

    const rawAttrs: Record<string, number> = (player.attributes as any) || {};

    if (isFullyScouted) {
      // 100% full visibility: exact ratings and attributes revealed
      const personalityTraits: Record<string, number> = {};
      const personalityKeys = ['consistency', 'bigMatchTemperament', 'controversy', 'injuryProneness', 'ambition', 'loyalty'];
      for (const key of personalityKeys) {
        if (typeof rawAttrs[key] === 'number') {
          personalityTraits[key] = rawAttrs[key];
        }
      }

      const pros = knowledge?.pros || this.derivePros(player);
      const cons = knowledge?.cons || this.deriveCons(player);

      return {
        id: player.id,
        name: player.name,
        clubId: player.clubId,
        clubName,
        primaryPosition: player.primaryPosition,
        secondaryPositions: player.secondaryPositions || [],
        nationality: (player as any).nationality || 'Unknown',
        birthDate,
        age,
        knowledgeLevel: 100,
        isFullyScouted: true,
        isOwnPlayer: isOwnClub,
        overallRating: player.overallRating,
        potentialRating: player.potentialRating,
        overallRatingRange: { min: player.overallRating, max: player.overallRating },
        potentialRatingRange: { min: player.potentialRating, max: player.potentialRating },
        estimatedMarketValueRangeEur: { min: estimatedValueEur, max: estimatedValueEur },
        exactAttributes: { ...rawAttrs },
        coachReport: {
          pros,
          cons,
          recommendation: knowledge?.recommendation || this.deriveRecommendation(player),
          personalityTraits,
        },
        personalitySummary: PersonalityEngine.getVisibleSummary(player, 100, isOwnClub),
        scoutingInfo: knowledge ? {
          lastScoutedDate: knowledge.lastScoutedDate,
        } : undefined,
      };
    }

    // Fog of war active (< 100% knowledge):
    // Calculate uncertainty interval width based on knowledgeLevel
    // 0% -> spread ±8 (width 16)
    // 50% -> spread ±4 (width 8)
    // 90% -> spread ±1 (width 2)
    const factor = (100 - knowledgeLevel) / 100;
    const attrSpread = Math.max(1, Math.round(8 * factor));
    const ovrSpread = Math.max(1, Math.round(5 * factor));
    const potSpread = Math.max(2, Math.round(7 * factor));

    const attributeRanges: Record<string, AttributeRange> = {};
    for (const [key, val] of Object.entries(rawAttrs)) {
      if (typeof val === 'number') {
        attributeRanges[key] = {
          min: Math.max(1, Math.round(val - attrSpread)),
          max: Math.min(99, Math.round(val + attrSpread)),
        };
      }
    }

    const valueMargin = 0.15 + (0.35 * factor); // 15% to 50% uncertainty in valuation
    const minVal = Math.round((estimatedValueEur * (1 - valueMargin)) / 25000) * 25000;
    const maxVal = Math.round((estimatedValueEur * (1 + valueMargin)) / 25000) * 25000;

    // Personality traits only revealed if knowledge >= 80%
    let personalityTraits: Record<string, number> | undefined = undefined;
    if (knowledgeLevel >= 80) {
      personalityTraits = {};
      const personalityKeys = ['consistency', 'bigMatchTemperament', 'injuryProneness'];
      for (const key of personalityKeys) {
        if (typeof rawAttrs[key] === 'number') {
          personalityTraits[key] = rawAttrs[key];
        }
      }
    }

    const pros = knowledgeLevel >= 40 ? (knowledge?.pros || this.derivePros(player)) : [];
    const cons = knowledgeLevel >= 40 ? (knowledge?.cons || this.deriveCons(player)) : [];

    return {
      id: player.id,
      name: player.name,
      clubId: player.clubId,
      clubName,
      primaryPosition: player.primaryPosition,
      secondaryPositions: player.secondaryPositions || [],
      nationality: (player as any).nationality || 'Unknown',
      birthDate,
      age,
      knowledgeLevel,
      isFullyScouted: false,
      isOwnPlayer: false,
      overallRating: null, // Strictly null: raw rating NEVER sent
      potentialRating: null, // Strictly null: raw potential NEVER sent
      overallRatingRange: {
        min: Math.max(40, Math.round(player.overallRating - ovrSpread)),
        max: Math.min(99, Math.round(player.overallRating + ovrSpread)),
      },
      potentialRatingRange: {
        min: Math.max(40, Math.round(player.potentialRating - potSpread)),
        max: Math.min(99, Math.round(player.potentialRating + potSpread)),
      },
      estimatedMarketValueRangeEur: {
        min: Math.max(25000, minVal),
        max: Math.max(50000, maxVal),
      },
      attributeRanges,
      coachReport: {
        pros,
        cons,
        recommendation: knowledgeLevel >= 50 ? (knowledge?.recommendation || this.deriveRecommendation(player)) : undefined,
        personalityTraits,
      },
      personalitySummary: PersonalityEngine.getVisibleSummary(player, knowledgeLevel, false),
      scoutingInfo: knowledge ? {
        lastScoutedDate: knowledge.lastScoutedDate,
      } : undefined,
    };
  }

  private static derivePros(player: SimPlayer): string[] {
    const pros: string[] = [];
    const attrs = player.attributes || {};
    if (attrs.finishing && attrs.finishing >= 80) pros.push('Clinical finisher inside the box');
    if (attrs.pace && attrs.pace >= 82) pros.push('Explosive acceleration and sprint speed');
    if (attrs.vision && attrs.vision >= 80) pros.push('Exceptional vision and passing range');
    if (attrs.standingTackle && attrs.standingTackle >= 80) pros.push('Strong ball winner in defensive duels');
    if (player.overallRating >= 80) pros.push('Proven performer at the highest level');
    if (player.potentialRating >= player.overallRating + 6) pros.push('High developmental ceiling');
    return pros.slice(0, 3);
  }

  private static deriveCons(player: SimPlayer): string[] {
    const cons: string[] = [];
    const attrs = player.attributes || {};
    if (attrs.injuryProneness && attrs.injuryProneness >= 65) cons.push('Susceptible to recurring injuries');
    if (attrs.stamina && attrs.stamina <= 60) cons.push('May struggle to maintain intensity over 90 minutes');
    if (attrs.composure && attrs.composure <= 60) cons.push('Can be rushed into poor decisions under pressure');
    if (player.overallRating <= 65) cons.push('Currently lacks technical polish for senior starter role');
    return cons.slice(0, 2);
  }

  private static deriveRecommendation(player: SimPlayer): 'SIGN' | 'CONSIDER' | 'MONITOR' | 'AVOID' {
    if (player.overallRating >= 80 || player.potentialRating >= 86) return 'SIGN';
    if (player.overallRating >= 74 || player.potentialRating >= 80) return 'CONSIDER';
    if (player.potentialRating >= 75) return 'MONITOR';
    return 'AVOID';
  }
}
