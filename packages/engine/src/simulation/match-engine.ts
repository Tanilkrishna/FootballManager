import { MatchEvent, MatchResult, MatchStats, SimPlayer, TacticalSetup, TeamLineup } from '../types/index.js';
import { DeterministicPRNG } from './prng.js';
import { MatchStateSnapshot, SubstitutionDecision } from '../manager/manager-types.js';

export type MatchPlayer = SimPlayer & { condition: number; yellowCards: number; isSentOff: boolean };

export interface MatchSimulationOptions {
  homeSubDecider?: (snapshot: MatchStateSnapshot) => SubstitutionDecision;
  awaySubDecider?: (snapshot: MatchStateSnapshot) => SubstitutionDecision;
  maxSubs?: number;
  allowExtraTime?: boolean;
}

export class MatchSimulator {
  /**
   * Simulates a full football match deterministically given a seed.
   * Calibrated against real-world football statistics:
   * - Goals/Match: 2.6 - 2.9
   * - Home Advantage: ~43-46% Home Wins, ~25-27% Draws, ~28-31% Away Wins
   * - Yellow Cards: ~3.2 - 4.0 / match
   * - Red Cards: ~0.08 - 0.14 / match
   * - In-match stamina decay, tactical influences & intelligent AI substitutions
   */
  public static simulate(
    home: TeamLineup,
    away: TeamLineup,
    seed: number,
    options?: MatchSimulationOptions
  ): MatchResult {
    const prng = new DeterministicPRNG(seed);

    const stats: MatchStats = {
      homeScore: 0,
      awayScore: 0,
      homeXG: 0,
      awayXG: 0,
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homePossessionPct: 50,
      awayPossessionPct: 50,
      homePassesCompleted: 0,
      awayPassesCompleted: 0,
      homeFouls: 0,
      awayFouls: 0,
      homeYellowCards: 0,
      awayYellowCards: 0,
      homeRedCards: 0,
      awayRedCards: 0,
    };

    const events: MatchEvent[] = [];

    // Clone starters and substitutes to track in-match condition and disciplinary state
    const homePlayers = home.starters.map(p => ({ ...p, condition: p.condition || 100, yellowCards: 0, isSentOff: false }));
    const awayPlayers = away.starters.map(p => ({ ...p, condition: p.condition || 100, yellowCards: 0, isSentOff: false }));
    const homeBench = [...home.substitutes.map(p => ({ ...p, condition: 100, yellowCards: 0, isSentOff: false }))];
    const awayBench = [...away.substitutes.map(p => ({ ...p, condition: 100, yellowCards: 0, isSentOff: false }))];

    const homeTactics: TacticalSetup = { ...home.tactics };
    const awayTactics: TacticalSetup = { ...away.tactics };

    const baseMaxSubs = options?.maxSubs ?? (options?.homeSubDecider || options?.awaySubDecider ? 5 : 3);
    let homeSubsRemaining = baseMaxSubs;
    let awaySubsRemaining = baseMaxSubs;
    let homeWindowsUsed = 0;
    let awayWindowsUsed = 0;

    const totalMinutes = 90;

    // Simulation loop
    for (let minute = 1; minute <= totalMinutes; minute++) {
      this.simulateMinute(
        minute,
        home,
        away,
        homeTactics,
        awayTactics,
        homePlayers,
        awayPlayers,
        homeBench,
        awayBench,
        stats,
        events,
        prng,
        options,
        {
          getHomeSubs: () => homeSubsRemaining,
          setHomeSubs: (v: number) => { homeSubsRemaining = v; },
          getAwaySubs: () => awaySubsRemaining,
          setAwaySubs: (v: number) => { awaySubsRemaining = v; },
          homeWindowsUsed,
          awayWindowsUsed,
          baseMaxSubs,
          isExtraTime: false,
        }
      );
    }

    // Extra Time simulation if requested and scores are level at 90 minutes
    if (options?.allowExtraTime && stats.homeScore === stats.awayScore) {
      // Grant 1 additional substitution in extra time
      homeSubsRemaining += 1;
      awaySubsRemaining += 1;

      for (let minute = 91; minute <= 120; minute++) {
        this.simulateMinute(
          minute,
          home,
          away,
          homeTactics,
          awayTactics,
          homePlayers,
          awayPlayers,
          homeBench,
          awayBench,
          stats,
          events,
          prng,
          options,
          {
            getHomeSubs: () => homeSubsRemaining,
            setHomeSubs: (v: number) => { homeSubsRemaining = v; },
            getAwaySubs: () => awaySubsRemaining,
            setAwaySubs: (v: number) => { awaySubsRemaining = v; },
            homeWindowsUsed,
            awayWindowsUsed,
            baseMaxSubs: baseMaxSubs + 1,
            isExtraTime: true,
          }
        );
      }
    }

    // Finalize possession & passes completed
    const homeDefLineMod = homeTactics.defensiveLine === 'HIGH' ? 1.04 : homeTactics.defensiveLine === 'DEEP' ? 0.96 : 1.0;
    const awayDefLineMod = awayTactics.defensiveLine === 'HIGH' ? 1.04 : awayTactics.defensiveLine === 'DEEP' ? 0.96 : 1.0;

    const homePassStyleMod = homeTactics.passingStyle === 'SHORT' ? 1.05 : homeTactics.passingStyle === 'DIRECT' ? 0.95 : 1.0;
    const awayPassStyleMod = awayTactics.passingStyle === 'SHORT' ? 1.05 : awayTactics.passingStyle === 'DIRECT' ? 0.95 : 1.0;

    const homeEffectiveMid = this.calculateEffectiveSectorRating(homePlayers, ['CM', 'DM', 'LM', 'RM']) * 1.06 * homeDefLineMod * homePassStyleMod;
    const awayEffectiveMid = this.calculateEffectiveSectorRating(awayPlayers, ['CM', 'DM', 'LM', 'RM']) * awayDefLineMod * awayPassStyleMod;
    const finalRatio = homeEffectiveMid / (homeEffectiveMid + awayEffectiveMid);
    stats.homePossessionPct = Math.round(finalRatio * 100);
    stats.awayPossessionPct = 100 - stats.homePossessionPct;

    const basePassCount = prng.nextInt(780, 920);
    const homePassCompPct = homeTactics.passingStyle === 'SHORT' ? 0.86 : 0.83;
    const awayPassCompPct = awayTactics.passingStyle === 'SHORT' ? 0.84 : 0.81;

    stats.homePassesCompleted = Math.round(basePassCount * (stats.homePossessionPct / 100) * homePassCompPct);
    stats.awayPassesCompleted = Math.round(basePassCount * (stats.awayPossessionPct / 100) * awayPassCompPct);

    // Write back final player condition to starters and substitutes
    const conditionMap = new Map<string, number>();
    for (const p of homePlayers) conditionMap.set(p.id, p.condition);
    for (const p of awayPlayers) conditionMap.set(p.id, p.condition);
    for (const p of homeBench) conditionMap.set(p.id, p.condition);
    for (const p of awayBench) conditionMap.set(p.id, p.condition);

    home.starters.forEach(p => {
      const c = conditionMap.get(p.id);
      if (c !== undefined) p.condition = c;
    });
    away.starters.forEach(p => {
      const c = conditionMap.get(p.id);
      if (c !== undefined) p.condition = c;
    });
    home.substitutes.forEach(p => {
      const c = conditionMap.get(p.id);
      if (c !== undefined) p.condition = c;
    });
    away.substitutes.forEach(p => {
      const c = conditionMap.get(p.id);
      if (c !== undefined) p.condition = c;
    });

    return {
      homeClubId: home.clubId,
      awayClubId: away.clubId,
      stats,
      events,
      seed,
    };
  }

