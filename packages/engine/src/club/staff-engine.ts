import { DeterministicPRNG } from '../simulation/prng.js';
import { FinancialEngine } from '../transfer/financial-engine.js';
import {
  ClubInfrastructureState,
  ClubStaffAttributes,
  ClubStaffMember,
  ClubStaffRole,
  StaffEffectSummary,
} from './club-org-types.js';

const STAFF_FIRST_NAMES = [
  'Marco', 'Lukas', 'David', 'Carlos', 'Thomas', 'Julien', 'Andrea', 'Henrik',
  'Matteo', 'Sander', 'Pablo', 'Kieran', 'Niels', 'Stefan', 'Rui', 'Adrian',
];
const STAFF_LAST_NAMES = [
  'Rossi', 'Weber', 'Alvarez', 'Moreau', 'Lindqvist', 'Bauer', 'Silva', 'Keller',
  'Vidal', 'De Vries', 'Olsen', 'Conti', 'Mendez', 'Fischer', 'Sousa', 'Byrne',
];
const STAFF_NATIONALITIES = [
  'England', 'Spain', 'Germany', 'Italy', 'France', 'Portugal', 'Netherlands', 'Belgium',
];

export const ALL_CLUB_STAFF_ROLES: ClubStaffRole[] = [
  'ASSISTANT_MANAGER',
  'FIRST_TEAM_COACH',
  'GK_COACH',
  'FITNESS_COACH',
  'YOUTH_COACH',
  'HEAD_PHYSIO',
  'SPORTS_SCIENTIST',
  'PERFORMANCE_ANALYST',
];

export class StaffEngine {
  public static getRoleCapacity(role: ClubStaffRole, infra?: ClubInfrastructureState): number {
    const bonus = infra?.staffCapacityBonus ?? 0;
    const baseByRole: Record<ClubStaffRole, number> = {
      ASSISTANT_MANAGER: 1,
      FIRST_TEAM_COACH: 2 + Math.floor((infra?.trainingFacilities ?? 50) / 40),
      GK_COACH: 1,
      FITNESS_COACH: 1 + ((infra?.trainingFacilities ?? 50) >= 75 ? 1 : 0),
      YOUTH_COACH: 1 + Math.floor((infra?.youthFacilities ?? 50) / 45),
      HEAD_PHYSIO: 1 + ((infra?.medicalFacilities ?? 50) >= 70 ? 1 : 0),
      SPORTS_SCIENTIST: 1,
      PERFORMANCE_ANALYST: 1 + ((infra?.analysisFacilities ?? 50) >= 75 ? 1 : 0),
    };
    return baseByRole[role] + (role === 'FIRST_TEAM_COACH' ? bonus : 0);
  }

  public static generateStaffMember(params: {
    id: string;
    clubId: string | null;
    role: ClubStaffRole;
    reputation: number;
    seed: number;
    startDate: string | null;
    contractYears?: number;
  }): ClubStaffMember {
    const prng = new DeterministicPRNG(params.seed);
    const first = STAFF_FIRST_NAMES[prng.nextInt(0, STAFF_FIRST_NAMES.length - 1)];
    const last = STAFF_LAST_NAMES[prng.nextInt(0, STAFF_LAST_NAMES.length - 1)];
    const nat = STAFF_NATIONALITIES[prng.nextInt(0, STAFF_NATIONALITIES.length - 1)];
    const age = prng.nextInt(32, 62);

    const base = Math.max(35, Math.min(88, Math.round(params.reputation * 0.85 + prng.nextInt(-8, 10))));
    const specialty = Math.min(95, base + prng.nextInt(5, 14));
    const secondary = Math.max(25, base - prng.nextInt(4, 15));

    const attributes: ClubStaffAttributes = {
      coachingTechnical: params.role === 'FIRST_TEAM_COACH' || params.role === 'ASSISTANT_MANAGER' ? specialty : secondary,
      coachingTactical: params.role === 'ASSISTANT_MANAGER' || params.role === 'FIRST_TEAM_COACH' ? specialty : secondary,
      coachingFitness: params.role === 'FITNESS_COACH' ? specialty : secondary,
      coachingGoalkeeping: params.role === 'GK_COACH' ? specialty : Math.max(20, secondary - 10),
      coachingYouth: params.role === 'YOUTH_COACH' ? specialty : secondary,
      medicalCare: params.role === 'HEAD_PHYSIO' || params.role === 'SPORTS_SCIENTIST' ? specialty : Math.max(20, secondary - 10),
      tacticalAnalysis: params.role === 'PERFORMANCE_ANALYST' || params.role === 'ASSISTANT_MANAGER' ? specialty : secondary,
      manManagement: params.role === 'ASSISTANT_MANAGER' || params.role === 'YOUTH_COACH' ? specialty : base,
    };

    const weeklyWageEur = Math.max(
      1200,
      Math.round((specialty * specialty * 1.4) + prng.nextInt(0, 600))
    );

    let contractEndDate: string | null = null;
    if (params.clubId && params.startDate) {
      const years = params.contractYears ?? 2;
      const end = new Date(params.startDate);
      end.setUTCFullYear(end.getUTCFullYear() + years);
      contractEndDate = end.toISOString().slice(0, 10);
    }

    return {
      id: params.id,
      clubId: params.clubId,
      role: params.role,
      name: `${first} ${last}`,
      nationality: nat,
      age,
      weeklyWageEur,
      contractStartDate: params.clubId ? params.startDate : null,
      contractEndDate,
      status: params.clubId ? 'ACTIVE' : 'FREE_AGENT',
      attributes,
      assignment:
        params.role === 'YOUTH_COACH'
          ? 'YOUTH_SQUAD'
          : params.role === 'HEAD_PHYSIO' || params.role === 'SPORTS_SCIENTIST'
            ? 'MEDICAL_DEPT'
            : 'FIRST_TEAM',
      isGeneratedStaff: true,
      provenance: 'SIMULATION_GENERATED_STAFF',
    };
  }

