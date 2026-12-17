import type { SimPlayer, SimClub, SimCompetition, Fixture } from '../types/index.js';
import type { PlayerMatchPerformance } from './match-types.js';
import type {
  SerializedClubOrgState,
  SeasonTicketAttendanceBreakdown,
} from '../club/club-org-types.js';
import {
  OrganizationFinanceEngine,
  type DurableIdempotencyGuard,
} from '../club/organization-finance-engine.js';
import type { FinancialEngine } from '../transfer/financial-engine.js';
import { MoraleEngine } from '../morale/morale-engine.js';

export interface PlayerMoraleDelta {
  playerId: string;
  clubId: string;
  moraleStart: number;
  moraleEnd: number;
  delta: number;
  minutesPlayed: number;
}

export interface MatchMoraleResult {
  updatedCount: number;
  players: PlayerMoraleDelta[];
}

export interface MatchGateReceiptsResult {
  processed: boolean;
  homeClubId: string;
  fixtureId: string;
  attendance: number;
  individualPayingSpectators: number;
  seasonTicketHoldersAttending: number;
  grossTicketRevenueEur: number;
  awayShareEur: number;
  netMatchdayTicketRevenueEur: number;
  ticketPriceEur: number;
  effectiveCapacity: number;
  occupancyPct: number;
}

/**
 * Canonical shared post-match consequence domain logic used by:
 * - Autonomous AI-batch simulation (FootballWorld.advanceDay)
 * - Explicit Instant & Interactive match post-processing (PostMatchProcessingService)
 *
 * Pure deterministic arithmetic (consumes zero PRNG steps).
 */
export class PostMatchConsequenceEngine {
  public static readonly DEFAULT_MORALE = 70;
  public static readonly MIN_MORALE = 0;
  public static readonly MAX_MORALE = 100;

  /**
   * Computes and applies deterministic post-match morale updates for both
   * participating squads (starters, substitutes, and unused squad members).
   */
  public static applyMatchMorale(params: {
    fixture: Fixture;
    homeScore: number;
    awayScore: number;
    homeSquad: SimPlayer[];
    awaySquad: SimPlayer[];
    performances: PlayerMatchPerformance[];
  }): MatchMoraleResult {
    const { fixture, homeScore, awayScore, homeSquad, awaySquad, performances } = params;
    if (fixture.status !== 'COMPLETED') {
      return { updatedCount: 0, players: [] };
    }

    const perfByPlayer = new Map<string, PlayerMatchPerformance>();
    for (const p of performances) {
      perfByPlayer.set(p.playerId, p);
    }

    const homeOutcome: 'WIN' | 'DRAW' | 'LOSS' =
      homeScore > awayScore ? 'WIN' : homeScore < awayScore ? 'LOSS' : 'DRAW';
    const awayOutcome: 'WIN' | 'DRAW' | 'LOSS' =
      awayScore > homeScore ? 'WIN' : awayScore < homeScore ? 'LOSS' : 'DRAW';

    const results: PlayerMoraleDelta[] = [];

    const applyForClub = (
      squad: SimPlayer[],
      clubId: string,
      outcome: 'WIN' | 'DRAW' | 'LOSS',
      isHome: boolean
    ) => {
      const outcomeDelta =
        outcome === 'WIN'
          ? isHome
            ? 4
            : 5
          : outcome === 'DRAW'
            ? isHome
              ? 0
              : 1
            : isHome
              ? -5
              : -4;

      for (const player of squad) {
        if (player.isRetired || player.id.includes('_gen_')) continue;

        const moraleStart =
          typeof player.morale === 'number' && Number.isFinite(player.morale)
            ? player.morale
            : PostMatchConsequenceEngine.DEFAULT_MORALE;

        const perf = perfByPlayer.get(player.id);
        const minutesPlayed = perf?.minutesPlayed ?? 0;

        let delta = 0;
        if (minutesPlayed > 0 && perf) {
          delta += outcomeDelta;
          if (perf.rating >= 8.0) delta += 3;
          else if (perf.rating >= 7.2) delta += 2;
          else if (perf.rating < 5.8) delta -= 2;

          if (perf.goals > 0) delta += 1;
          if (perf.redCards > 0) delta -= 3;
        } else {
          // Non-participating squad members receive a dampened team-result ripple
          delta += outcome === 'WIN' ? 1 : outcome === 'LOSS' ? -1 : 0;
        }

        const matchDateStr = fixture.scheduledDate
          ? typeof fixture.scheduledDate === 'string'
            ? fixture.scheduledDate.slice(0, 10)
            : fixture.scheduledDate.toISOString().slice(0, 10)
          : '2024-09-01';

        const label =
          minutesPlayed > 0 && perf
            ? outcome === 'WIN'
              ? perf.rating >= 7.5
                ? 'Strong performance in victory'
                : 'Match victory'
              : outcome === 'LOSS'
                ? perf.rating < 6.0
                  ? 'Poor display in defeat'
                  : 'Match defeat'
                : 'Match draw'
            : outcome === 'WIN'
              ? 'Squad win bonus'
              : outcome === 'LOSS'
                ? 'Squad defeat frustration'
                : 'Unused in draw';

        const pEvent =
          outcome === 'WIN' && perf && perf.rating >= 7.5
            ? ('PRAISE' as const)
            : outcome === 'LOSS'
              ? ('TEAM_SETBACK' as const)
              : undefined;

        MoraleEngine.applyEvent({
          player,
          eventKey: `match_${fixture.id}_${player.id}`,
          category: perf && perf.rating >= 7.5 && minutesPlayed > 0 ? 'PERFORMANCE' : 'MATCH_RESULT',
          label,
          baseShortTermDelta: delta,
          baseLongTermDelta: Math.round(delta * 0.35),
          currentDate: matchDateStr,
          decayDays: 10,
          personalityEvent: pEvent,
        });

        const moraleEnd = player.morale ?? moraleStart;

        results.push({
          playerId: player.id,
          clubId,
          moraleStart,
          moraleEnd,
          delta: moraleEnd - moraleStart,
          minutesPlayed,
        });
      }
    };

    applyForClub(homeSquad, fixture.homeClubId, homeOutcome, true);
    applyForClub(awaySquad, fixture.awayClubId, awayOutcome, false);

    return {
      updatedCount: results.length,
      players: results,
    };
  }

