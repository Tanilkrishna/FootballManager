import {
  MatchStats,
  Position,
  SimPlayer,
  TacticalSetup,
  TeamLineup,
} from '../types/index.js';
import { DeterministicPRNG } from '../simulation/prng.js';
import { SquadSelector } from '../manager/squad-selector.js';
import { MatchStateSnapshot, SubstitutionDecision } from '../manager/manager-types.js';
import {
  DetailedMatchEvent,
  MatchCompetitionRules,
} from './match-types.js';
import { PerformanceTracker } from './player-performance-engine.js';

export type InMatchPlayer = SimPlayer & {
  condition: number;
  yellowCards: number;
  isSentOff: boolean;
  isOnField: boolean;
  activePosition: Position;
};

export interface MatchSimulationConfig {
  seed: number;
  careerId?: string;
  fixtureId?: string;
  competitionId?: string;
  season?: string;
  rules?: Partial<MatchCompetitionRules>;
  homeSubDecider?: (snapshot: MatchStateSnapshot) => SubstitutionDecision;
  awaySubDecider?: (snapshot: MatchStateSnapshot) => SubstitutionDecision;
  allowExtraTime?: boolean;
  allowPenalties?: boolean;
}

export interface MinuteSubstitutionState {
  getHomeSubs: () => number;
  setHomeSubs: (v: number) => void;
  getAwaySubs: () => number;
  setAwaySubs: (v: number) => void;
  homeWindowsUsed: number;
  awayWindowsUsed: number;
  baseMaxSubs: number;
  maxWindows?: number;
  isExtraTime: boolean;
}