  public static generateFreeAgentPool(seed: number, countPerRole: number = 3): ClubStaffMember[] {
    const pool: ClubStaffMember[] = [];
    let idx = 0;
    for (const role of ALL_CLUB_STAFF_ROLES) {
      for (let i = 0; i < countPerRole; i++) {
        idx++;
        const rep = 55 + ((i * 15) % 35);
        pool.push(
          this.generateStaffMember({
            id: `staff_fa_${role.toLowerCase()}_${idx}`,
            clubId: null,
            role,
            reputation: rep,
            seed: (seed + idx * 97) >>> 0,
            startDate: null,
          })
        );
      }
    }
    return pool;
  }

  public static hireStaff(params: {
    clubId: string;
    candidateId: string;
    offeredWeeklyWageEur: number;
    contractYears: number;
    currentDate: string;
    clubStaff: ClubStaffMember[];
    freeAgents: ClubStaffMember[];
    infra: ClubInfrastructureState;
    financialEngine: FinancialEngine;
  }): { success: boolean; reason?: string; hired?: ClubStaffMember } {
    const {
      clubId,
      candidateId,
      offeredWeeklyWageEur,
      contractYears,
      currentDate,
      clubStaff,
      freeAgents,
      infra,
      financialEngine,
    } = params;

    const candidateIdx = freeAgents.findIndex((s) => s.id === candidateId);
    if (candidateIdx === -1) {
      return { success: false, reason: 'Staff candidate not found in free-agent market.' };
    }

    const candidate = freeAgents[candidateIdx];
    if (candidate.clubId !== null || candidate.status !== 'FREE_AGENT') {
      return { success: false, reason: 'Candidate already holds an active club appointment.' };
    }

    const activeInRole = clubStaff.filter((s) => s.status === 'ACTIVE' && s.role === candidate.role);
    const capacity = this.getRoleCapacity(candidate.role, infra);
    if (activeInRole.length >= capacity) {
      return {
        success: false,
        reason: `Role capacity reached for ${candidate.role} (${activeInRole.length}/${capacity}).`,
      };
    }

    if (offeredWeeklyWageEur < Math.round(candidate.weeklyWageEur * 0.85)) {
      return {
        success: false,
        reason: `Offered wage €${offeredWeeklyWageEur.toLocaleString()}/wk is below candidate's minimum expectation (€${Math.round(candidate.weeklyWageEur * 0.85).toLocaleString()}/wk).`,
      };
    }

    const fin = financialEngine.getFinances(clubId);
    if (!fin || fin.balanceEur < offeredWeeklyWageEur * 4) {
      return { success: false, reason: 'Insufficient club cash reserves to commit to staff contract.' };
    }

    const years = Math.max(1, Math.min(5, Math.round(contractYears)));
    const end = new Date(currentDate);
    end.setUTCFullYear(end.getUTCFullYear() + years);

    const hired: ClubStaffMember = {
      ...candidate,
      clubId,
      weeklyWageEur: offeredWeeklyWageEur,
      contractStartDate: currentDate,
      contractEndDate: end.toISOString().slice(0, 10),
      status: 'ACTIVE',
    };

    freeAgents.splice(candidateIdx, 1);
    clubStaff.push(hired);

    return { success: true, hired };
  }

