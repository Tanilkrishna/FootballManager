import type { SimPlayer, Fixture } from '../types/index.js';
import type { SquadRole, PlayerContract } from '../transfer/transfer-types.js';
import type { PlayerMatchPerformance } from '../match/match-types.js';
import { MoraleEngine } from '../morale/morale-engine.js';
import type {
  ExtendedSquadRole,
  PlayerPromise,
  PlayingTimeTracker,
  PromiseType,
} from './types.js';

const MAX_RECORDED_FIXTURES = 60;

function addDaysIso(dateStr: string, days: number): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return d.toISOString().slice(0, 10);
}

export class PromiseEngine {
  public static mapLegacyRole(role?: SquadRole | ExtendedSquadRole | string): ExtendedSquadRole {
    switch (role) {
      case 'KEY_PLAYER':
      case 'STAR_PLAYER':
        return 'STAR_PLAYER';
      case 'IMPORTANT_PLAYER':
        return 'IMPORTANT_PLAYER';
      case 'FIRST_TEAM':
      case 'REGULAR_STARTER':
        return 'REGULAR_STARTER';
      case 'SQUAD_PLAYER':
        return 'SQUAD_PLAYER';
      case 'ROTATION':
        return 'ROTATION';
      case 'BACKUP':
        return 'BACKUP';
      case 'PROSPECT':
        return 'PROSPECT';
      case 'YOUTH_PROSPECT':
        return 'YOUTH_PROSPECT';
      default:
        return 'SQUAD_PLAYER';
    }
  }

  public static expectedStartShareForRole(role: ExtendedSquadRole): number {
    switch (role) {
      case 'STAR_PLAYER':
        return 0.80;
      case 'IMPORTANT_PLAYER':
        return 0.65;
      case 'REGULAR_STARTER':
        return 0.55;
      case 'SQUAD_PLAYER':
        return 0.35;
      case 'ROTATION':
        return 0.25;
      case 'BACKUP':
        return 0.10;
      case 'PROSPECT':
        return 0.08;
      case 'YOUTH_PROSPECT':
        return 0.05;
    }
  }

  public static ensurePlayingTimeTracker(player: SimPlayer, season: string): PlayingTimeTracker {
    if (!player.playingTimeStats || player.playingTimeStats.season !== season) {
      player.playingTimeStats = {
        season,
        starts: 0,
        subAppearances: 0,
        minutesPlayed: 0,
        eligibleFixtures: 0,
        consecutiveOmissions: 0,
        unavailableFixtures: 0,
        recordedFixtureIds: [],
      };
    }
    return player.playingTimeStats;
  }

  /**
   * Idempotently records playing time for a completed fixture.
   * Injured or suspended players are marked unavailable rather than omitted,
   * so managers are never punished for unavailable players.
   */
  public static recordFixturePlayingTime(params: {
    fixture: Fixture;
    squad: SimPlayer[];
    performances: PlayerMatchPerformance[];
    contractsByPlayerId: Map<string, PlayerContract>;
    currentDate: string;
  }): number {
    const { fixture, squad, performances, contractsByPlayerId, currentDate } = params;
    if (fixture.status !== 'COMPLETED') return 0;

    const perfByPlayer = new Map<string, PlayerMatchPerformance>();
    for (const p of performances) {
      perfByPlayer.set(p.playerId, p);
    }

    let updated = 0;
    for (const player of squad) {
      if (player.isRetired || player.id.includes('_gen_')) continue;
      const tracker = this.ensurePlayingTimeTracker(player, fixture.season);
      if (tracker.recordedFixtureIds.includes(fixture.id)) {
        continue;
      }

      tracker.recordedFixtureIds.push(fixture.id);
      if (tracker.recordedFixtureIds.length > MAX_RECORDED_FIXTURES) {
        tracker.recordedFixtureIds.shift();
      }

      const isUnavailable = Boolean(player.isInjured || player.isSuspended);
      const perf = perfByPlayer.get(player.id);
      const mins = perf?.minutesPlayed ?? 0;

      if (mins > 0) {
        tracker.eligibleFixtures += 1;
        tracker.minutesPlayed += mins;
        tracker.consecutiveOmissions = 0;
        tracker.lastMatchDate = currentDate;
        if (mins >= 45) {
          tracker.starts += 1;
        } else {
          tracker.subAppearances += 1;
        }
      } else if (isUnavailable) {
        tracker.unavailableFixtures += 1;
        // Do NOT increment consecutiveOmissions or penalize playing-time satisfaction
      } else {
        tracker.eligibleFixtures += 1;
        tracker.consecutiveOmissions += 1;
      }

      // Update playing-time satisfaction once enough sample exists
      if (tracker.eligibleFixtures >= 3 && !isUnavailable) {
        const contract = contractsByPlayerId.get(player.id);
        const role = this.mapLegacyRole(player.extendedSquadRole ?? contract?.squadRole);
        const expected = this.expectedStartShareForRole(role);
        const actualShare = (tracker.starts + tracker.subAppearances * 0.4) / tracker.eligibleFixtures;

        if (actualShare < expected - 0.25 && tracker.consecutiveOmissions >= 3) {
          MoraleEngine.applyEvent({
            player,
            eventKey: `pt_low_${fixture.id}_${player.id}`,
            category: 'PLAYING_TIME',
            label: 'Concerned about lack of first-team minutes',
            baseShortTermDelta: -3,
            baseLongTermDelta: -5,
            currentDate,
            decayDays: 14,
            personalityEvent: 'DROPPED',
          });
        } else if (actualShare >= expected && mins >= 60) {
          MoraleEngine.applyEvent({
            player,
            eventKey: `pt_good_${fixture.id}_${player.id}`,
            category: 'PLAYING_TIME',
            label: 'Satisfied with regular playing time',
            baseShortTermDelta: 1,
            baseLongTermDelta: 3,
            currentDate,
            decayDays: 10,
          });
        }
      }

      updated++;
    }

    return updated;
  }