  private static simulateMinute(
    minute: number,
    home: TeamLineup,
    away: TeamLineup,
    homeTactics: TacticalSetup,
    awayTactics: TacticalSetup,
    homePlayers: MatchPlayer[],
    awayPlayers: MatchPlayer[],
    homeBench: MatchPlayer[],
    awayBench: MatchPlayer[],
    stats: MatchStats,
    events: MatchEvent[],
    prng: DeterministicPRNG,
    options: MatchSimulationOptions | undefined,
    subState: {
      getHomeSubs: () => number;
      setHomeSubs: (v: number) => void;
      getAwaySubs: () => number;
      setAwaySubs: (v: number) => void;
      homeWindowsUsed: number;
      awayWindowsUsed: number;
      baseMaxSubs: number;
      isExtraTime: boolean;
    }
  ): void {
    // 1. In-match Fatigue & Condition Decay
    this.decayCondition(homePlayers, homeTactics);
    this.decayCondition(awayPlayers, awayTactics);

    // 2. Substitutions
    if (options?.homeSubDecider && subState.getHomeSubs() > 0 && homeBench.length > 0) {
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
        maxStoppageWindows: 3,
        currentTactics: homeTactics,
      };

      const decision = options.homeSubDecider(snapshot);
      if (decision.shouldSubstitute && decision.playerOut && decision.playerIn) {
        this.applyManagerSubstitution(
          homePlayers,
          homeBench,
          decision.playerOut.id,
          decision.playerIn.id,
          minute,
          home.clubId,
          events,
          prng,
          decision.reason
        );
        subState.setHomeSubs(subState.getHomeSubs() - 1);
        if (decision.tacticalAdjustment) {
          Object.assign(homeTactics, decision.tacticalAdjustment);
        }
      }
    } else if (!options?.homeSubDecider && minute >= 60 && minute <= 80) {
      if (subState.getHomeSubs() > 0 && prng.chance(0.15)) {
        this.executeSubstitution(homePlayers, homeBench, minute, home.clubId, events, prng);
        subState.setHomeSubs(subState.getHomeSubs() - 1);
      }
    }

