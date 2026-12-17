export type HappinessCategory =
  | 'MATCH_RESULT'
  | 'PERFORMANCE'
  | 'PLAYING_TIME'
  | 'CONTRACT'
  | 'MANAGER'
  | 'DRESSING_ROOM'
  | 'INJURY'
  | 'PROMISE'
  | 'ACHIEVEMENT';

export interface HappinessReason {
  id: string;
  eventKey: string;
  category: HappinessCategory;
  label: string;
  delta: number;
  date: string;
  expiresDate: string;
}

export interface PlayerHappinessState {
  longTermHappiness: number;       // 0 - 100
  clubSatisfaction: number;        // 0 - 100
  playingTimeSatisfaction: number; // 0 - 100
  contractSatisfaction: number;    // 0 - 100
  managerRelationshipScore: number;// 0 - 100
  dressingRoomSatisfaction: number;// 0 - 100
  reasons: HappinessReason[];
  activeConcerns: string[];
  processedEventKeys: string[];
  lastDailyTickDate: string;
}

export interface VisibleHappinessSummary {
  shortTermMorale: number;
  moraleLabel: string;
  longTermHappiness: number;
  happinessLabel: string;
  dimensions: {
    clubSatisfaction: number;
    playingTimeSatisfaction: number;
    contractSatisfaction: number;
    managerRelationship: number;
    dressingRoomSatisfaction: number;
  };
  mainReasons: Array<{ label: string; category: HappinessCategory; delta: number; date: string }>;
  activeConcerns: string[];
}
