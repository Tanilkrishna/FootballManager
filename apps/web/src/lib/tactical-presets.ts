import type { TacticalSetup } from '@fbm/engine';

export interface TacticalPresetDefinition {
  id: string;
  name: string;
  description: string;
  setup: Omit<TacticalSetup, 'formation'>;
}

export const TACTICAL_PRESETS: TacticalPresetDefinition[] = [
  {
    id: 'BALANCED',
    name: 'Balanced',
    description: 'Measured tempo, balanced defensive line, and adaptable build-up.',
    setup: {
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
      defensiveLine: 'BALANCED',
      width: 'BALANCED',
      passingStyle: 'MIXED',
      counterAttack: false,
      defensiveTransition: 'REGROUP',
      buildUp: 'MIXED',
    },
  },
  {
    id: 'GEGENPRESS',
    name: 'Gegenpress',
    description: 'High pressing, high line, fast tempo, and immediate counter-pressing.',
    setup: {
      mentality: 'ATTACKING',
      tempo: 'FAST',
      pressingIntensity: 'HIGH',
      defensiveLine: 'HIGH',
      width: 'BALANCED',
      passingStyle: 'DIRECT',
      counterAttack: true,
      defensiveTransition: 'COUNTER_PRESS',
      buildUp: 'FAST_TRANSITION',
    },
  },
  {
    id: 'POSSESSION',
    name: 'Possession',
    description: 'Short passing, patient build-up, and controlled ball retention.',
    setup: {
      mentality: 'ATTACKING',
      tempo: 'SLOW',
      pressingIntensity: 'BALANCED',
      defensiveLine: 'HIGH',
      width: 'WIDE',
      passingStyle: 'SHORT',
      counterAttack: false,
      defensiveTransition: 'COUNTER_PRESS',
      buildUp: 'PATIENT',
    },
  },
  {
    id: 'DIRECT_COUNTER',
    name: 'Direct Counterattack',
    description: 'Compact mid/low block that springs forward quickly on turnovers.',
    setup: {
      mentality: 'DEFENSIVE',
      tempo: 'FAST',
      pressingIntensity: 'LOW',
      defensiveLine: 'DEEP',
      width: 'NARROW',
      passingStyle: 'DIRECT',
      counterAttack: true,
      defensiveTransition: 'REGROUP',
      buildUp: 'FAST_TRANSITION',
    },
  },
  {
    id: 'DEFENSIVE',
    name: 'Defensive Block',
    description: 'Deep, narrow organization prioritizing defensive solidity.',
    setup: {
      mentality: 'VERY_DEFENSIVE',
      tempo: 'SLOW',
      pressingIntensity: 'LOW',
      defensiveLine: 'DEEP',
      width: 'NARROW',
      passingStyle: 'MIXED',
      counterAttack: false,
      defensiveTransition: 'REGROUP',
      buildUp: 'PATIENT',
    },
  },
  {
    id: 'WING_PLAY',
    name: 'Wing Play',
    description: 'Wide attacking shape stretching the opposition down the flanks.',
    setup: {
      mentality: 'ATTACKING',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
      defensiveLine: 'BALANCED',
      width: 'WIDE',
      passingStyle: 'MIXED',
      counterAttack: false,
      defensiveTransition: 'REGROUP',
      buildUp: 'MIXED',
    },
  },
];