export function simulateMatchMinute(
  minute: number,
  addedMinute: number | undefined,
  home: TeamLineup,
  away: TeamLineup,
  homeTactics: TacticalSetup,
  awayTactics: TacticalSetup,
  homePlayers: InMatchPlayer[],
  awayPlayers: InMatchPlayer[],
  homeBench: InMatchPlayer[],
  awayBench: InMatchPlayer[],
  stats: MatchStats,
  _events: DetailedMatchEvent[],
  addEvent: Function,
  trackers: Map<string, PerformanceTracker>,
  prng: DeterministicPRNG,
  config: MatchSimulationConfig,
  subState: MinuteSubstitutionState
): void {
  const maxWindows = subState.maxWindows ?? 3;

  // 1. In-match fatigue decay
  decayPlayerCondition(homePlayers, homeTactics);
  decayPlayerCondition(awayPlayers, awayTactics);

  // 2. Manager in-match substitutions
  if (config.homeSubDecider && subState.getHomeSubs() > 0 && homeBench.length > 0) {
    const snapshot: MatchStateSnapshot = {
      minute,
      isHome: true,
      scoreFor: stats.homeScore,
      scoreAgainst: stats.awayScore,
      isExtraTime: subState.isExtraTime,
      activePlayers: homePlayers,
      benchPlayers: homeBench,
      sentOffPlayerIds: homePlayers.filter(p => p.isSentOff).map(p => p.id),
      subsUsed: subState.baseMaxSubs - subState.getHomeSubs(),
      maxSubs: subState.baseMaxSubs,
      stoppageWindowsUsed: subState.homeWindowsUsed,
      maxStoppageWindows: maxWindows,
      currentTactics: homeTactics,
    };

    const decision = config.homeSubDecider(snapshot);
    if (decision.shouldSubstitute && decision.playerOut && decision.playerIn) {
      const success = executePlayerSubstitution(
        homePlayers,
        homeBench,
        decision.playerOut.id,
        decision.playerIn.id,
        minute,
        addedMinute,
        home.clubId,
        home.clubName,
        addEvent,
        trackers,
        decision.reason
      );
      if (success) {
        subState.setHomeSubs(subState.getHomeSubs() - 1);
        subState.homeWindowsUsed++;
        if (decision.tacticalAdjustment) Object.assign(homeTactics, decision.tacticalAdjustment);
      }
    }
  } else if (!config.homeSubDecider && minute >= 60 && minute <= 82 && subState.getHomeSubs() > 0 && homeBench.length > 0) {
    if (prng.chance(0.14)) {
      const outPlayer = homePlayers.filter(p => p.isOnField && !p.isSentOff).sort((a, b) => a.condition - b.condition)[0];
      if (outPlayer && outPlayer.condition < 82) {
        const inPlayer = homeBench.find(p => p.primaryPosition === outPlayer.primaryPosition) || homeBench[0];
        if (inPlayer) {
          const success = executePlayerSubstitution(
            homePlayers,
            homeBench,
            outPlayer.id,
            inPlayer.id,
            minute,
            addedMinute,
            home.clubId,
            home.clubName,
            addEvent,
            trackers
          );
          if (success) {
            subState.setHomeSubs(subState.getHomeSubs() - 1);
            subState.homeWindowsUsed++;
          }
        }
      }
    }
  }

  if (config.awaySubDecider && subState.getAwaySubs() > 0 && awayBench.length > 0) {
    const snapshot: MatchStateSnapshot = {
      minute,
      isHome: false,
      scoreFor: stats.awayScore,
      scoreAgainst: stats.homeScore,
      isExtraTime: subState.isExtraTime,
      activePlayers: awayPlayers,
      benchPlayers: awayBench,
      sentOffPlayerIds: awayPlayers.filter(p => p.isSentOff).map(p => p.id),
      subsUsed: subState.baseMaxSubs - subState.getAwaySubs(),
      maxSubs: subState.baseMaxSubs,
      stoppageWindowsUsed: subState.awayWindowsUsed,
      maxStoppageWindows: maxWindows,
      currentTactics: awayTactics,
    };

    const decision = config.awaySubDecider(snapshot);
    if (decision.shouldSubstitute && decision.playerOut && decision.playerIn) {
      const success = executePlayerSubstitution(
        awayPlayers,
        awayBench,
        decision.playerOut.id,
        decision.playerIn.id,
        minute,
        addedMinute,
        away.clubId,
        away.clubName,
        addEvent,
        trackers,
        decision.reason
      );
      if (success) {
        subState.setAwaySubs(subState.getAwaySubs() - 1);
        subState.awayWindowsUsed++;
        if (decision.tacticalAdjustment) Object.assign(awayTactics, decision.tacticalAdjustment);
      }
    }
  } else if (!config.awaySubDecider && minute >= 60 && minute <= 82 && subState.getAwaySubs() > 0 && awayBench.length > 0) {
    if (prng.chance(0.14)) {
      const outPlayer = awayPlayers.filter(p => p.isOnField && !p.isSentOff).sort((a, b) => a.condition - b.condition)[0];
      if (outPlayer && outPlayer.condition < 82) {
        const inPlayer = awayBench.find(p => p.primaryPosition === outPlayer.primaryPosition) || awayBench[0];
        if (inPlayer) {
          const success = executePlayerSubstitution(
            awayPlayers,
            awayBench,
            outPlayer.id,
            inPlayer.id,
            minute,
            addedMinute,
            away.clubId,
            away.clubName,
            addEvent,
            trackers
          );
          if (success) {
            subState.setAwaySubs(subState.getAwaySubs() - 1);
            subState.awayWindowsUsed++;
          }
        }
      }
    }
  }

  // 3. Dynamic Sector Ratings (with formation slots, suitability, roles, familiarity, width, buildUp, defensiveTransition)
  const homeDefBonus = homeTactics.defensiveLine === 'HIGH' ? 1.04 : homeTactics.defensiveLine === 'DEEP' ? 0.96 : 1.0;
  const awayDefBonus = awayTactics.defensiveLine === 'HIGH' ? 1.04 : awayTactics.defensiveLine === 'DEEP' ? 0.96 : 1.0;
  const homeWidthMidMod = homeTactics.width === 'NARROW' ? 1.04 : homeTactics.width === 'WIDE' ? 0.98 : 1.0;
  const awayWidthMidMod = awayTactics.width === 'NARROW' ? 1.04 : awayTactics.width === 'WIDE' ? 0.98 : 1.0;
  const homeBuildUpMidMod = homeTactics.buildUp === 'PATIENT' ? 1.04 : homeTactics.buildUp === 'FAST_TRANSITION' ? 0.96 : 1.0;
  const awayBuildUpMidMod = awayTactics.buildUp === 'PATIENT' ? 1.04 : awayTactics.buildUp === 'FAST_TRANSITION' ? 0.96 : 1.0;
  const homeCounterPossMod = homeTactics.counterAttack ? 0.97 : 1.0;
  const awayCounterPossMod = awayTactics.counterAttack ? 0.97 : 1.0;
  const homeDefTransMidMod = homeTactics.defensiveTransition === 'COUNTER_PRESS' ? 1.03 : 1.0;
  const awayDefTransMidMod = awayTactics.defensiveTransition === 'COUNTER_PRESS' ? 1.03 : 1.0;
  const homeFamMod = getTacticalFamiliarityMultiplier(home);
  const awayFamMod = getTacticalFamiliarityMultiplier(away);

  const homeMid =
    calculateEffectiveSectorRating(homePlayers, ['CM', 'DM', 'LM', 'RM'], home.roles, 'MID') *
    1.10 *
    homeDefBonus *
    homeWidthMidMod *
    homeBuildUpMidMod *
    homeCounterPossMod *
    homeDefTransMidMod *
    homeFamMod;
  const awayMid =
    calculateEffectiveSectorRating(awayPlayers, ['CM', 'DM', 'LM', 'RM'], away.roles, 'MID') *
    awayDefBonus *
    awayWidthMidMod *
    awayBuildUpMidMod *
    awayCounterPossMod *
    awayDefTransMidMod *
    awayFamMod;
  const totalMid = homeMid + awayMid;
  const possessionRatio = totalMid > 0 ? homeMid / totalMid : 0.5;

  // 4. Offensive Highlight Chance (~33% per minute)
  if (prng.chance(0.33)) {
    const isHomeAttacking = prng.chance(possessionRatio);
    const attackingPlayers = isHomeAttacking ? homePlayers.filter(p => p.isOnField && !p.isSentOff) : awayPlayers.filter(p => p.isOnField && !p.isSentOff);
    const defendingPlayers = isHomeAttacking ? awayPlayers.filter(p => p.isOnField && !p.isSentOff) : homePlayers.filter(p => p.isOnField && !p.isSentOff);
    const attackingLineup = isHomeAttacking ? home : away;
    const defendingLineup = isHomeAttacking ? away : home;
    const attackingTeamId = isHomeAttacking ? home.clubId : away.clubId;
    const attackingTeamName = isHomeAttacking ? home.clubName : away.clubName;
    const attTactics = isHomeAttacking ? homeTactics : awayTactics;
    const defTactics = isHomeAttacking ? awayTactics : homeTactics;

    const rawAttack = calculateEffectiveSectorRating(attackingPlayers, ['ST', 'CF', 'LW', 'RW', 'CAM'], attackingLineup.roles, 'ATT');
    const attMentalityMod = getMentalityAttackMod(attTactics.mentality);
    const defMentalityMod = getMentalityDefMod(defTactics.mentality);
    const attWidthMod = attTactics.width === 'WIDE' ? 1.04 : attTactics.width === 'NARROW' ? 0.97 : 1.0;
    const defWidthMod = defTactics.width === 'NARROW' ? 1.03 : defTactics.width === 'WIDE' ? 0.98 : 1.0;
    const defRegroupMod = defTactics.defensiveTransition === 'REGROUP' ? 1.02 : 1.0;

    const attackRating =
      (isHomeAttacking ? rawAttack * 1.06 : rawAttack) *
      attMentalityMod *
      attWidthMod *
      getTacticalFamiliarityMultiplier(attackingLineup);
    const defenseRating =
      calculateEffectiveSectorRating(defendingPlayers, ['CB', 'LB', 'RB', 'LWB', 'RWB'], defendingLineup.roles, 'DEF') *
      defMentalityMod *
      defWidthMod *
      defRegroupMod *
      getTacticalFamiliarityMultiplier(defendingLineup);
    const gk = defendingPlayers.find(p => (p.activePosition || p.primaryPosition) === 'GK') || defendingPlayers[0];

    const penetrationDiff = (attackRating - defenseRating) / 100;
    const shotMentalityBonus = getMentalityShotBonus(attTactics.mentality);
    const buildUpShotBonus =
      attTactics.buildUp === 'FAST_TRANSITION' ? 0.04 : attTactics.buildUp === 'PATIENT' ? -0.03 : 0;
    const counterAttackBonus =
      attTactics.counterAttack ? (defTactics.defensiveLine === 'HIGH' ? 0.045 : 0.03) : 0;
    const counterPressBonus = attTactics.defensiveTransition === 'COUNTER_PRESS' ? 0.02 : 0;
    const shotProb = Math.min(
      0.85,
      Math.max(0.20, 0.54 + penetrationDiff * 0.80 + shotMentalityBonus + buildUpShotBonus + counterAttackBonus + counterPressBonus)
    );

    if (prng.chance(shotProb)) {
      if (isHomeAttacking) stats.homeShots++;
      else stats.awayShots++;

      const shooter = pickAttacker(attackingPlayers, prng, attackingLineup.setPieces);
      const assister = prng.chance(0.68) ? pickCreator(attackingPlayers, shooter.id, prng, attackingLineup.setPieces) : undefined;

      const shooterTracker = trackers.get(shooter.id);
      if (shooterTracker) shooterTracker.shots++;

      if (assister) {
        const assisterTracker = trackers.get(assister.id);
        if (assisterTracker) assisterTracker.keyPasses++;
      }

      const shooterFatigueMod = Math.max(0.75, shooter.condition / 100);
      const shotQuality = (((shooter.attributes.finishing || 70) * 0.45 + (shooter.attributes.composure || 70) * 0.30 + (shooter.attributes.shotPower || 70) * 0.25) / 100) * shooterFatigueMod;
      const defenseResistance = Math.max(0.5, defenseRating / 100);

      const defLineXGMod = defTactics.defensiveLine === 'HIGH' ? 0.02 : defTactics.defensiveLine === 'DEEP' ? -0.015 : 0;
      const counterXGMod = attTactics.counterAttack ? 0.015 : 0;
      const rawChanceXG = Math.max(0.04, Math.min(0.65, (0.145 + defLineXGMod + counterXGMod) * (shotQuality / defenseResistance) * (prng.next() * 1.2 + 0.4)));
      const finalXG = parseFloat(rawChanceXG.toFixed(2));

      if (isHomeAttacking) stats.homeXG = parseFloat((stats.homeXG + finalXG).toFixed(2));
      else stats.awayXG = parseFloat((stats.awayXG + finalXG).toFixed(2));

      const onTargetProb = Math.min(0.58, Math.max(0.28, 0.38 + (((shooter.attributes.finishing || 70) * 0.5 + (shooter.attributes.ballControl || 70) * 0.5) / 100) * 0.12));

      if (prng.chance(onTargetProb)) {
        if (isHomeAttacking) stats.homeShotsOnTarget++;
        else stats.awayShotsOnTarget++;
        if (shooterTracker) shooterTracker.shotsOnTarget++;

        const gkFatigueMod = Math.max(0.8, (gk?.condition || 100) / 100);
        const gkQuality = ((((gk?.attributes.gkReflexes || 75) * 0.40) + ((gk?.attributes.gkPositioning || 75) * 0.35) + ((gk?.attributes.gkHandling || 75) * 0.25)) / 100) * gkFatigueMod;

        const goalProb = Math.max(0.18, Math.min(0.65, 0.36 * (shotQuality / Math.max(0.4, gkQuality))));

        if (prng.chance(goalProb)) {
          if (isHomeAttacking) stats.homeScore++;
          else stats.awayScore++;

          if (shooterTracker) shooterTracker.goals++;
          if (assister) {
            const assisterTracker = trackers.get(assister.id);
            if (assisterTracker) assisterTracker.assists++;
          }

          addEvent(minute, prng.nextInt(0, 59), 'GOAL', attackingTeamId, attackingTeamName, {
            addedMinute,
            primaryPlayerId: shooter.id,
            primaryPlayerName: shooter.name,
            secondaryPlayerId: assister?.id,
            secondaryPlayerName: assister?.name,
            xG: finalXG,
            detail: `GOAL! ${shooter.name} scores for ${attackingTeamName}!${assister ? ` Assisted by ${assister.name}.` : ''}`,
          });
        } else {
          if (gk) {
            const gkTracker = trackers.get(gk.id);
            if (gkTracker) gkTracker.saves++;
          }

          addEvent(minute, prng.nextInt(0, 59), 'SAVE', attackingTeamId, attackingTeamName, {
            addedMinute,
            primaryPlayerId: shooter.id,
            primaryPlayerName: shooter.name,
            secondaryPlayerId: gk?.id,
            secondaryPlayerName: gk?.name,
            xG: finalXG,
            detail: `Shot saved! ${gk?.name || 'Goalkeeper'} makes a great stop from ${shooter.name}`,
          });
        }
      } else {
        addEvent(minute, prng.nextInt(0, 59), 'SHOT_OFF_TARGET', attackingTeamId, attackingTeamName, {
          addedMinute,
          primaryPlayerId: shooter.id,
          primaryPlayerName: shooter.name,
          xG: finalXG,
          detail: `Shot off target by ${shooter.name}`,
        });
      }
    }
  }

  // 5. Disciplinary Events: Fouls, Cards, Injuries (~24% chance per minute)
  const homePressMod =
    (homeTactics.pressingIntensity === 'HIGH' ? 1.30 : homeTactics.pressingIntensity === 'LOW' ? 0.70 : 1.0) *
    (homeTactics.defensiveTransition === 'COUNTER_PRESS' ? 1.08 : 1.0);
  const awayPressMod =
    (awayTactics.pressingIntensity === 'HIGH' ? 1.30 : awayTactics.pressingIntensity === 'LOW' ? 0.70 : 1.0) *
    (awayTactics.defensiveTransition === 'COUNTER_PRESS' ? 1.08 : 1.0);
  const avgPress = (homePressMod + awayPressMod) / 2;

  if (prng.chance(0.24 * avgPress)) {
    const homeFoulWeight = 0.5 * (homePressMod / avgPress);
    const isHomeFoul = prng.chance(Math.min(0.85, Math.max(0.15, homeFoulWeight)));
    if (isHomeFoul) stats.homeFouls++;
    else stats.awayFouls++;

    const foulerPlayers = isHomeFoul ? homePlayers.filter(p => p.isOnField && !p.isSentOff) : awayPlayers.filter(p => p.isOnField && !p.isSentOff);
    const victimPlayers = isHomeFoul ? awayPlayers.filter(p => p.isOnField && !p.isSentOff) : homePlayers.filter(p => p.isOnField && !p.isSentOff);
    const foulerTeamId = isHomeFoul ? home.clubId : away.clubId;
    const foulerTeamName = isHomeFoul ? home.clubName : away.clubName;
    const fouler = pickAggressor(foulerPlayers, prng);
    const victim = victimPlayers.length > 0 ? victimPlayers[prng.nextInt(0, victimPlayers.length - 1)] : undefined;

    const foulerTracker = trackers.get(fouler.id);
    if (foulerTracker) foulerTracker.foulsCommitted++;
    if (victim) {
      const victimTracker = trackers.get(victim.id);
      if (victimTracker) victimTracker.foulsSuffered++;
    }

    if (prng.chance(0.17)) {
      if (fouler.yellowCards >= 1) {
        fouler.yellowCards += 1;
        fouler.isSentOff = true;
        fouler.isOnField = false;

        if (isHomeFoul) {
          stats.homeYellowCards++;
          stats.homeRedCards++;
        } else {
          stats.awayYellowCards++;
          stats.awayRedCards++;
        }

        if (foulerTracker) {
          foulerTracker.yellowCards++;
          foulerTracker.redCards++;
        }

        addEvent(minute, prng.nextInt(0, 59), 'SECOND_YELLOW', foulerTeamId, foulerTeamName, {
          addedMinute,
          primaryPlayerId: fouler.id,
          primaryPlayerName: fouler.name,
          detail: `Second yellow card! ${fouler.name} is sent off for a second bookable offense!`,
        });
      } else {
        fouler.yellowCards = 1;
        if (isHomeFoul) stats.homeYellowCards++;
        else stats.awayYellowCards++;

        if (foulerTracker) foulerTracker.yellowCards = 1;

        addEvent(minute, prng.nextInt(0, 59), 'YELLOW_CARD', foulerTeamId, foulerTeamName, {
          addedMinute,
          primaryPlayerId: fouler.id,
          primaryPlayerName: fouler.name,
          detail: `Yellow card shown to ${fouler.name} for a foul`,
        });
      }
    } else if (prng.chance(0.003)) {
      fouler.isSentOff = true;
      fouler.isOnField = false;

      if (isHomeFoul) stats.homeRedCards++;
      else stats.awayRedCards++;

      if (foulerTracker) foulerTracker.redCards = 1;

      addEvent(minute, prng.nextInt(0, 59), 'RED_CARD', foulerTeamId, foulerTeamName, {
        addedMinute,
        primaryPlayerId: fouler.id,
        primaryPlayerName: fouler.name,
        detail: `Straight red card! ${fouler.name} is dismissed for violent conduct / serious foul play!`,
      });

      if (victim) {
        victim.condition = Math.max(30, victim.condition - 45);
        addEvent(minute, prng.nextInt(0, 59), 'INJURY', victim.clubId || '', isHomeFoul ? away.clubName : home.clubName, {
          addedMinute,
          primaryPlayerId: victim.id,
          primaryPlayerName: victim.name,
          detail: `Injury: ${victim.name} is down in pain following dangerous tackle`,
        });
      }
    }
  }
}

