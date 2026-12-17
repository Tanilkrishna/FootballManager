export type PersonalityClassification =
  | 'MODEL_PROFESSIONAL'
  | 'NATURAL_LEADER'
  | 'HIGHLY_AMBITIOUS'
  | 'LOYAL_SERVANT'
  | 'TEAM_ORIENTED'
  | 'COMPETITIVE'
  | 'BALANCED'
  | 'RESERVED'
  | 'TEMPERAMENTAL'
  | 'INCONSISTENT'
  | 'ADAPTABLE';

export interface PersonalityAttributes {
  ambition: number;         // 1 - 100
  professionalism: number;  // 1 - 100
  determination: number;    // 1 - 100
  loyalty: number;          // 1 - 100
  adaptability: number;     // 1 - 100
  leadership: number;       // 1 - 100
  temperament: number;      // 1 - 100 (higher = calmer / better emotional control)
  pressureHandling: number; // 1 - 100
  teamwork: number;         // 1 - 100
  competitiveness: number;  // 1 - 100
  consistency: number;      // 1 - 100
  mediaHandling: number;    // 1 - 100
}

export interface PlayerPersonalityProfile {
  attributes: PersonalityAttributes;
  classification: PersonalityClassification;
  isSimulated: true;
  dataSource: 'SIMULATION_INITIALIZED';
  lastEvolvedDate?: string;
}

export type PersonalityEventType =
  | 'PRAISE'
  | 'CRITICISM'
  | 'DROPPED'
  | 'PROMOTED'
  | 'CONTRACT_OFFER'
  | 'TRANSFER_LISTED'
  | 'PROMISE_BROKEN'
  | 'PROMISE_FULFILLED'
  | 'TEAM_SETBACK'
  | 'BIG_MATCH';

export type PersonalityEvolutionEvent =
  | 'LEADERSHIP_GROWTH'
  | 'MENTORING_BOOST'
  | 'BIG_MATCH_EXPERIENCE'
  | 'SETBACK_RESILIENCE'
  | 'DISCIPLINARY_CONCERN';

export interface VisiblePersonalitySummary {
  classification: PersonalityClassification;
  classificationLabel: string;
  summary: string;
  leadershipTrait: string;
  professionalAttitude: string;
  behavioralTendencies: string[];
  knownTraits: string[];
  unknownTraitsCount: number;
  managerObservations: string[];
  knowledgeLevel: number;
  isSimulated: true;
  disclaimer: string;
}