  /**
   * Executes idempotent matchday gate receipts for the home club using
   * OrganizationFinanceEngine.processMatchdayGateReceipts.
   */
  public static applyMatchGateReceipts(params: {
    fixture: Fixture;
    homeClub: SimClub | undefined;
    awayClub: SimClub | undefined;
    competition: SimCompetition | undefined;
    clubOrgState: SerializedClubOrgState | null | undefined;
    financialEngine: FinancialEngine;
    dateStr: string;
    durableGuard?: DurableIdempotencyGuard;
  }): MatchGateReceiptsResult | null {
    const {
      fixture,
      homeClub,
      awayClub,
      competition,
      clubOrgState,
      financialEngine,
      dateStr,
      durableGuard,
    } = params;

    if (fixture.status !== 'COMPLETED' || !homeClub || !clubOrgState) {
      return null;
    }

    const stadiumOps = clubOrgState.stadiumOpsByClub[homeClub.id];
    if (!stadiumOps) {
      return null;
    }

    const breakdown: SeasonTicketAttendanceBreakdown | null =
      OrganizationFinanceEngine.processMatchdayGateReceipts(
        fixture,
        homeClub,
        awayClub,
        competition,
        stadiumOps,
        financialEngine,
        clubOrgState.idempotency,
        dateStr,
        durableGuard
      );

    if (!breakdown) {
      return null;
    }

    const occupancyPct =
      breakdown.effectiveAvailableCapacity > 0
        ? Math.round((breakdown.totalAttendance / breakdown.effectiveAvailableCapacity) * 1000) / 10
        : 0;

    return {
      processed: true,
      homeClubId: homeClub.id,
      fixtureId: fixture.id,
      attendance: breakdown.totalAttendance,
      individualPayingSpectators: breakdown.individualPayingSpectators,
      seasonTicketHoldersAttending: breakdown.seasonTicketHoldersAttending,
      grossTicketRevenueEur: breakdown.grossIndividualTicketRevenueEur,
      awayShareEur: breakdown.awayShareEur,
      netMatchdayTicketRevenueEur: breakdown.netMatchdayTicketRevenueEur,
      ticketPriceEur: stadiumOps.ticketPriceEur,
      effectiveCapacity: breakdown.effectiveAvailableCapacity,
      occupancyPct,
    };
  }
}