export function decayPlayerCondition(players: InMatchPlayer[], tactics: TacticalSetup): void {
  const tempoMultiplier = tactics.tempo === 'FAST' ? 1.15 : tactics.tempo === 'SLOW' ? 0.85 : 1.0;
  const pressingMultiplier =
    (tactics.pressingIntensity === 'HIGH' ? 1.12 : tactics.pressingIntensity === 'LOW' ? 0.90 : 1.0) *
    (tactics.defensiveTransition === 'COUNTER_PRESS' ? 1.06 : 1.0);

  for (const player of players) {
    if (!player.isOnField || player.isSentOff) continue;
    const staminaFactor = Math.max(0.5, (player.attributes.stamina || 70) / 100);
    const decay = (0.28 / staminaFactor) * tempoMultiplier * pressingMultiplier;
    player.condition = Math.max(45, player.condition - decay);
  }
}

export function executePlayerSubstitution(
  activePlayers: InMatchPlayer[],
  bench: InMatchPlayer[],
  playerOutId: string,
  playerInId: string,
  minute: number,
  addedMinute: number | undefined,
  clubId: string,
  clubName: string,
  addEvent: Function,
  trackers: Map<string, PerformanceTracker>,
  reason?: string
): boolean {
  const outIdx = activePlayers.findIndex(p => p.id === playerOutId && p.isOnField && !p.isSentOff);
  const inIdx = bench.findIndex(p => p.id === playerInId && !p.isOnField);

  if (outIdx === -1 || inIdx === -1) return false;

  const playerOut = activePlayers[outIdx];
  const playerIn = bench[inIdx];

  playerOut.isOnField = false;
  playerIn.isOnField = true;
  playerIn.activePosition = playerOut.activePosition;

  activePlayers[outIdx] = playerIn;
  bench.splice(inIdx, 1);

  const outTracker = trackers.get(playerOut.id);
  if (outTracker) {
    outTracker.subbedOutMinute = minute;
    outTracker.conditionEnd = Math.round(playerOut.condition);
  }

  const inTracker = trackers.get(playerIn.id);
  if (inTracker) inTracker.subbedInMinute = minute;

  addEvent(minute, 0, 'SUBSTITUTION', clubId, clubName, {
    addedMinute,
    primaryPlayerId: playerIn.id,
    primaryPlayerName: playerIn.name,
    secondaryPlayerId: playerOut.id,
    secondaryPlayerName: playerOut.name,
    detail: reason || `Substitution: ${playerIn.name} replaces ${playerOut.name}`,
  });

  return true;
}

