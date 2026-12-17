import {
  PlayerValuationEngine,
  isPlayerSuspendedInCompetition,
  PostMatchConsequenceEngine,
  SquadSelector,
  PersonalityEngine,
  MoraleEngine,
  PromiseEngine,
  InteractionEngine,
  DifficultyConfigEngine,
} from '@fbm/engine';
import type {
  SimPlayer,
  Position,
  PlayerAttributes,
  ActiveSuspensionState,
  LoanRecord,
  VisiblePersonalitySummary,
  VisibleHappinessSummary,
  ClubDynamicsState,
  HierarchyTier,
  PlayerPromise,
  PromiseType,
  ExtendedSquadRole,
  ManagerPlayerRelationship,
  InteractionType,
  AvailableInteractionOption,
} from '@fbm/engine';
import { CareerService } from './career.service.ts';

export interface SquadPlayerDto {
  id: string;
  name: string;
  primaryPosition: Position;
  secondaryPositions: Position[];
  age: number | null;
  birthDate?: string;
  overallRating: number;
  potentialRating: number;
  condition: number;
  fatigue: number; // 100 - condition
  cumulativeFatigue: number;
  sharpness: number | null;
  morale: number;
  isInjured: boolean;
  injuryDescription?: string;
  injuryDaysRemaining?: number;
  isSuspended: boolean;
  suspensionMatchesRemaining?: number;
  activeSuspensions?: ActiveSuspensionState[];
  contractStart: string;
  contractExpiry: string;
  contractRemainingMonths: number;
  wageWeeklyEur: number;
  marketValueEur: number;
  loanStatus: 'OWNED' | 'LOANED_IN' | 'LOANED_OUT';
  loanId?: string;
  parentClubId?: string;
  parentClubName?: string;
  borrowingClubId?: string;
  borrowingClubName?: string;
  loanExpiry?: string;
  canBeRecalled?: boolean;
  isRegistered: boolean;
  registrationReason?: string;
  registrationCategory: 'SENIOR_REGISTERED' | 'YOUTH_EXEMPT' | 'UNREGISTERED' | 'AGE_VERIFICATION_REQUIRED';
  affiliationProvenance: 'HISTORICAL_BASELINE' | 'CUSTOM_DATAPACK' | 'SIMULATION_TRANSFER';
  datapackName?: string;
}

export interface SquadOverviewDto {
  club: {
    id: string;
    name: string;
    shortName: string;
    primaryColor: string;
    secondaryColor: string;
    reputation: number;
    competitionId?: string;
  };
  summary: {
    totalPlayers: number;
    goalkeepers: number;
    defenders: number;
    midfielders: number;
    forwards: number;
    seniorRegisteredCount: number;
    youthExemptCount: number;
    seniorUnregisteredCount: number;
    unverifiedCount: number;
    injuredCount: number;
    suspendedCount: number;
    unavailableCount: number;
    registeredCount: number;
    unregisteredCount: number;
    averageCondition: number;
    averageRating: number;
    averageAge: number;
    totalWageBillWeekly: number;
  };
  players: SquadPlayerDto[];
  loans: {
    loanedIn: Array<LoanRecord & { playerName: string; primaryPosition: Position; overallRating: number; parentClubName: string }>;
    loanedOut: Array<LoanRecord & { playerName: string; primaryPosition: Position; overallRating: number; borrowingClubName: string }>;
  };
  depth: {
    positions: Array<{
      position: Position;
      naturalEligibleCount: number;
      secondaryEligibleCount: number;
      injuredCount: number;
      suspendedCount: number;
      unregisteredCount: number;
      expiringContractsCount: number;
      loansApproachingExpiryCount: number;
    }>;
    alerts: string[];
  };
  version: number;
}

