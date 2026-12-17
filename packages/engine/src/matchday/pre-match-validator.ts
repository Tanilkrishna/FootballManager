import {
  SimPlayer,
  TacticalSetup,
} from '../types/index.js';
import { Formation } from '../manager/manager-types.js';
import { RecoveryEngine } from '../calendar/recovery-engine.js';
import { FootballWorld } from '../world/football-world.js';
import { CompetitionConfigRegistry } from '../competition/competition-config.js';
import { isPlayerSuspendedInCompetition } from '../world/state-normalizer.js';
import {
  MatchPreparation,
  PreMatchValidationResult,
  ValidationCheckItem,
} from './matchday-types.js';

export interface PreMatchValidationInput {
  saveId: string;
  world: FootballWorld;
  fixtureId: string;
  clubId: string;
  preparation: MatchPreparation;
  expectedVersion?: number;
}

export class PreMatchValidator {
  public static readonly SUPPORTED_FORMATIONS: readonly Formation[] = [
    '4-3-3',
    '4-2-3-1',
    '3-5-2',
    '4-4-2',
    '5-3-2',
    '3-4-3',
  ];

  /**
   * Authoritatively validates a match preparation against all 20 mandatory criteria.
   * This validator executes strictly on the server and does not trust any client claims.
   */
  public static validate(input: PreMatchValidationInput): PreMatchValidationResult {
    const { saveId, world, fixtureId, clubId, preparation, expectedVersion } = input;
    const checks: ValidationCheckItem[] = [];
    const errors: string[] = [];
    const warnings: string[] = [];

    const currentDateStr = world.currentDate.toISOString().split('T')[0];
    const club = world.clubs.find((c) => c.id === clubId);

    // 1. Check: FIXTURE_EXISTS
    const fixture = world.fixtures.find((f) => f.id === fixtureId);
    if (!fixture) {
      this.recordFail(
        checks,
        errors,
        'FIXTURE_EXISTS',
        `Fixture "${fixtureId}" does not exist in the simulation world.`,
        fixtureId
      );
    } else {
      this.recordPass(checks, 'FIXTURE_EXISTS', `Fixture "${fixtureId}" located in simulation world.`);
    }

    // 2. Check: FIXTURE_CAREER_WORLD
    if (fixture) {
      const matchComp = world.competitions.find((c) => c.id === fixture.competitionId);
      if (!matchComp) {
        this.recordFail(
          checks,
          errors,
          'FIXTURE_CAREER_WORLD',
          `Fixture "${fixtureId}" references unknown competition "${fixture.competitionId}".`,
          fixtureId
        );
      } else {
        this.recordPass(
          checks,
          'FIXTURE_CAREER_WORLD',
          `Fixture belongs to verified competition "${matchComp.name}" in active career.`
        );
      }
    }

    // 3. Check: FIXTURE_INVOLVES_MANAGED_CLUB
    if (fixture) {
      if (fixture.homeClubId !== clubId && fixture.awayClubId !== clubId) {
        this.recordFail(
          checks,
          errors,
          'FIXTURE_INVOLVES_MANAGED_CLUB',
          `Fixture "${fixtureId}" does not involve managed club "${clubId}".`,
          clubId
        );
      } else {
        this.recordPass(
          checks,
          'FIXTURE_INVOLVES_MANAGED_CLUB',
          `Managed club "${club?.name || clubId}" is participating in fixture as ${fixture.homeClubId === clubId ? 'Home' : 'Away'} team.`
        );
      }
    }

    // 4. Check: FIXTURE_STATUS_SCHEDULED
    if (fixture) {
      if (fixture.status !== 'SCHEDULED') {
        this.recordFail(
          checks,
          errors,
          'FIXTURE_STATUS_SCHEDULED',
          `Fixture status is "${fixture.status}", but only "SCHEDULED" fixtures may be prepared.`,
          fixtureId
        );
      } else {
        this.recordPass(checks, 'FIXTURE_STATUS_SCHEDULED', 'Fixture is currently SCHEDULED for kickoff.');
      }
    }

    // 5. Check: FIXTURE_NOT_INACTIVE
    if (fixture) {
      const inactiveStatuses = ['COMPLETED', 'CANCELLED', 'ABANDONED', 'POSTPONED'];
      if (inactiveStatuses.includes(fixture.status)) {
        this.recordFail(
          checks,
          errors,
          'FIXTURE_NOT_INACTIVE',
          `Fixture is inactive or already completed (Status: ${fixture.status}).`,
          fixtureId
        );
      } else {
        this.recordPass(checks, 'FIXTURE_NOT_INACTIVE', 'Fixture is active and pending kickoff.');
      }
    }

    // 6. Check: EXACTLY_11_STARTERS
    const startingSlots = preparation.startingXI || [];
    if (startingSlots.length !== 11) {
      this.recordFail(
        checks,
        errors,
        'EXACTLY_11_STARTERS',
        `Starting XI must contain exactly 11 players. Currently selected: ${startingSlots.length}.`
      );
    } else {
      this.recordPass(checks, 'EXACTLY_11_STARTERS', 'Starting lineup contains exactly 11 players.');
    }

    // 7. Check: EXACTLY_ONE_GOALKEEPER
    let gkCount = 0;
    const starterPlayerIds = startingSlots.map((s) => s.playerId).filter(Boolean);
    const starterPlayers = starterPlayerIds.map((id) => world.players.find((p) => p.id === id)).filter(Boolean) as SimPlayer[];

    const gkSlot = startingSlots.find((s) => s.assignedPosition === 'GK' || s.slotId === 'gk');
    if (!gkSlot) {
      this.recordFail(checks, errors, 'EXACTLY_ONE_GOALKEEPER', 'Starting lineup lacks a designated Goalkeeper (GK) position slot.');
    } else {
      const gkPlayer = world.players.find((p) => p.id === gkSlot.playerId);
      if (!gkPlayer || gkPlayer.primaryPosition !== 'GK') {
        this.recordFail(
          checks,
          errors,
          'EXACTLY_ONE_GOALKEEPER',
          `Starting goalkeeper position must be occupied by a natural Goalkeeper. Selected: ${gkPlayer?.name || 'Empty'} (${gkPlayer?.primaryPosition || 'None'}).`,
          gkSlot.playerId
        );
      } else {
        gkCount++;
      }
    }

    // Ensure outfield slots do not have additional goalkeepers
    const outfieldGKs = startingSlots.filter(
      (s) => s !== gkSlot && world.players.find((p) => p.id === s.playerId)?.primaryPosition === 'GK'
    );
    if (outfieldGKs.length > 0) {
      this.recordFail(
        checks,
        errors,
        'EXACTLY_ONE_GOALKEEPER',
        `Goalkeepers cannot be fielded in outfield positions: ${outfieldGKs.map((s) => s.playerName).join(', ')}.`
      );
    } else if (gkCount === 1) {
      this.recordPass(checks, 'EXACTLY_ONE_GOALKEEPER', 'Lineup contains exactly one Goalkeeper in the designated GK position.');
    }

    // 8. Check: NO_DUPLICATE_PLAYERS
    const allSelectedIds = [...starterPlayerIds, ...(preparation.substitutePlayerIds || [])];
    const seenIds = new Set<string>();
    const duplicates = new Set<string>();

    for (const id of allSelectedIds) {
      if (seenIds.has(id)) {
        duplicates.add(id);
      }
      seenIds.add(id);
    }

    if (duplicates.size > 0) {
      const dupNames = Array.from(duplicates)
        .map((id) => world.players.find((p) => p.id === id)?.name || id)
        .join(', ');
      this.recordFail(
        checks,
        errors,
        'NO_DUPLICATE_PLAYERS',
        `Duplicate players detected in squad selection: ${dupNames}.`
      );
    } else {
      this.recordPass(checks, 'NO_DUPLICATE_PLAYERS', 'No duplicate player selections in starting XI or substitutes bench.');
    }

    // 9, 10, 11, 17. Check individual player eligibility
    const competitionId = fixture?.competitionId || club?.competitionId || '';
    const season = fixture?.season || world.currentSeason;

    let hasIneligibleStarters = false;
    let hasInjuredOrSuspended = false;
    let hasUnregistered = false;
    let hasForeignClubPlayer = false;

    const allSquadCandidates = [
      ...starterPlayers.map((p) => ({ player: p })),
      ...(preparation.substitutePlayerIds || [])
        .map((id) => ({ player: world.players.find((p) => p.id === id)! }))
        .filter((entry) => Boolean(entry.player)),
    ];

    for (const { player } of allSquadCandidates) {
      // 17. Belongs to managed club
      if (player.clubId !== clubId) {
        hasForeignClubPlayer = true;
        this.recordFail(
          checks,
          errors,
          'PLAYERS_BELONG_TO_CLUB',
          `Player "${player.name}" (${player.id}) does not belong to managed club "${club?.name}".`,
          player.id
        );
      }

      // 10. Injury check
      if (
        player.isInjured ||
        (player.injuryDaysRemaining && player.injuryDaysRemaining > 0) ||
        (player.injuryWeeksRemaining && player.injuryWeeksRemaining > 0)
      ) {
        hasInjuredOrSuspended = true;
        this.recordFail(
          checks,
          errors,
          'NO_INJURED_OR_SUSPENDED',
          `Cannot select injured player "${player.name}" (${player.injuryDescription || 'Medical treatment'}).`,
          player.id
        );
      }

      // 10. Suspension check
      const suspCheck = isPlayerSuspendedInCompetition(player, fixture?.competitionId);
      if (suspCheck.suspended) {
        hasInjuredOrSuspended = true;
        this.recordFail(
          checks,
          errors,
          'NO_INJURED_OR_SUSPENDED',
          `Cannot select suspended player "${player.name}" (${suspCheck.reason || 'Suspended'}).`,
          player.id
        );
      }

      // 11. Registration check
      const regStatus = world.transferMarket.registrations.isPlayerEligible(
        competitionId,
        season,
        clubId,
        player,
        currentDateStr
      );

      if (!regStatus.eligible) {
        hasUnregistered = true;
        this.recordFail(
          checks,
          errors,
          'NO_UNREGISTERED_PLAYERS',
          `Player "${player.name}" is not eligible for competition "${competitionId}": ${regStatus.reason}`,
          player.id
        );
      }

      // Physical condition warnings
      const cond = player.condition ?? 100;
      if (cond < 50) {
        warnings.push(`Severe Fatigue Warning: ${player.name} is critically fatigued (${cond}% condition). High risk of matchday breakdown.`);
      } else if (cond < 70) {
        warnings.push(`Fitness Warning: ${player.name} is in poor physical condition (${cond}%).`);
      }
    }

    if (!hasForeignClubPlayer) {
      this.recordPass(checks, 'PLAYERS_BELONG_TO_CLUB', 'All selected players belong to the managed club.');
    }
    if (!hasInjuredOrSuspended) {
      this.recordPass(checks, 'NO_INJURED_OR_SUSPENDED', 'No injured or suspended players in squad selection.');
    }
    if (!hasUnregistered) {
      this.recordPass(checks, 'NO_UNREGISTERED_PLAYERS', 'All selected players are registered and competition-eligible.');
    }
    if (!hasIneligibleStarters && !hasInjuredOrSuspended && !hasUnregistered && !hasForeignClubPlayer) {
      this.recordPass(checks, 'PLAYERS_ELIGIBLE', 'All selected squad members are eligible for selection.');
    }

    // 12. Check: VALID_SUBSTITUTE_COUNT
    const compConfig = CompetitionConfigRegistry.getConfig(competitionId, season);
    const regRules = world.transferMarket?.registrations?.getRules?.(competitionId);
    const maxBenchLimit = compConfig?.maxBenchSubstitutes ?? regRules?.maxBenchSubstitutes;
    const substituteCount = (preparation.substitutePlayerIds || []).length;

    if (maxBenchLimit === undefined) {
      this.recordFail(
        checks,
        errors,
        'VALID_SUBSTITUTE_COUNT',
        `Competition matchday substitute regulations for "${competitionId}" (${season}) are unverified or unsupported.`
      );
    } else if (substituteCount > maxBenchLimit) {
      this.recordFail(
        checks,
        errors,
        'VALID_SUBSTITUTE_COUNT',
        `Substitutes count (${substituteCount}) exceeds maximum bench limit of ${maxBenchLimit} for "${compConfig?.name || competitionId}".`
      );
    } else {
      this.recordPass(
        checks,
        'VALID_SUBSTITUTE_COUNT',
        `Substitutes bench count (${substituteCount}/${maxBenchLimit}) satisfies ${compConfig?.name || competitionId} matchday regulations.`
      );
    }

    // 13. Check: CAPTAIN_IN_STARTERS
    if (!preparation.captainId) {
      this.recordFail(checks, errors, 'CAPTAIN_IN_STARTERS', 'No team captain nominated.');
    } else if (!starterPlayerIds.includes(preparation.captainId)) {
      const cap = world.players.find((p) => p.id === preparation.captainId);
      this.recordFail(
        checks,
        errors,
        'CAPTAIN_IN_STARTERS',
        `Nominated captain "${cap?.name || preparation.captainId}" must be included in the starting XI.`,
        preparation.captainId
      );
    } else {
      const cap = world.players.find((p) => p.id === preparation.captainId);
      this.recordPass(checks, 'CAPTAIN_IN_STARTERS', `Captain "${cap?.name}" is selected in starting XI.`);
    }

    // 14. Check: VICE_CAPTAIN_IN_STARTERS
    if (!preparation.viceCaptainId) {
      this.recordFail(checks, errors, 'VICE_CAPTAIN_IN_STARTERS', 'No vice-captain nominated.');
    } else if (!starterPlayerIds.includes(preparation.viceCaptainId)) {
      const vc = world.players.find((p) => p.id === preparation.viceCaptainId);
      this.recordFail(
        checks,
        errors,
        'VICE_CAPTAIN_IN_STARTERS',
        `Nominated vice-captain "${vc?.name || preparation.viceCaptainId}" must be in the starting XI.`,
        preparation.viceCaptainId
      );
    } else if (preparation.viceCaptainId === preparation.captainId) {
      this.recordFail(
        checks,
        errors,
        'VICE_CAPTAIN_IN_STARTERS',
        'Vice-captain must be a distinct player from the nominated team captain.'
      );
    } else {
      const vc = world.players.find((p) => p.id === preparation.viceCaptainId);
      this.recordPass(checks, 'VICE_CAPTAIN_IN_STARTERS', `Vice-captain "${vc?.name}" is selected in starting XI.`);
    }

    // 14b. Check: SET_PIECE_TAKERS_IN_STARTERS (when specified)
    if (preparation.setPieces) {
      const spEntries: Array<[string, string | undefined]> = [
        ['Penalty Taker', preparation.setPieces.penaltyTakerId],
        ['Free-Kick Taker', preparation.setPieces.freeKickTakerId],
        ['Corner Taker', preparation.setPieces.cornerTakerId],
      ];
      for (const [label, takerId] of spEntries) {
        if (takerId && !starterPlayerIds.includes(takerId)) {
          const p = world.players.find((pl) => pl.id === takerId);
          this.recordFail(
            checks,
            errors,
            'SET_PIECE_TAKERS_IN_STARTERS',
            `${label} "${p?.name || takerId}" must be in the starting XI.`,
            takerId
          );
        }
      }
    }

    // 15. Check: FORMATION_SUPPORTED
    if (!this.SUPPORTED_FORMATIONS.includes(preparation.formationId)) {
      this.recordFail(
        checks,
        errors,
        'FORMATION_SUPPORTED',
        `Formation "${preparation.formationId}" is not supported by the match simulation engine.`
      );
    } else {
      this.recordPass(checks, 'FORMATION_SUPPORTED', `Formation "${preparation.formationId}" is valid and simulation-ready.`);
    }

    // 16. Check: TACTICAL_INSTRUCTIONS_VALID
    const validTactics = this.validateTacticalSetup(preparation.teamInstructions);
    if (!validTactics.valid) {
      this.recordFail(
        checks,
        errors,
        'TACTICAL_INSTRUCTIONS_VALID',
        `Tactical instructions invalid: ${validTactics.errors.join('; ')}`
      );
    } else {
      this.recordPass(checks, 'TACTICAL_INSTRUCTIONS_VALID', 'Team tactical parameters are valid.');
    }

    // 18. Check: PREPARATION_CAREER_ISOLATION
    if (preparation.careerId !== saveId) {
      this.recordFail(
        checks,
        errors,
        'PREPARATION_CAREER_ISOLATION',
        `Preparation careerId "${preparation.careerId}" does not match active career "${saveId}".`
      );
    } else {
      this.recordPass(checks, 'PREPARATION_CAREER_ISOLATION', 'Preparation is strictly bound to active career.');
    }

    // 19. Check: CONCURRENCY_VERSION_CHECK
    if (expectedVersion !== undefined && preparation.version !== expectedVersion) {
      this.recordFail(
        checks,
        errors,
        'CONCURRENCY_VERSION_CHECK',
        `Save version mismatch: preparation version ${preparation.version} vs expected version ${expectedVersion}.`
      );
    } else {
      this.recordPass(checks, 'CONCURRENCY_VERSION_CHECK', `Concurrency version ${preparation.version} is valid.`);
    }

    // 20. Check: RECOVERY_CONSTRAINTS_SATISFIED
    if (fixture) {
      const fixtureDate = new Date(fixture.scheduledDate);
      const congestion = RecoveryEngine.checkCongestion(clubId, fixtureDate, world.fixtures);
      if (congestion.hasConflict && congestion.severity === 'SEVERE' && congestion.restHours < 48) {
        this.recordFail(
          checks,
          errors,
          'RECOVERY_CONSTRAINTS_SATISFIED',
          `Rest period violation: only ${congestion.restHours}h recovery before fixture (minimum 48h required). Conflicting fixture: ${congestion.conflictingFixture?.id}.`
        );
      } else {
        if (congestion.hasConflict && congestion.restHours >= 48 && congestion.restHours < 72) {
          warnings.push(
            `Congestion Warning: Moderate congestion detected with ${congestion.restHours}h recovery from fixture "${congestion.conflictingFixture?.id}". Increased player fatigue risk.`
          );
        }
        this.recordPass(
          checks,
          'RECOVERY_CONSTRAINTS_SATISFIED',
          `Recovery clearance confirmed (${congestion.restHours}h rest before matchday).`
        );
      }
    }

    const isValid = errors.length === 0;

    return {
      valid: isValid,
      errors,
      warnings,
      checks,
      checkedAt: new Date().toISOString(),
      preparationVersion: preparation.version,
    };
  }