export function checkHalftimeManagerSubstitutions(
  home: TeamLineup,
  away: TeamLineup,
  homeTactics: TacticalSetup,
  awayTactics: TacticalSetup,
  homeActive: InMatchPlayer[],
  awayActive: InMatchPlayer[],
  homeBench: InMatchPlayer[],
  awayBench: InMatchPlayer[],
  stats: MatchStats,
  addEvent: Function,
  trackers: Map<string, PerformanceTracker>,
  prng: DeterministicPRNG,
  config: MatchSimulationConfig,
  subState: {
    getHomeSubs: () => number;
    setHomeSubs: (v: number) => void;
    getAwaySubs: () => number;
    setAwaySubs: (v: number) => void;
  }
): void {
  if (config.homeSubDecider && subState.getHomeSubs() > 0 && homeBench.length > 0) {
    const decision = config.homeSubDecider({
      minute: 45,
      isHome: true,
      scoreFor: stats.homeScore,
      scoreAgainst: stats.awayScore,
      isExtraTime: false,
      activePlayers: homeActive,
      benchPlayers: homeBench,
      sentOffPlayerIds: homeActive.filter(p => p.isSentOff).map(p => p.id),
      subsUsed: 5 - subState.getHomeSubs(),
      maxSubs: 5,
      stoppageWindowsUsed: 0,
      maxStoppageWindows: 3,
      currentTactics: homeTactics,
    });

    if (decision.shouldSubstitute && decision.playerOut && decision.playerIn) {
      const success = executePlayerSubstitution(
        homeActive,
        homeBench,
        decision.playerOut.id,
        decision.playerIn.id,
        45,
        undefined,
        home.clubId,
        home.clubName,
        addEvent,
        trackers,
        decision.reason || 'Tactical half-time change'
      );
      if (success) {
        subState.setHomeSubs(subState.getHomeSubs() - 1);
        if (decision.tacticalAdjustment) Object.assign(homeTactics, decision.tacticalAdjustment);
      }
    }
  } else if (!config.homeSubDecider && subState.getHomeSubs() > 0 && homeBench.length > 0 && prng.chance(0.05)) {
    const outP = homeActive.filter(p => p.isOnField && !p.isSentOff).sort((a, b) => a.condition - b.condition)[0];
    if (outP && outP.condition < 78) {
      const inP = homeBench.find(p => p.primaryPosition === outP.primaryPosition) || homeBench[0];
      if (inP) {
        const success = executePlayerSubstitution(homeActive, homeBench, outP.id, inP.id, 45, undefined, home.clubId, home.clubName, addEvent, trackers, 'Halftime tactical change');
        if (success) subState.setHomeSubs(subState.getHomeSubs() - 1);
      }
    }
  }

  if (config.awaySubDecider && subState.getAwaySubs() > 0 && awayBench.length > 0) {
    const decision = config.awaySubDecider({
      minute: 45,
      isHome: false,
      scoreFor: stats.awayScore,
      scoreAgainst: stats.homeScore,
      isExtraTime: false,
      activePlayers: awayActive,
      benchPlayers: awayBench,
      sentOffPlayerIds: awayActive.filter(p => p.isSentOff).map(p => p.id),
      subsUsed: 5 - subState.getAwaySubs(),
      maxSubs: 5,
      stoppageWindowsUsed: 0,
      maxStoppageWindows: 3,
      currentTactics: awayTactics,
    });

    if (decision.shouldSubstitute && decision.playerOut && decision.playerIn) {
      const success = executePlayerSubstitution(
        awayActive,
        awayBench,
        decision.playerOut.id,
        decision.playerIn.id,
        45,
        undefined,
        away.clubId,
        away.clubName,
        addEvent,
        trackers,
        decision.reason || 'Tactical half-time change'
      );
      if (success) {
        subState.setAwaySubs(subState.getAwaySubs() - 1);
        if (decision.tacticalAdjustment) Object.assign(awayTactics, decision.tacticalAdjustment);
      }
    }
  }
}