export interface PlayerProfileDto {
  id: string;
  name: string;
  clubId: string;
  clubName: string;
  primaryPosition: Position;
  secondaryPositions: Position[];
  age: number | null;
  birthDate: string | null;
  nationality: string;
  overallRating: number;
  potentialRating: number;
  condition: number;
  fatigue: number;
  cumulativeFatigue: number;
  sharpness: number | null;
  morale: number;
  marketValueEur: number;
  loan: {
    status: 'OWNED' | 'LOANED_IN' | 'LOANED_OUT';
    loanId?: string;
    parentClubId?: string;
    parentClubName?: string;
    borrowingClubId?: string;
    borrowingClubName?: string;
    endDate?: string;
    wageContributionPct?: number;
    loanFeeEur?: number;
    canBeRecalled?: boolean;
  };
  provenance: {
    bioStatus: 'VERIFIED_REAL_WORLD' | 'UNVERIFIED';
    affiliationProvenance: 'HISTORICAL_BASELINE' | 'CUSTOM_DATAPACK' | 'SIMULATION_TRANSFER';
    datapackName?: string;
    valuationProvenance: 'ENGINE_CALCULATED_ESTIMATE';
    contractProvenance: 'SIMULATION_INITIALIZED' | 'SIMULATION_NEGOTIATED';
    attributesProvenance: 'ENGINE_CALCULATED_ESTIMATE';
    statsProvenance: 'SIMULATION_RECORDED';
  };
  contract: {
    wageWeeklyEur: number;
    startDate: string;
    endDate: string;
    status: string;
    squadRole: string;
    releaseClauseEur?: number | null;
    isEstimate: boolean;
  };
  status: {
    isInjured: boolean;
    injuryDescription?: string;
    injuryDaysRemaining?: number;
    isSuspended: boolean;
    suspensionMatchesRemaining?: number;
    activeSuspensions?: ActiveSuspensionState[];
    yellowCardCount: number;
    redCardCount: number;
    isRegistered: boolean;
    registrationReason?: string;
    registrationCategory?: 'SENIOR_REGISTERED' | 'YOUTH_EXEMPT' | 'UNREGISTERED' | 'AGE_VERIFICATION_REQUIRED';
  };
  attributes: {
    technical: Record<string, number>;
    mental: Record<string, number>;
    physical: Record<string, number>;
    goalkeeping: Record<string, number>;
    coachAssessment: Record<string, number>; // Clearly labelled hidden traits
  };
  historicalStats: {
    appearances: number;
    goals: number;
    assists: number;
    yellowCards: number;
    redCards: number;
    averageRating: number | null;
    hasHistoricalRecords: boolean;
  };
  personalitySummary?: VisiblePersonalitySummary;
  happinessSummary?: VisibleHappinessSummary;
  playingTime?: {
    season: string;
    starts: number;
    subAppearances: number;
    minutesPlayed: number;
    eligibleFixtures: number;
    consecutiveOmissions: number;
    unavailableFixtures: number;
    extendedRole: string;
  };
  activePromises?: PlayerPromise[];
  relationship?: {
    trust: number;
    respect: number;
    confidence: number;
    activeDisputes: string[];
    recentInteractions: ManagerPlayerRelationship['recentInteractions'];
    availableInteractions: AvailableInteractionOption[];
  };
}

export interface SquadDynamicsDto {
  clubId: string;
  cohesion: number;
  atmosphere: number;
  managerialSupport: number;
  leadershipStability: number;
  hierarchy: Array<{
    tier: HierarchyTier;
    label: string;
    players: Array<{
      id: string;
      name: string;
      position: Position;
      overallRating: number;
      age: number | null;
      tenureDays: number;
    }>;
  }>;
  socialGroups: Array<{
    id: string;
    name: string;
    focus: string;
    cohesion: number;
    leaderName?: string;
    members: Array<{ id: string; name: string; position: Position }>;
  }>;
  activeTensions: string[];
  recentEvents: ClubDynamicsState['recentEvents'];
}

