import { ManagerProfile, TacticalPhilosophy } from './manager-types.js';
import { DeterministicPRNG } from '../simulation/prng.js';

export class ManagerProfileFactory {
  public static createGegenpressProfile(
    id: string,
    name: string,
    clubId: string,
    overrides?: Partial<ManagerProfile>
  ): ManagerProfile {
    return {
      id,
      name,
      clubId,
      preferredFormations: ['4-3-3', '4-2-3-1'],
      tacticalPhilosophy: 'GEGENPRESS',
      attackingMentality: 'ATTACKING',
      defensiveMentality: 'BALANCED',
      pressingIntensity: 'HIGH',
      defensiveLinePreference: 'HIGH',
      preferredPlayingStyle: {
        tempo: 'FAST',
        passingStyle: 'DIRECT',
        width: 'BALANCED',
      },
      squadRotationTendency: 65,
      youthDevelopmentPreference: 70,
      riskTolerance: 75,
      substitutionTendency: {
        proactive: 80,
        aggression: 70,
        timingStartMinute: 60,
      },
      ...overrides,
    };
  }

  public static createTikiTakaProfile(
    id: string,
    name: string,
    clubId: string,
    overrides?: Partial<ManagerProfile>
  ): ManagerProfile {
    return {
      id,
      name,
      clubId,
      preferredFormations: ['4-3-3', '4-2-3-1'],
      tacticalPhilosophy: 'TIKI_TAKA',
      attackingMentality: 'ATTACKING',
      defensiveMentality: 'BALANCED',
      pressingIntensity: 'BALANCED',
      defensiveLinePreference: 'HIGH',
      preferredPlayingStyle: {
        tempo: 'SLOW',
        passingStyle: 'SHORT',
        width: 'WIDE',
      },
      squadRotationTendency: 60,
      youthDevelopmentPreference: 80,
      riskTolerance: 60,
      substitutionTendency: {
        proactive: 65,
        aggression: 50,
        timingStartMinute: 62,
      },
      ...overrides,
    };
  }

  public static createDirectCounterProfile(
    id: string,
    name: string,
    clubId: string,
    overrides?: Partial<ManagerProfile>
  ): ManagerProfile {
    return {
      id,
      name,
      clubId,
      preferredFormations: ['4-4-2', '5-3-2', '3-5-2'],
      tacticalPhilosophy: 'DIRECT_COUNTER',
      attackingMentality: 'BALANCED',
      defensiveMentality: 'DEFENSIVE',
      pressingIntensity: 'LOW',
      defensiveLinePreference: 'DEEP',
      preferredPlayingStyle: {
        tempo: 'FAST',
        passingStyle: 'DIRECT',
        width: 'WIDE',
      },
      squadRotationTendency: 45,
      youthDevelopmentPreference: 45,
      riskTolerance: 55,
      substitutionTendency: {
        proactive: 50,
        aggression: 65,
        timingStartMinute: 65,
      },
      ...overrides,
    };
  }

  public static createParkTheBusProfile(
    id: string,
    name: string,
    clubId: string,
    overrides?: Partial<ManagerProfile>
  ): ManagerProfile {
    return {
      id,
      name,
      clubId,
      preferredFormations: ['5-3-2', '4-4-2'],
      tacticalPhilosophy: 'PARK_THE_BUS',
      attackingMentality: 'DEFENSIVE',
      defensiveMentality: 'VERY_DEFENSIVE',
      pressingIntensity: 'LOW',
      defensiveLinePreference: 'DEEP',
      preferredPlayingStyle: {
        tempo: 'SLOW',
        passingStyle: 'DIRECT',
        width: 'NARROW',
      },
      squadRotationTendency: 35,
      youthDevelopmentPreference: 30,
      riskTolerance: 20,
      substitutionTendency: {
        proactive: 40,
        aggression: 80,
        timingStartMinute: 70,
      },
      ...overrides,
    };
  }