export function computePossessionSplit(
  homeActive: InMatchPlayer[],
  awayActive: InMatchPlayer[],
  homeTactics: TacticalSetup,
  awayTactics: TacticalSetup
): { homePossessionPct: number; awayPossessionPct: number } {
  const homeDefLineMod = homeTactics.defensiveLine === 'HIGH' ? 1.04 : homeTactics.defensiveLine === 'DEEP' ? 0.96 : 1.0;
  const awayDefLineMod = awayTactics.defensiveLine === 'HIGH' ? 1.04 : awayTactics.defensiveLine === 'DEEP' ? 0.96 : 1.0;
  const homePassStyleMod = homeTactics.passingStyle === 'SHORT' ? 1.05 : homeTactics.passingStyle === 'DIRECT' ? 0.95 : 1.0;
  const awayPassStyleMod = awayTactics.passingStyle === 'SHORT' ? 1.05 : awayTactics.passingStyle === 'DIRECT' ? 0.95 : 1.0;
  const homeBuildUpMod = homeTactics.buildUp === 'PATIENT' ? 1.04 : homeTactics.buildUp === 'FAST_TRANSITION' ? 0.96 : 1.0;
  const awayBuildUpMod = awayTactics.buildUp === 'PATIENT' ? 1.04 : awayTactics.buildUp === 'FAST_TRANSITION' ? 0.96 : 1.0;
  const homeWidthMod = homeTactics.width === 'NARROW' ? 1.03 : 1.0;
  const awayWidthMod = awayTactics.width === 'NARROW' ? 1.03 : 1.0;

  const homeEffectiveMid =
    calculateEffectiveSectorRating(homeActive, ['CM', 'DM', 'LM', 'RM']) *
    1.06 *
    homeDefLineMod *
    homePassStyleMod *
    homeBuildUpMod *
    homeWidthMod;
  const awayEffectiveMid =
    calculateEffectiveSectorRating(awayActive, ['CM', 'DM', 'LM', 'RM']) *
    awayDefLineMod *
    awayPassStyleMod *
    awayBuildUpMod *
    awayWidthMod;
  const finalRatio = homeEffectiveMid / (homeEffectiveMid + awayEffectiveMid);
  const homePossessionPct = Math.round(finalRatio * 100);
  return {
    homePossessionPct,
    awayPossessionPct: 100 - homePossessionPct,
  };
}