export class SquadService {
  /**
   * Retrieves complete real squad overview for the human-controlled club in a career.
   */
  public static async getSquadOverview(saveId: string): Promise<SquadOverviewDto> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);
    const club = world.clubs.find((c) => c.id === clubId);

    if (!club) {
      throw new Error(`Human-controlled club "${clubId}" not found in career save.`);
    }

    const currentDateStr = world.currentDate.toISOString().split('T')[0];
    const squad = world.players.filter((p) => p.clubId === clubId);
    const reg = world.transferMarket.registrations.getRegistration(club.competitionId, world.currentSeason, clubId);
    const rules = world.transferMarket.registrations.getRules(club.competitionId);

    let goalkeepers = 0;
    let defenders = 0;
    let midfielders = 0;
    let forwards = 0;
    let injuredCount = 0;
    let suspendedCount = 0;
    let unavailableCount = 0;
    let seniorRegisteredCount = 0;
    let youthExemptCount = 0;
    let seniorUnregisteredCount = 0;
    let unverifiedCount = 0;
    let registeredCount = 0;
    let unregisteredCount = 0;
    let totalCondition = 0;
    let totalRating = 0;
    let totalWeeklyWages = 0;

    const defPositions: Position[] = ['CB', 'LB', 'RB', 'LWB', 'RWB'];
    const midPositions: Position[] = ['DM', 'CM', 'LM', 'RM', 'CAM'];
    const attPositions: Position[] = ['LW', 'RW', 'ST', 'CF'];

    const players: SquadPlayerDto[] = squad.map((p) => {
      const pos = p.primaryPosition;
      if (pos === 'GK') goalkeepers++;
      else if (defPositions.includes(pos)) defenders++;
      else if (midPositions.includes(pos)) midfielders++;
      else if (attPositions.includes(pos)) forwards++;

      const isInjured = Boolean(
        p.isInjured || (p.injuryWeeksRemaining && p.injuryWeeksRemaining > 0) || (p.injuryDaysRemaining && p.injuryDaysRemaining > 0)
      );
      const suspensionCheck = isPlayerSuspendedInCompetition(p, club.competitionId);
      const isSuspended = suspensionCheck.suspended;

      // Check competition registration eligibility
      const regStatus = world.transferMarket.registrations.isPlayerEligible(
        club.competitionId,
        world.currentSeason,
        clubId,
        p,
        currentDateStr
      );

      const age = PlayerValuationEngine.calculatePlayerAge(p, currentDateStr);

      // Categorize registration precisely according to competition regulations
      let registrationCategory: 'SENIOR_REGISTERED' | 'YOUTH_EXEMPT' | 'UNREGISTERED' | 'AGE_VERIFICATION_REQUIRED' = 'UNREGISTERED';
      if (regStatus.status === 'AGE_VERIFICATION_REQUIRED') {
        registrationCategory = 'AGE_VERIFICATION_REQUIRED';
        unverifiedCount++;
      } else if (regStatus.status === 'U21_EXEMPT') {
        registrationCategory = 'YOUTH_EXEMPT';
        youthExemptCount++;
      } else if (regStatus.status === 'REGISTERED_SENIOR') {
        registrationCategory = 'SENIOR_REGISTERED';
        seniorRegisteredCount++;
      } else {
        registrationCategory = 'UNREGISTERED';
        seniorUnregisteredCount++;
      }

      const isAvailable = !isInjured && !isSuspended && regStatus.eligible;
      if (regStatus.eligible) {
        registeredCount++;
      } else {
        unregisteredCount++;
      }
      if (isInjured) injuredCount++;
      if (isSuspended) suspendedCount++;
      if (!isAvailable) unavailableCount++;

      const condition = p.condition ?? 100;
      const morale =
        typeof p.morale === 'number' && Number.isFinite(p.morale)
          ? p.morale
          : PostMatchConsequenceEngine.DEFAULT_MORALE;
      const sharpness = p.matchSharpness ?? null;
      const cumulativeFatigue = p.cumulativeFatigue ?? 0;
      totalCondition += condition;
      totalRating += p.overallRating;

      // Contract and valuation details from TransferMarket subsystem
      const contract = world.transferMarket.contracts.getActiveContract(p.id);
      const wageWeeklyEur = contract
        ? (contract.weeklyWageEur || (contract as any).wageWeeklyEur || 2500)
        : ((p as any).wageWeeklyEur || 2500);
      const contractStart = contract ? contract.startDate : '2024-07-01';
      const contractExpiry = contract ? contract.endDate : '2027-06-30';
      const expiryMs = new Date(contractExpiry).getTime() - world.currentDate.getTime();
      const contractRemainingMonths = Math.max(0, Math.round(expiryMs / (30.4375 * 86400000)));
      totalWeeklyWages += wageWeeklyEur;

      const activeLoan = world.transferMarket.loans.getActiveLoanForPlayer(p.id);
      const loanStatus: 'OWNED' | 'LOANED_IN' | 'LOANED_OUT' = activeLoan
        ? (activeLoan.borrowingClubId === clubId ? 'LOANED_IN' : 'LOANED_OUT')
        : 'OWNED';
      const parentClubName = activeLoan
        ? (world.clubs.find((c) => c.id === activeLoan.parentClubId)?.name ?? activeLoan.parentClubId)
        : undefined;
      const borrowingClubName = activeLoan
        ? (world.clubs.find((c) => c.id === activeLoan.borrowingClubId)?.name ?? activeLoan.borrowingClubId)
        : undefined;

      const marketValuation = PlayerValuationEngine.calculateValuation(
        p,
        club.reputation,
        contract,
        undefined,
        currentDateStr
      );

      // Affiliation provenance
      let affiliationProvenance: 'HISTORICAL_BASELINE' | 'CUSTOM_DATAPACK' | 'SIMULATION_TRANSFER' = 'HISTORICAL_BASELINE';
      let datapackName: string | undefined = undefined;

      const prov = (p as any).provenanceJson
        ? (typeof (p as any).provenanceJson === 'string'
            ? JSON.parse((p as any).provenanceJson)
            : (p as any).provenanceJson)
        : null;

      if (prov?.source === 'community_datapack' || prov?.pack) {
        affiliationProvenance = 'CUSTOM_DATAPACK';
        datapackName = prov.pack || 'Custom Datapack';
      } else if ((p as any).transferredInCareer) {
        affiliationProvenance = 'SIMULATION_TRANSFER';
      }

      const rawDob = (p as any).dateOfBirth || (p as any).birthDate;
      const birthDate = rawDob && rawDob !== 'UNKNOWN' ? rawDob : null;

      return {
        id: p.id,
        name: p.name,
        primaryPosition: p.primaryPosition,
        secondaryPositions: p.secondaryPositions || [],
        age,
        birthDate,
        overallRating: p.overallRating,
        potentialRating: p.potentialRating,
        condition,
        fatigue: Math.max(0, 100 - condition),
        cumulativeFatigue,
        sharpness,
        morale,
        isInjured,
        injuryDescription: p.injuryDescription,
        injuryDaysRemaining: p.injuryDaysRemaining,
        isSuspended,
        suspensionMatchesRemaining: p.suspensionMatchesRemaining,
        activeSuspensions: p.activeSuspensions,
        contractStart,
        contractExpiry,
        contractRemainingMonths,
        wageWeeklyEur,
        marketValueEur: marketValuation.estimatedMarketValueEur,
        loanStatus,
        loanId: activeLoan?.id,
        parentClubId: activeLoan?.parentClubId,
        parentClubName,
        borrowingClubId: activeLoan?.borrowingClubId,
        borrowingClubName,
        loanExpiry: activeLoan?.endDate,
        canBeRecalled: activeLoan?.canBeRecalled,
        isRegistered: regStatus.eligible,
        registrationReason: regStatus.reason,
        registrationCategory,
        affiliationProvenance,
        datapackName,
      };
    });

    const squadSize = squad.length;
    const averageCondition = squadSize > 0 ? Math.round(totalCondition / squadSize) : 100;
    const averageRating = squadSize > 0 ? Math.round(totalRating / squadSize) : 75;
    const playersWithAge = players.map(p => p.age).filter((a): a is number => a !== null);
    const averageAge = playersWithAge.length > 0
      ? Math.round((playersWithAge.reduce((sum, a) => sum + a, 0) / playersWithAge.length) * 10) / 10
      : 0;

    const clubLoans = world.transferMarket.loans.getLoansForClub(clubId);
    const playerById = new Map(world.players.map((p) => [p.id, p]));
    const clubNameById = new Map(world.clubs.map((c) => [c.id, c.name]));

    const loans = {
      loanedIn: clubLoans.loanedIn.map((l) => {
        const lp = playerById.get(l.playerId);
        return {
          ...l,
          playerName: lp?.name ?? l.playerId,
          primaryPosition: lp?.primaryPosition ?? ('CM' as Position),
          overallRating: lp?.overallRating ?? 70,
          parentClubName: clubNameById.get(l.parentClubId) ?? l.parentClubId,
        };
      }),
      loanedOut: clubLoans.loanedOut.map((l) => {
        const lp = playerById.get(l.playerId);
        return {
          ...l,
          playerName: lp?.name ?? l.playerId,
          primaryPosition: lp?.primaryPosition ?? ('CM' as Position),
          overallRating: lp?.overallRating ?? 70,
          borrowingClubName: clubNameById.get(l.borrowingClubId) ?? l.borrowingClubId,
        };
      }),
    };

    const depthPositions: Position[] = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST'];
    const depthRows = depthPositions.map((pos) => {
      let naturalEligibleCount = 0;
      let secondaryEligibleCount = 0;
      let posInjured = 0;
      let posSuspended = 0;
      let posUnregistered = 0;
      let expiringContractsCount = 0;
      let loansApproachingExpiryCount = 0;

      for (const pDto of players) {
        const rawP = playerById.get(pDto.id)!;
        const suit = SquadSelector.getPositionSuitability(rawP, pos);
        if (suit <= 0) continue;

        const isNatural = pDto.primaryPosition === pos;
        const isEligible = !pDto.isInjured && !pDto.isSuspended && pDto.isRegistered;

        if (isNatural) {
          if (pDto.isInjured) posInjured++;
          if (pDto.isSuspended) posSuspended++;
          if (!pDto.isRegistered) posUnregistered++;
          if (pDto.contractRemainingMonths <= 12 && pDto.loanStatus === 'OWNED') expiringContractsCount++;
          if (pDto.loanStatus === 'LOANED_IN' && pDto.loanExpiry) {
            const monthsLeft = Math.round((new Date(pDto.loanExpiry).getTime() - world.currentDate.getTime()) / (30.4375 * 86400000));
            if (monthsLeft <= 3) loansApproachingExpiryCount++;
          }
          if (isEligible) naturalEligibleCount++;
        } else if (isEligible && suit >= 0.7) {
          secondaryEligibleCount++;
        }
      }

      return {
        position: pos,
        naturalEligibleCount,
        secondaryEligibleCount,
        injuredCount: posInjured,
        suspendedCount: posSuspended,
        unregisteredCount: posUnregistered,
        expiringContractsCount,
        loansApproachingExpiryCount,
      };
    });

    const depthAlerts: string[] = [];
    const gkDepth = depthRows.find((d) => d.position === 'GK');
    if (gkDepth && gkDepth.naturalEligibleCount < 2) {
      depthAlerts.push(`Goalkeeper shortage: only ${gkDepth.naturalEligibleCount} eligible GK(s) available.`);
    }
    const zeroNatural = depthRows.filter((d) => d.naturalEligibleCount === 0 && d.secondaryEligibleCount === 0).map((d) => d.position);
    if (zeroNatural.length > 0) {
      depthAlerts.push(`No eligible cover for: ${zeroNatural.join(', ')}.`);
    }
    const totalExpiring = players.filter((p) => p.contractRemainingMonths <= 12 && p.loanStatus === 'OWNED').length;
    if (totalExpiring > 0) {
      depthAlerts.push(`${totalExpiring} player(s) have contracts expiring within 12 months.`);
    }

    return {
      club: {
        id: club.id,
        name: club.name,
        shortName: club.shortName,
        primaryColor: club.primaryColor || '#10b981',
        secondaryColor: club.secondaryColor || '#047857',
        reputation: club.reputation,
        competitionId: club.competitionId,
      },
      summary: {
        totalPlayers: squadSize,
        goalkeepers,
        defenders,
        midfielders,
        forwards,
        seniorRegisteredCount,
        youthExemptCount,
        seniorUnregisteredCount,
        unverifiedCount,
        injuredCount,
        suspendedCount,
        unavailableCount,
        registeredCount,
        unregisteredCount,
        averageCondition,
        averageRating,
        averageAge,
        totalWageBillWeekly: totalWeeklyWages,
      },
      players,
      loans,
      depth: {
        positions: depthRows,
        alerts: depthAlerts,
      },
      version,
    };
  }

  /**
   * Retrieves granular profile and full 1-100 attributes for a specific player.
   */
  public static async getPlayerProfile(saveId: string, playerId: string): Promise<PlayerProfileDto> {
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    const player = world.players.find((p) => p.id === playerId);

    if (!player) {
      throw new Error(`Player with ID "${playerId}" not found.`);
    }

    if (player.clubId !== CareerService.requireClubId(metadata)) {
      throw new Error(`UnauthorizedAccess: Player "${player.name}" does not belong to your squad. Use ScoutingService for external players with server-authoritative Fog of War.`);
    }

    const club = world.clubs.find((c) => c.id === player.clubId);
    const currentDateStr = world.currentDate.toISOString().split('T')[0];
    const age = PlayerValuationEngine.calculatePlayerAge(player, currentDateStr);

    const isInjured = Boolean(
      player.isInjured || (player.injuryWeeksRemaining && player.injuryWeeksRemaining > 0) || (player.injuryDaysRemaining && player.injuryDaysRemaining > 0)
    );
    const suspensionCheck = isPlayerSuspendedInCompetition(player, club?.competitionId);
    const isSuspended = suspensionCheck.suspended;

    const regStatus = club
      ? world.transferMarket.registrations.isPlayerEligible(
          club.competitionId,
          world.currentSeason,
          club.id,
          player,
          currentDateStr
        )
      : { eligible: true };

    const contract = world.transferMarket.contracts.getActiveContract(player.id);
    const valuation = PlayerValuationEngine.calculateValuation(
      player,
      club?.reputation ?? 70,
      contract,
      undefined,
      currentDateStr
    );

    const attrs = player.attributes || ({} as PlayerAttributes);

    // Group attributes precisely according to standard 1-100 dimensions
    const technical: Record<string, number> = {
      'Ball Control': attrs.ballControl ?? player.overallRating,
      'Crossing': attrs.crossing ?? player.overallRating,
      'Curve': attrs.curve ?? player.overallRating,
      'Dribbling': attrs.dribbling ?? player.overallRating,
      'Finishing': attrs.finishing ?? player.overallRating,
      'Free Kick': attrs.freeKickAccuracy ?? player.overallRating,
      'Heading': attrs.headingAccuracy ?? player.overallRating,
      'Long Passing': attrs.longPassing ?? player.overallRating,
      'Long Shots': attrs.longShots ?? player.overallRating,
      'Marking': attrs.marking ?? player.overallRating,
      'Penalties': attrs.penalties ?? player.overallRating,
      'Short Passing': attrs.shortPassing ?? player.overallRating,
      'Shot Power': attrs.shotPower ?? player.overallRating,
      'Sliding Tackle': attrs.slidingTackle ?? player.overallRating,
      'Standing Tackle': attrs.standingTackle ?? player.overallRating,
      'Volleys': attrs.volleys ?? player.overallRating,
    };

    const mental: Record<string, number> = {
      'Aggression': attrs.aggression ?? player.overallRating,
      'Anticipation': attrs.anticipation ?? player.overallRating,
      'Composure': attrs.composure ?? player.overallRating,
      'Concentration': attrs.concentration ?? player.overallRating,
      'Decisions': attrs.decisions ?? player.overallRating,
      'Determination': attrs.determination ?? player.overallRating,
      'Flair': attrs.flair ?? player.overallRating,
      'Leadership': attrs.leadership ?? player.overallRating,
      'Off The Ball': attrs.offTheBall ?? player.overallRating,
      'Positioning': attrs.positioning ?? player.overallRating,
      'Teamwork': attrs.teamwork ?? player.overallRating,
      'Vision': attrs.vision ?? player.overallRating,
      'Work Rate (Att)': attrs.workRateAttacking ?? player.overallRating,
      'Work Rate (Def)': attrs.workRateDefending ?? player.overallRating,
    };

    const physical: Record<string, number> = {
      'Acceleration': attrs.acceleration ?? player.overallRating,
      'Agility': attrs.agility ?? player.overallRating,
      'Balance': attrs.balance ?? player.overallRating,
      'Jumping Reach': attrs.jumpingReach ?? player.overallRating,
      'Natural Fitness': attrs.naturalFitness ?? player.overallRating,
      'Pace': attrs.pace ?? player.overallRating,
      'Stamina': attrs.stamina ?? player.overallRating,
      'Strength': attrs.strength ?? player.overallRating,
    };

    const goalkeeping: Record<string, number> = {
      'Diving': attrs.gkDiving ?? (player.primaryPosition === 'GK' ? player.overallRating : 10),
      'Handling': attrs.gkHandling ?? (player.primaryPosition === 'GK' ? player.overallRating : 10),
      'Kicking': attrs.gkKicking ?? (player.primaryPosition === 'GK' ? player.overallRating : 10),
      'Positioning': attrs.gkPositioning ?? (player.primaryPosition === 'GK' ? player.overallRating : 10),
      'Reflexes': attrs.gkReflexes ?? (player.primaryPosition === 'GK' ? player.overallRating : 10),
      'One-on-Ones': attrs.gkOneOnOnes ?? (player.primaryPosition === 'GK' ? player.overallRating : 10),
    };

    const coachAssessment: Record<string, number> = {
      'Injury Resistance': Math.max(1, 100 - (attrs.injuryProneness ?? 50)),
      'Consistency': attrs.consistency ?? 75,
      'Big Match Temperament': attrs.bigMatchTemperament ?? 75,
      'Professionalism': Math.max(1, 100 - (attrs.controversy ?? 20)),
      'Ambition': attrs.ambition ?? 75,
      'Loyalty': attrs.loyalty ?? 75,
    };

    // Calculate match appearances from fixtures if present
    let appearances = 0;
    let goals = 0;
    let assists = 0;
    let yellowCards = player.yellowCardCount || 0;
    let redCards = player.redCardCount || 0;
    let hasHistoricalRecords = false;

    const seenFixtureIds = new Set<string>();
    const parseMatchEvents = (rawEventsJson: string) => {
      try {
        const events = JSON.parse(rawEventsJson);
        for (const ev of events) {
          if (ev.primaryPlayerId === player.id) {
            hasHistoricalRecords = true;
            if (ev.type === 'GOAL' || ev.type === 'PENALTY_GOAL') goals++;
            if (ev.type === 'YELLOW_CARD') yellowCards++;
            if (ev.type === 'RED_CARD') redCards++;
          }
          if (ev.secondaryPlayerId === player.id && (ev.type === 'GOAL' || ev.type === 'PENALTY_GOAL')) {
            assists++;
          }
        }
      } catch {
        // Ignore event parse errors
      }
    };

    for (const f of world.fixtures) {
      if (f.status === 'COMPLETED' && f.matchEventsJson) {
        seenFixtureIds.add(f.id);
        parseMatchEvents(f.matchEventsJson);
      }
    }

    // S7: Query archived fixture events for completed matches whose events were archived
    const { worldRepository } = await import('../db/client.ts');
    const archivedFixtures = await worldRepository.queryArchivedFixtures(saveId, {
      clubId: player.clubId ?? undefined,
      limit: 1000,
    });
    for (const af of archivedFixtures) {
      if (!seenFixtureIds.has(af.fixtureId) && af.matchEventsJson) {
        seenFixtureIds.add(af.fixtureId);
        parseMatchEvents(af.matchEventsJson);
      }
    }

    const rawDob = (player as any).dateOfBirth || (player as any).birthDate;
    const birthDate = rawDob && rawDob !== 'UNKNOWN' ? rawDob : null;

    const prov = (player as any).provenanceJson
      ? (typeof (player as any).provenanceJson === 'string'
          ? JSON.parse((player as any).provenanceJson)
          : (player as any).provenanceJson)
      : null;

    let affiliationProvenance: 'HISTORICAL_BASELINE' | 'CUSTOM_DATAPACK' | 'SIMULATION_TRANSFER' = 'HISTORICAL_BASELINE';
    let datapackName: string | undefined = undefined;

    if (prov?.source === 'community_datapack' || prov?.pack) {
      affiliationProvenance = 'CUSTOM_DATAPACK';
      datapackName = prov.pack || 'Custom Datapack';
    } else if ((player as any).transferredInCareer) {
      affiliationProvenance = 'SIMULATION_TRANSFER';
    }

    const bioStatus = birthDate ? ('VERIFIED_REAL_WORLD' as const) : ('UNVERIFIED' as const);

    const provenance = {
      bioStatus,
      affiliationProvenance,
      datapackName,
      valuationProvenance: 'ENGINE_CALCULATED_ESTIMATE' as const,
      contractProvenance: (contract ? 'SIMULATION_INITIALIZED' : 'SIMULATION_INITIALIZED') as 'SIMULATION_INITIALIZED' | 'SIMULATION_NEGOTIATED',
      attributesProvenance: 'ENGINE_CALCULATED_ESTIMATE' as const,
      statsProvenance: 'SIMULATION_RECORDED' as const,
    };

    return {
      id: player.id,
      name: player.name,
      clubId: player.clubId || '',
      clubName: club?.name || 'Free Agent',
      primaryPosition: player.primaryPosition,
      secondaryPositions: player.secondaryPositions || [],
      age,
      birthDate,
      nationality: (player as any).nationality || 'England',
      overallRating: player.overallRating,
      potentialRating: player.potentialRating,
      condition: player.condition ?? 100,
      fatigue: Math.max(0, 100 - (player.condition ?? 100)),
      cumulativeFatigue: player.cumulativeFatigue ?? 0,
      sharpness: player.matchSharpness ?? null,
      morale:
        typeof player.morale === 'number' && Number.isFinite(player.morale)
          ? player.morale
          : PostMatchConsequenceEngine.DEFAULT_MORALE,
      marketValueEur: valuation.estimatedMarketValueEur,
      loan: (() => {
        const activeLoan = world.transferMarket.loans.getActiveLoanForPlayer(player.id);
        if (!activeLoan) return { status: 'OWNED' as const };
        return {
          status: (activeLoan.borrowingClubId === player.clubId ? 'LOANED_IN' : 'LOANED_OUT') as 'LOANED_IN' | 'LOANED_OUT',
          loanId: activeLoan.id,
          parentClubId: activeLoan.parentClubId,
          parentClubName: world.clubs.find((c) => c.id === activeLoan.parentClubId)?.name ?? activeLoan.parentClubId,
          borrowingClubId: activeLoan.borrowingClubId,
          borrowingClubName: world.clubs.find((c) => c.id === activeLoan.borrowingClubId)?.name ?? activeLoan.borrowingClubId,
          endDate: activeLoan.endDate,
          wageContributionPct: activeLoan.wageContributionPct,
          loanFeeEur: activeLoan.loanFeeEur,
          canBeRecalled: activeLoan.canBeRecalled,
        };
      })(),
      provenance,
      contract: {
        wageWeeklyEur: contract
          ? (contract.weeklyWageEur || (contract as any).wageWeeklyEur || 2500)
          : ((player as any).wageWeeklyEur || 2500),
        startDate: contract ? contract.startDate : '2024-07-01',
        endDate: contract ? contract.endDate : '2027-06-30',
        status: contract ? contract.status : 'ACTIVE',
        squadRole: contract ? contract.squadRole : 'REGULAR_STARTER',
        releaseClauseEur: contract?.releaseClauseEur ?? undefined,
        isEstimate: !contract,
      },
      status: {
        isInjured,
        injuryDescription: player.injuryDescription,
        injuryDaysRemaining: player.injuryDaysRemaining,
        isSuspended,
        suspensionMatchesRemaining: player.suspensionMatchesRemaining,
        activeSuspensions: player.activeSuspensions,
        yellowCardCount: yellowCards,
        redCardCount: redCards,
        isRegistered: regStatus.eligible,
        registrationReason: regStatus.reason,
        registrationCategory: (regStatus.status === 'AGE_VERIFICATION_REQUIRED'
          ? 'AGE_VERIFICATION_REQUIRED'
          : regStatus.status === 'U21_EXEMPT'
          ? 'YOUTH_EXEMPT'
          : regStatus.status === 'REGISTERED_SENIOR'
          ? 'SENIOR_REGISTERED'
          : 'UNREGISTERED') as 'SENIOR_REGISTERED' | 'YOUTH_EXEMPT' | 'UNREGISTERED' | 'AGE_VERIFICATION_REQUIRED',
      },
      attributes: {
        technical,
        mental,
        physical,
        goalkeeping,
        coachAssessment,
      },
      historicalStats: {
        appearances,
        goals,
        assists,
        yellowCards,
        redCards,
        averageRating: appearances > 0 ? 7.1 : null,
        hasHistoricalRecords,
      },
      personalitySummary: PersonalityEngine.getVisibleSummary(player, 100, true, world.seed),
      happinessSummary: MoraleEngine.getVisibleSummary(player, world.currentDate.toISOString().slice(0, 10)),
      playingTime: (() => {
        const pt = PromiseEngine.ensurePlayingTimeTracker(player, world.currentSeason);
        const role = PromiseEngine.mapLegacyRole(player.extendedSquadRole ?? contract?.squadRole);
        return {
          season: pt.season,
          starts: pt.starts,
          subAppearances: pt.subAppearances,
          minutesPlayed: pt.minutesPlayed,
          eligibleFixtures: pt.eligibleFixtures,
          consecutiveOmissions: pt.consecutiveOmissions,
          unavailableFixtures: pt.unavailableFixtures,
          extendedRole: role,
        };
      })(),
      activePromises: (world.careerState?.promises ?? []).filter((pr) => pr.playerId === player.id),
      relationship: (() => {
        const curDate = world.currentDate.toISOString().slice(0, 10);
        const rels = world.careerState?.relationships ?? {};
        const rel = rels[player.id] ?? {
          playerId: player.id,
          trust: 60,
          respect: 60,
          confidence: 60,
          activeDisputes: [],
          recentInteractions: [],
          cooldowns: {},
        };
        const dyn = world.careerState?.clubDynamics?.[player.clubId ?? ''];
        const tenureDays = dyn?.playerTenureDays?.[player.id] ?? 365;
        return {
          trust: rel.trust,
          respect: rel.respect,
          confidence: rel.confidence,
          activeDisputes: rel.activeDisputes,
          recentInteractions: rel.recentInteractions,
          availableInteractions: InteractionEngine.getAvailableInteractions({
            player,
            relationship: rel,
            promises: world.careerState?.promises ?? [],
            currentDate: curDate,
            tenureDays,
          }),
        };
      })(),
    };
  }

  public static async interactWithPlayer(
    saveId: string,
    playerId: string,
    type: InteractionType,
    expectedVersion?: number
  ) {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    if (typeof expectedVersion === 'number' && version !== expectedVersion) {
      throw new Error(`ConcurrencyConflict: Expected version ${expectedVersion} but found ${version}.`);
    }
    const clubId = CareerService.requireClubId(metadata);
    const player = world.players.find((p) => p.id === playerId && p.clubId === clubId && !p.isRetired);
    if (!player) {
      throw new Error(`PlayerNotFound: Player "${playerId}" is not in your active squad.`);
    }

    const cs = world.getOrHydrateCareerState({
      managerName: metadata.managerName,
      managerNationality: metadata.managerNationality,
      tacticalPhilosophy: metadata.tacticalPhilosophy as any,
      clubId,
    });
    if (!cs.relationships) cs.relationships = {};
    if (!cs.promises) cs.promises = [];

    const rel = InteractionEngine.ensureRelationship(cs.relationships, player.id);
    const dyn = world.getOrInitializeClubDynamics(clubId);
    const tenureDays = dyn.playerTenureDays[player.id] ?? 365;
    const curDate = world.currentDate.toISOString().slice(0, 10);

    const res = InteractionEngine.executeInteraction({
      player,
      relationship: rel,
      promises: cs.promises,
      type,
      managerReputation: cs.humanManager.reputation,
      currentDate: curDate,
      tenureDays,
      difficultyChallenge: DifficultyConfigEngine.getModifiers(cs.difficulty).relationshipChallenge,
    });

    if (!res.success) {
      throw new Error(`InteractionRejected: ${res.error}`);
    }

    const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version);
    const updatedProfile = await this.getPlayerProfile(saveId, playerId);
    return {
      record: res.record,
      player: updatedProfile,
      version: newVersion,
    };
  }

  public static async getClubPromises(saveId: string): Promise<{ clubId: string; promises: Array<PlayerPromise & { playerName: string }> }> {
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);
    const byId = new Map(world.players.map((p) => [p.id, p]));
    const promises = (world.careerState?.promises ?? [])
      .filter((pr) => pr.clubId === clubId)
      .map((pr) => ({
        ...pr,
        playerName: byId.get(pr.playerId)?.name ?? pr.playerId,
      }));
    return { clubId, promises };
  }

  public static async createPlayerPromise(
    saveId: string,
    playerId: string,
    type: PromiseType,
    options?: { targetRole?: ExtendedSquadRole; durationDays?: number; expectedVersion?: number }
  ) {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    if (typeof options?.expectedVersion === 'number' && version !== options.expectedVersion) {
      throw new Error(`ConcurrencyConflict: Expected version ${options.expectedVersion} but found ${version}.`);
    }
    const clubId = CareerService.requireClubId(metadata);
    const player = world.players.find((p) => p.id === playerId && p.clubId === clubId && !p.isRetired);
    if (!player) {
      throw new Error(`PlayerNotFound: Player "${playerId}" is not in your active squad.`);
    }

    const cs = world.getOrHydrateCareerState({
      managerName: metadata.managerName,
      managerNationality: metadata.managerNationality,
      tacticalPhilosophy: metadata.tacticalPhilosophy as any,
      clubId,
    });
    if (!cs.promises) cs.promises = [];

    const curDate = world.currentDate.toISOString().slice(0, 10);
    const pt = PromiseEngine.ensurePlayingTimeTracker(player, world.currentSeason);
    const targetValue = type === 'PLAYING_TIME' ? pt.starts + 3 : 1;

    const { created, promise } = PromiseEngine.createPromise({
      promises: cs.promises,
      playerId,
      clubId,
      type,
      createdDate: curDate,
      durationDays: options?.durationDays ?? 45,
      targetValue,
      targetRole: options?.targetRole,
    });

    if (!created) {
      throw new Error(`DuplicatePromise: An active ${type} promise already exists for ${player.name}.`);
    }

    if (type === 'TRANSFER_CONSIDERATION') {
      world.transferMarket.setPlayerTransferListed(playerId, true);
    }

    MoraleEngine.applyEvent({
      player,
      eventKey: `mgr_prom_${promise.id}`,
      category: 'PROMISE',
      label: `Manager made a promise (${type.replace(/_/g, ' ').toLowerCase()})`,
      baseShortTermDelta: 3,
      baseLongTermDelta: 3,
      currentDate: curDate,
      decayDays: 14,
    });

    const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version);
    const updatedProfile = await this.getPlayerProfile(saveId, playerId);
    return { promise, player: updatedProfile, version: newVersion };
  }

  public static async getSquadDynamics(saveId: string): Promise<SquadDynamicsDto> {
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);
    const dyn = world.getOrInitializeClubDynamics(clubId);
    const squad = world.players.filter((p) => p.clubId === clubId && !p.isRetired);
    const byId = new Map(squad.map((p) => [p.id, p]));

    const tierOrder: Array<{ tier: HierarchyTier; label: string }> = [
      { tier: 'TEAM_LEADER', label: 'Team Leaders' },
      { tier: 'HIGHLY_INFLUENTIAL', label: 'Highly Influential' },
      { tier: 'INFLUENTIAL', label: 'Influential Players' },
      { tier: 'ESTABLISHED', label: 'Established Squad' },
      { tier: 'FRINGE', label: 'Fringe Players' },
      { tier: 'NEW_ARRIVAL', label: 'New Arrivals' },
    ];

    const hierarchy = tierOrder.map(({ tier, label }) => {
      const players = squad
        .filter((p) => (dyn.hierarchy[p.id] ?? 'ESTABLISHED') === tier)
        .sort((a, b) => b.overallRating - a.overallRating)
        .map((p) => ({
          id: p.id,
          name: p.name,
          position: p.primaryPosition,
          overallRating: p.overallRating,
          age: p.age ?? null,
          tenureDays: dyn.playerTenureDays[p.id] ?? 365,
        }));
      return { tier, label, players };
    });

    const socialGroups = dyn.socialGroups.map((g) => ({
      id: g.id,
      name: g.name,
      focus: g.focus,
      cohesion: g.cohesion,
      leaderName: g.leaderId ? byId.get(g.leaderId)?.name : undefined,
      members: g.memberIds
        .map((pid) => byId.get(pid))
        .filter((p): p is SimPlayer => Boolean(p))
        .map((p) => ({ id: p.id, name: p.name, position: p.primaryPosition })),
    }));

    return {
      clubId,
      cohesion: Math.round(dyn.cohesion),
      atmosphere: Math.round(dyn.atmosphere),
      managerialSupport: Math.round(dyn.managerialSupport),
      leadershipStability: Math.round(dyn.leadershipStability),
      hierarchy,
      socialGroups,
      activeTensions: dyn.activeTensions,
      recentEvents: dyn.recentEvents,
    };
  }
}