  private static validateTacticalSetup(tactics: TacticalSetup | undefined): { valid: boolean; errors: string[] } {
    if (!tactics) {
      return { valid: false, errors: ['Missing teamInstructions object'] };
    }

    const errors: string[] = [];
    const validMentalities = ['VERY_DEFENSIVE', 'DEFENSIVE', 'BALANCED', 'ATTACKING', 'VERY_ATTACKING'];
    const validTempos = ['SLOW', 'NORMAL', 'FAST'];
    const validPressing = ['LOW', 'BALANCED', 'HIGH'];

    if (!validMentalities.includes(tactics.mentality)) {
      errors.push(`Invalid mentality: "${tactics.mentality}"`);
    }
    if (!validTempos.includes(tactics.tempo)) {
      errors.push(`Invalid tempo: "${tactics.tempo}"`);
    }
    if (!validPressing.includes(tactics.pressingIntensity)) {
      errors.push(`Invalid pressingIntensity: "${tactics.pressingIntensity}"`);
    }

    return { valid: errors.length === 0, errors };
  }

  private static recordPass(checks: ValidationCheckItem[], id: string, message: string): void {
    checks.push({ id, result: 'PASS', severity: 'INFO', message });
  }

  private static recordFail(
    checks: ValidationCheckItem[],
    errors: string[],
    id: string,
    message: string,
    targetId?: string
  ): void {
    checks.push({ id, result: 'FAIL', severity: 'CRITICAL', message, targetId });
    errors.push(`[${id}] ${message}`);
  }
}
