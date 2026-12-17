import { SimClub, SimCompetition } from '../types/index.js';
import {
  ClubAcademyState,
  ClubFinancialProfile,
  ClubInfrastructureState,
  ClubStaffMember,
  ClubStaffRole,
  SerializedClubOrgState,
  StadiumOperationsState,
} from './club-org-types.js';
import { StaffEngine } from './staff-engine.js';
import { TrainingEngine } from './training-engine.js';
import { YouthAcademyEngine } from './youth-academy-engine.js';

export class ClubOrgHydrator {
  public static createEmptyState(seed: number): SerializedClubOrgState {
    return {
      version: '1.0',
      financialProfilesByClub: {},
      staffByClub: {},
      freeAgentStaff: StaffEngine.generateFreeAgentPool(seed, 3),
      trainingByClub: {},
      academyByClub: {},
      infrastructureByClub: {},
      stadiumOpsByClub: {},
      boardRequests: [],
      abandonedResolutions: [],
      idempotency: {
        processedGateFixtureIds: [],
        processedSeasonTicketKeys: [],
        processedSponsorshipKeys: [],
        processedBroadcastKeys: [],
        processedMaintenanceKeys: [],
        processedStaffPayrollWeeks: [],
        processedDebtWeeks: [],
        processedProjectCompletionIds: [],
        processedAiOpsMonths: [],
      },
    };
  }

  /**
   * Lazily and deterministically initializes a club's organizational state
   * from verified Club/Stadium baselines without creating retroactive debt or payroll.
   */
  public static ensureClubInitialized(params: {
    orgState: SerializedClubOrgState;
    club: SimClub;
    competition?: SimCompetition;
    seed: number;
    currentDate: string;
    stadiumCapacity?: number;
  }): void {
    const { orgState, club, competition, seed, currentDate, stadiumCapacity } = params;
    const rep = club.reputation || 60;
    const tier = competition?.tier ?? 1;

    if (!orgState.infrastructureByClub[club.id]) {
      const training = Math.max(20, Math.min(95, (club as any).trainingFacilities ?? Math.round(rep * 0.9)));
      const youth = Math.max(20, Math.min(95, (club as any).youthFacilities ?? Math.round(rep * 0.85)));
      const infra: ClubInfrastructureState = {
        clubId: club.id,
        trainingFacilities: training,
        youthFacilities: youth,
        youthRecruitment: Math.max(25, Math.min(92, Math.round(rep * 0.82))),
        medicalFacilities: Math.max(25, Math.min(92, Math.round(rep * 0.84))),
        analysisFacilities: Math.max(20, Math.min(90, Math.round(rep * 0.78))),
        scoutingNetworkLevel: Math.max(25, Math.min(92, Math.round(rep * 0.82))),
        staffCapacityBonus: 0,
        activeProjects: [],
        completedProjects: [],
      };
      orgState.infrastructureByClub[club.id] = infra;
    }

    if (!orgState.stadiumOpsByClub[club.id]) {
      const baseCap = Math.max(
        2500,
        stadiumCapacity ?? (club as any).stadiumCapacity ?? Math.round(rep * 450)
      );
      const ticketPrice = Math.max(10, Math.min(60, Math.round(12 + (rep - 40) * 0.52)));
      const seasonTicketHolders = Math.round(baseCap * Math.min(0.68, 0.25 + (rep / 100) * 0.38));
      const ops: StadiumOperationsState = {
        clubId: club.id,
        baseCapacity: baseCap,
        completedExpansionSeats: 0,
        constructionCapacityPenalty: 0,
        ticketPriceEur: ticketPrice,
        seasonTicketHolders,
        seasonTicketPriceEur: Math.round(ticketPrice * 15.5),
        awaySharePct: 0.05,
        complimentaryPct: 0.02,
      };
      orgState.stadiumOpsByClub[club.id] = ops;
    }

    if (!orgState.staffByClub[club.id]) {
      const starterRoles: ClubStaffRole[] = [
        'ASSISTANT_MANAGER',
        'FIRST_TEAM_COACH',
        'GK_COACH',
        'FITNESS_COACH',
        'YOUTH_COACH',
        'HEAD_PHYSIO',
        'PERFORMANCE_ANALYST',
      ];
      const staff: ClubStaffMember[] = starterRoles.map((role, idx) =>
        StaffEngine.generateStaffMember({
          id: `staff_${club.id}_${role.toLowerCase()}_1`,
          clubId: club.id,
          role,
          reputation: rep,
          seed: (seed + club.id.length * 41 + idx * 131) >>> 0,
          startDate: currentDate,
          contractYears: 2,
        })
      );
      orgState.staffByClub[club.id] = staff;
    }

    if (!orgState.financialProfilesByClub[club.id]) {
      const staffWeekly = orgState.staffByClub[club.id]
        .filter((s) => s.status === 'ACTIVE')
        .reduce((sum, s) => sum + s.weeklyWageEur, 0);
      const tierMult = tier === 1 ? 1.0 : tier === 2 ? 0.45 : 0.2;
      const sponsorshipAnnualEur = Math.round(rep * rep * 1050 * tierMult);
      const broadcastingAnnualEur = Math.round(rep * rep * 1650 * tierMult);

      const profile: ClubFinancialProfile = {
        clubId: club.id,
        sponsorshipAnnualEur,
        broadcastingAnnualEur,
        debtBalanceEur: 0,
        debtWeeklyRepaymentEur: 0,
        managerAndStaffWeeklyWagesEur: staffWeekly,
        isSimulated: true,
        dataSource: 'SIMULATION_INITIALIZED',
      };
      orgState.financialProfilesByClub[club.id] = profile;
    }

    if (!orgState.trainingByClub[club.id]) {
      orgState.trainingByClub[club.id] = TrainingEngine.createDefaultTrainingState(club.id);
    }

    if (!orgState.academyByClub[club.id]) {
      const academy: ClubAcademyState = YouthAcademyEngine.createEmptyAcademyState(club.id);
      orgState.academyByClub[club.id] = academy;
    }
  }
}
