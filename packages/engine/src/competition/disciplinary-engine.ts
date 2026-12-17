import type {
  ActiveSuspensionState,
  Fixture,
  GranularActiveSuspension,
  SimPlayer,
} from '../types/index.js';
import {
  isPlayerSuspendedInCompetition,
  CompetitionSuspensionCheckResult,
} from '../world/state-normalizer.js';
import { CompetitionConfigRegistry } from './competition-config.js';
import type {
  DisciplinaryRecordResult,
  DisciplinaryRegulations,
  DisciplinaryServedResult,
  RecordDisciplinaryOptions,
} from './disciplinary-types.js';

export interface DisciplinaryInputEvent {
  readonly minute: number;
  readonly second?: number;
  readonly type: string;
  readonly primaryPlayerId?: string;
  readonly detail?: string;
}

export const DEFAULT_DOMESTIC_REGULATIONS: DisciplinaryRegulations = {
  yellowCardThresholds: [
    { threshold: 5, banMatches: 1 },
    { threshold: 10, banMatches: 2 },
    { threshold: 15, banMatches: 3 },
  ],
  directRedBanMatches: 3,
  secondYellowBanMatches: 1,
  suspensionScope: 'COMPETITION_ONLY',
};

export const DEFAULT_CONTINENTAL_REGULATIONS: DisciplinaryRegulations = {
  yellowCardThresholds: [
    { threshold: 3, banMatches: 1 },
    { threshold: 5, banMatches: 1 },
    { threshold: 7, banMatches: 1 },
    { threshold: 9, banMatches: 1 },
  ],
  directRedBanMatches: 1,
  secondYellowBanMatches: 1,
  suspensionScope: 'COMPETITION_ONLY',
};

export class DisciplinaryEngine {
  /**
   * Authoritatively retrieves disciplinary regulations for a competition and season.
   */
  public static getDisciplinaryRegulations(
    competitionId: string,
    season: string = '2024/2025'
  ): DisciplinaryRegulations {
    const config = CompetitionConfigRegistry.getConfig(competitionId, season);
    if (config?.disciplinaryRegulations) {
      return config.disciplinaryRegulations;
    }

    if (competitionId === 'CL' || config?.country === 'Europe') {
      return DEFAULT_CONTINENTAL_REGULATIONS;
    }

    return DEFAULT_DOMESTIC_REGULATIONS;
  }