export function distributePlayerPasses(
  activePlayers: InMatchPlayer[],
  completed: number,
  attempted: number,
  trackers: Map<string, PerformanceTracker>,
  prng: DeterministicPRNG
): void {
  const validPlayers = activePlayers.filter(p => p.isOnField && !p.isSentOff);
  if (validPlayers.length === 0) return;

  let remCompleted = completed;
  let remAttempted = attempted;

  for (let i = 0; i < validPlayers.length; i++) {
    const p = validPlayers[i];
    const isLast = i === validPlayers.length - 1;
    const isMid = ['CM', 'DM', 'LM', 'RM'].includes(p.primaryPosition);
    const isDef = ['CB', 'LB', 'RB'].includes(p.primaryPosition);

    const share = isLast ? 1.0 : (isMid ? 0.16 : isDef ? 0.11 : 0.06);
    const pAttempted = isLast ? remAttempted : Math.min(remAttempted, Math.round(attempted * share));
    const pCompleted = isLast ? remCompleted : Math.min(remCompleted, Math.round(pAttempted * 0.85));

    remAttempted = Math.max(0, remAttempted - pAttempted);
    remCompleted = Math.max(0, remCompleted - pCompleted);

    const t = trackers.get(p.id);
    if (t) {
      t.passesAttempted += pAttempted;
      t.passesCompleted += pCompleted;
      if (isDef) {
        t.tackles += prng.nextInt(1, 4);
        t.clearances += prng.nextInt(2, 6);
        t.interceptions += prng.nextInt(1, 3);
      } else if (isMid) {
        t.tackles += prng.nextInt(1, 3);
        t.interceptions += prng.nextInt(1, 4);
      }
    }
  }
}

