export const REAL_NATIONALITIES = [
  'England',
  'Spain',
  'France',
  'Germany',
  'Italy',
  'Argentina',
  'Brazil',
  'Portugal',
  'Netherlands',
  'Belgium',
  'Croatia',
  'Denmark',
  'Morocco',
  'Senegal',
  'Sweden',
  'Switzerland',
  'Poland',
  'Norway',
  'Nigeria',
  'United States',
  'Scotland',
  'Wales',
  'Ireland',
  'Austria',
  'Serbia',
  'Japan',
  'South Korea',
  'Colombia',
  'Uruguay',
  'Cote d\'Ivoire',
  'Ghana',
  'Cameroon',
  'Algeria',
  'Mali',
  'Australia',
  'Canada',
] as const;

export type RealNationality = typeof REAL_NATIONALITIES[number];

export const TACTICAL_PHILOSOPHIES = [
  {
    id: 'GEGENPRESS',
    name: 'Gegenpressing',
    description: 'High-intensity proactive pressing, fast tempo transitions, and high defensive line.',
    style: 'High Press / Direct',
    formations: ['4-3-3', '4-2-3-1'],
  },
  {
    id: 'TIKI_TAKA',
    name: 'Possession-oriented (Tiki-Taka)',
    description: 'Patient build-up, short controlled passing, high possession share, and wide pitch stretch.',
    style: 'Possession / Control',
    formations: ['4-3-3', '4-2-3-1'],
  },
  {
    id: 'DIRECT_COUNTER',
    name: 'Counter-Attacking',
    description: 'Disciplined low block, deep defensive line, and rapid vertical counter-attacks.',
    style: 'Low Block / Counter',
    formations: ['4-4-2', '5-3-2', '3-5-2'],
  },
  {
    id: 'BALANCED',
    name: 'Balanced',
    description: 'Flexible tactical balance adapting pressing intensity and tempo to opponent caliber.',
    style: 'Adaptive / Balanced',
    formations: ['4-3-3', '4-2-3-1', '4-4-2'],
  },
  {
    id: 'WING_PLAY',
    name: 'Direct Football & Wing Play',
    description: 'Vertical progression through wide channels, aggressive crosses, and aerial presence.',
    style: 'Direct / Crosses',
    formations: ['4-4-2', '3-5-2'],
  },
] as const;

export type TacticalPhilosophyId = typeof TACTICAL_PHILOSOPHIES[number]['id'];

export const SUPPORTED_FORMATIONS = [
  '4-3-3',
  '4-2-3-1',
  '4-4-2',
  '3-5-2',
  '3-4-3',
  '5-3-2',
] as const;

export type SupportedFormation = typeof SUPPORTED_FORMATIONS[number];

export const TACTICAL_ROLES_BY_POSITION: Record<string, string[]> = {
  GK: ['Goalkeeper', 'Sweeper Keeper'],
  CB: ['Central Defender', 'Ball Playing Defender', 'No-Nonsense Centre-Back'],
  LB: ['Full Back', 'Wing Back', 'Inverted Wing Back'],
  RB: ['Full Back', 'Wing Back', 'Inverted Wing Back'],
  LWB: ['Wing Back', 'Inverted Wing Back', 'Complete Wing Back'],
  RWB: ['Wing Back', 'Inverted Wing Back', 'Complete Wing Back'],
  DM: ['Defensive Midfielder', 'Anchor Man', 'Deep Lying Playmaker'],
  CM: ['Central Midfielder', 'Box-to-Box Midfielder', 'Ball Winning Midfielder', 'Deep Lying Playmaker'],
  LM: ['Wide Midfielder', 'Winger', 'Inverted Winger'],
  RM: ['Wide Midfielder', 'Winger', 'Inverted Winger'],
  CAM: ['Attacking Midfielder', 'Advanced Playmaker', 'Shadow Striker'],
  LW: ['Winger', 'Inside Forward', 'Inverted Winger'],
  RW: ['Winger', 'Inside Forward', 'Inverted Winger'],
  ST: ['Advanced Forward', 'Target Forward', 'Poacher', 'Complete Forward'],
  CF: ['Deep Lying Forward', 'False Nine', 'Complete Forward'],
};

export const MENTALITY_OPTIONS = [
  { value: 'VERY_DEFENSIVE', label: 'Very Defensive', desc: 'Park the bus, focus purely on structure' },
  { value: 'DEFENSIVE', label: 'Defensive', desc: 'Prioritize defensive stability and compactness' },
  { value: 'BALANCED', label: 'Balanced', desc: 'Even risk distribution and controlled positioning' },
  { value: 'ATTACKING', label: 'Attacking', desc: 'Push players forward into progressive channels' },
  { value: 'VERY_ATTACKING', label: 'Very Attacking', desc: 'Overload the final third and take high risks' },
] as const;

export const TEMPO_OPTIONS = [
  { value: 'SLOW', label: 'Slow', desc: 'Patient recycling and structured ball movement' },
  { value: 'NORMAL', label: 'Standard', desc: 'Balanced passing cadence' },
  { value: 'FAST', label: 'High Tempo', desc: 'Rapid progression and vertical delivery' },
] as const;

export const PRESSING_OPTIONS = [
  { value: 'LOW', label: 'Low Block', desc: 'Drop deep and absorb pressure in own third' },
  { value: 'BALANCED', label: 'Mid Block', desc: 'Engage opponents around midfield line' },
  { value: 'HIGH', label: 'High Press', desc: 'Aggressive trigger pressing in opponent half' },
] as const;

export const DEFENSIVE_LINE_OPTIONS = [
  { value: 'DEEP', label: 'Deep Line', desc: 'Defend close to own penalty box' },
  { value: 'BALANCED', label: 'Standard', desc: 'Standard defensive depth' },
  { value: 'HIGH', label: 'High Line', desc: 'Compress pitch into opposition half' },
] as const;

export const WIDTH_OPTIONS = [
  { value: 'NARROW', label: 'Narrow', desc: 'Congest central areas and defend interior corridors' },
  { value: 'BALANCED', label: 'Balanced', desc: 'Standard tactical width' },
  { value: 'WIDE', label: 'Wide', desc: 'Stretch play to the touchlines' },
] as const;

export const PASSING_OPTIONS = [
  { value: 'SHORT', label: 'Short', desc: 'Retain possession with crisp ground passes' },
  { value: 'MIXED', label: 'Mixed', desc: 'Varied distribution depending on opportunities' },
  { value: 'DIRECT', label: 'Direct', desc: 'Punt forward quickly into target forwards' },
] as const;

export const BUILDUP_OPTIONS = [
  { value: 'PATIENT', label: 'Patient Build-Up', desc: 'Work the ball methodically from the back' },
  { value: 'MIXED', label: 'Flexible', desc: 'Adaptive transition play' },
  { value: 'FAST_TRANSITION', label: 'Fast Transition', desc: 'Immediate direct vertical counters' },
] as const;

export const DEFENSIVE_TRANSITION_OPTIONS = [
  { value: 'REGROUP', label: 'Regroup', desc: 'Drop back into defensive shape on turnover' },
  { value: 'COUNTER_PRESS', label: 'Counter-Press', desc: 'Immediate swarm to recover lost ball' },
] as const;
