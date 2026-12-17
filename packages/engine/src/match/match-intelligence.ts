import { TacticalSetup } from '../types/index.js';
import { InteractiveMatchSnapshot } from './interactive-match-session.js';

export interface MatchIntelligenceWarning {
  id: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  category: 'FATIGUE' | 'DISCIPLINE' | 'TACTICAL_MISMATCH' | 'NUMERICAL';
  playerId?: string;
  playerName?: string;
  message: string;
}

export interface MatchIntelligenceRecommendation {
  id: string;
  type: 'SUBSTITUTION' | 'TACTICAL';
  title: string;
  rationale: string;
  substitution?: {
    playerOutId: string;
    playerOutName: string;
    playerInId: string;
    playerInName: string;
  };
  tacticalAdjustment?: Partial<TacticalSetup>;
}

export interface MatchIntelligenceReport {
  momentum: number; // -100 (away dominance) to +100 (home dominance)
  humanMomentumLabel: 'DOMINATING' | 'ON_TOP' | 'EVEN' | 'UNDER_PRESSURE' | 'HEAVY_PRESSURE';
  warnings: MatchIntelligenceWarning[];
  recommendations: MatchIntelligenceRecommendation[];
}

export class MatchIntelligenceEngine {
  /**
   * Produces explainable, non-fabricated match intelligence grounded strictly
   * in the authoritative InteractiveMatchSnapshot.
   */
  public static analyze(
    snapshot: InteractiveMatchSnapshot,
    humanClubId: string
  ): MatchIntelligenceReport {
    const isHumanHome = snapshot.homeClub.id === humanClubId;
    const humanClub = isHumanHome ? snapshot.homeClub : snapshot.awayClub;
    const oppClub = isHumanHome ? snapshot.awayClub : snapshot.homeClub;

    // 1. Recent 10-minute event momentum
    const windowStart = Math.max(0, snapshot.minute - 10);
    let rawMomentum = 0;
    for (const ev of snapshot.events) {
      if (ev.minute < windowStart) continue;
      const sign = ev.teamId === snapshot.homeClub.id ? 1 : -1;
      if (ev.type === 'GOAL') rawMomentum += sign * 35;
      else if (ev.type === 'SAVE') rawMomentum += sign * 15;
      else if (ev.type === 'SHOT_OFF_TARGET') rawMomentum += sign * 8;
      else if (ev.type === 'RED_CARD' || ev.type === 'SECOND_YELLOW') rawMomentum -= sign * 30;
    }
    const posBias = (snapshot.stats.homePossessionPct - 50) * 0.8;
    const momentum = Math.max(-100, Math.min(100, Math.round(rawMomentum + posBias)));
    const humanMomentum = isHumanHome ? momentum : -momentum;

    let humanMomentumLabel: MatchIntelligenceReport['humanMomentumLabel'] = 'EVEN';
    if (humanMomentum >= 35) humanMomentumLabel = 'DOMINATING';
    else if (humanMomentum >= 12) humanMomentumLabel = 'ON_TOP';
    else if (humanMomentum <= -35) humanMomentumLabel = 'HEAVY_PRESSURE';
    else if (humanMomentum <= -12) humanMomentumLabel = 'UNDER_PRESSURE';

    const warnings: MatchIntelligenceWarning[] = [];
    const recommendations: MatchIntelligenceRecommendation[] = [];

    const activeOnPitch = humanClub.activePlayers.filter(p => p.isOnField && !p.isSentOff);
    const canSub =
      humanClub.subsUsed < humanClub.maxSubs &&
      (snapshot.isPausedAtBreak || humanClub.windowsUsed < humanClub.maxWindows) &&
      humanClub.benchPlayers.length > 0;

    // 2. Fatigue warnings & substitution suggestions
    const fatigued = activeOnPitch
      .filter(p => p.primaryPosition !== 'GK' && p.condition < 68)
      .sort((a, b) => a.condition - b.condition);

    for (const p of fatigued.slice(0, 2)) {
      warnings.push({
        id: `warn-fatigue-${p.id}`,
        severity: p.condition < 58 ? 'CRITICAL' : 'WARNING',
        category: 'FATIGUE',
        playerId: p.id,
        playerName: p.name,
        message: `${p.name} (${p.activePosition}) is fatigued at ${Math.round(p.condition)}% condition.`,
      });

      if (canSub) {
        const replacement =
          humanClub.benchPlayers.find(b => b.primaryPosition === p.primaryPosition) ||
          humanClub.benchPlayers.find(b => b.primaryPosition !== 'GK');
        if (replacement) {
          recommendations.push({
            id: `rec-sub-fatigue-${p.id}`,
            type: 'SUBSTITUTION',
            title: `Replace fatigued ${p.name}`,
            rationale: `${p.name} is at ${Math.round(p.condition)}% condition; ${replacement.name} (${Math.round(replacement.condition)}%) brings fresh legs.`,
            substitution: {
              playerOutId: p.id,
              playerOutName: p.name,
              playerInId: replacement.id,
              playerInName: replacement.name,
            },
          });
        }
      }
    }

    // 3. Yellow card risk warnings
    const booked = activeOnPitch.filter(p => p.yellowCards >= 1);
    for (const p of booked.slice(0, 2)) {
      warnings.push({
        id: `warn-card-${p.id}`,
        severity: 'WARNING',
        category: 'DISCIPLINE',
        playerId: p.id,
        playerName: p.name,
        message: `${p.name} is on a yellow card; high pressing increases second-yellow risk.`,
      });
    }

    // 4. Tactical mismatch & scoreline recommendations
    const scoreDiff = humanClub.score - oppClub.score;
    if (scoreDiff < 0 && snapshot.minute >= 55 && humanClub.tactics.mentality !== 'ATTACKING' && humanClub.tactics.mentality !== 'VERY_ATTACKING') {
      recommendations.push({
        id: 'rec-tac-push',
        type: 'TACTICAL',
        title: 'Push higher to chase equalizer',
        rationale: `Trailing ${humanClub.score}-${oppClub.score} after ${snapshot.minute}'; increasing mentality to Attacking boosts shot creation.`,
        tacticalAdjustment: {
          mentality: 'ATTACKING',
          tempo: 'FAST',
        },
      });
    } else if (scoreDiff === 1 && snapshot.minute >= 75 && humanClub.tactics.mentality !== 'DEFENSIVE' && humanClub.tactics.mentality !== 'VERY_DEFENSIVE') {
      recommendations.push({
        id: 'rec-tac-protect',
        type: 'TACTICAL',
        title: 'Tighten up to protect lead',
        rationale: `Protecting a 1-goal lead late in the match; switching to Defensive lowers opponent chance quality.`,
        tacticalAdjustment: {
          mentality: 'DEFENSIVE',
          defensiveLine: 'DEEP',
        },
      });
    }

    if (oppClub.tactics.defensiveLine === 'HIGH' && humanClub.tactics.passingStyle !== 'DIRECT') {
      warnings.push({
        id: 'warn-opp-high-line',
        severity: 'INFO',
        category: 'TACTICAL_MISMATCH',
        message: `${oppClub.name} are playing a HIGH defensive line.`,
      });
      recommendations.push({
        id: 'rec-tac-direct',
        type: 'TACTICAL',
        title: 'Exploit high line with Direct passing',
        rationale: `Opponent's high defensive line leaves space behind; Direct passing and Fast Transition target those gaps.`,
        tacticalAdjustment: {
          passingStyle: 'DIRECT',
          buildUp: 'FAST_TRANSITION',
        },
      });
    }

    return {
      momentum,
      humanMomentumLabel,
      warnings,
      recommendations: recommendations.slice(0, 4),
    };
  }
}