  public static renewStaffContract(params: {
    clubId: string;
    staffId: string;
    newWeeklyWageEur: number;
    additionalYears: number;
    currentDate: string;
    clubStaff: ClubStaffMember[];
  }): { success: boolean; reason?: string; staff?: ClubStaffMember } {
    const member = params.clubStaff.find(
      (s) => s.id === params.staffId && s.clubId === params.clubId && s.status === 'ACTIVE'
    );
    if (!member) {
      return { success: false, reason: 'Active staff member not found at this club.' };
    }
    if (params.newWeeklyWageEur < member.weeklyWageEur) {
      return { success: false, reason: 'Staff member declined a wage reduction.' };
    }
    const baseDate = member.contractEndDate && member.contractEndDate > params.currentDate
      ? new Date(member.contractEndDate)
      : new Date(params.currentDate);
    baseDate.setUTCFullYear(baseDate.getUTCFullYear() + Math.max(1, Math.min(4, params.additionalYears)));
    member.weeklyWageEur = params.newWeeklyWageEur;
    member.contractEndDate = baseDate.toISOString().slice(0, 10);
    return { success: true, staff: member };
  }

  public static releaseStaff(params: {
    clubId: string;
    staffId: string;
    currentDate: string;
    clubStaff: ClubStaffMember[];
    freeAgents: ClubStaffMember[];
    financialEngine: FinancialEngine;
  }): { success: boolean; reason?: string; severanceEur: number } {
    const idx = params.clubStaff.findIndex(
      (s) => s.id === params.staffId && s.clubId === params.clubId && s.status === 'ACTIVE'
    );
    if (idx === -1) {
      return { success: false, reason: 'Active staff member not found.', severanceEur: 0 };
    }

    const member = params.clubStaff[idx];
    const remainingDays = member.contractEndDate
      ? Math.max(0, Math.round((new Date(member.contractEndDate).getTime() - new Date(params.currentDate).getTime()) / 86400000))
      : 28;
    const remainingWeeks = Math.min(26, Math.ceil(remainingDays / 7));
    const severanceEur = Math.round(member.weeklyWageEur * remainingWeeks * 0.5);

    if (severanceEur > 0) {
      params.financialEngine.applyCashTransaction(
        params.clubId,
        'MISC',
        -severanceEur,
        params.currentDate,
        `Staff contract termination severance (${member.name} — ${member.role})`,
        `staff_sev_${member.id}_${params.currentDate}`
      );
    }

    params.clubStaff.splice(idx, 1);
    params.freeAgents.push({
      ...member,
      clubId: null,
      contractStartDate: null,
      contractEndDate: null,
      status: 'FREE_AGENT',
    });

    return { success: true, severanceEur };
  }

  /**
   * Computes bounded, non-stacking gameplay modifiers from active club staff.
   */
  public static computeStaffEffects(
    staffList: ClubStaffMember[],
    infra?: ClubInfrastructureState
  ): StaffEffectSummary {
    const active = staffList.filter((s) => s.status === 'ACTIVE');
    const bestAvg = (roles: ClubStaffRole[], attr: keyof ClubStaffAttributes): number => {
      const matching = active.filter((s) => roles.includes(s.role));
      if (matching.length === 0) return 0;
      const top = Math.max(...matching.map((s) => s.attributes[attr]));
      return top;
    };

    const tech = bestAvg(['FIRST_TEAM_COACH', 'ASSISTANT_MANAGER'], 'coachingTechnical');
    const tact = bestAvg(['ASSISTANT_MANAGER', 'FIRST_TEAM_COACH'], 'coachingTactical');
    const fit = bestAvg(['FITNESS_COACH'], 'coachingFitness');
    const gk = bestAvg(['GK_COACH'], 'coachingGoalkeeping');
    const youth = bestAvg(['YOUTH_COACH'], 'coachingYouth');
    const med = bestAvg(['HEAD_PHYSIO', 'SPORTS_SCIENTIST'], 'medicalCare');
    const analyst = bestAvg(['PERFORMANCE_ANALYST', 'ASSISTANT_MANAGER'], 'tacticalAnalysis');

    const scale20 = (val: number) => (val <= 0 ? 0 : Math.min(20, Math.round((val / 100) * 20)));
    const scale15 = (val: number) => (val <= 0 ? 0 : Math.min(15, Math.round((val / 100) * 15)));

    return {
      trainingTechnicalBonusPct: scale20(tech),
      trainingTacticalBonusPct: scale20(tact),
      trainingPhysicalBonusPct: scale20(fit),
      trainingGkBonusPct: scale20(gk),
      tacticalFamiliarityBonusPct: scale20(tact),
      dailyRecoveryBonusPct: scale15(Math.max(fit, med)),
      injuryRecoveryReductionPct: scale15(med),
      youthIntakeQualityBonusPct: scale15(youth),
      matchPrepInsightLevel: Math.min(
        100,
        Math.round(analyst * 0.7 + (infra?.analysisFacilities ?? 50) * 0.3)
      ),
    };
  }
}