  /**
   * Records match disciplinary events (yellow cards, second yellows, red cards)
   * into players' disciplinary state with competition isolation and deterministic PRNG seeds.
   */
  public static recordMatchDisciplinaryEvents(
    players: SimPlayer[],
    fixture: Fixture,
    events: DisciplinaryInputEvent[],
    options?: RecordDisciplinaryOptions
  ): DisciplinaryRecordResult[] {
    const results: DisciplinaryRecordResult[] = [];
    const playersMap = new Map<string, SimPlayer>();
    for (const p of players) {
      playersMap.set(p.id, p);
    }

    const regulations = this.getDisciplinaryRegulations(
      fixture.competitionId,
      fixture.season || '2024/2025'
    );

    // Track cards received within this exact match to detect second yellow cards
    const inMatchYellows = new Map<string, number>();

    // Process events chronologically
    const cardEvents = events.filter(
      (ev) => ev.type === 'YELLOW_CARD' || ev.type === 'RED_CARD'
    );

    // Deduplicate by sequenceNumber or timestamp
    cardEvents.sort((a, b) => {
      if (a.minute !== b.minute) return a.minute - b.minute;
      return (a.second || 0) - (b.second || 0);
    });

    const matchDateStr = options?.matchDate ||
      (fixture.scheduledDate instanceof Date
        ? fixture.scheduledDate.toISOString().split('T')[0]
        : String(fixture.scheduledDate).split('T')[0]);

    for (let i = 0; i < cardEvents.length; i++) {
      const ev = cardEvents[i];
      if (!ev.primaryPlayerId) continue;
      const player = playersMap.get(ev.primaryPlayerId);
      if (!player) continue;

      if (ev.type === 'YELLOW_CARD') {
        const priorMatchYellows = inMatchYellows.get(player.id) || 0;
        const currentMatchYellows = priorMatchYellows + 1;
        inMatchYellows.set(player.id, currentMatchYellows);

        if (currentMatchYellows === 2) {
          // Second yellow card in same match -> becomes red card
          player.redCardCount = (player.redCardCount || 0) + 1;

          const banMatches = regulations.secondYellowBanMatches;
          const suspId = `susp_${fixture.id}_${player.id}_second_yellow_${i}_${options?.seed ?? 0}`;

          const newSuspension: GranularActiveSuspension = {
            id: suspId,
            scopeType: 'KNOWN_COMPETITION',
            isLegacyUnclassified: false,
            competitionId: fixture.competitionId,
            applicableCompetitionIds: [fixture.competitionId],
            matchesRemaining: banMatches,
            totalMatches: banMatches,
            reason: 'RED_CARD',
            startDate: matchDateStr,
          };

          if (!Array.isArray(player.activeSuspensions)) {
            player.activeSuspensions = [];
          }
          player.activeSuspensions.push(newSuspension);

          results.push({
            playerId: player.id,
            playerName: player.name,
            cardType: 'RED_CARD',
            isSecondYellow: true,
            competitionId: fixture.competitionId,
            yellowCountInCompetition: player.competitionYellowCards?.[fixture.competitionId] || 0,
            totalYellowCount: player.yellowCardCount || 0,
            newSuspension,
          });
        } else {
          // Standard single yellow card
          player.yellowCardCount = (player.yellowCardCount || 0) + 1;
          player.competitionYellowCards = player.competitionYellowCards || {};
          const compYellows = (player.competitionYellowCards[fixture.competitionId] || 0) + 1;
          player.competitionYellowCards[fixture.competitionId] = compYellows;

          // Check accumulation threshold
          let newSuspension: GranularActiveSuspension | undefined = undefined;
          const matchedRule = regulations.yellowCardThresholds.find(
            (r) => r.threshold === compYellows
          );

          if (matchedRule) {
            const suspId = `susp_${fixture.id}_${player.id}_yellow_accum_${compYellows}_${i}_${options?.seed ?? 0}`;
            newSuspension = {
              id: suspId,
              scopeType: 'KNOWN_COMPETITION',
              isLegacyUnclassified: false,
              competitionId: fixture.competitionId,
              applicableCompetitionIds: [fixture.competitionId],
              matchesRemaining: matchedRule.banMatches,
              totalMatches: matchedRule.banMatches,
              reason: 'YELLOW_ACCUMULATION',
              startDate: matchDateStr,
            };
            if (!Array.isArray(player.activeSuspensions)) {
            player.activeSuspensions = [];
          }
          player.activeSuspensions.push(newSuspension);
          }

          results.push({
            playerId: player.id,
            playerName: player.name,
            cardType: 'YELLOW_CARD',
            isSecondYellow: false,
            competitionId: fixture.competitionId,
            yellowCountInCompetition: compYellows,
            totalYellowCount: player.yellowCardCount,
            newSuspension,
          });
        }
      } else if (ev.type === 'RED_CARD') {
        // Direct red card
        // If this player already received 2 yellow cards in this match, the red was already recorded
        if (inMatchYellows.get(player.id) === 2) {
          continue;
        }

        player.redCardCount = (player.redCardCount || 0) + 1;

        // Check if event detail indicates a lighter ban (e.g. DOGSO = 1 match) vs standard 3 matches
        let banMatches = regulations.directRedBanMatches;
        if (ev.detail && /denying a clear goal|dogso|professional foul/i.test(ev.detail)) {
          banMatches = 1;
        }

        const suspId = `susp_${fixture.id}_${player.id}_direct_red_${i}_${options?.seed ?? 0}`;

        const newSuspension: GranularActiveSuspension = {
          id: suspId,
          scopeType: 'KNOWN_COMPETITION',
          isLegacyUnclassified: false,
          competitionId: fixture.competitionId,
          applicableCompetitionIds: [fixture.competitionId],
          matchesRemaining: banMatches,
          totalMatches: banMatches,
          reason: 'RED_CARD',
          startDate: matchDateStr,
        };

        if (!Array.isArray(player.activeSuspensions)) {
          player.activeSuspensions = [];
        }
        player.activeSuspensions.push(newSuspension);

        results.push({
          playerId: player.id,
          playerName: player.name,
          cardType: 'RED_CARD',
          isSecondYellow: false,
          competitionId: fixture.competitionId,
          yellowCountInCompetition: player.competitionYellowCards?.[fixture.competitionId] || 0,
          totalYellowCount: player.yellowCardCount || 0,
          newSuspension,
        });
      }

      // Synchronize player projection based on canonical array precedence
      this.syncPlayerProjection(player);
    }

    return results;
  }