    if (options?.awaySubDecider && subState.getAwaySubs() > 0 && awayBench.length > 0) {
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
        maxStoppageWindows: 3,
        currentTactics: awayTactics,
      };

      const decision = options.awaySubDecider(snapshot);
      if (decision.shouldSubstitute && decision.playerOut && decision.playerIn) {
        this.applyManagerSubstitution(
          awayPlayers,
          awayBench,
          decision.playerOut.id,
          decision.playerIn.id,
          minute,
          away.clubId,
          events,
          prng,
          decision.reason
        );
        subState.setAwaySubs(subState.getAwaySubs() - 1);
        if (decision.tacticalAdjustment) {
          Object.assign(awayTactics, decision.tacticalAdjustment);
        }
      }
    } else if (!options?.awaySubDecider && minute >= 60 && minute <= 80) {
      if (subState.getAwaySubs() > 0 && prng.chance(0.15)) {
        this.executeSubstitution(awayPlayers, awayBench, minute, away.clubId, events, prng);
        subState.setAwaySubs(subState.getAwaySubs() - 1);
      }
    }

    // 3. Dynamic Sector Ratings with Fatigue, Tactics, and Red Card penalties
    const homeDefLineBonus = homeTactics.defensiveLine === 'HIGH' ? 1.04 : homeTactics.defensiveLine === 'DEEP' ? 0.96 : 1.0;
    const awayDefLineBonus = awayTactics.defensiveLine === 'HIGH' ? 1.04 : awayTactics.defensiveLine === 'DEEP' ? 0.96 : 1.0;

    const homeMidfield = this.calculateEffectiveSectorRating(homePlayers, ['CM', 'DM', 'LM', 'RM']) * 1.10 * homeDefLineBonus;
    const awayMidfield = this.calculateEffectiveSectorRating(awayPlayers, ['CM', 'DM', 'LM', 'RM']) * awayDefLineBonus;

    const totalMid = homeMidfield + awayMidfield;
    const possessionRatio = totalMid > 0 ? homeMidfield / totalMid : 0.5;

    // 4. Offensive Highlight Chance (~33% per minute)
    if (prng.chance(0.33)) {
      const isHomeAttacking = prng.chance(possessionRatio);
      const attackingPlayers = isHomeAttacking ? homePlayers.filter(p => !p.isSentOff) : awayPlayers.filter(p => !p.isSentOff);
      const defendingPlayers = isHomeAttacking ? awayPlayers.filter(p => !p.isSentOff) : homePlayers.filter(p => !p.isSentOff);
      const attackingTeamId = isHomeAttacking ? home.clubId : away.clubId;
      const attTactics = isHomeAttacking ? homeTactics : awayTactics;
      const defTactics = isHomeAttacking ? awayTactics : homeTactics;

      const rawAttack = this.calculateEffectiveSectorRating(attackingPlayers, ['ST', 'CF', 'LW', 'RW', 'CAM']);
      const attMentalityMod = this.getMentalityAttackMod(attTactics.mentality);
      const defMentalityMod = this.getMentalityDefMod(defTactics.mentality);

      const attackRating = (isHomeAttacking ? rawAttack * 1.06 : rawAttack) * attMentalityMod;
      const defenseRating = this.calculateEffectiveSectorRating(defendingPlayers, ['CB', 'LB', 'RB', 'LWB', 'RWB']) * defMentalityMod;
      const gk = defendingPlayers.find(p => p.primaryPosition === 'GK') || defendingPlayers[0];

      // Did attacking phase break defense into a shot?
      const penetrationDiff = (attackRating - defenseRating) / 100;
      const shotMentalityBonus = this.getMentalityShotBonus(attTactics.mentality);
      const shotProb = Math.min(0.85, Math.max(0.20, 0.54 + penetrationDiff * 0.80 + shotMentalityBonus));

      if (prng.chance(shotProb)) {
        if (isHomeAttacking) stats.homeShots++;
        else stats.awayShots++;

        const shooter = this.pickAttacker(attackingPlayers, prng);
        const assister = prng.chance(0.68) ? this.pickCreator(attackingPlayers, shooter.id, prng) : undefined;

        // Compute shot quality & expected goals (xG)
        const shooterFatigueMod = Math.max(0.75, shooter.condition / 100);
        const shotQuality = ((shooter.attributes.finishing * 0.45 + shooter.attributes.composure * 0.30 + shooter.attributes.shotPower * 0.25) / 100) * shooterFatigueMod;
        const defenseResistance = Math.max(0.5, defenseRating / 100);

        // Calibrated realistic xG per chance (~0.13 - 0.15 average)
        const defLineXGMod = defTactics.defensiveLine === 'HIGH' ? 0.02 : defTactics.defensiveLine === 'DEEP' ? -0.015 : 0;
        const rawChanceXG = Math.max(0.04, Math.min(0.65, (0.145 + defLineXGMod) * (shotQuality / defenseResistance) * (prng.next() * 1.2 + 0.4)));
        const finalXG = parseFloat(rawChanceXG.toFixed(2));

        if (isHomeAttacking) stats.homeXG = parseFloat((stats.homeXG + finalXG).toFixed(2));
        else stats.awayXG = parseFloat((stats.awayXG + finalXG).toFixed(2));

        // Shot accuracy (on target ~38-42%)
        const onTargetProb = Math.min(0.58, Math.max(0.28, 0.38 + ((shooter.attributes.finishing * 0.5 + shooter.attributes.ballControl * 0.5) / 100) * 0.12));

        if (prng.chance(onTargetProb)) {
          if (isHomeAttacking) stats.homeShotsOnTarget++;
          else stats.awayShotsOnTarget++;

          // Goalkeeper Contest: Goalkeepers save ~68-72% of shots on target
          const gkFatigueMod = Math.max(0.8, (gk?.condition || 100) / 100);
          const gkQuality = (((gk?.attributes.gkReflexes || 75) * 0.40 + (gk?.attributes.gkPositioning || 75) * 0.35 + (gk?.attributes.gkHandling || 75) * 0.25) / 100) * gkFatigueMod;

          // Calibrated goal conversion probability (~33-36% of on-target shots)
          const goalProb = Math.max(0.18, Math.min(0.65, 0.36 * (shotQuality / Math.max(0.4, gkQuality))));

          if (prng.chance(goalProb)) {
            // GOAL!
            if (isHomeAttacking) stats.homeScore++;
            else stats.awayScore++;

            events.push({
              minute,
              second: prng.nextInt(0, 59),
              type: 'GOAL',
              teamId: attackingTeamId,
              primaryPlayerId: shooter.id,
              primaryPlayerName: shooter.name,
              secondaryPlayerId: assister?.id,
              secondaryPlayerName: assister?.name,
              xG: finalXG,
              detail: `Goal scored by ${shooter.name}${assister ? ` (assist: ${assister.name})` : ''}`,
            });
          } else {
            // Shot Saved
            events.push({
              minute,
              second: prng.nextInt(0, 59),
              type: 'SHOT_SAVED',
              teamId: attackingTeamId,
              primaryPlayerId: shooter.id,
              primaryPlayerName: shooter.name,
              secondaryPlayerId: gk?.id,
              secondaryPlayerName: gk?.name,
              xG: finalXG,
              detail: `Shot saved by ${gk?.name || 'Goalkeeper'}`,
            });
          }
        } else {
          // Shot Off Target
          events.push({
            minute,
            second: prng.nextInt(0, 59),
            type: 'SHOT_OFF_TARGET',
            teamId: attackingTeamId,
            primaryPlayerId: shooter.id,
            primaryPlayerName: shooter.name,
            xG: finalXG,
            detail: `Shot by ${shooter.name} missed target`,
          });
        }
      }
    }

    // 5. Disciplinary Events: Fouls & Cards (~24% chance per minute -> ~22 fouls/match)
    const homePressFoulMod = homeTactics.pressingIntensity === 'HIGH' ? 1.30 : homeTactics.pressingIntensity === 'LOW' ? 0.70 : 1.0;
    const awayPressFoulMod = awayTactics.pressingIntensity === 'HIGH' ? 1.30 : awayTactics.pressingIntensity === 'LOW' ? 0.70 : 1.0;
    const avgPress = (homePressFoulMod + awayPressFoulMod) / 2;

    if (prng.chance(0.24 * avgPress)) {
      const homeFoulWeight = 0.5 * (homePressFoulMod / avgPress);
      const isHomeFoul = prng.chance(Math.min(0.85, Math.max(0.15, homeFoulWeight)));
      if (isHomeFoul) stats.homeFouls++;
      else stats.awayFouls++;

      const foulerPlayers = isHomeFoul ? homePlayers.filter(p => !p.isSentOff) : awayPlayers.filter(p => !p.isSentOff);
      const foulerTeamId = isHomeFoul ? home.clubId : away.clubId;
      const fouler = this.pickAggressor(foulerPlayers, prng);

      // Yellow card probability (~17% of fouls -> ~3.5 yellows/match)
      if (prng.chance(0.17)) {
        if (fouler.yellowCards >= 1) {
          if (prng.chance(0.20)) {
            // Second yellow -> RED CARD
            fouler.yellowCards += 1;
            fouler.isSentOff = true;
            if (isHomeFoul) {
              stats.homeYellowCards++;
              stats.homeRedCards++;
            } else {
              stats.awayYellowCards++;
              stats.awayRedCards++;
            }

            events.push({
              minute,
              second: prng.nextInt(0, 59),
              type: 'RED_CARD',
              teamId: foulerTeamId,
              primaryPlayerId: fouler.id,
              primaryPlayerName: fouler.name,
              detail: `Red card (second yellow) shown to ${fouler.name}!`,
            });
          }
        } else {
          // First yellow card
          fouler.yellowCards = 1;
          if (isHomeFoul) stats.homeYellowCards++;
          else stats.awayYellowCards++;

          events.push({
            minute,
            second: prng.nextInt(0, 59),
            type: 'YELLOW_CARD',
            teamId: foulerTeamId,
            primaryPlayerId: fouler.id,
            primaryPlayerName: fouler.name,
            detail: `Yellow card given to ${fouler.name} for a foul`,
          });
        }
      } else if (prng.chance(0.002)) {
        // Straight Red Card
        fouler.isSentOff = true;
        if (isHomeFoul) stats.homeRedCards++;
        else stats.awayRedCards++;

        events.push({
          minute,
          second: prng.nextInt(0, 59),
          type: 'RED_CARD',
          teamId: foulerTeamId,
          primaryPlayerId: fouler.id,
          primaryPlayerName: fouler.name,
          detail: `Straight red card shown to ${fouler.name} for a dangerous tackle!`,
        });

        // Dangerous tackle can cause in-match injury to opponent
        const victimPlayers = isHomeFoul ? awayPlayers.filter(p => !p.isSentOff) : homePlayers.filter(p => !p.isSentOff);
        if (victimPlayers.length > 0) {
          const victim = victimPlayers[prng.nextInt(0, victimPlayers.length - 1)];
          victim.condition = Math.max(30, victim.condition - 45);
          events.push({
            minute,
            second: prng.nextInt(0, 59),
            type: 'INJURY',
            teamId: isHomeFoul ? away.clubId : home.clubId,
            primaryPlayerId: victim.id,
            primaryPlayerName: victim.name,
            detail: `Injury sustained by ${victim.name} following dangerous challenge`,
          });
        }
      }
    }
  }

  private static decayCondition(players: MatchPlayer[], tactics: TacticalSetup): void {
    const tempoMultiplier = tactics.tempo === 'FAST' ? 1.15 : tactics.tempo === 'SLOW' ? 0.85 : 1.0;
    const pressingMultiplier = tactics.pressingIntensity === 'HIGH' ? 1.12 : tactics.pressingIntensity === 'LOW' ? 0.90 : 1.0;

    for (const player of players) {
      if (player.isSentOff) continue;
      const staminaFactor = Math.max(0.5, player.attributes.stamina / 100);
      const decay = (0.28 / staminaFactor) * tempoMultiplier * pressingMultiplier;
      player.condition = Math.max(45, player.condition - decay);
    }
  }

  private static applyManagerSubstitution(
    starters: MatchPlayer[],
    bench: MatchPlayer[],
    playerOutId: string,
    playerInId: string,
    minute: number,
    clubId: string,
    events: MatchEvent[],
    prng: DeterministicPRNG,
    reason?: string
  ): void {
    const starterIdx = starters.findIndex(p => p.id === playerOutId && !p.isSentOff);
    const benchIdx = bench.findIndex(p => p.id === playerInId);

    if (starterIdx === -1 || benchIdx === -1) return;

    const playerOut = starters[starterIdx];
    const [playerIn] = bench.splice(benchIdx, 1);

    starters[starterIdx] = playerIn;

    events.push({
      minute,
      second: prng.nextInt(0, 59),
      type: 'SUBSTITUTION',
      teamId: clubId,
      primaryPlayerId: playerIn.id,
      primaryPlayerName: playerIn.name,
      secondaryPlayerId: playerOut.id,
      secondaryPlayerName: playerOut.name,
      detail: reason || `Substitution: ${playerIn.name} on for ${playerOut.name}`,
    });
  }

  private static executeSubstitution(
    starters: MatchPlayer[],
    bench: MatchPlayer[],
    minute: number,
    clubId: string,
    events: MatchEvent[],
    prng: DeterministicPRNG
  ): void {
    if (bench.length === 0) return;

    // Pick most fatigued starter
    const activeStarters = starters.filter(p => !p.isSentOff);
    activeStarters.sort((a, b) => a.condition - b.condition);
    const subOut = activeStarters[0];
    if (!subOut || subOut.condition > 82) return;

    // Find compatible sub from bench
    const compatibleIdx = bench.findIndex(p => p.primaryPosition === subOut.primaryPosition) !== -1
      ? bench.findIndex(p => p.primaryPosition === subOut.primaryPosition)
      : 0;

    const [subIn] = bench.splice(compatibleIdx, 1);
    const starterIdx = starters.findIndex(p => p.id === subOut.id);
    if (starterIdx !== -1) {
      starters[starterIdx] = subIn;
      events.push({
        minute,
        second: prng.nextInt(0, 59),
        type: 'SUBSTITUTION',
        teamId: clubId,
        primaryPlayerId: subIn.id,
        primaryPlayerName: subIn.name,
        secondaryPlayerId: subOut.id,
        secondaryPlayerName: subOut.name,
        detail: `Substitution: ${subIn.name} on for ${subOut.name}`,
      });
    }
  }

  private static calculateEffectiveSectorRating(
    players: MatchPlayer[],
    positions: string[]
  ): number {
    const activeSector = players.filter(p => !p.isSentOff && positions.includes(p.primaryPosition));
    if (activeSector.length === 0) return 40;

    const sum = activeSector.reduce((acc, p) => {
      const fatigueFactor = Math.min(1.0, 0.70 + 0.30 * (p.condition / 100));
      return acc + p.overallRating * fatigueFactor;
    }, 0);

    return Math.round(sum / activeSector.length);
  }

  private static getMentalityAttackMod(mentality: string): number {
    switch (mentality) {
      case 'VERY_ATTACKING': return 1.20;
      case 'ATTACKING': return 1.10;
      case 'BALANCED': return 1.0;
      case 'DEFENSIVE': return 0.90;
      case 'VERY_DEFENSIVE': return 0.80;
      default: return 1.0;
    }
  }

  private static getMentalityDefMod(mentality: string): number {
    switch (mentality) {
      case 'VERY_ATTACKING': return 0.82;
      case 'ATTACKING': return 0.90;
      case 'BALANCED': return 1.0;
      case 'DEFENSIVE': return 1.10;
      case 'VERY_DEFENSIVE': return 1.22;
      default: return 1.0;
    }
  }

  private static getMentalityShotBonus(mentality: string): number {
    switch (mentality) {
      case 'VERY_ATTACKING': return 0.10;
      case 'ATTACKING': return 0.05;
      case 'BALANCED': return 0.0;
      case 'DEFENSIVE': return -0.05;
      case 'VERY_DEFENSIVE': return -0.10;
      default: return 0.0;
    }
  }

  private static pickAttacker(players: SimPlayer[], prng: DeterministicPRNG): SimPlayer {
    const forwards = players.filter(p => ['ST', 'CF', 'LW', 'RW', 'CAM'].includes(p.primaryPosition));
    if (forwards.length > 0 && prng.chance(0.85)) {
      return forwards[prng.nextInt(0, forwards.length - 1)];
    }
    return players[prng.nextInt(1, players.length - 1)];
  }

  private static pickCreator(players: SimPlayer[], excludeId: string, prng: DeterministicPRNG): SimPlayer | undefined {
    const creators = players.filter(p => p.id !== excludeId && ['CAM', 'CM', 'LW', 'RW', 'LM', 'RM', 'LB', 'RB'].includes(p.primaryPosition));
    if (creators.length === 0) return undefined;
    return creators[prng.nextInt(0, creators.length - 1)];
  }

  private static pickAggressor(players: MatchPlayer[], prng: DeterministicPRNG): MatchPlayer {
    const defenders = players.filter(p => ['CB', 'DM', 'LB', 'RB', 'CM'].includes(p.primaryPosition));
    if (defenders.length > 0 && prng.chance(0.8)) {
      return defenders[prng.nextInt(0, defenders.length - 1)];
    }
    return players[prng.nextInt(1, players.length - 1)];
  }
}