  public static createWingPlayProfile(
    id: string,
    name: string,
    clubId: string,
    overrides?: Partial<ManagerProfile>
  ): ManagerProfile {
    return {
      id,
      name,
      clubId,
      preferredFormations: ['4-3-3', '4-4-2'],
      tacticalPhilosophy: 'WING_PLAY',
      attackingMentality: 'ATTACKING',
      defensiveMentality: 'BALANCED',
      pressingIntensity: 'BALANCED',
      defensiveLinePreference: 'BALANCED',
      preferredPlayingStyle: {
        tempo: 'NORMAL',
        passingStyle: 'MIXED',
        width: 'WIDE',
      },
      squadRotationTendency: 50,
      youthDevelopmentPreference: 60,
      riskTolerance: 60,
      substitutionTendency: {
        proactive: 60,
        aggression: 55,
        timingStartMinute: 63,
      },
      ...overrides,
    };
  }

  public static createBalancedProfile(
    id: string,
    name: string,
    clubId: string,
    overrides?: Partial<ManagerProfile>
  ): ManagerProfile {
    return {
      id,
      name,
      clubId,
      preferredFormations: ['4-3-3', '4-2-3-1', '4-4-2'],
      tacticalPhilosophy: 'BALANCED',
      attackingMentality: 'BALANCED',
      defensiveMentality: 'BALANCED',
      pressingIntensity: 'BALANCED',
      defensiveLinePreference: 'BALANCED',
      preferredPlayingStyle: {
        tempo: 'NORMAL',
        passingStyle: 'MIXED',
        width: 'BALANCED',
      },
      squadRotationTendency: 50,
      youthDevelopmentPreference: 50,
      riskTolerance: 50,
      substitutionTendency: {
        proactive: 50,
        aggression: 50,
        timingStartMinute: 65,
      },
      ...overrides,
    };
  }

  /**
   * Deterministically generates a realistic manager profile tailored for a club based on reputation and seed.
   */
  public static generateProfileForClub(
    clubId: string,
    clubName: string,
    reputation: number,
    seed: number
  ): ManagerProfile {
    const prng = new DeterministicPRNG(seed);
    const id = `mgr_${clubId}`;
    const name = `${clubName} Manager`;

    // Higher reputation clubs lean towards attacking/possession styles
    const philosophies: TacticalPhilosophy[] =
      reputation >= 85
        ? ['TIKI_TAKA', 'GEGENPRESS', 'POSSESSION_CONTROL', 'WING_PLAY']
        : reputation >= 75
        ? ['GEGENPRESS', 'WING_PLAY', 'BALANCED', 'DIRECT_COUNTER']
        : ['DIRECT_COUNTER', 'PARK_THE_BUS', 'BALANCED', 'WING_PLAY'];

    const philosophy = philosophies[prng.nextInt(0, philosophies.length - 1)];

    switch (philosophy) {
      case 'TIKI_TAKA':
      case 'POSSESSION_CONTROL':
        return this.createTikiTakaProfile(id, name, clubId, {
          squadRotationTendency: prng.between(50, 75),
          youthDevelopmentPreference: prng.between(60, 85),
          riskTolerance: prng.between(50, 75),
        });
      case 'GEGENPRESS':
        return this.createGegenpressProfile(id, name, clubId, {
          squadRotationTendency: prng.between(55, 80),
          youthDevelopmentPreference: prng.between(50, 80),
          riskTolerance: prng.between(65, 85),
        });
      case 'DIRECT_COUNTER':
        return this.createDirectCounterProfile(id, name, clubId, {
          squadRotationTendency: prng.between(35, 60),
          youthDevelopmentPreference: prng.between(40, 65),
          riskTolerance: prng.between(40, 65),
        });
      case 'PARK_THE_BUS':
        return this.createParkTheBusProfile(id, name, clubId, {
          squadRotationTendency: prng.between(30, 50),
          youthDevelopmentPreference: prng.between(25, 50),
          riskTolerance: prng.between(15, 40),
        });
      case 'WING_PLAY':
        return this.createWingPlayProfile(id, name, clubId, {
          squadRotationTendency: prng.between(45, 65),
          youthDevelopmentPreference: prng.between(45, 70),
          riskTolerance: prng.between(50, 70),
        });
      case 'BALANCED':
      default:
        return this.createBalancedProfile(id, name, clubId, {
          squadRotationTendency: prng.between(40, 60),
          youthDevelopmentPreference: prng.between(40, 60),
          riskTolerance: prng.between(40, 60),
        });
    }
  }
}
