import { CareerService, type CareerProgressionState } from './career.service.ts';
import { prisma, worldRepository } from '../db/client.ts';
import { isPlayerSuspendedInCompetition } from '@fbm/engine';
import type { StandingEntry } from '@fbm/engine';

export interface DashboardData {
  manager: {
    name: string;
    nationality: string;
    tacticalPhilosophy: string;
    clubId: string | null;
    employmentStatus?: 'EMPLOYED' | 'UNEMPLOYED' | 'RETIRED';
    jobSecurity?: 'SECURE' | 'UNDER_REVIEW' | 'UNDER_PRESSURE' | 'AT_RISK' | null;
    reputation?: number;
  };
  careerSummary?: {
    employmentStatus: 'EMPLOYED' | 'UNEMPLOYED' | 'RETIRED';
    jobSecurity: 'SECURE' | 'UNDER_REVIEW' | 'UNDER_PRESSURE' | 'AT_RISK' | null;
    boardConfidence: number | null;
    reputation: number;
    unreadInboxCount: number;
    mandatoryDecisionCount?: number;
    openVacanciesCount: number;
    pendingOffersCount: number;
    contractEndDate: string | null;
    weeklyWageEur: number | null;
  };
  club: {
    id: string;
    name: string;
    shortName: string;
    competitionId: string;
    competitionName: string;
    country: string;
    reputation: number;
    primaryColor: string;
    secondaryColor: string;
    stadiumName: string | null;
  } | null;
  calendar: {
    currentDate: string;
    currentSeason: string;
    isTransferWindowOpen: boolean;
    activeTransferWindow: string | null;
    isDeadlineDay: boolean;
    isInternationalBreak: boolean;
  };
  nextFixture: {
    id: string;
    opponent: {
      id: string;
      name: string;
      shortName: string;
      reputation: number;
    };
    competitionName: string;
    scheduledDate: string;
    isHome: boolean;
    venue: string | null;
    userClubForm: Array<{ result: 'W' | 'D' | 'L'; score: string; opponentShortName: string }>;
    opponentForm: Array<{ result: 'W' | 'D' | 'L'; score: string; opponentShortName: string }>;
  } | null;
  standings: Array<StandingEntry & { isUserClub: boolean }>;
  squadCondition: {
    totalPlayers: number;
    availablePlayers: number;
    injuredCount: number;
    fatiguedCount: number;
    suspendedCount: number;
    injuredPlayers: Array<{
      id: string;
      name: string;
      position: string;
      description?: string;
      daysRemaining?: number;
    }>;
    fatiguedPlayers: Array<{
      id: string;
      name: string;
      position: string;
      condition: number;
    }>;
  };
  finances: {
    balanceEur: number;
    transferBudgetEur: number;
    weeklyWageBudgetEur: number;
    weeklyWageBillEur: number;
  };
  recentActivity: Array<{
    id: string;
    type: 'MATCH' | 'TRANSFER' | 'INJURY';
    date: string;
    title: string;
    description: string;
    badge?: string;
  }>;
  pendingPostMatchFixtureId: string | null;
  activeMatchSessionFixtureId: string | null;
  version: number;
  progression: CareerProgressionState;
}

export class DashboardService {
  public static async getDashboardData(saveId: string): Promise<DashboardData> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const cs = world.getOrHydrateCareerState({
      managerName: metadata.managerName,
      managerNationality: metadata.managerNationality,
      tacticalPhilosophy: metadata.tacticalPhilosophy as any,
      clubId: metadata.clubId,
    });
    const clubId = cs.humanManager.currentClubId;

    const curDate = world.currentDate;
    const curSeason = world.currentSeason;
    const seasonCal = world.calendar.seasonCalendar;
    const isTransferOpen = seasonCal.isTransferWindowOpen(curDate, curSeason);
    const activeWindow = seasonCal.getActiveTransferWindow(curDate, curSeason);
    const isDeadline = seasonCal.isDeadlineDay(curDate, curSeason);
    const isIntBreak = seasonCal.isInternationalBreak(curDate, curSeason);

    const pendingPostMatchFixtureId = await worldRepository.findPendingPostMatchFixture(saveId);
    const activeMatchSessionFixtureId = await worldRepository.findActiveMatchSession(saveId);