  /**
   * Creates an authoritative promise if no active promise of the same type already exists for the player.
   */
  public static createPromise(params: {
    promises: PlayerPromise[];
    playerId: string;
    clubId: string;
    type: PromiseType;
    createdDate: string;
    durationDays?: number;
    targetValue?: number;
    targetRole?: ExtendedSquadRole;
    linkedOperationId?: string;
  }): { created: boolean; promise: PlayerPromise } {
    const {
      promises,
      playerId,
      clubId,
      type,
      createdDate,
      durationDays = 60,
      targetValue = type === 'PLAYING_TIME' ? 4 : 1,
      targetRole,
      linkedOperationId,
    } = params;

    const existing = promises.find(
      (p) => p.playerId === playerId && p.type === type && p.status === 'ACTIVE'
    );
    if (existing) {
      return { created: false, promise: existing };
    }

    const titles: Record<PromiseType, string> = {
      PLAYING_TIME: `Give regular first-team appearances (${targetValue}+ starts)`,
      CONTRACT_REVIEW: 'Offer improved contract terms',
      LOAN_OPPORTUNITY: 'Arrange a loan move for first-team football',
      TRANSFER_CONSIDERATION: 'Consider reasonable transfer offers',
      SQUAD_ROLE_ADJUSTMENT: 'Adjust agreed squad role',
    };

    const promise: PlayerPromise = {
      id: `prom_${playerId}_${type}_${createdDate}`,
      playerId,
      clubId,
      type,
      title: titles[type],
      createdDate,
      deadlineDate: addDaysIso(createdDate, durationDays),
      targetValue,
      currentValue: 0,
      targetRole,
      status: 'ACTIVE',
      linkedOperationId,
    };

    promises.push(promise);
    return { created: true, promise };
  }

