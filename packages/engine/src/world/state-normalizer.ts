import {
  ActiveSuspensionState,
  GranularActiveInjury,
  GranularActiveSuspension,
  LegacyUnclassifiedInjury,
  LegacyUnclassifiedSuspension,
  QuarantinedInjuryRecord,
  QuarantinedSuspensionRecord,
  SimPlayer,
} from '../types/index.js';

export interface CompetitionSuspensionCheckResult {
  readonly suspended: boolean;
  readonly reason?: string;
  readonly requiresContextResolution?: boolean;
}

export interface PlayerSelectionAvailabilityResult {
  readonly available: boolean;
  readonly reason?: string;
  readonly ineligibilityCategory?: 'INJURED' | 'SUSPENDED' | 'QUARANTINED';
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

/**
 * Validates that a string is a strict ISO calendar date (YYYY-MM-DD)
 * and represents an authentic Gregorian calendar date (rejecting invalid dates like 2026-02-31).
 */
export function isIsoDateString(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function isValidGranularInjury(val: unknown): val is GranularActiveInjury {
  if (!isRecord(val)) return false;
  if (typeof val.id !== 'string' || val.id.trim() === '') return false;
  if (val.isLegacyUnclassified !== false) return false;
  if (val.isQuarantined === true) return false;
  if (typeof val.originEventId !== 'string' || val.originEventId.trim() === '') return false;
  if (typeof val.type !== 'string' || val.type.trim() === '') return false;
  if (val.severity !== 'MINOR' && val.severity !== 'MODERATE' && val.severity !== 'SEVERE') return false;
  if (val.status !== 'TREATMENT' && val.status !== 'LIGHT_TRAINING') return false;
  if (!Number.isInteger(val.daysRemaining) || (val.daysRemaining as number) < 0) return false;
  if (!Number.isInteger(val.totalDays) || (val.totalDays as number) < 1) return false;
  if ((val.daysRemaining as number) > (val.totalDays as number)) return false;
  if (typeof val.description !== 'string' || val.description.trim() === '') return false;
  if (!isIsoDateString(val.occurredDate)) return false;
  return true;
}

export function isValidLegacyInjury(val: unknown): val is LegacyUnclassifiedInjury {
  if (!isRecord(val)) return false;
  if (typeof val.id !== 'string' || val.id.trim() === '') return false;
  if (val.isLegacyUnclassified !== true) return false;
  if (val.isQuarantined === true) return false;
  if (val.originEventId !== null) return false;
  if (val.type !== 'UNCLASSIFIED') return false;
  if (val.severity !== null) return false;
  if (val.status !== 'TREATMENT') return false;
  if (val.daysRemaining !== null && (!Number.isInteger(val.daysRemaining) || (val.daysRemaining as number) < 0)) return false;
  if (val.totalDays !== null && (!Number.isInteger(val.totalDays) || (val.totalDays as number) < 1)) return false;
  if (
    val.daysRemaining !== null &&
    val.totalDays !== null &&
    (val.daysRemaining as number) > (val.totalDays as number)
  ) {
    return false;
  }
  if (typeof val.description !== 'string' || val.description.trim() === '') return false;
  if (val.occurredDate !== null) return false;
  return true;
}

export function isValidGranularSuspension(val: unknown): val is GranularActiveSuspension {
  if (!isRecord(val)) return false;
  if (typeof val.id !== 'string' || val.id.trim() === '') return false;
  if (val.scopeType !== 'KNOWN_COMPETITION') return false;
  if (val.isLegacyUnclassified !== false) return false;
  if (val.isQuarantined === true) return false;
  if (typeof val.competitionId !== 'string' || val.competitionId.trim() === '') return false;
  if (!Number.isInteger(val.matchesRemaining) || (val.matchesRemaining as number) < 1) return false;
  if (!Number.isInteger(val.totalMatches) || (val.totalMatches as number) < 1) return false;
  if ((val.matchesRemaining as number) > (val.totalMatches as number)) return false;
  if (
    val.reason !== 'RED_CARD' &&
    val.reason !== 'YELLOW_ACCUMULATION' &&
    val.reason !== 'DISCIPLINARY'
  ) {
    return false;
  }
  if (!isIsoDateString(val.startDate)) return false;
  return true;
}

export function isValidLegacySuspension(val: unknown): val is LegacyUnclassifiedSuspension {
  if (!isRecord(val)) return false;
  if (typeof val.id !== 'string' || val.id.trim() === '') return false;
  if (val.scopeType !== 'UNKNOWN_SCOPE') return false;
  if (val.isLegacyUnclassified !== true) return false;
  if (val.isQuarantined === true) return false;
  if (val.competitionId !== null) return false;
  if (
    val.matchesRemaining !== null &&
    (!Number.isInteger(val.matchesRemaining) || (val.matchesRemaining as number) < 0)
  ) {
    return false;
  }
  if (
    val.totalMatches !== null &&
    (!Number.isInteger(val.totalMatches) || (val.totalMatches as number) < 1)
  ) {
    return false;
  }
  if (val.reason !== 'UNCLASSIFIED') return false;
  if (val.startDate !== null) return false;
  return true;
}

export class WorldStateNormalizer {
  /**
   * Normalizes a player's condition, fatigue, sharpness, injury, and disciplinary states
   * with strict type safety, Gregorian calendar verification, and zero fabricated data.
   */
  public static normalizePlayer(rawPlayer: unknown): SimPlayer {
    if (!isRecord(rawPlayer)) {
      throw new TypeError('WorldStateNormalizer: raw player must be a non-null object');
    }

    const player = rawPlayer as unknown as SimPlayer;

    // 1. Condition Normalization (Clamped 0.0 - 100.0, default 100.0)
    const rawCond = rawPlayer['condition'];
    if (typeof rawCond === 'number' && Number.isFinite(rawCond) && !Number.isNaN(rawCond)) {
      player.condition = Math.min(100, Math.max(0, rawCond));
    } else {
      player.condition = 100;
    }

    // 2. Cumulative Fatigue (Clamped 0.0 - 100.0, default 0.0)
    const rawFatigue = rawPlayer['cumulativeFatigue'];
    if (typeof rawFatigue === 'number' && Number.isFinite(rawFatigue) && !Number.isNaN(rawFatigue)) {
      player.cumulativeFatigue = Math.min(100, Math.max(0, rawFatigue));
    } else {
      player.cumulativeFatigue = 0;
    }

    // 3. Match Sharpness (Clamped 0.0 - 100.0, retains null for unmigrated legacy saves)
    const rawSharpness = rawPlayer['matchSharpness'];
    if (rawSharpness === null || rawSharpness === undefined) {
      player.matchSharpness = null;
    } else if (
      typeof rawSharpness === 'number' &&
      Number.isFinite(rawSharpness) &&
      !Number.isNaN(rawSharpness)
    ) {
      player.matchSharpness = Math.min(100, Math.max(0, rawSharpness));
    } else {
      player.matchSharpness = null;
    }

    // 3b. Progression XP (Default 0.0)
    const rawProgXp = rawPlayer['progressionXp'];
    if (typeof rawProgXp === 'number' && Number.isFinite(rawProgXp) && !Number.isNaN(rawProgXp)) {
      player.progressionXp = Math.max(0, rawProgXp);
    } else {
      player.progressionXp = 0;
    }

    // 4. Injury State Normalization
    const rawActiveInjury = rawPlayer['activeInjury'];
    if (rawActiveInjury !== undefined) {
      if (rawActiveInjury === null) {
        player.activeInjury = null;
        player.isInjured = false;
        player.injuryDaysRemaining = undefined;
        player.injuryWeeksRemaining = undefined;
        player.injuryDescription = undefined;
      } else if (isValidGranularInjury(rawActiveInjury)) {
        player.activeInjury = rawActiveInjury;
        player.isInjured = true;
        player.injuryDaysRemaining = rawActiveInjury.daysRemaining;
        player.injuryWeeksRemaining = Math.ceil(rawActiveInjury.daysRemaining / 7);
        player.injuryDescription = rawActiveInjury.description;
      } else if (isValidLegacyInjury(rawActiveInjury)) {
        player.activeInjury = rawActiveInjury;
        player.isInjured = true;
        player.injuryDaysRemaining = rawActiveInjury.daysRemaining ?? undefined;
        player.injuryWeeksRemaining =
          rawActiveInjury.daysRemaining !== null
            ? Math.ceil(rawActiveInjury.daysRemaining / 7)
            : undefined;
        player.injuryDescription = rawActiveInjury.description;
      } else {
        // Quarantined malformed injury
        const quarantined: QuarantinedInjuryRecord = {
          id: (isRecord(rawActiveInjury) && typeof rawActiveInjury.id === 'string' && rawActiveInjury.id) || `quarantine_inj_${player.id}`,
          isLegacyUnclassified: false,
          isQuarantined: true,
          quarantineReason: 'Malformed injury record failed structural runtime validation',
          rawPayload: rawActiveInjury,
          status: 'TREATMENT',
          daysRemaining: null,
          totalDays: null,
        };
        player.activeInjury = quarantined;
        player.isInjured = true;
        player.injuryDescription = `Quarantined Medical Condition: ${quarantined.quarantineReason}`;
        player.injuryDaysRemaining = undefined;
        player.injuryWeeksRemaining = undefined;
      }
    } else {
      // Unmigrated legacy record: preserve legacy fields directly without fabricating canonical activeInjury
      player.activeInjury = undefined;
      const legacyInjured = Boolean(rawPlayer['isInjured']);
      player.isInjured = legacyInjured;
      if (legacyInjured) {
        if (typeof rawPlayer['injuryDaysRemaining'] === 'number' && Number.isInteger(rawPlayer['injuryDaysRemaining'])) {
          player.injuryDaysRemaining = rawPlayer['injuryDaysRemaining'] as number;
        }
        if (typeof rawPlayer['injuryWeeksRemaining'] === 'number' && Number.isInteger(rawPlayer['injuryWeeksRemaining'])) {
          player.injuryWeeksRemaining = rawPlayer['injuryWeeksRemaining'] as number;
        }
        if (typeof rawPlayer['injuryDescription'] === 'string') {
          player.injuryDescription = rawPlayer['injuryDescription'];
        }
      }
    }

    // 5. Suspension State Normalization
    const rawSuspensions = rawPlayer['activeSuspensions'];
    if (rawSuspensions !== undefined) {
      if (Array.isArray(rawSuspensions)) {
        // Canonical array is authoritative
        if (rawSuspensions.length === 0) {
          player.activeSuspensions = [];
          player.isSuspended = false;
          player.suspensionMatchesRemaining = 0;
        } else {
          const normalizedSuspensions: ActiveSuspensionState[] = [];
          let hasUniversalOrQuarantinedBlock = false;

          for (const item of rawSuspensions) {
            if (isValidGranularSuspension(item)) {
              normalizedSuspensions.push(item);
            } else if (isValidLegacySuspension(item)) {
              normalizedSuspensions.push(item);
              hasUniversalOrQuarantinedBlock = true;
            } else {
              const quarantined: QuarantinedSuspensionRecord = {
                id: (isRecord(item) && typeof item.id === 'string' && item.id) || `quarantine_susp_${player.id}_${normalizedSuspensions.length}`,
                scopeType: 'UNKNOWN_SCOPE',
                isLegacyUnclassified: false,
                isQuarantined: true,
                quarantineReason: 'Malformed suspension record failed structural validation',
                rawPayload: item,
                competitionId: null,
                matchesRemaining: null,
                totalMatches: null,
              };
              normalizedSuspensions.push(quarantined);
              hasUniversalOrQuarantinedBlock = true;
            }
          }

          player.activeSuspensions = normalizedSuspensions;

          // Competition-Aware Projection Rule:
          // If ALL active suspensions are KNOWN_COMPETITION, isSuspended is FALSE globally!
          // It is set to true ONLY if there is an unresolved UNKNOWN_SCOPE or quarantined ban.
          if (hasUniversalOrQuarantinedBlock) {
            player.isSuspended = true;
            player.suspensionMatchesRemaining = undefined;
          } else {
            player.isSuspended = false;
            player.suspensionMatchesRemaining = undefined;
          }
        }
      } else {
        // Corrupted activeSuspensions that is not an array: quarantine
        const quarantined: QuarantinedSuspensionRecord = {
          id: `quarantine_susp_${player.id}`,
          scopeType: 'UNKNOWN_SCOPE',
          isLegacyUnclassified: false,
          isQuarantined: true,
          quarantineReason: 'activeSuspensions must be an array when defined',
          rawPayload: rawSuspensions,
          competitionId: null,
          matchesRemaining: null,
          totalMatches: null,
        };
        player.activeSuspensions = [quarantined];
        player.isSuspended = true;
        player.suspensionMatchesRemaining = undefined;
      }
    } else {
      // Unmigrated legacy record: preserve legacy fields directly without fabricating canonical activeSuspensions
      player.activeSuspensions = undefined;
      const legacySuspended = Boolean(rawPlayer['isSuspended']);
      player.isSuspended = legacySuspended;
      if (
        typeof rawPlayer['suspensionMatchesRemaining'] === 'number' &&
        Number.isInteger(rawPlayer['suspensionMatchesRemaining'])
      ) {
        player.suspensionMatchesRemaining = rawPlayer['suspensionMatchesRemaining'] as number;
      } else {
        player.suspensionMatchesRemaining = legacySuspended ? 1 : 0;
      }
    }

    // 6. Competition Yellow Cards Normalization
    const rawCompYellows = rawPlayer['competitionYellowCards'];
    if (isRecord(rawCompYellows)) {
      const normalizedCompYellows: Record<string, number> = {};
      for (const [compId, count] of Object.entries(rawCompYellows)) {
        if (typeof count === 'number' && Number.isInteger(count) && count >= 0) {
          normalizedCompYellows[compId] = count;
        }
      }
      player.competitionYellowCards = normalizedCompYellows;
    } else {
      player.competitionYellowCards = undefined;
    }

    return player;
  }
}

/**
 * Authoritatively determines player suspension eligibility for a target competition.
 *
 * PRECEDENCE AND SAFETY CONTRACT:
 * 1. Canonical Array Precedence: If Array.isArray(player.activeSuspensions), it is authoritative.
 *    - An empty array (activeSuspensions: []) strictly signifies ALL suspensions have been served.
 *    - In this case, returns { suspended: false } immediately. The legacy boolean is NEVER consulted.
 * 2. Fail-Closed on Missing Context:
 *    - If targetCompetitionId is omitted (undefined or whitespace), and the player has ANY active suspension
 *      (known, unknown, or quarantined), it returns { suspended: true, reason: 'Suspended (Target Competition Context Required)' }.
 *    - It is physically impossible to fail-open when competition context is missing.
 * 3. Quarantined Records: Always returns { suspended: true } across all competitions.
 * 4. Unknown Scope Records: Conservatively returns { suspended: true } across all competitions.
 * 5. Known Competition Records: Returns { suspended: true } strictly when susp.competitionId === targetCompetitionId.
 * 6. Legacy Fallback: Consulted ONLY when player.activeSuspensions === undefined.
 */
export function isPlayerSuspendedInCompetition(
  player: SimPlayer,
  targetCompetitionId?: string
): CompetitionSuspensionCheckResult {
  // 1. Authoritative Canonical Array Evaluation
  if (Array.isArray(player.activeSuspensions)) {
    // Rule 1: Empty canonical array means ALL bans are served.
    if (player.activeSuspensions.length === 0) {
      return { suspended: false };
    }

    // Rule 2: Fail-Closed if target competition context is missing or blank.
    const normalizedTargetId = targetCompetitionId?.trim();
    if (!normalizedTargetId) {
      return {
        suspended: true,
        reason: 'Suspended (Target Competition Context Required)',
        requiresContextResolution: true,
      };
    }

    // Evaluate active suspensions against the verified target competition context
    for (const susp of player.activeSuspensions) {
      // Rule 3: Quarantined records block everywhere
      if (susp.isQuarantined) {
        return {
          suspended: true,
          reason: `Quarantined Disciplinary Record: ${susp.quarantineReason}`,
        };
      }

      // Rule 4: Unknown scope legacy suspensions block everywhere (fail-closed)
      if (susp.scopeType === 'UNKNOWN_SCOPE') {
        return {
          suspended: true,
          reason: 'Suspended (Disciplinary Jurisdiction Unresolved)',
        };
      }

      // Rule 5: Known competition suspensions block matching competition
      if (susp.scopeType === 'KNOWN_COMPETITION') {
        const matchesComp =
          susp.competitionId === normalizedTargetId ||
          (Array.isArray(susp.applicableCompetitionIds) &&
            susp.applicableCompetitionIds.includes(normalizedTargetId));
        if (matchesComp) {
          return {
            suspended: true,
            reason: `Suspended in ${normalizedTargetId} (${susp.matchesRemaining} match ban active)`,
          };
        }
      }
    }

    // Player has known suspensions, but none apply to normalizedTargetId
    return { suspended: false };
  }

  // 2. Unmigrated Legacy Fallback (Consulted ONLY when activeSuspensions === undefined)
  if (player.isSuspended) {
    return {
      suspended: true,
      reason: `Suspended (${player.suspensionMatchesRemaining ?? 1} match ban active)`,
    };
  }

  return { suspended: false };
}

/**
 * High-level selection clearance validator evaluating both medical (injuries)
 * and disciplinary (competition-scoped suspensions) status.
 */
export function isPlayerAvailableForSelection(
  player: SimPlayer,
  targetCompetitionId?: string
): PlayerSelectionAvailabilityResult {
  // 1. Medical Injury Clearance
  if (player.activeInjury) {
    if (player.activeInjury.isQuarantined) {
      return {
        available: false,
        reason: `Quarantined Medical Condition: ${player.activeInjury.quarantineReason}`,
        ineligibilityCategory: 'QUARANTINED',
      };
    }
    return {
      available: false,
      reason: `Injured: ${player.activeInjury.description}`,
      ineligibilityCategory: 'INJURED',
    };
  }
  if (player.isInjured) {
    return {
      available: false,
      reason: player.injuryDescription || 'Injured (Medical leave)',
      ineligibilityCategory: 'INJURED',
    };
  }

  // 2. Disciplinary Suspension Clearance
  const suspCheck = isPlayerSuspendedInCompetition(player, targetCompetitionId);
  if (suspCheck.suspended) {
    return {
      available: false,
      reason: suspCheck.reason || 'Suspended',
      ineligibilityCategory: 'SUSPENDED',
    };
  }

  return { available: true };
}
