export type DifficultyLevel = 'BEGINNER' | 'STANDARD' | 'PROFESSIONAL' | 'EXPERT';

export interface DifficultyModifiers {
  level: DifficultyLevel;
  label: string;
  description: string;
  boardPatienceMultiplier: number;
  negotiationFlexibility: number;
  aiRecruitmentQuality: number;
  aiRotationQuality: number;
  aiTacticalAdaptation: number;
  scoutingAssistance: number;
  financialTolerance: number;
  relationshipChallenge: number;
}

const DIFFICULTY_TABLE: Record<DifficultyLevel, DifficultyModifiers> = {
  BEGINNER: {
    level: 'BEGINNER',
    label: 'Beginner',
    description: 'More patient board, flexible player negotiations, and forgiving financial tolerance.',
    boardPatienceMultiplier: 1.25,
    negotiationFlexibility: 1.15,
    aiRecruitmentQuality: 0.85,
    aiRotationQuality: 0.85,
    aiTacticalAdaptation: 0.85,
    scoutingAssistance: 1.25,
    financialTolerance: 1.20,
    relationshipChallenge: 0.85,
  },
  STANDARD: {
    level: 'STANDARD',
    label: 'Standard',
    description: 'Balanced managerial challenge preserving the core simulation experience.',
    boardPatienceMultiplier: 1.0,
    negotiationFlexibility: 1.0,
    aiRecruitmentQuality: 1.0,
    aiRotationQuality: 1.0,
    aiTacticalAdaptation: 1.0,
    scoutingAssistance: 1.0,
    financialTolerance: 1.0,
    relationshipChallenge: 1.0,
  },
  PROFESSIONAL: {
    level: 'PROFESSIONAL',
    label: 'Professional',
    description: 'Stricter board expectations, sharper AI squad rotation, and tougher contract demands.',
    boardPatienceMultiplier: 0.85,
    negotiationFlexibility: 0.90,
    aiRecruitmentQuality: 1.12,
    aiRotationQuality: 1.12,
    aiTacticalAdaptation: 1.12,
    scoutingAssistance: 0.90,
    financialTolerance: 0.90,
    relationshipChallenge: 1.12,
  },
  EXPERT: {
    level: 'EXPERT',
    label: 'Expert',
    description: 'Demanding board and dressing room, disciplined AI recruitment, and tight financial scrutiny.',
    boardPatienceMultiplier: 0.72,
    negotiationFlexibility: 0.80,
    aiRecruitmentQuality: 1.22,
    aiRotationQuality: 1.22,
    aiTacticalAdaptation: 1.25,
    scoutingAssistance: 0.80,
    financialTolerance: 0.80,
    relationshipChallenge: 1.25,
  },
};

export class DifficultyConfigEngine {
  public static normalizeLevel(raw?: string | null): DifficultyLevel {
    if (raw === 'BEGINNER' || raw === 'STANDARD' || raw === 'PROFESSIONAL' || raw === 'EXPERT') {
      return raw;
    }
    return 'STANDARD';
  }

  public static getModifiers(level?: string | null): DifficultyModifiers {
    return DIFFICULTY_TABLE[this.normalizeLevel(level)];
  }

  public static listModes(): DifficultyModifiers[] {
    return [
      DIFFICULTY_TABLE.BEGINNER,
      DIFFICULTY_TABLE.STANDARD,
      DIFFICULTY_TABLE.PROFESSIONAL,
      DIFFICULTY_TABLE.EXPERT,
    ];
  }
}
