import type { SimClub, SimCompetition, SimPlayer, StandingEntry } from '../types/index.js';
import type { AIManager } from '../manager/ai-manager.js';
import type { TacticalPhilosophy } from '../manager/manager-types.js';
import type { FinancialEngine } from '../transfer/financial-engine.js';
import type { SerializedCareerManagementState } from './career-types.js';
import { BoardEngine } from './board-engine.js';
import { CareerHistoryTracker } from './career-history-tracker.js';
import { InboxEngine } from './inbox-engine.js';
import { JobMarketEngine } from './job-market-engine.js';
import { ManagerContractEngine } from './manager-contract-engine.js';

/**
 * Deterministic zero-fabrication lazy hydrator for legacy saves lacking `careerState`.
 * Produces identical output across repeated read-only loads without inventing past trophies or debt.
 */
export function hydrateLegacyCareerState(params: {
  saveId?: string;
  managerName: string;
  managerNationality: string;
  tacticalPhilosophy: TacticalPhilosophy;
  clubId: string | null;
  currentDate: string;
  currentSeason: string;
  clubs: SimClub[];
  competitions: SimCompetition[];
  players: SimPlayer[];
  managers: Map<string, AIManager>;
  financialEngine: FinancialEngine;
  getStandings: (compId: string) => StandingEntry[];
}): SerializedCareerManagementState {
  const {
    managerName,
    managerNationality,
    tacticalPhilosophy,
    clubId,
    currentDate,
    currentSeason,
    clubs,
    competitions,
    players,
    managers,
    financialEngine,
    getStandings,
  } = params;

  const safeSlug = managerName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 16) || 'mgr';
  const managerId = `mgr_human_${safeSlug}_${clubId || 'free'}`;
  const club = clubId ? clubs.find((c) => c.id === clubId) ?? null : null;

  const humanManager = {
    id: managerId,
    name: managerName,
    nationality: managerNationality || 'International',
    birthDate: '1985-01-01',
    age: 40,
    experienceYears: 1,
    reputation: club ? Math.max(30, Math.min(80, Math.round((club.reputation || 60) * 0.85))) : 45,
    tacticalPhilosophy,
    preferredFormations: ['4-3-3', '4-2-3-1'] as ['4-3-3', '4-2-3-1'],
    employmentStatus: club ? ('EMPLOYED' as const) : ('UNEMPLOYED' as const),
    currentClubId: club ? club.id : null,
    jobSecurity: club ? ('SECURE' as const) : null,
    retiredAt: null,
    isSimulated: true,
    dataSource: 'SIMULATION_INITIALIZED' as const,
  };

  let activeContract = null;
  let boardState = null;
  const careerHistory = [];
  const inbox: SerializedCareerManagementState['inbox'] = [];
  const processedEventKeys: string[] = [];

  if (club) {
    const stintId = `stint_${club.id}_${currentDate}`;
    const contractId = `ctr_${club.id}_${currentDate}`;
    const salary = ManagerContractEngine.estimateWeeklySalary(club.reputation || 60, humanManager.reputation);

    activeContract = ManagerContractEngine.createContract({
      id: contractId,
      managerId,
      clubId: club.id,
      startDate: currentDate,
      durationYears: 2,
      weeklyWageEur: salary,
      signingBonusEur: 0,
      isSimulated: true,
    });

    boardState = BoardEngine.createInitialBoardState({
      stintId,
      club,
      season: currentSeason,
      leagueStandings: getStandings(club.competitionId),
      competitions,
      clubPlayers: players.filter((p) => p.clubId === club.id),
      clubFinances: financialEngine.getFinances(club.id),
    });

    careerHistory.push(
      CareerHistoryTracker.openStint({
        stintId,
        managerId,
        clubId: club.id,
        clubName: club.name,
        competitionId: club.competitionId,
        startDate: currentDate,
        contractId,
      })
    );

    InboxEngine.addMessage(inbox, processedEventKeys, {
      eventKey: `welcome_${stintId}`,
      category: 'APPOINTMENT',
      date: currentDate,
      title: `Welcome to ${club.name}`,
      content: `Your simulation-initialized contract at ${club.name} runs until ${activeContract.endDate}. Review your board objectives in the Board Room.`,
      actionUrl: 'board',
      actionLabel: 'Open Board Room',
    });
  }

  const aiEmployments = JobMarketEngine.initializeAIEmployments({
    clubs,
    managers,
    humanClubId: club ? club.id : null,
    startDate: currentDate,
  });

  return {
    schemaVersion: 1,
    humanManager,
    activeContract,
    contractHistory: [],
    boardState,
    aiEmployments,
    jobMarket: {
      vacancies: [],
      applications: [],
      offers: [],
    },
    careerHistory,
    achievements: [],
    inbox,
    processedPayrollWeeks: [],
    processedEventKeys,
    outstandingObligations: [],
  };
}
