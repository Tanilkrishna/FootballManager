import { SimClub, SimPlayer } from '../types/index.js';
import { Formation } from '../manager/manager-types.js';
import { AIManager } from '../manager/ai-manager.js';
import { ScoutingKnowledge } from '../scouting/scouting-types.js';
import { FogOfWarEngine } from '../scouting/fog-of-war.js';
import { OpponentBriefing, KeyOpponentPlayerBrief } from './matchday-types.js';

export class OpponentIntelGenerator {
  /**
   * Generates a Fog-of-War gated tactical intelligence briefing on the opponent.
   * Ensures unknown information remains unknown and exact player attributes/ratings
   * are NEVER leaked without sufficient scouting grade/knowledge.
   */
  public static generateBriefing(
    opponentClub: SimClub,
    opponentManager: AIManager | undefined,
    opponentPlayers: SimPlayer[],
    scoutingKnowledge: ScoutingKnowledge | undefined,
    referenceDate: string = '2024-09-02',
    analystInsightLevel: number = 0
  ): OpponentBriefing {
    const baseKnowledge = scoutingKnowledge
      ? Math.max(0, Math.min(100, scoutingKnowledge.knowledgeLevel))
      : 15; // Baseline public knowledge based on public media
    const insightBoost = Math.round((Math.max(0, Math.min(100, analystInsightLevel)) / 100) * 25);
    const knowledgeLevel = Math.min(95, Math.max(baseKnowledge, baseKnowledge + insightBoost));

    let scoutingGrade: OpponentBriefing['scoutingGrade'] = 'UNSCOUTED';
    if (knowledgeLevel >= 85) scoutingGrade = 'A';
    else if (knowledgeLevel >= 70) scoutingGrade = 'B';
    else if (knowledgeLevel >= 50) scoutingGrade = 'C';
    else if (knowledgeLevel >= 30) scoutingGrade = 'D';
    else if (knowledgeLevel >= 15) scoutingGrade = 'E';

    // Formation disclosure based on scouting knowledge
    let knownFormation: Formation | 'Unknown' = 'Unknown';
    if (knowledgeLevel >= 40 && opponentManager) {
      knownFormation = opponentManager.profile.preferredFormations[0] as Formation;
    }

    // Tactical tendencies disclosure
    let tacticalPhilosophy: string | 'Unknown' = 'Unknown';
    let pressingTendency: string | 'Unknown' = 'Unknown';
    let defensiveApproach: string | 'Unknown' = 'Unknown';
    let attackingPatterns: string | 'Unknown' = 'Unknown';

    if (knowledgeLevel >= 50 && opponentManager) {
      tacticalPhilosophy = opponentManager.profile.tacticalPhilosophy;
      pressingTendency = `${opponentManager.profile.pressingIntensity} Pressing`;
      defensiveApproach = `${opponentManager.profile.defensiveLinePreference} Defensive Line`;
      attackingPatterns = `${opponentManager.profile.preferredPlayingStyle.passingStyle} Passing, ${opponentManager.profile.preferredPlayingStyle.tempo} Tempo`;
    }

    // Identify top opponent players
    // Sort safely by overall rating without leaking exact numbers to user
    const sortedSquad = [...opponentPlayers].sort((a, b) => b.overallRating - a.overallRating);
    const keyCandidates = sortedSquad.slice(0, 3);

    const keyPlayers: KeyOpponentPlayerBrief[] = keyCandidates.map((player) => {
      const masked = FogOfWarEngine.maskPlayerProfile(
        player,
        scoutingKnowledge,
        false, // Not own club
        opponentClub.name,
        1_000_000,
        referenceDate
      );

      let ratingDisplay: string;
      if (knowledgeLevel >= 80 && masked.overallRating !== null) {
        ratingDisplay = `${masked.overallRating}`;
      } else if (masked.overallRatingRange) {
        ratingDisplay = `${masked.overallRatingRange.min} - ${masked.overallRatingRange.max}`;
      } else {
        ratingDisplay = '???';
      }

      const knownStrengths = masked.coachReport?.pros || [];
      const dangerLevel: KeyOpponentPlayerBrief['dangerLevel'] =
        player.overallRating >= 84 ? 'CRITICAL' : player.overallRating >= 78 ? 'HIGH' : 'MEDIUM';

      return {
        id: player.id,
        name: player.name,
        position: player.primaryPosition,
        knownStrengths: knowledgeLevel >= 30 ? knownStrengths : [],
        ratingDisplay,
        dangerLevel,
      };
    });

    // Derive team strengths and weaknesses
    const strengths: string[] = [];
    const weaknesses: string[] = [];

    if (knowledgeLevel >= 40) {
      if (opponentClub.reputation >= 80) {
        strengths.push('Elite European squad quality and high big-match experience');
      } else if (opponentClub.reputation >= 65) {
        strengths.push('Disciplined top-flight core with cohesive unit tactical execution');
      }

      if (opponentManager?.profile.tacticalPhilosophy === 'GEGENPRESS') {
        strengths.push('Intense high pressing can disrupt build-up play in initial 30 minutes');
        weaknesses.push('High defensive line vulnerable to pace in behind through balls');
      } else if (opponentManager?.profile.tacticalPhilosophy === 'TIKI_TAKA') {
        strengths.push('Exceptional ball retention and patience in midfield circulation');
        weaknesses.push('Susceptible to aggressive counter-attacks on sudden possession turnovers');
      } else if (opponentManager?.profile.tacticalPhilosophy === 'DIRECT_COUNTER') {
        strengths.push('Rapid attacking transitions and clinical finishing on breaks');
        weaknesses.push('Surrenders territorial possession and can struggle when conceding early');
      } else {
        strengths.push('Balanced tactical structure adaptable to fixture flow');
      }
    } else {
      strengths.push('Detailed tactical strengths require dedicated scouting observation');
      weaknesses.push('Opponent weaknesses unknown; deploy scout for tactical profiling');
    }

    return {
      opponentClubId: opponentClub.id,
      opponentName: opponentClub.name,
      opponentShortName: opponentClub.shortName,
      knowledgeLevel,
      scoutingGrade,
      lastScoutedDate: scoutingKnowledge?.lastScoutedDate || null,
      knownFormation,
      tacticalPhilosophy,
      pressingTendency,
      defensiveApproach,
      attackingPatterns,
      keyPlayers,
      strengths,
      weaknesses,
    };
  }
}