export function getTacticalFamiliarityMultiplier(lineup?: TeamLineup): number {
  const fam = lineup?.tacticalFamiliarity ?? 75;
  // Neutral 1.0 at 75; bounded [0.94, 1.04]
  return Math.max(0.94, Math.min(1.04, 1.0 + (fam - 75) * 0.001));
}

export function getPositionSuitabilityMultiplier(player: InMatchPlayer, activePos: Position): number {
  const suit = SquadSelector.getPositionSuitability(player, activePos);
  if (suit >= 0.95) return 1.0;
  if (suit >= 0.75) return 0.93;
  if (suit >= 0.45) return 0.82;
  if (suit >= 0.25) return 0.65;
  return 0.45;
}

export function getRoleSectorMultiplier(
  playerId: string,
  roles?: Record<string, string>,
  sector?: 'DEF' | 'MID' | 'ATT'
): number {
  const role = roles?.[playerId];
  if (!role || !sector) return 1.0;
  if (sector === 'DEF' && (role.includes('Ball Playing') || role.includes('Stopper') || role.includes('Wing Back'))) return 1.02;
  if (sector === 'MID' && (role.includes('Playmaker') || role.includes('Box to Box') || role.includes('Ball Winning'))) return 1.02;
  if (sector === 'ATT' && (role.includes('Poacher') || role.includes('Inside Forward') || role.includes('Target'))) return 1.02;
  return 1.0;
}