  /**
   * Evaluates all ACTIVE promises against authoritative game state.
   * Terminal states (FULFILLED / BROKEN / CANCELLED / EXPIRED) are immutable.
   */
  public static evaluatePromises(params: {
    promises: PlayerPromise[];
    playersById: Map<string, SimPlayer>;
    contractsByPlayerId: Map<string, PlayerContract>;
    transferListedPlayerIds: Set<string>;
    loanedOutPlayerIds: Set<string>;
    currentDate: string;
  }): Array<{ promise: PlayerPromise; newStatus: 'FULFILLED' | 'BROKEN' | 'CANCELLED' }> {
    const {
      promises,
      playersById,
      contractsByPlayerId,
      transferListedPlayerIds,
      loanedOutPlayerIds,
      currentDate,
    } = params;

    const resolved: Array<{ promise: PlayerPromise; newStatus: 'FULFILLED' | 'BROKEN' | 'CANCELLED' }> = [];

    for (const promise of promises) {
      if (promise.status !== 'ACTIVE') continue;

      const player = playersById.get(promise.playerId);
      if (!player || player.isRetired || player.clubId !== promise.clubId) {
        if (promise.type === 'LOAN_OPPORTUNITY' && loanedOutPlayerIds.has(promise.playerId)) {
          promise.status = 'FULFILLED';
          promise.resolvedDate = currentDate;
          promise.resolutionReason = 'Player secured a loan move.';
          resolved.push({ promise, newStatus: 'FULFILLED' });
        } else if (promise.type === 'TRANSFER_CONSIDERATION' && player && player.clubId !== promise.clubId) {
          promise.status = 'FULFILLED';
          promise.resolvedDate = currentDate;
          promise.resolutionReason = 'Transfer move completed.';
          resolved.push({ promise, newStatus: 'FULFILLED' });
        } else {
          promise.status = 'CANCELLED';
          promise.resolvedDate = currentDate;
          promise.resolutionReason = 'Player is no longer at the club.';
          resolved.push({ promise, newStatus: 'CANCELLED' });
        }
        continue;
      }

      if (promise.type === 'PLAYING_TIME') {
        const tracker = player.playingTimeStats;
        if (tracker) {
          promise.currentValue = tracker.starts;
        }
        if (promise.currentValue >= promise.targetValue) {
          promise.status = 'FULFILLED';
          promise.resolvedDate = currentDate;
          promise.resolutionReason = `Completed ${promise.currentValue} starts before deadline.`;
          MoraleEngine.applyEvent({
            player,
            eventKey: `prom_ok_${promise.id}`,
            category: 'PROMISE',
            label: 'Manager fulfilled playing-time promise',
            baseShortTermDelta: 6,
            baseLongTermDelta: 8,
            currentDate,
            decayDays: 21,
            personalityEvent: 'PROMISE_FULFILLED',
          });
          resolved.push({ promise, newStatus: 'FULFILLED' });
          continue;
        }
      } else if (promise.type === 'CONTRACT_REVIEW') {
        const contract = contractsByPlayerId.get(player.id);
        if (contract && contract.startDate >= promise.createdDate) {
          promise.currentValue = 1;
          promise.status = 'FULFILLED';
          promise.resolvedDate = currentDate;
          promise.resolutionReason = 'New contract agreed.';
          MoraleEngine.applyEvent({
            player,
            eventKey: `prom_ok_${promise.id}`,
            category: 'PROMISE',
            label: 'Manager honored contract review promise',
            baseShortTermDelta: 6,
            baseLongTermDelta: 8,
            currentDate,
            decayDays: 21,
            personalityEvent: 'PROMISE_FULFILLED',
          });
          resolved.push({ promise, newStatus: 'FULFILLED' });
          continue;
        }
      } else if (promise.type === 'LOAN_OPPORTUNITY') {
        if (loanedOutPlayerIds.has(player.id)) {
          promise.currentValue = 1;
          promise.status = 'FULFILLED';
          promise.resolvedDate = currentDate;
          promise.resolutionReason = 'Loan move arranged.';
          resolved.push({ promise, newStatus: 'FULFILLED' });
          continue;
        }
      } else if (promise.type === 'TRANSFER_CONSIDERATION') {
        if (transferListedPlayerIds.has(player.id)) {
          promise.currentValue = 1;
          promise.status = 'FULFILLED';
          promise.resolvedDate = currentDate;
          promise.resolutionReason = 'Player placed on the transfer list.';
          resolved.push({ promise, newStatus: 'FULFILLED' });
          continue;
        }
      } else if (promise.type === 'SQUAD_ROLE_ADJUSTMENT') {
        const contract = contractsByPlayerId.get(player.id);
        const currentRole = this.mapLegacyRole(player.extendedSquadRole ?? contract?.squadRole);
        if (promise.targetRole && currentRole === promise.targetRole) {
          promise.currentValue = 1;
          promise.status = 'FULFILLED';
          promise.resolvedDate = currentDate;
          promise.resolutionReason = `Squad role updated to ${promise.targetRole.replace(/_/g, ' ')}.`;
          MoraleEngine.applyEvent({
            player,
            eventKey: `prom_ok_${promise.id}`,
            category: 'PROMISE',
            label: 'Manager honored squad-role adjustment promise',
            baseShortTermDelta: 5,
            baseLongTermDelta: 6,
            currentDate,
            decayDays: 21,
            personalityEvent: 'PROMISE_FULFILLED',
          });
          resolved.push({ promise, newStatus: 'FULFILLED' });
          continue;
        }
      }

      // Deadline check
      if (currentDate > promise.deadlineDate) {
        promise.status = 'BROKEN';
        promise.resolvedDate = currentDate;
        promise.resolutionReason = 'Promise deadline passed without fulfilment.';
        MoraleEngine.applyEvent({
          player,
          eventKey: `prom_brk_${promise.id}`,
          category: 'PROMISE',
          label: 'Manager broke an active promise',
          baseShortTermDelta: -9,
          baseLongTermDelta: -10,
          currentDate,
          decayDays: 28,
          personalityEvent: 'PROMISE_BROKEN',
        });
        resolved.push({ promise, newStatus: 'BROKEN' });
      }
    }

    return resolved;
  }
}
