import type { SimPlayer } from '../types/index.js';
import { MoraleEngine } from '../morale/morale-engine.js';
import type {
  InteractionOutcome,
  InteractionRecord,
  InteractionType,
  ManagerPlayerRelationship,
  PlayerPromise,
} from './types.js';

const clamp = (val: number, min = 0, max = 100): number =>
  Math.max(min, Math.min(max, Math.round(val)));

function addDaysIso(dateStr: string, days: number): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return d.toISOString().slice(0, 10);
}

export interface AvailableInteractionOption {
  type: InteractionType;
  label: string;
  description: string;
  requiresConfirmation: boolean;
  onCooldownUntil?: string;
}

export class InteractionEngine {
  public static ensureRelationship(
    relationships: Record<string, ManagerPlayerRelationship>,
    playerId: string
  ): ManagerPlayerRelationship {
    if (!relationships[playerId]) {
      relationships[playerId] = {
        playerId,
        trust: 60,
        respect: 60,
        confidence: 60,
        activeDisputes: [],
        recentInteractions: [],
        cooldowns: {},
      };
    }
    return relationships[playerId];
  }

  public static getAvailableInteractions(params: {
    player: SimPlayer;
    relationship: ManagerPlayerRelationship;
    promises: PlayerPromise[];
    currentDate: string;
    tenureDays: number;
  }): AvailableInteractionOption[] {
    const { player, relationship, promises, currentDate, tenureDays } = params;
    const options: AvailableInteractionOption[] = [];

    const checkCooldown = (type: InteractionType): string | undefined => {
      const until = relationship.cooldowns[type];
      return until && until > currentDate ? until : undefined;
    };

    const pt = player.playingTimeStats;
    const hap = player.happiness;

    if (pt && (pt.starts > 0 || pt.subAppearances > 0)) {
      options.push({
        type: 'PRAISE_PERFORMANCE',
        label: 'Praise Recent Performance',
        description: 'Acknowledge recent match contributions.',
        requiresConfirmation: false,
        onCooldownUntil: checkCooldown('PRAISE_PERFORMANCE'),
      });
      options.push({
        type: 'CRITICIZE_PERFORMANCE',
        label: 'Criticize Recent Performance',
        description: 'Demand higher standards in recent matches.',
        requiresConfirmation: true,
        onCooldownUntil: checkCooldown('CRITICIZE_PERFORMANCE'),
      });
    }

    if (!player.isInjured) {
      options.push({
        type: 'PRAISE_TRAINING',
        label: 'Praise Training Attitude',
        description: 'Reward consistent effort on the training pitch.',
        requiresConfirmation: false,
        onCooldownUntil: checkCooldown('PRAISE_TRAINING'),
      });
    } else {
      options.push({
        type: 'ENCOURAGE_INJURED',
        label: 'Encourage During Recovery',
        description: 'Reassure the player while sidelined with injury.',
        requiresConfirmation: false,
        onCooldownUntil: checkCooldown('ENCOURAGE_INJURED'),
      });
    }

    if ((hap?.playingTimeSatisfaction ?? 70) < 62 || (pt?.consecutiveOmissions ?? 0) >= 2) {
      options.push({
        type: 'DISCUSS_PLAYING_TIME',
        label: 'Discuss Playing Time',
        description: 'Address concerns about first-team minutes.',
        requiresConfirmation: true,
        onCooldownUntil: checkCooldown('DISCUSS_PLAYING_TIME'),
      });
    }

    if ((hap?.contractSatisfaction ?? 70) < 62) {
      options.push({
        type: 'DISCUSS_CONTRACT',
        label: 'Discuss Contract Situation',
        description: 'Talk through contract expectations.',
        requiresConfirmation: true,
        onCooldownUntil: checkCooldown('DISCUSS_CONTRACT'),
      });
    }

    if ((hap?.longTermHappiness ?? 70) < 55) {
      options.push({
        type: 'DISCUSS_TRANSFER',
        label: 'Discuss Future & Transfer Plans',
        description: 'Clarify the player’s future at the club.',
        requiresConfirmation: true,
        onCooldownUntil: checkCooldown('DISCUSS_TRANSFER'),
      });
    }

    if (tenureDays < 30 && !relationship.cooldowns.WELCOME_SIGNING) {
      options.push({
        type: 'WELCOME_SIGNING',
        label: 'Welcome New Signing',
        description: 'Help the new arrival settle into the dressing room.',
        requiresConfirmation: false,
        onCooldownUntil: checkCooldown('WELCOME_SIGNING'),
      });
    }

    const leadership =
      player.personality?.attributes.leadership ?? player.attributes?.leadership ?? 50;
    if (leadership >= 68) {
      options.push({
        type: 'DISCUSS_LEADERSHIP',
        label: 'Discuss Leadership Role',
        description: 'Call on their influence to steady the dressing room.',
        requiresConfirmation: false,
        onCooldownUntil: checkCooldown('DISCUSS_LEADERSHIP'),
      });
    }

    const hasBrokenPromise = promises.some(
      (pr) => pr.playerId === player.id && pr.status === 'BROKEN'
    );
    if (hasBrokenPromise || relationship.activeDisputes.length > 0) {
      options.push({
        type: 'ADDRESS_BROKEN_PROMISE',
        label: 'Clear the Air Over Broken Promise',
        description: 'Attempt to rebuild trust after a broken commitment.',
        requiresConfirmation: true,
        onCooldownUntil: checkCooldown('ADDRESS_BROKEN_PROMISE'),
      });
    }

    return options;
  }