export function calculateEffectiveSectorRating(
  players: InMatchPlayer[],
  positions: string[],
  roles?: Record<string, string>,
  sector?: 'DEF' | 'MID' | 'ATT'
): number {
  const active = players.filter(
    (p) => p.isOnField && !p.isSentOff && positions.includes(p.activePosition || p.primaryPosition)
  );
  if (active.length === 0) return 35;

  const totalOutfield = players.filter(
    (p) => p.isOnField && !p.isSentOff && (p.activePosition || p.primaryPosition) !== 'GK'
  ).length;
  const manPowerFactor = Math.min(1.0, Math.max(0.60, totalOutfield / 10));

  const sum = active.reduce((acc, p) => {
    const fatigueFactor = Math.min(1.0, 0.70 + 0.30 * (p.condition / 100));
    const suitFactor = getPositionSuitabilityMultiplier(p, p.activePosition || p.primaryPosition);
    const roleFactor = getRoleSectorMultiplier(p.id, roles, sector);
    return acc + (p.overallRating || 70) * fatigueFactor * suitFactor * roleFactor;
  }, 0);

  const baseRating = sum / active.length;
  return Math.round(baseRating * manPowerFactor);
}

export function getMentalityAttackMod(mentality: string): number {
  switch (mentality) {
    case 'VERY_ATTACKING': return 1.20;
    case 'ATTACKING': return 1.10;
    case 'BALANCED': return 1.0;
    case 'DEFENSIVE': return 0.90;
    case 'VERY_DEFENSIVE': return 0.80;
    default: return 1.0;
  }
}

export function getMentalityDefMod(mentality: string): number {
  switch (mentality) {
    case 'VERY_ATTACKING': return 0.82;
    case 'ATTACKING': return 0.90;
    case 'BALANCED': return 1.0;
    case 'DEFENSIVE': return 1.10;
    case 'VERY_DEFENSIVE': return 1.22;
    default: return 1.0;
  }
}

export function getMentalityShotBonus(mentality: string): number {
  switch (mentality) {
    case 'VERY_ATTACKING': return 0.10;
    case 'ATTACKING': return 0.05;
    case 'BALANCED': return 0.0;
    case 'DEFENSIVE': return -0.05;
    case 'VERY_DEFENSIVE': return -0.10;
    default: return 0.0;
  }
}

export function pickAttacker(
  players: InMatchPlayer[],
  prng: DeterministicPRNG,
  setPieces?: TeamLineup['setPieces']
): InMatchPlayer {
  if (setPieces?.penaltyTakerId && prng.chance(0.20)) {
    const nominated = players.find((p) => p.id === setPieces.penaltyTakerId && p.isOnField && !p.isSentOff);
    if (nominated) return nominated;
  }
  const forwards = players.filter(p => ['ST', 'CF', 'LW', 'RW', 'CAM'].includes(p.activePosition || p.primaryPosition));
  if (forwards.length > 0 && prng.chance(0.85)) {
    return forwards[prng.nextInt(0, forwards.length - 1)];
  }
  return players[prng.nextInt(1, Math.max(1, players.length - 1))];
}

export function pickCreator(
  players: InMatchPlayer[],
  excludeId: string,
  prng: DeterministicPRNG,
  setPieces?: TeamLineup['setPieces']
): InMatchPlayer | undefined {
  if (setPieces?.freeKickTakerId && setPieces.freeKickTakerId !== excludeId && prng.chance(0.22)) {
    const fk = players.find((p) => p.id === setPieces.freeKickTakerId && p.isOnField && !p.isSentOff);
    if (fk) return fk;
  }
  if (setPieces?.cornerTakerId && setPieces.cornerTakerId !== excludeId && prng.chance(0.22)) {
    const ck = players.find((p) => p.id === setPieces.cornerTakerId && p.isOnField && !p.isSentOff);
    if (ck) return ck;
  }
  const creators = players.filter(p => p.id !== excludeId && ['CAM', 'CM', 'LW', 'RW', 'LM', 'RM', 'LB', 'RB'].includes(p.activePosition || p.primaryPosition));
  if (creators.length === 0) return undefined;
  return creators[prng.nextInt(0, creators.length - 1)];
}

export function pickAggressor(players: InMatchPlayer[], prng: DeterministicPRNG): InMatchPlayer {
  const defs = players.filter(p => ['CB', 'DM', 'LB', 'RB', 'CM'].includes(p.primaryPosition));
  if (defs.length > 0 && prng.chance(0.80)) {
    return defs[prng.nextInt(0, defs.length - 1)];
  }
  return players[prng.nextInt(1, Math.max(1, players.length - 1))];
}

export function generateSimpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(16).padStart(8, '0');
}