  /**
   * Serves suspensions for squad members of the participating clubs who sat out the fixture.
   * Matches remaining are decremented strictly when the fixture's competition falls within
   * the suspension's jurisdiction.
   */
  public static serveSuspensionsForFixture(
    fixture: Fixture,
    participatingPlayerIds: Set<string>,
    clubPlayers: SimPlayer[]
  ): DisciplinaryServedResult[] {
    const servedResults: DisciplinaryServedResult[] = [];
    const targetCompId = fixture.competitionId;

    for (const player of clubPlayers) {
      // If the player participated (played minutes or active on pitch), they did not serve a suspension
      if (participatingPlayerIds.has(player.id)) {
        continue;
      }

      // 1. Authoritative canonical array evaluation
      if (Array.isArray(player.activeSuspensions) && player.activeSuspensions.length > 0) {
        const remainingSuspensions: ActiveSuspensionState[] = [];
        let servedInThisFixture = false;

        for (const susp of player.activeSuspensions) {
          // If already served 1 ban in this fixture, preserve remaining without decrementing
          if (servedInThisFixture) {
            remainingSuspensions.push(susp);
            continue;
          }

          // Check if this suspension applies to targetCompId
          let applies = false;
          if (susp.scopeType === 'KNOWN_COMPETITION') {
            if (susp.competitionId === targetCompId) {
              applies = true;
            } else if (
              Array.isArray(susp.applicableCompetitionIds) &&
              susp.applicableCompetitionIds.includes(targetCompId)
            ) {
              applies = true;
            }
          } else if (susp.scopeType === 'UNKNOWN_SCOPE' && !susp.isQuarantined) {
            // Legacy unclassified suspension: applies to domestic fixtures
            applies = true;
          }

          if (applies && susp.matchesRemaining !== null && susp.matchesRemaining > 0) {
            const newRemaining = susp.matchesRemaining - 1;
            const isFullyServed = newRemaining <= 0;
            servedInThisFixture = true;

            servedResults.push({
              playerId: player.id,
              playerName: player.name,
              suspensionId: susp.id,
              competitionId: targetCompId,
              matchesRemaining: newRemaining,
              isFullyServed,
            });

            if (!isFullyServed) {
              // Update matchesRemaining
              if (susp.scopeType === 'KNOWN_COMPETITION') {
                const updated: GranularActiveSuspension = {
                  ...susp,
                  matchesRemaining: newRemaining,
                };
                remainingSuspensions.push(updated);
              } else {
                remainingSuspensions.push({
                  ...susp,
                  matchesRemaining: newRemaining,
                });
              }
            }
          } else {
            // Did not apply or already at 0 matches remaining
            remainingSuspensions.push(susp);
          }
        }

        player.activeSuspensions = remainingSuspensions;
        this.syncPlayerProjection(player);
      } else if (player.activeSuspensions === undefined && player.isSuspended) {
        // 2. Legacy unmigrated record fallback
        if ((player.suspensionMatchesRemaining ?? 0) > 0) {
          const newRemaining = (player.suspensionMatchesRemaining ?? 1) - 1;
          const isFullyServed = newRemaining <= 0;

          player.suspensionMatchesRemaining = newRemaining;
          if (isFullyServed) {
            player.isSuspended = false;
            player.suspensionMatchesRemaining = 0;
          }

          servedResults.push({
            playerId: player.id,
            playerName: player.name,
            suspensionId: `legacy_susp_${player.id}`,
            competitionId: targetCompId,
            matchesRemaining: newRemaining,
            isFullyServed,
          });
        }
      }
    }

    return servedResults;
  }

  /**
   * Evaluates if a player is suspended for a specific competition or fixture.
   */
  public static isPlayerSuspendedForFixture(
    player: SimPlayer,
    fixtureOrCompId: Fixture | string
  ): CompetitionSuspensionCheckResult {
    const compId = typeof fixtureOrCompId === 'string'
      ? fixtureOrCompId
      : fixtureOrCompId.competitionId;

    return isPlayerSuspendedInCompetition(player, compId);
  }

  /**
   * Synchronizes legacy boolean projection on player according to canonical array rules.
   */
  private static syncPlayerProjection(player: SimPlayer): void {
    if (!Array.isArray(player.activeSuspensions) || player.activeSuspensions.length === 0) {
      player.isSuspended = false;
      player.suspensionMatchesRemaining = 0;
      return;
    }

    let hasUniversalOrQuarantined = false;
    for (const susp of player.activeSuspensions) {
      if (susp.isQuarantined || susp.scopeType === 'UNKNOWN_SCOPE') {
        hasUniversalOrQuarantined = true;
        break;
      }
    }

    if (hasUniversalOrQuarantined) {
      player.isSuspended = true;
      player.suspensionMatchesRemaining = undefined;
    } else {
      // Known competition bans do NOT trigger global isSuspended: false
      player.isSuspended = false;
      player.suspensionMatchesRemaining = undefined;
    }
  }
}