  public static executeInteraction(params: {
    player: SimPlayer;
    relationship: ManagerPlayerRelationship;
    promises: PlayerPromise[];
    type: InteractionType;
    managerReputation: number;
    currentDate: string;
    tenureDays: number;
    difficultyChallenge?: number; // 1.0 = Standard
  }): { success: boolean; error?: string; record?: InteractionRecord } {
    const {
      player,
      relationship,
      promises,
      type,
      managerReputation,
      currentDate,
      tenureDays,
      difficultyChallenge = 1.0,
    } = params;

    const available = this.getAvailableInteractions({
      player,
      relationship,
      promises,
      currentDate,
      tenureDays,
    });
    const option = available.find((o) => o.type === type);
    if (!option) {
      return {
        success: false,
        error: `Interaction "${type}" is not valid for ${player.name}'s current situation.`,
      };
    }
    if (option.onCooldownUntil) {
      return {
        success: false,
        error: `You recently held this conversation. Available again on ${option.onCooldownUntil}.`,
      };
    }

    const pAttrs = player.personality?.attributes;
    const professionalism = pAttrs?.professionalism ?? 55;
    const temperament = pAttrs?.temperament ?? 55;
    const ambition = pAttrs?.ambition ?? 55;

    // Composite receptivity score (no guaranteed universal success)
    const repBonus = (managerReputation - 50) * 0.25;
    const relBonus = (relationship.trust + relationship.respect - 120) * 0.2;
    const difficultyPenalty = (difficultyChallenge - 1.0) * 12;

    let outcome: InteractionOutcome = 'NEUTRAL';
    let trustDelta = 0;
    let respectDelta = 0;
    let confidenceDelta = 0;
    let moraleDelta = 0;
    let responseText = '';
    let cooldownDays = 14;

    if (type === 'PRAISE_PERFORMANCE' || type === 'PRAISE_TRAINING') {
      const score = 55 + professionalism * 0.2 + repBonus + relBonus - difficultyPenalty;
      if (score >= 62) {
        outcome = 'POSITIVE';
        trustDelta = 3;
        respectDelta = 2;
        confidenceDelta = 3;
        moraleDelta = 3;
        responseText = 'Appreciate the recognition, boss. I will keep pushing in training and matches.';
      } else {
        outcome = 'NEUTRAL';
        trustDelta = 1;
        respectDelta = 0;
        confidenceDelta = 1;
        moraleDelta = 1;
        responseText = 'Thanks, I am just focused on doing my job for the team.';
      }
      cooldownDays = 14;
    } else if (type === 'CRITICIZE_PERFORMANCE') {
      const score = temperament * 0.45 + professionalism * 0.35 + repBonus + relBonus - difficultyPenalty;
      if (score >= 60) {
        outcome = 'POSITIVE';
        trustDelta = 1;
        respectDelta = 3;
        confidenceDelta = -1;
        moraleDelta = -1;
        responseText = 'Fair point, boss. I know my standards need to be higher and I will respond.';
      } else {
        outcome = 'NEGATIVE';
        trustDelta = -5;
        respectDelta = -4;
        confidenceDelta = -4;
        moraleDelta = -5;
        responseText = 'I think that criticism is harsh and I do not agree with your assessment.';
      }
      cooldownDays = 14;
    } else if (type === 'WELCOME_SIGNING' || type === 'ENCOURAGE_INJURED' || type === 'DISCUSS_LEADERSHIP') {
      outcome = 'POSITIVE';
      trustDelta = 4;
      respectDelta = 3;
      confidenceDelta = 4;
      moraleDelta = 3;
      responseText =
        type === 'WELCOME_SIGNING'
          ? 'Thank you for the warm welcome. Looking forward to contributing right away.'
          : type === 'ENCOURAGE_INJURED'
            ? 'Means a lot to know I still have your backing while recovering.'
            : 'I am ready to set the standard in the dressing room.';
      cooldownDays = type === 'WELCOME_SIGNING' ? 3650 : 21;
    } else if (type === 'ADDRESS_BROKEN_PROMISE') {
      const score = temperament * 0.3 + repBonus + relBonus - difficultyPenalty;
      if (score >= 58) {
        outcome = 'CONCERN_RESOLVED';
        trustDelta = 6;
        respectDelta = 3;
        confidenceDelta = 3;
        moraleDelta = 3;
        relationship.activeDisputes = [];
        responseText = 'I appreciate you addressing it directly. Let us move forward.';
      } else {
        outcome = 'CONCERN_REMAINS';
        trustDelta = -2;
        respectDelta = -1;
        confidenceDelta = -1;
        moraleDelta = -2;
        responseText = 'Words are easy, but I need to see action on the pitch.';
      }
      cooldownDays = 21;
    } else {
      // DISCUSS_PLAYING_TIME / DISCUSS_CONTRACT / DISCUSS_TRANSFER
      const score = 45 + (100 - ambition) * 0.2 + repBonus + relBonus - difficultyPenalty;
      if (score >= 58) {
        outcome = 'CONCERN_RESOLVED';
        trustDelta = 4;
        respectDelta = 3;
        confidenceDelta = 3;
        moraleDelta = 3;
        responseText = 'Understood, boss. I trust your plan for the squad.';
      } else {
        outcome = 'CONCERN_REMAINS';
        trustDelta = -2;
        respectDelta = -2;
        confidenceDelta = -2;
        moraleDelta = -2;
        responseText = 'I hear what you are saying, but my concerns remain unresolved.';
      }
      cooldownDays = 21;
    }

    relationship.trust = clamp(relationship.trust + trustDelta);
    relationship.respect = clamp(relationship.respect + respectDelta);
    relationship.confidence = clamp(relationship.confidence + confidenceDelta);
    relationship.cooldowns[type] = addDaysIso(currentDate, cooldownDays);

    // Sync managerRelationshipScore through authoritative MoraleEngine (bounded + deduplicated)
    MoraleEngine.applyEvent({
      player,
      eventKey: `interact_${player.id}_${type}_${currentDate}`,
      category: 'MANAGER',
      label: `Manager conversation (${type.replace(/_/g, ' ').toLowerCase()})`,
      baseShortTermDelta: moraleDelta,
      baseLongTermDelta: trustDelta,
      currentDate,
      decayDays: 10,
      personalityEvent: moraleDelta >= 0 ? 'PRAISE' : 'CRITICISM',
    });

    const record: InteractionRecord = {
      id: `int_${player.id}_${currentDate}_${relationship.recentInteractions.length + 1}`,
      date: currentDate,
      type,
      outcome,
      playerResponse: responseText,
      trustDelta,
      respectDelta,
      confidenceDelta,
    };
    relationship.recentInteractions.unshift(record);
    if (relationship.recentInteractions.length > 10) {
      relationship.recentInteractions.length = 10;
    }

    return { success: true, record };
  }
}
