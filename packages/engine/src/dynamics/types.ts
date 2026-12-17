export type HierarchyTier =
  | 'TEAM_LEADER'
  | 'HIGHLY_INFLUENTIAL'
  | 'INFLUENTIAL'
  | 'ESTABLISHED'
  | 'FRINGE'
  | 'NEW_ARRIVAL';

export type SocialGroupFocus =
  | 'LEADERSHIP_CORE'
  | 'EXPERIENCED_CORE'
  | 'YOUTH_COHORT'
  | 'NEW_ARRIVALS';

export interface SocialGroup {
  id: string;
  name: string;
  focus: SocialGroupFocus;
  memberIds: string[];
  cohesion: number; // 0 - 100
  leaderId?: string;
}

export type DynamicsEventType =
  | 'LEADER_SOLD'
  | 'CAPTAIN_REMOVED'
  | 'NEW_SIGNING'
  | 'PROMISE_BROKEN'
  | 'WIN_STREAK'
  | 'LOSS_STREAK'
  | 'ACADEMY_PROMOTED'
  | 'DISPUTE_RESOLVED'
  | 'INFLUENTIAL_DROPPED'
  | 'MANAGER_CHANGE';

export interface DynamicsEvent {
  id: string;
  eventKey: string;
  date: string;
  type: DynamicsEventType;
  summary: string;
  deltaAtmosphere: number;
  deltaCohesion: number;
  deltaSupport: number;
  affectedPlayerId?: string;
}

export interface ClubDynamicsState {
  clubId: string;
  cohesion: number;            // 0 - 100
  atmosphere: number;          // 0 - 100
  managerialSupport: number;   // 0 - 100
  leadershipStability: number; // 0 - 100
  hierarchy: Record<string, HierarchyTier>;
  playerTenureDays: Record<string, number>;
  socialGroups: SocialGroup[];
  activeTensions: string[];
  recentEvents: DynamicsEvent[];
  processedEventKeys: string[];
  lastEvaluatedDate: string;
}