    const careerSummary: DashboardData['careerSummary'] = {
      employmentStatus: cs.humanManager.employmentStatus,
      jobSecurity: cs.humanManager.jobSecurity,
      boardConfidence: cs.boardState?.confidence ?? null,
      reputation: cs.humanManager.reputation,
      unreadInboxCount: cs.inbox.filter((m) => !m.read).length,
      openVacanciesCount: cs.jobMarket.vacancies.filter((v) => v.status === 'OPEN' || v.status === 'INTERVIEWING').length,
      pendingOffersCount: cs.jobMarket.offers.filter((o) => o.status === 'PENDING' || o.status === 'NEGOTIATING').length,
      contractEndDate: cs.activeContract?.endDate ?? null,
      weeklyWageEur: cs.activeContract?.weeklyWageEur ?? null,
    };

    const progression = await CareerService.deriveProgressionState(saveId, world, version, {
      activeSessionFixtureId: activeMatchSessionFixtureId,
      pendingFixtureId: pendingPostMatchFixtureId,
    });
    careerSummary.mandatoryDecisionCount = progression.mandatoryDecisionCount ?? 0;

    // Unemployed or Retired state: return valid dashboard without requiring a controlled club
    if (!clubId || cs.humanManager.employmentStatus !== 'EMPLOYED') {
      return {
        manager: {
          name: cs.humanManager.name,
          nationality: cs.humanManager.nationality,
          tacticalPhilosophy: cs.humanManager.tacticalPhilosophy,
          clubId: null,
          employmentStatus: cs.humanManager.employmentStatus,
          jobSecurity: cs.humanManager.jobSecurity,
          reputation: cs.humanManager.reputation,
        },
        careerSummary,
        club: null,
        calendar: {
          currentDate: curDate.toISOString(),
          currentSeason: curSeason,
          isTransferWindowOpen: isTransferOpen,
          activeTransferWindow: activeWindow ? activeWindow.type : null,
          isDeadlineDay: isDeadline,
          isInternationalBreak: isIntBreak,
        },
        nextFixture: null,
        standings: [],
        squadCondition: {
          totalPlayers: 0,
          availablePlayers: 0,
          injuredCount: 0,
          fatiguedCount: 0,
          suspendedCount: 0,
          injuredPlayers: [],
          fatiguedPlayers: [],
        },
        finances: {
          balanceEur: 0,
          transferBudgetEur: 0,
          weeklyWageBudgetEur: 0,
          weeklyWageBillEur: 0,
        },
        recentActivity: [],
        pendingPostMatchFixtureId,
        activeMatchSessionFixtureId,
        version,
        progression,
      };
    }

    // 1. Club entity
    const club = world.clubs.find((c) => c.id === clubId);
    if (!club) {
      throw new Error(`Club "${clubId}" not found in career world.`);
    }

    const competition = world.competitions.find((c) => c.id === club.competitionId);

    // Fetch stadium name from db
    const dbClub = await prisma.club.findUnique({
      where: { id: clubId },
      include: { stadium: true },
    });

    // 3. Squad Condition & Finances
    const squadPlayers = world.players.filter((p) => p.clubId === clubId);
    const injuredPlayers: DashboardData['squadCondition']['injuredPlayers'] = [];
    const fatiguedPlayers: DashboardData['squadCondition']['fatiguedPlayers'] = [];
    let suspendedCount = 0;

    for (const p of squadPlayers) {
      if (p.isInjured) {
        injuredPlayers.push({
          id: p.id,
          name: p.name,
          position: p.primaryPosition,
          description: p.injuryDescription,
          daysRemaining: p.injuryDaysRemaining,
        });
      }

      if ((p.condition ?? 100) < 90) {
        fatiguedPlayers.push({
          id: p.id,
          name: p.name,
          position: p.primaryPosition,
          condition: p.condition ?? 100,
        });
      }

      if (isPlayerSuspendedInCompetition(p, club.competitionId).suspended) {
        suspendedCount++;
      }
    }

    const availablePlayers = squadPlayers.length - injuredPlayers.length - suspendedCount;

    // Retrieve verified club finances from FinancialEngine
    const engineFinances = world.transferMarket.finances.getFinances(clubId);
    const balanceEur = Number(engineFinances?.balanceEur ?? club.balanceEur ?? 0);
    const transferBudgetEur = Number(engineFinances?.transferBudgetEur ?? club.transferBudgetEur ?? 0);
    const weeklyWageBudgetEur = Number(engineFinances?.weeklyWageBudgetEur ?? club.weeklyWageBudgetEur ?? 0);
    const weeklyWageBillEur = Number(engineFinances?.committedWeeklyWagesEur ?? 0);

    // 4. Standings
    const rawStandings = world.getStandings(club.competitionId) || [];
    const standings = rawStandings.map((entry) => ({
      ...entry,
      isUserClub: entry.clubId === clubId,
    }));

    // 5. Next Fixture
    const userFixtures = world.fixtures.filter(
      (f) => f.homeClubId === clubId || f.awayClubId === clubId
    );

    // Find next upcoming scheduled match
    const upcoming = userFixtures
      .filter((f) => f.status === 'SCHEDULED')
      .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());

    let nextFixture: DashboardData['nextFixture'] = null;

    if (upcoming.length > 0) {
      const match = upcoming[0];
      const isHome = match.homeClubId === clubId;
      const oppClubId = isHome ? match.awayClubId : match.homeClubId;
      const oppClub = world.clubs.find((c) => c.id === oppClubId);
      const matchComp = world.competitions.find((c) => c.id === match.competitionId);

      // Compute last 5 completed match form for user club
      const userClubForm = this.calculateRecentForm(userFixtures, clubId, world.clubs);

      // Compute last 5 completed match form for opponent
      const oppFixtures = world.fixtures.filter(
        (f) => f.homeClubId === oppClubId || f.awayClubId === oppClubId
      );
      const opponentForm = this.calculateRecentForm(oppFixtures, oppClubId, world.clubs);

      const schedDateStr =
        typeof match.scheduledDate === 'string'
          ? match.scheduledDate
          : (match.scheduledDate as Date).toISOString();

      nextFixture = {
        id: match.id,
        opponent: {
          id: oppClub?.id || oppClubId,
          name: oppClub?.name || 'Opponent Club',
          shortName: oppClub?.shortName || 'OPP',
          reputation: oppClub?.reputation || 50,
        },
        competitionName: matchComp?.name || match.competitionId,
        scheduledDate: schedDateStr,
        isHome,
        venue: isHome ? dbClub?.stadium?.name ?? null : null,
        userClubForm,
        opponentForm,
      };
    }

    // 6. Recent Activity Feed (Actual verified events only)
    const recentActivity: DashboardData['recentActivity'] = [];

    // Add recent completed matches
    const completedMatches = userFixtures
      .filter((f) => f.status === 'COMPLETED' && f.homeScore !== null && f.homeScore !== undefined)
      .sort((a, b) => new Date(b.scheduledDate).getTime() - new Date(a.scheduledDate).getTime())
      .slice(0, 5);

    for (const m of completedMatches) {
      const isHome = m.homeClubId === clubId;
      const oppId = isHome ? m.awayClubId : m.homeClubId;
      const opp = world.clubs.find((c) => c.id === oppId);
      const myScore = isHome ? m.homeScore! : m.awayScore!;
      const oppScore = isHome ? m.awayScore! : m.homeScore!;
      const result = myScore > oppScore ? 'WIN' : myScore < oppScore ? 'LOSS' : 'DRAW';

      const matchDateStr =
        typeof m.scheduledDate === 'string'
          ? m.scheduledDate
          : (m.scheduledDate as Date).toISOString();

      recentActivity.push({
        id: `match_${m.id}`,
        type: 'MATCH',
        date: matchDateStr,
        title: `Match vs ${opp?.name || 'Opponent'}: ${m.homeScore}-${m.awayScore} (${result})`,
        description: `Played at ${isHome ? 'Home' : 'Away'} in ${competition?.name || m.competitionId}.`,
        badge: result,
      });
    }

    // Add persisted transfers & loans involving the human club
    const clubTransfers = world.transferMarket.executions
      .getHistory()
      .filter((tr: any) => tr.toClubId === clubId || tr.fromClubId === clubId)
      .slice(-8);

    for (const tr of clubTransfers) {
      const isIncoming = tr.toClubId === clubId;
      const otherClubId = isIncoming ? tr.fromClubId : tr.toClubId;
      const otherClub = world.clubs.find((c) => c.id === otherClubId);
      const trPlayer = world.players.find((p) => p.id === tr.playerId);
      const isLoan = tr.transferType === 'LOAN';
      recentActivity.push({
        id: `transfer_${tr.id || `${tr.playerId}_${tr.date}_${tr.transferType}`}`,
        type: 'TRANSFER',
        date: tr.date,
        title: isLoan
          ? `${isIncoming ? 'Loan In' : 'Loan Out'}: ${trPlayer?.name || tr.playerName || tr.playerId}`
          : `${isIncoming ? 'Signed' : 'Sold'}: ${trPlayer?.name || tr.playerName || tr.playerId}`,
        description: isIncoming
          ? `Arrived from ${otherClub?.name || otherClubId}${tr.feeEur ? ` for €${Number(tr.feeEur).toLocaleString()}` : ''}.`
          : `Departed to ${otherClub?.name || otherClubId}${tr.feeEur ? ` for €${Number(tr.feeEur).toLocaleString()}` : ''}.`,
        badge: isLoan ? 'LOAN' : isIncoming ? 'IN' : 'OUT',
      });
    }

    // Add active squad injuries
    for (const inj of injuredPlayers.slice(0, 4)) {
      recentActivity.push({
        id: `injury_${inj.id}_${inj.daysRemaining ?? 0}`,
        type: 'INJURY',
        date: curDate.toISOString(),
        title: `Injury: ${inj.name} (${inj.position})`,
        description: `${inj.description || 'Squad injury'}${inj.daysRemaining ? ` — approx. ${inj.daysRemaining} day(s) remaining.` : '.'}`,
        badge: 'INJURY',
      });
    }

    recentActivity.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    if (recentActivity.length > 10) {
      recentActivity.length = 10;
    }

    return {
      manager: {
        name: cs.humanManager.name,
        nationality: cs.humanManager.nationality,
        tacticalPhilosophy: cs.humanManager.tacticalPhilosophy,
        clubId,
        employmentStatus: cs.humanManager.employmentStatus,
        jobSecurity: cs.humanManager.jobSecurity,
        reputation: cs.humanManager.reputation,
      },
      careerSummary,
      club: {
        id: club.id,
        name: club.name,
        shortName: club.shortName,
        competitionId: club.competitionId,
        competitionName: competition?.name || club.competitionId,
        country: competition?.country || 'Europe',
        reputation: club.reputation,
        primaryColor: club.primaryColor || '#1e293b',
        secondaryColor: club.secondaryColor || '#ffffff',
        stadiumName: dbClub?.stadium?.name ?? null,
      },
      calendar: {
        currentDate: curDate.toISOString(),
        currentSeason: curSeason,
        isTransferWindowOpen: isTransferOpen,
        activeTransferWindow: activeWindow ? activeWindow.type : null,
        isDeadlineDay: isDeadline,
        isInternationalBreak: isIntBreak,
      },
      nextFixture,
      standings,
      squadCondition: {
        totalPlayers: squadPlayers.length,
        availablePlayers,
        injuredCount: injuredPlayers.length,
        fatiguedCount: fatiguedPlayers.length,
        suspendedCount,
        injuredPlayers,
        fatiguedPlayers,
      },
      finances: {
        balanceEur,
        transferBudgetEur,
        weeklyWageBudgetEur,
        weeklyWageBillEur,
      },
      recentActivity,
      pendingPostMatchFixtureId,
      activeMatchSessionFixtureId,
      version,
      progression,
    };
  }

  private static calculateRecentForm(
    fixtures: any[],
    targetClubId: string,
    allClubs: any[]
  ): Array<{ result: 'W' | 'D' | 'L'; score: string; opponentShortName: string }> {
    return fixtures
      .filter((f) => f.status === 'COMPLETED' && f.homeScore !== null && f.homeScore !== undefined)
      .sort((a, b) => new Date(b.scheduledDate).getTime() - new Date(a.scheduledDate).getTime())
      .slice(0, 5)
      .map((f) => {
        const isHome = f.homeClubId === targetClubId;
        const myScore = isHome ? f.homeScore! : f.awayScore!;
        const oppScore = isHome ? f.awayScore! : f.homeScore!;
        const oppId = isHome ? f.awayClubId : f.homeClubId;
        const opp = allClubs.find((c) => c.id === oppId);

        const result: 'W' | 'D' | 'L' =
          myScore > oppScore ? 'W' : myScore < oppScore ? 'L' : 'D';

        return {
          result,
          score: `${f.homeScore}-${f.awayScore}`,
          opponentShortName: opp?.shortName || 'OPP',
        };
      })
      .reverse(); // chronological order for form display: oldest to newest
  }
}
