import {
  Fixture,
  Position,
  SimClub,
  SimCompetition,
  SimPlayer,
  StandingEntry,
  TeamLineup,
} from '../types/index.js';
import { WorldCalendar } from '../calendar/world-calendar.js';
import { DayAdvanceResult } from '../calendar/types.js';
import { RecoveryEngine } from '../calendar/recovery-engine.js';
import { PostMatchConsequenceEngine } from '../match/post-match-consequences.js';
import { InjuryEngine } from '../injury/injury-engine.js';
import { DisciplinaryEngine } from '../competition/disciplinary-engine.js';
import { CompetitionManager } from '../competition/competition-manager.js';
import { RoundRobinGenerator } from '../competition/round-robin-generator.js';
import { PromotionRelegationManager } from '../competition/promotion-relegation.js';
import { PromotionRelegationTransition } from '../competition/types.js';
import { DeterministicPRNG } from '../simulation/prng.js';
import { PersonalityEngine } from '../personality/personality-engine.js';
import { DynamicsEngine } from '../dynamics/dynamics-engine.js';
import type { ClubDynamicsState } from '../dynamics/types.js';
import { MoraleEngine } from '../morale/morale-engine.js';
import { PromiseEngine } from '../promises/promise-engine.js';
import { ManagerReputationEngine } from '../career/manager-reputation-engine.js';
import { DifficultyConfigEngine } from '../career/difficulty-config.js';
import { LegacyAchievementsEngine } from '../career/legacy-achievements-engine.js';
import type { PlayerContract } from '../transfer/transfer-types.js';
import {
  ArchiveManifest,
  ArchivedFinancialIdempotencyRecord,
  ArchivedFixtureEventRecord,
  ArchivedManagerLogEntry,
  ArchivedPlayerRecord,
  ArchivedTransactionRecord,
  FootballWorldOptions,
  IWorldStorageAdapter,
  SerializedWorldState,
  WorldArchiveDelta,
} from './types.js';
import { AIManager } from '../manager/ai-manager.js';
import { ManagerProfileFactory } from '../manager/manager-profile.js';
import { TacticalDecisionContext } from '../manager/manager-types.js';
import { MatchSimulationOptions } from '../simulation/match-engine.js';
import { TransferMarket } from '../transfer/transfer-market.js';
import { isPlayerSuspendedInCompetition, WorldStateNormalizer } from './state-normalizer.js';
import type { ManagerJobOffer, SerializedCareerManagementState } from '../career/career-types.js';
import { BoardEngine } from '../career/board-engine.js';
import { CareerHistoryTracker } from '../career/career-history-tracker.js';
import { InboxEngine } from '../career/inbox-engine.js';
import { JobMarketEngine } from '../career/job-market-engine.js';
import { ManagerContractEngine } from '../career/manager-contract-engine.js';
import { hydrateLegacyCareerState } from '../career/legacy-hydrator.js';
import type { SerializedClubOrgState } from '../club/club-org-types.js';
import { ClubOrgHydrator } from '../club/club-org-hydrator.js';
import { DurableIdempotencyGuard, OrganizationFinanceEngine } from '../club/organization-finance-engine.js';
import { StaffEngine } from '../club/staff-engine.js';
import { TrainingEngine } from '../club/training-engine.js';
import { YouthAcademyEngine } from '../club/youth-academy-engine.js';
import { InfrastructureEngine } from '../club/infrastructure-engine.js';
import { KnockoutResolutionEngine } from '../competition/knockout-resolution.js';
import { PlayerProgressionEngine } from '../progression/progression-engine.js';

export class FootballWorld {
  public competitions: SimCompetition[] = [];
  public clubs: SimClub[] = [];
  public players: SimPlayer[] = [];
  public fixtures: Fixture[] = [];

  private _calendar: WorldCalendar;
  private _competitionManager: CompetitionManager;
  private _seed: number;
  private _prng: DeterministicPRNG;
  private storageAdapter?: IWorldStorageAdapter;
  private completedTransitions: PromotionRelegationTransition[] = [];
  private completedSeasonTransitions: string[] = [];
  public lastMarketReport: any = null;
  public fallbackMatchesCount: number = 0;
  public fallbackPlayersSynthesized: number = 0;
  public fallbackEvents: Array<{ fixtureId: string; clubId: string; competitionId: string; rosterCount: number; synthesizedCount: number }> = [];

  private _managers: Map<string, AIManager> = new Map();
  private _humanClubs: Set<string> = new Set();
  private _humanLineups: Map<string, TeamLineup> = new Map();
  private _transferMarket: TransferMarket;
  private _careerState: SerializedCareerManagementState | null = null;
  private _clubOrgState: SerializedClubOrgState | null = null;
  private _allowSyntheticMatchdayFallback: boolean = false;
  private _clubById: Map<string, SimClub> = new Map();
  private _playerById: Map<string, SimPlayer> = new Map();
  private _fixturesByDateKey: Map<string, Fixture[]> = new Map();
  private _fixturesBySeason: Map<string, Fixture[]> = new Map();
  private _indexedClubCount: number = -1;
  private _indexedPlayerCount: number = -1;
  private _indexedFixtureCount: number = -1;
  public legalMatchesCount: number = 0;
  public blockedFixtures: Array<{
    fixtureId: string;
    competitionId: string;
    season: string;
    date: string;
    homeClubId: string;
    awayClubId: string;
    reason: string;
  }> = [];

  constructor(
    competitions: SimCompetition[],
    clubs: SimClub[],
    players: SimPlayer[],
    fixtures: Fixture[] = [],
    options: FootballWorldOptions = {}
  ) {
    const isProdProfile =
      options.initializationProfile === 'autonomous' ||
      options.initializationProfile === 'career';
    this._allowSyntheticMatchdayFallback =
      options.allowSyntheticMatchdayFallback ?? !isProdProfile;
    this.competitions = competitions;
    this.clubs = clubs;
    for (let i = 0; i < players.length; i++) {
      WorldStateNormalizer.normalizePlayer(players[i]);
    }
    this.players = players;
    this.fixtures = fixtures;

    this._seed = options.seed ?? 1337;
    this._prng = new DeterministicPRNG(this._seed);
    for (let i = 0; i < this.players.length; i++) {
      PersonalityEngine.normalizePersonality(this.players[i], this._seed);
    }
    this.storageAdapter = options.storageAdapter;

    this._calendar = new WorldCalendar(
      options.initialDate,
      options.initialSeason
    );

    this._competitionManager = new CompetitionManager(
      competitions,
      clubs,
      players
    );

    // Process any already completed fixtures into standings
    for (const f of fixtures) {
      if (f.status === 'COMPLETED' && f.homeScore !== null && f.homeScore !== undefined) {
        this._competitionManager.recordMatchResult(f, f.homeScore, f.awayScore ?? 0);
      }
    }

    // Register provided human clubs
    if (options.humanClubs) {
      for (const hId of options.humanClubs) {
        this._humanClubs.add(hId);
      }
    }

    // Register provided managers
    if (options.managers) {
      for (const mgr of options.managers) {
        this.registerManager(mgr);
      }
    }

    // Initialize deterministic AI managers for all clubs that don't have one
    for (let i = 0; i < clubs.length; i++) {
      const club = clubs[i];
      if (!this._managers.has(club.id)) {
        const mgrSeed = (this._seed + i * 73) >>> 0;
        const profile = ManagerProfileFactory.generateProfileForClub(
          club.id,
          club.name,
          club.reputation,
          mgrSeed
        );
        this.registerManager(new AIManager(profile));
      }
    }

    // Initialize Transfer Market subsystem
    const initialDateStr = this._calendar.currentDate.toISOString().split('T')[0];
    this._transferMarket = new TransferMarket(
      this.clubs,
      this.players,
      this._managers,
      this._humanClubs,
      this._seed,
      undefined,
      initialDateStr,
      isProdProfile
    );

    if (options.initializationProfile === 'autonomous' || options.initializationProfile === 'career') {
      this.initializeAllClubsOrgState();
    }

    this.syncClubFinancesToWorldClubs();
    this.rebuildWorldIndexes();
  }

  /**
   * Rebuilds internal O(1) lookup indexes from authoritative arrays.
   * Must be called after bulk state initialization, load, or eviction.
   */
  public rebuildWorldIndexes(): void {
    this._clubById.clear();
    for (let i = 0; i < this.clubs.length; i++) {
      this._clubById.set(this.clubs[i].id, this.clubs[i]);
    }
    this._playerById.clear();
    for (let i = 0; i < this.players.length; i++) {
      this._playerById.set(this.players[i].id, this.players[i]);
    }
    this._fixturesByDateKey.clear();
    this._fixturesBySeason.clear();
    for (let i = 0; i < this.fixtures.length; i++) {
      this.indexFixture(this.fixtures[i]);
    }
    this._indexedClubCount = this.clubs.length;
    this._indexedPlayerCount = this.players.length;
    this._indexedFixtureCount = this.fixtures.length;
  }

  private toDateKey(d: Date | string): string {
    return d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10);
  }

  private indexFixture(f: Fixture): void {
    const dateKey = this.toDateKey(f.scheduledDate);
    let dateArr = this._fixturesByDateKey.get(dateKey);
    if (!dateArr) {
      dateArr = [];
      this._fixturesByDateKey.set(dateKey, dateArr);
    }
    dateArr.push(f);

    if (f.season) {
      let seasonArr = this._fixturesBySeason.get(f.season);
      if (!seasonArr) {
        seasonArr = [];
        this._fixturesBySeason.set(f.season, seasonArr);
      }
      seasonArr.push(f);
    }
  }

  /**
   * Updates fixture scheduledDate and keeps _fixturesByDateKey consistent.
   */
  public rescheduleFixtureDate(fixture: Fixture, newDateStr: string): void {
    const oldKey = this.toDateKey(fixture.scheduledDate);
    const newKey = newDateStr.slice(0, 10);
    if (oldKey !== newKey) {
      const oldBucket = this._fixturesByDateKey.get(oldKey);
      if (oldBucket) {
        const idx = oldBucket.indexOf(fixture);
        if (idx >= 0) oldBucket.splice(idx, 1);
      }
      let newBucket = this._fixturesByDateKey.get(newKey);
      if (!newBucket) {
        newBucket = [];
        this._fixturesByDateKey.set(newKey, newBucket);
      }
      newBucket.push(fixture);
    }
    fixture.scheduledDate = newDateStr;
  }

  /**
   * Idempotently initializes organizational, financial, staff, training, academy,
   * and stadium state for every club in the world without overwriting existing records.
   */
  public initializeAllClubsOrgState(): { initializedClubs: number } {
    for (const club of this.clubs) {
      this.ensureClubOrgInitialized(club.id);
    }
    return { initializedClubs: this.clubs.length };
  }

  public get currentDate(): Date {
    return this._calendar.currentDate;
  }

  public get currentSeason(): string {
    return this._calendar.currentSeason;
  }

  public get calendar(): WorldCalendar {
    return this._calendar;
  }

  public get competitionManager(): CompetitionManager {
    return this._competitionManager;
  }

  public get transferMarket(): TransferMarket {
    return this._transferMarket;
  }

  public get prng(): DeterministicPRNG {
    return this._prng;
  }

  public get seed(): number {
    return this._seed;
  }

  public registerManager(manager: AIManager): void {
    this._managers.set(manager.clubId, manager);
    if (this._transferMarket) {
      this._transferMarket.registerManager(manager.clubId, manager);
    }
  }

  public getManager(clubId: string): AIManager | undefined {
    return this._managers.get(clubId);
  }

  public setHumanControlled(clubId: string, isHuman: boolean): void {
    if (isHuman) {
      this._humanClubs.add(clubId);
    } else {
      this._humanClubs.delete(clubId);
    }
    if (this._transferMarket) {
      this._transferMarket.setHumanControlled(clubId, isHuman);
    }
  }

  public isHumanControlled(clubId: string): boolean {
    return this._humanClubs.has(clubId);
  }

  public setHumanLineup(clubId: string, lineup: TeamLineup): void {
    this._humanLineups.set(clubId, lineup);
  }

  public getHumanLineup(clubId: string): TeamLineup | undefined {
    return this._humanLineups.get(clubId);
  }

  public get careerState(): SerializedCareerManagementState | null {
    return this._careerState;
  }

  public setCareerState(state: SerializedCareerManagementState): void {
    this._careerState = state;
  }

  public getOrInitializeClubDynamics(clubId: string): ClubDynamicsState {
    const curDate = this.currentDate.toISOString().slice(0, 10);
    const squad = this.players.filter((p) => p.clubId === clubId && !p.isRetired);
    const lineup = this._humanLineups.get(clubId);
    const captainId = lineup?.captainId;
    const viceCaptainId = lineup?.viceCaptainId;

    if (this._careerState) {
      if (!this._careerState.clubDynamics) {
        this._careerState.clubDynamics = {};
      }
      if (!this._careerState.clubDynamics[clubId]) {
        this._careerState.clubDynamics[clubId] = DynamicsEngine.initializeClubDynamics(
          clubId,
          squad,
          curDate,
          captainId,
          viceCaptainId
        );
      }
      return this._careerState.clubDynamics[clubId];
    }

    return DynamicsEngine.initializeClubDynamics(clubId, squad, curDate, captainId, viceCaptainId);
  }

  public getOrHydrateCareerState(params: {
    managerName: string;
    managerNationality: string;
    tacticalPhilosophy: any;
    clubId: string | null;
  }): SerializedCareerManagementState {
    if (this._careerState) return this._careerState;
    const hydrated = hydrateLegacyCareerState({
      managerName: params.managerName,
      managerNationality: params.managerNationality,
      tacticalPhilosophy: params.tacticalPhilosophy,
      clubId: params.clubId,
      currentDate: this.currentDate.toISOString().slice(0, 10),
      currentSeason: this.currentSeason,
      clubs: this.clubs,
      competitions: this.competitions,
      players: this.players,
      managers: this._managers,
      financialEngine: this._transferMarket.finances,
      getStandings: (cId) => this.getStandings(cId),
    });
    this._careerState = hydrated;
    return hydrated;
  }

  /**
   * Records a completed match into the active career stint if it belongs to the human-managed club.
   */
  public recordCompletedMatchForCareer(fixtureId: string, homeClubId: string, awayClubId: string, homeScore: number, awayScore: number): void {
    if (!this._careerState) return;
    const activeClubId = this._careerState.humanManager.currentClubId;
    const activeStintId = this._careerState.boardState?.stintId ?? null;
    const recorded = CareerHistoryTracker.recordMatchForActiveStint({
      history: this._careerState.careerHistory,
      activeStintId,
      fixtureId,
      managedClubId: activeClubId,
      homeClubId,
      awayClubId,
      homeScore,
      awayScore,
    });
    if (recorded && activeClubId) {
      const ownClub = this.clubs.find((c) => c.id === activeClubId);
      if (ownClub) {
        const isHome = homeClubId === activeClubId;
        const oppClubId = isHome ? awayClubId : homeClubId;
        const oppClub = this.clubs.find((c) => c.id === oppClubId);
        const fixture = this.fixtures.find((f) => f.id === fixtureId);
        const comp = fixture ? this.competitions.find((c) => c.id === fixture.competitionId) : undefined;
        ManagerReputationEngine.updateOnMatch({
          manager: this._careerState.humanManager,
          ownClub,
          opponentClub: oppClub,
          competition: comp,
          goalsFor: isHome ? homeScore : awayScore,
          goalsAgainst: isHome ? awayScore : homeScore,
          currentDate: this.currentDate.toISOString().slice(0, 10),
        });
        if (this._careerState.boardState) {
          const gf = isHome ? homeScore : awayScore;
          const ga = isHome ? awayScore : homeScore;
          const diff = gf - ga;
          const supDelta = diff >= 3 ? 4 : diff > 0 ? 2 : diff === 0 ? 0 : diff <= -3 ? -5 : -3;
          if (supDelta !== 0) {
            const oppName = oppClub?.shortName ?? oppClub?.name ?? 'opponent';
            BoardEngine.updateSupporterConfidence({
              boardState: this._careerState.boardState,
              eventKey: `sup_match_${fixtureId}`,
              date: this.currentDate.toISOString().slice(0, 10),
              reason: diff > 0 ? `Victory vs ${oppName} (${gf}-${ga})` : `Defeat vs ${oppName} (${gf}-${ga})`,
              delta: supDelta,
            });
          }
        }
        LegacyAchievementsEngine.evaluateMatchMilestones({
          history: this._careerState.careerHistory,
          achievements: this._careerState.achievements,
          stintId: activeStintId,
          clubId: activeClubId,
          season: this.currentSeason,
          date: this.currentDate.toISOString().slice(0, 10),
          goalsFor: isHome ? homeScore : awayScore,
          goalsAgainst: isHome ? awayScore : homeScore,
        });
      }
    }
  }

  /**
   * Atomically transfers human control from the previous club (if any) to a new club
   * without reconstructing FootballWorld, restoring independent AI management to the vacated club.
   */
  public switchHumanClub(newClubId: string, offer: ManagerJobOffer): void {
    if (!this._careerState) {
      throw new Error('CareerStateNotInitialized: Cannot switch clubs without career state.');
    }
    const cs = this._careerState;
    if (cs.humanManager.employmentStatus === 'RETIRED') {
      throw new Error('ManagerRetired: Retired managers cannot accept new appointments.');
    }
    const newClub = this.clubs.find((c) => c.id === newClubId);
    if (!newClub) {
      throw new Error(`ClubNotFound: Destination club "${newClubId}" not found.`);
    }

    const curDate = this.currentDate.toISOString().slice(0, 10);
    const oldClubId = cs.humanManager.currentClubId;

    // 1. Vacate old club if employed
    if (oldClubId) {
      if (cs.activeContract) {
        ManagerContractEngine.terminateContract(
          cs.activeContract,
          curDate,
          'HIRED_AWAY',
          this._transferMarket.finances,
          cs.processedEventKeys,
          cs.outstandingObligations
        );
        cs.contractHistory.unshift({ ...cs.activeContract });
      }
      if (cs.boardState) {
        CareerHistoryTracker.closeActiveStint(cs.careerHistory, cs.boardState.stintId, curDate, 'HIRED_AWAY');
      }
      this.setHumanControlled(oldClubId, false);
      this._humanLineups.delete(oldClubId);

      const oldClub = this.clubs.find((c) => c.id === oldClubId);
      if (oldClub) {
        const rep = JobMarketEngine.createReplacementAIManager({
          club: oldClub,
          date: curDate,
          seedSuffix: `rep_${cs.careerHistory.length + 1}`,
          isCaretaker: true,
        });
        this.registerManager(rep.aiManager);
        cs.aiEmployments[oldClubId] = rep.employment;
      }
    }

    // 2. Clear any remaining human flags & close destination club's AI employment
    for (const hId of Array.from(this._humanClubs)) {
      this.setHumanControlled(hId, false);
    }
    delete cs.aiEmployments[newClubId];
    this.setHumanControlled(newClubId, true);

    // 3. Create new contract, board state, stint, and mark offer/vacancy accepted
    const stintId = `stint_${newClubId}_${curDate}_${cs.careerHistory.length + 1}`;
    const contractId = `ctr_${newClubId}_${curDate}_${cs.contractHistory.length + 1}`;
    const newContract = ManagerContractEngine.createContract({
      id: contractId,
      managerId: cs.humanManager.id,
      clubId: newClubId,
      startDate: curDate,
      durationYears: offer.durationYears,
      weeklyWageEur: offer.weeklyWageEur,
      signingBonusEur: offer.signingBonusEur,
      compensationPct: offer.compensationPct,
      maxCompensationWeeks: offer.maxCompensationWeeks,
    });
    ManagerContractEngine.paySigningBonus(newContract, curDate, this._transferMarket.finances, cs.processedEventKeys);

    cs.humanManager.employmentStatus = 'EMPLOYED';
    cs.humanManager.currentClubId = newClubId;
    cs.humanManager.jobSecurity = 'SECURE';
    cs.activeContract = newContract;

    cs.boardState = BoardEngine.createInitialBoardState({
      stintId,
      club: newClub,
      season: this.currentSeason,
      leagueStandings: this.getStandings(newClub.competitionId),
      competitions: this.competitions,
      clubPlayers: this.players.filter((p) => p.clubId === newClubId),
      clubFinances: this._transferMarket.finances.getFinances(newClubId),
    });

    cs.careerHistory.unshift(
      CareerHistoryTracker.openStint({
        stintId,
        managerId: cs.humanManager.id,
        clubId: newClubId,
        clubName: newClub.name,
        competitionId: newClub.competitionId,
        startDate: curDate,
        contractId,
      })
    );

    offer.status = 'ACCEPTED';
    const app = cs.jobMarket.applications.find((a) => a.id === offer.applicationId);
    if (app) app.status = 'ACCEPTED';
    const vac = cs.jobMarket.vacancies.find((v) => v.id === offer.vacancyId);
    if (vac) {
      vac.status = 'FILLED';
      vac.filledDate = curDate;
      vac.filledByManagerId = cs.humanManager.id;
    }
    // Withdraw other active human applications/offers
    for (const o of cs.jobMarket.offers) {
      if (o.id !== offer.id && (o.status === 'PENDING' || o.status === 'NEGOTIATING')) {
        o.status = 'REJECTED';
        o.rejectionReason = 'Accepted another managerial appointment.';
      }
    }

    InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
      eventKey: `appt_${stintId}`,
      category: 'APPOINTMENT',
      date: curDate,
      title: `Appointed Manager of ${newClub.name}`,
      content: `You have signed a ${offer.durationYears}-year contract at €${offer.weeklyWageEur.toLocaleString()}/week. Review your board objectives in the Board Room.`,
      actionUrl: 'board',
      actionLabel: 'View Board Room',
    });
  }

  public resignHumanManager(): void {
    if (!this._careerState) {
      throw new Error('CareerStateNotInitialized');
    }
    const cs = this._careerState;
    if (cs.humanManager.employmentStatus !== 'EMPLOYED' || !cs.humanManager.currentClubId) {
      throw new Error('NotEmployed: Only an employed manager can resign.');
    }

    const curDate = this.currentDate.toISOString().slice(0, 10);
    const oldClubId = cs.humanManager.currentClubId;
    const oldClub = this.clubs.find((c) => c.id === oldClubId);

    if (cs.activeContract) {
      ManagerContractEngine.terminateContract(
        cs.activeContract,
        curDate,
        'RESIGNED',
        this._transferMarket.finances,
        cs.processedEventKeys,
        cs.outstandingObligations
      );
      cs.contractHistory.unshift({ ...cs.activeContract });
      cs.activeContract = null;
    }
    if (cs.boardState) {
      CareerHistoryTracker.closeActiveStint(cs.careerHistory, cs.boardState.stintId, curDate, 'RESIGNED');
      cs.boardState = null;
    }

    this.setHumanControlled(oldClubId, false);
    this._humanLineups.delete(oldClubId);

    if (oldClub) {
      const rep = JobMarketEngine.createReplacementAIManager({
        club: oldClub,
        date: curDate,
        seedSuffix: `res_${cs.careerHistory.length + 1}`,
        isCaretaker: true,
      });
      this.registerManager(rep.aiManager);
      cs.aiEmployments[oldClubId] = rep.employment;

      const comp = this.competitions.find((c) => c.id === oldClub.competitionId);
      JobMarketEngine.openVacancy({
        vacancies: cs.jobMarket.vacancies,
        club: oldClub,
        competitionName: comp?.name || oldClub.competitionId,
        reason: 'RESIGNED',
        openedDate: curDate,
      });
    }

    cs.humanManager.employmentStatus = 'UNEMPLOYED';
    cs.humanManager.currentClubId = null;
    cs.humanManager.jobSecurity = null;

    InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
      eventKey: `resign_${oldClubId}_${curDate}_${cs.careerHistory.length}`,
      category: 'RESIGNATION',
      date: curDate,
      title: `Resigned from ${oldClub?.name || oldClubId}`,
      content: `You have stepped down from your role. Browse open managerial opportunities in the Job Centre.`,
      actionUrl: 'jobs',
      actionLabel: 'Open Job Centre',
    });
  }

  public retireHumanManager(): void {
    if (!this._careerState) {
      throw new Error('CareerStateNotInitialized');
    }
    const cs = this._careerState;
    if (cs.humanManager.employmentStatus === 'RETIRED') {
      throw new Error('AlreadyRetired: Manager is already retired.');
    }

    const curDate = this.currentDate.toISOString().slice(0, 10);
    if (cs.humanManager.employmentStatus === 'EMPLOYED' && cs.humanManager.currentClubId) {
      const oldClubId = cs.humanManager.currentClubId;
      const oldClub = this.clubs.find((c) => c.id === oldClubId);
      if (cs.activeContract) {
        ManagerContractEngine.terminateContract(
          cs.activeContract,
          curDate,
          'RETIRED',
          this._transferMarket.finances,
          cs.processedEventKeys,
          cs.outstandingObligations
        );
        cs.contractHistory.unshift({ ...cs.activeContract });
        cs.activeContract = null;
      }
      if (cs.boardState) {
        CareerHistoryTracker.closeActiveStint(cs.careerHistory, cs.boardState.stintId, curDate, 'RETIRED');
        cs.boardState = null;
      }
      this.setHumanControlled(oldClubId, false);
      this._humanLineups.delete(oldClubId);

      if (oldClub) {
        const rep = JobMarketEngine.createReplacementAIManager({
          club: oldClub,
          date: curDate,
          seedSuffix: `ret_${cs.careerHistory.length + 1}`,
          isCaretaker: true,
        });
        this.registerManager(rep.aiManager);
        cs.aiEmployments[oldClubId] = rep.employment;
      }
    }

    cs.humanManager.employmentStatus = 'RETIRED';
    cs.humanManager.currentClubId = null;
    cs.humanManager.jobSecurity = null;
    cs.humanManager.retiredAt = curDate;

    InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
      eventKey: `retire_${cs.humanManager.id}_${curDate}`,
      category: 'RETIREMENT',
      date: curDate,
      title: 'Retirement Announced',
      content: `You have officially retired from football management on ${curDate}. Your career legacy and achievements are preserved.`,
      actionUrl: 'profile',
      actionLabel: 'View Career Legacy',
    });
  }

  public get clubOrgState(): SerializedClubOrgState | null {
    return this._clubOrgState;
  }

  public ensureClubOrgState(): SerializedClubOrgState {
    if (!this._clubOrgState) {
      this._clubOrgState = ClubOrgHydrator.createEmptyState(this._seed);
    }
    return this._clubOrgState;
  }

  public ensureClubOrgInitialized(
    clubId: string,
    stadiumCapacity?: number
  ): SerializedClubOrgState {
    const org = this.ensureClubOrgState();
    const club = this.clubs.find((c) => c.id === clubId);
    if (club) {
      const comp = this.competitions.find((c) => c.id === club.competitionId);
      const curDate = this.currentDate.toISOString().slice(0, 10);
      ClubOrgHydrator.ensureClubInitialized({
        orgState: org,
        club,
        competition: comp,
        seed: this._seed,
        currentDate: curDate,
        stadiumCapacity,
      });
    }
    return org;
  }

  private processClubOrgDailyTick(): void {
    const org = this._clubOrgState;
    if (!org) return;

    const curDate = this.currentDate.toISOString().slice(0, 10);
    const monthKey = curDate.slice(0, 7);
    const season = this.currentSeason;
    const weekBucket = String(Math.floor(this.currentDate.getTime() / (7 * 86400000)));
    const isMonthStart = curDate.endsWith('-01');

    // 1. Resolve any abandoned knockout fixtures deterministically
    for (let i = 0; i < this.fixtures.length; i++) {
      const fix = this.fixtures[i];
      if (fix.status === 'ABANDONED') {
        const comp = this.competitions.find((c) => c.id === fix.competitionId);
        if (comp && comp.format !== 'LEAGUE') {
          KnockoutResolutionEngine.resolveAbandonedFixture({
            fixture: fix,
            allFixtures: this.fixtures,
            existingResolutions: org.abandonedResolutions,
            clubs: this.clubs,
            currentDate: curDate,
          });
        }
      }
    }

    // 2. Ensure human-controlled clubs are initialized
    for (const hClubId of this._humanClubs) {
      this.ensureClubOrgInitialized(hClubId);
    }

    // 3. Process initialized clubs (human + active AI clubs)
    const initializedClubIds = Object.keys(org.infrastructureByClub);
    let needsTransferIndexRebuild = false;
    const fixturesByClub = new Map<string, Fixture[]>();
    for (let i = 0; i < this.fixtures.length; i++) {
      const f = this.fixtures[i];
      let hList = fixturesByClub.get(f.homeClubId);
      if (!hList) {
        hList = [];
        fixturesByClub.set(f.homeClubId, hList);
      }
      hList.push(f);
      if (f.awayClubId !== f.homeClubId) {
        let aList = fixturesByClub.get(f.awayClubId);
        if (!aList) {
          aList = [];
          fixturesByClub.set(f.awayClubId, aList);
        }
        aList.push(f);
      }
    }
    for (const clubId of initializedClubIds) {
      const club = this.clubs.find((c) => c.id === clubId);
      if (!club) continue;

      const infra = org.infrastructureByClub[clubId];
      const stadiumOps = org.stadiumOpsByClub[clubId];
      const profile = org.financialProfilesByClub[clubId];
      const staff = org.staffByClub[clubId] ?? [];
      const training = org.trainingByClub[clubId];
      const academy = org.academyByClub[clubId];
      const isHuman = this._humanClubs.has(clubId);
      const staffEffects = StaffEngine.computeStaffEffects(staff, infra);

      // Project completions (daily)
      InfrastructureEngine.processProjectCompletions({
        clubId,
        currentDate: curDate,
        infra,
        stadiumOps,
        idempotency: org.idempotency,
        inbox: this._careerState?.inbox,
        inboxKeys: this._careerState?.processedEventKeys,
        isHumanClub: isHuman,
      });

      // Daily training (active for human club & lightweight for AI clubs)
      if (training) {
        const clubPlayers = this._competitionManager.getPlayersForClub(clubId);
        const clubFixtures = fixturesByClub.get(clubId) ?? [];
        TrainingEngine.processClubDailyTraining({
          state: training,
          players: clubPlayers,
          clubFixtures,
          dateStr: curDate,
          infra,
          staffEffects,
          seed: this._seed + clubId.length * 19,
          lightweightAiMode: !isHuman,
        });
      }

      // Weekly staff payroll, debt servicing & academy training/age-out
      const staffWeekKey = `${clubId}_w${weekBucket}`;
      if (
        !org.idempotency.processedStaffPayrollWeeks.includes(staffWeekKey) &&
        !this._durableIdempotencyGuard.hasKey('STAFF_PAYROLL', staffWeekKey)
      ) {
        OrganizationFinanceEngine.processWeeklyStaffAndDebt(
          clubId,
          weekBucket,
          curDate,
          staff,
          profile,
          this._transferMarket.finances,
          org.idempotency,
          this._durableIdempotencyGuard
        );
        if (academy) {
          const tickRes = YouthAcademyEngine.processWeeklyAcademyTick({
            academy,
            season,
            dateStr: curDate,
            infra,
            staffEffects,
            seed: this._seed + clubId.length * 23,
          });
          if (tickRes.agedOutIds.length > 0) {
            const released = YouthAcademyEngine.releaseAgedOutToFreeAgency({
              academy,
              dateStr: curDate,
              existingPlayers: this.players,
            });
            if (released.length > 0) {
              needsTransferIndexRebuild = true;
            }
          }
        }
      }

      // Weekly player squad payroll (idempotent via processedPlayerPayrollWeeks & referenceId)
      OrganizationFinanceEngine.processWeeklyPlayerPayroll(
        clubId,
        weekBucket,
        curDate,
        this._transferMarket.finances,
        org.idempotency,
        this._durableIdempotencyGuard
      );

      // Season-start season tickets & annual youth intake (idempotent by season)
      OrganizationFinanceEngine.processSeasonTicketSales(
        clubId,
        season,
        curDate,
        stadiumOps,
        this._transferMarket.finances,
        org.idempotency
      );
      if (academy && !academy.intakeSeasons.includes(season)) {
        YouthAcademyEngine.runAnnualYouthIntake({
          academy,
          club,
          season,
          dateStr: curDate,
          infra,
          staffEffects,
          seed: this._seed + clubId.length * 37,
          country: this.competitions.find((c) => c.id === club.competitionId)?.country,
        });
      }

      // Monthly revenues, maintenance & AI club operations
      if (isMonthStart) {
        OrganizationFinanceEngine.processMonthlyRevenues(
          clubId,
          monthKey,
          curDate,
          profile,
          this._transferMarket.finances,
          org.idempotency,
          this._durableIdempotencyGuard
        );
        OrganizationFinanceEngine.processMonthlyMaintenance(
          clubId,
          monthKey,
          curDate,
          infra,
          stadiumOps,
          this._transferMarket.finances,
          org.idempotency,
          this._durableIdempotencyGuard
        );
        if (!isHuman) {
          InfrastructureEngine.processMonthlyAIClubOperations({
            club,
            currentDate: curDate,
            infra,
            stadiumOps,
            clubStaff: staff,
            freeAgents: org.freeAgentStaff,
            financialEngine: this._transferMarket.finances,
            profile,
          });

          if (academy) {
            const squad = this._competitionManager.getPlayersForClub(clubId);
            const promotions = YouthAcademyEngine.selectAiPromotionCandidates({
              academy,
              clubSquad: squad,
              dateStr: curDate,
              season,
              canAffordWage: (wage) => this._transferMarket.finances.canAffordWage(clubId, wage).canAfford,
            });
            for (const cand of promotions) {
              const pRes = this.promoteAcademyPlayerToFirstTeam(clubId, cand.playerId, cand.weeklyWageEur, true);
              if (pRes.success) {
                needsTransferIndexRebuild = true;
              }
            }
          }
        }

        const managerWeeklyWageEur =
          isHuman && this._careerState?.activeContract?.clubId === clubId
            ? this._careerState.activeContract.weeklyWageEur
            : 0;
        OrganizationFinanceEngine.reviewClubBudgets({
          club,
          infra,
          stadiumOps,
          profile,
          financialEngine: this._transferMarket.finances,
          idempotency: org.idempotency,
          monthKey,
          isHumanClub: isHuman,
          managerWeeklyWageEur,
        });
      }
    }

    if (needsTransferIndexRebuild) {
      this._transferMarket.rebuildPlayerIndexes();
    }
    this.syncClubFinancesToWorldClubs();
  }

  /**
   * Synchronizes authoritative FinancialEngine balances and budgets onto world.clubs
   * so world-level summaries, services, and diagnostics read live values.
   */
  public syncClubFinancesToWorldClubs(): void {
    const finEngine = this._transferMarket.finances;
    for (const club of this.clubs) {
      const fin = finEngine.getFinances(club.id);
      if (!fin) continue;
      club.balanceEur = fin.balanceEur;
      club.transferBudgetEur = fin.transferBudgetEur;
      club.weeklyWageBudgetEur = fin.weeklyWageBudgetEur;
    }
  }

  /**
   * Promotes an active academy player into the club's senior squad, creating a
   * professional contract, updating wage commitments, and synchronizing roster/transfer indexes.
   */
  public promoteAcademyPlayerToFirstTeam(
    clubId: string,
    playerId: string,
    weeklyWageEur?: number,
    deferIndexRebuild: boolean = false
  ): { success: boolean; reason?: string; promotedPlayer?: SimPlayer } {
    const org = this.ensureClubOrgInitialized(clubId);
    const academy = org.academyByClub[clubId];
    if (!academy) {
      return { success: false, reason: `Academy state not found for club ${clubId}.` };
    }

    const curDate = this.currentDate.toISOString().slice(0, 10);
    const res = YouthAcademyEngine.promoteAcademyPlayer({
      academy,
      playerId,
      dateStr: curDate,
      existingPlayers: this.players,
      weeklyWageEur,
    });

    if (!res.success || !res.promotedPlayer) {
      return res;
    }

    const promoted = res.promotedPlayer;
    PersonalityEngine.normalizePersonality(promoted, this._seed);
    const wage = Math.max(500, Math.round(promoted.wageWeeklyEur ?? weeklyWageEur ?? 1200));
    const curYear = parseInt(curDate.slice(0, 4), 10) || 2024;
    const endDate = `${curYear + 3}-06-30`;

    this._transferMarket.contracts.createContract({
      playerId: promoted.id,
      clubId,
      startDate: curDate,
      endDate,
      weeklyWageEur: wage,
      squadRole: 'YOUTH_PROSPECT',
      notes: 'Promoted from youth academy',
    });
    this._transferMarket.finances.updateWageCommitment(clubId, wage);
    this._playerById.set(promoted.id, promoted);
    this._competitionManager.registerPlayer(clubId, promoted);
    if (this._careerState) {
      const dyn = this.getOrInitializeClubDynamics(clubId);
      const squad = this.players.filter((p) => p.clubId === clubId && !p.isRetired);
      const lineup = this._humanLineups.get(clubId);
      DynamicsEngine.applyDynamicsEvent(dyn, squad, 'ACADEMY_PROMOTED', curDate, {
        eventKey: `acad_${promoted.id}`,
        summary: `${promoted.name} was promoted from the academy to the first team.`,
        affectedPlayerId: promoted.id,
        captainId: lineup?.captainId,
        viceCaptainId: lineup?.viceCaptainId,
      });
      if (clubId === this._careerState.humanManager.currentClubId) {
        LegacyAchievementsEngine.unlockAcademyPromotionMilestone({
          achievements: this._careerState.achievements,
          stintId: this._careerState.boardState?.stintId ?? null,
          clubId,
          season: this.currentSeason,
          date: curDate,
        });
      }
    }
    if (!deferIndexRebuild) {
      this._transferMarket.rebuildPlayerIndexes();
      const clubObj = this._clubById.get(clubId);
      if (clubObj) {
        this._transferMarket.registrations.autoRegisterSquad(
          clubObj.competitionId,
          this.currentSeason,
          clubId,
          this.players.filter((p) => p.clubId === clubId && !p.isRetired),
          curDate
        );
      }
    }

    return res;
  }

  private processCareerDailyTick(): void {
    const cs = this._careerState;
    if (!cs) return;
    const curDate = this.currentDate.toISOString().slice(0, 10);
    const monthKey = curDate.slice(0, 7);

    // 1. Weekly manager payroll & contract expiration check
    if (cs.humanManager.employmentStatus === 'EMPLOYED' && cs.activeContract) {
      ManagerContractEngine.processWeeklyPayroll(
        cs.activeContract,
        curDate,
        this._transferMarket.finances,
        cs.processedPayrollWeeks
      );

      if (curDate >= cs.activeContract.endDate) {
        const oldClubId = cs.humanManager.currentClubId!;
        const oldClub = this.clubs.find((c) => c.id === oldClubId);
        ManagerContractEngine.terminateContract(
          cs.activeContract,
          curDate,
          'CONTRACT_EXPIRED',
          this._transferMarket.finances,
          cs.processedEventKeys,
          cs.outstandingObligations
        );
        cs.contractHistory.unshift({ ...cs.activeContract });
        cs.activeContract = null;
        if (cs.boardState) {
          CareerHistoryTracker.closeActiveStint(cs.careerHistory, cs.boardState.stintId, curDate, 'CONTRACT_EXPIRED');
          cs.boardState = null;
        }
        this.setHumanControlled(oldClubId, false);
        this._humanLineups.delete(oldClubId);
        if (oldClub) {
          const rep = JobMarketEngine.createReplacementAIManager({
            club: oldClub,
            date: curDate,
            seedSuffix: `exp_${cs.careerHistory.length + 1}`,
            isCaretaker: true,
          });
          this.registerManager(rep.aiManager);
          cs.aiEmployments[oldClubId] = rep.employment;
        }
        cs.humanManager.employmentStatus = 'UNEMPLOYED';
        cs.humanManager.currentClubId = null;
        cs.humanManager.jobSecurity = null;
        InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
          eventKey: `ctr_exp_${oldClubId}_${curDate}`,
          category: 'CONTRACT_EXPIRY',
          date: curDate,
          title: `Contract Expired at ${oldClub?.name || oldClubId}`,
          content: `Your contract has expired and you are now a free agent.`,
          actionUrl: 'jobs',
          actionLabel: 'Browse Job Centre',
        });
      }
    }

    // 2. Monthly Board Evaluation (idempotent by evaluationId = eval_stintId_monthKey_MONTHLY)
    if (cs.humanManager.employmentStatus === 'EMPLOYED' && cs.boardState && cs.activeContract) {
      const evalId = `eval_${cs.boardState.stintId}_${monthKey}_MONTHLY`;
      const clubId = cs.boardState.clubId;
      const club = this.clubs.find((c) => c.id === clubId);
      const stint = cs.careerHistory.find((h) => h.stintId === cs.boardState!.stintId);
      if (club && !cs.boardState.completedEvaluationIds.includes(evalId) && curDate.endsWith('-01')) {
        const { record, shouldDismiss } = BoardEngine.evaluate({
          boardState: cs.boardState,
          evaluationId: evalId,
          date: curDate,
          type: 'MONTHLY',
          standings: this.getStandings(club.competitionId),
          recentFixtures: this.fixtures,
          clubFinances: this._transferMarket.finances.getFinances(clubId),
          managerWeeklyWageEur: cs.activeContract.weeklyWageEur,
          matchesManagedInStint: stint?.matchesManaged ?? 0,
          boardPatienceMultiplier: DifficultyConfigEngine.getModifiers(cs.difficulty).boardPatienceMultiplier,
        });

        if (record) {
          cs.humanManager.jobSecurity = record.jobSecurityAfter;
          if (record.jobSecurityAfter === 'UNDER_PRESSURE' || record.jobSecurityAfter === 'AT_RISK') {
            InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
              eventKey: `warn_${evalId}`,
              category: 'PERFORMANCE_WARNING',
              date: curDate,
              title: `Board Confidence Warning (${record.newConfidence}/100)`,
              content: record.summary,
              actionUrl: 'board',
              actionLabel: 'Open Board Room',
              priority: 'URGENT',
            });
          }

          if (shouldDismiss) {
            const sev = ManagerContractEngine.terminateContract(
              cs.activeContract,
              curDate,
              'DISMISSED',
              this._transferMarket.finances,
              cs.processedEventKeys,
              cs.outstandingObligations
            );
            cs.contractHistory.unshift({ ...cs.activeContract });
            cs.activeContract = null;
            CareerHistoryTracker.closeActiveStint(cs.careerHistory, cs.boardState.stintId, curDate, 'DISMISSED');
            cs.boardState = null;

            this.setHumanControlled(clubId, false);
            this._humanLineups.delete(clubId);
            const rep = JobMarketEngine.createReplacementAIManager({
              club,
              date: curDate,
              seedSuffix: `sack_${cs.careerHistory.length + 1}`,
              isCaretaker: true,
            });
            this.registerManager(rep.aiManager);
            cs.aiEmployments[clubId] = rep.employment;

            cs.humanManager.employmentStatus = 'UNEMPLOYED';
            cs.humanManager.currentClubId = null;
            cs.humanManager.jobSecurity = null;

            InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
              eventKey: `dismiss_${clubId}_${curDate}`,
              category: 'DISMISSAL',
              date: curDate,
              title: `Dismissed by ${club.name}`,
              content: `Following sustained poor results, the board has terminated your contract. Severance paid: €${sev.severancePaid.toLocaleString()}${sev.unpaidObligation > 0 ? ` (outstanding obligation recorded: €${sev.unpaidObligation.toLocaleString()})` : ''}.`,
              actionUrl: 'jobs',
              actionLabel: 'Browse Job Centre',
            });
          } else if (cs.boardState && cs.activeContract) {
            const ren = BoardEngine.createRenewalOfferIfEligible({
              boardState: cs.boardState,
              contractId: cs.activeContract.id,
              currentDate: curDate,
              contractEndDate: cs.activeContract.endDate,
              currentWageEur: cs.activeContract.weeklyWageEur,
            });
            if (ren) {
              InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
                eventKey: `ren_msg_${ren.id}`,
                category: 'RENEWAL_OFFER',
                date: curDate,
                title: `Contract Renewal Offer from ${club.name}`,
                content: `The board has offered a ${ren.durationYears}-year renewal at €${ren.weeklyWageEur.toLocaleString()}/week.`,
                actionUrl: 'board',
                actionLabel: 'Review Offer',
                priority: 'HIGH',
                decisionType: 'MANAGER_RENEWAL',
                operationId: ren.id,
                actionStatus: 'PENDING',
                mandatory: true,
                deadlineDate: ren.expiresDate,
              });
            }
          }
        }
      }
    }

    // 3. Job market & offer expiry processing
    const standingsByComp = new Map<string, StandingEntry[]>();
    for (const comp of this.competitions) {
      standingsByComp.set(comp.id, this.getStandings(comp.id));
    }
    const jm = JobMarketEngine.processMonthlyAIJobMarket({
      monthKey,
      currentDate: curDate,
      clubs: this.clubs,
      competitions: this.competitions,
      standingsByComp,
      humanClubId: cs.humanManager.currentClubId,
      aiEmployments: cs.aiEmployments,
      vacancies: cs.jobMarket.vacancies,
      applications: cs.jobMarket.applications,
      offers: cs.jobMarket.offers,
      lastVacancyCheckMonth: cs.jobMarket.lastVacancyCheckMonth,
    });
    cs.jobMarket.lastVacancyCheckMonth = jm.updatedMonthKey;
    for (const jo of cs.jobMarket.offers) {
      if (jo.status === 'PENDING' || jo.status === 'NEGOTIATING') {
        InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
          eventKey: `job_offer_${jo.id}`,
          category: 'JOB_OFFER',
          date: curDate,
          title: `Job Offer from ${jo.clubName}`,
          content: `${jo.clubName} has offered you a ${jo.durationYears}-year manager contract at €${jo.weeklyWageEur.toLocaleString()}/week.`,
          actionUrl: 'jobs',
          actionLabel: 'View Job Centre',
          priority: 'HIGH',
          decisionType: 'JOB_OFFER',
          operationId: jo.id,
          actionStatus: 'PENDING',
          mandatory: false,
          deadlineDate: jo.expiresDate,
        });
      }
    }
    for (const exp of jm.expiredOffers) {
      InboxEngine.resolveDecision(cs.inbox, exp.id, 'EXPIRED', curDate, 'EXPIRED');
      InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
        eventKey: `offer_exp_${exp.id}`,
        category: 'OFFER_EXPIRED',
        date: curDate,
        title: `Job Offer from ${exp.clubName} Expired`,
        content: `The contract offer from ${exp.clubName} expired on ${exp.expiresDate}.`,
        actionUrl: 'jobs',
        actionLabel: 'View Job Centre',
      });
    }
    InboxEngine.expireStaleDecisions(cs.inbox, curDate);

    // Dressing-room dynamics & morale daily tick for human club (and weekly for initialized AI clubs)
    if (cs.humanManager.currentClubId) {
      const hClubId = cs.humanManager.currentClubId;
      const dyn = this.getOrInitializeClubDynamics(hClubId);
      const squad = this.players.filter((p) => p.clubId === hClubId && !p.isRetired);
      const lineup = this._humanLineups.get(hClubId);
      DynamicsEngine.processDailyTick(dyn, squad, curDate, lineup?.captainId, lineup?.viceCaptainId);
      for (const p of squad) {
        MoraleEngine.processDailyTick(p, curDate, dyn.atmosphere);
      }
    }
    const dayNum = Number(curDate.slice(8, 10)) || 1;
    if (dayNum % 7 === 0 && cs.clubDynamics) {
      for (const [cid, dyn] of Object.entries(cs.clubDynamics)) {
        if (cid !== cs.humanManager.currentClubId) {
          const aiSquad = this.players.filter((p) => p.clubId === cid && !p.isRetired);
          DynamicsEngine.processDailyTick(dyn, aiSquad, curDate);
          for (const p of aiSquad) {
            MoraleEngine.processDailyTick(p, curDate, dyn.atmosphere);
          }
        }
      }
    }

    // S10.4: Evaluate player promises & generate contextual playing-time complaints
    if (cs.promises && cs.promises.length > 0) {
      const playersById = new Map(this.players.map((p) => [p.id, p]));
      const contractsByPlayerId = new Map<string, PlayerContract>();
      for (const p of this.players) {
        const c = this._transferMarket.contracts.getActiveContract(p.id);
        if (c) contractsByPlayerId.set(p.id, c);
      }
      const transferListed = new Set(this._transferMarket.getTransferListedPlayerIds());
      const loanedOut = new Set(
        this._transferMarket.loans.getAllActiveLoans().map((l) => l.playerId)
      );

      const resolvedPromises = PromiseEngine.evaluatePromises({
        promises: cs.promises,
        playersById,
        contractsByPlayerId,
        transferListedPlayerIds: transferListed,
        loanedOutPlayerIds: loanedOut,
        currentDate: curDate,
      });

      for (const { promise, newStatus } of resolvedPromises) {
        const pl = playersById.get(promise.playerId);
        if (newStatus === 'BROKEN' && pl && promise.clubId === cs.humanManager.currentClubId) {
          const dyn = this.getOrInitializeClubDynamics(promise.clubId);
          const clubSquad = this.players.filter((p) => p.clubId === promise.clubId && !p.isRetired);
          DynamicsEngine.applyDynamicsEvent(dyn, clubSquad, 'PROMISE_BROKEN', curDate, {
            eventKey: `dyn_prom_brk_${promise.id}`,
            summary: `${pl.name} is upset after a broken promise (${promise.title}).`,
            affectedPlayerId: pl.id,
          });
        }
        if (promise.clubId === cs.humanManager.currentClubId) {
          InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
            eventKey: `prom_res_${promise.id}_${newStatus}`,
            category: 'PROMISE_UPDATE',
            date: curDate,
            title: `Promise ${newStatus === 'FULFILLED' ? 'Fulfilled' : newStatus === 'BROKEN' ? 'Broken' : 'Cancelled'}: ${pl?.name ?? promise.playerId}`,
            content: `${promise.title} — ${promise.resolutionReason ?? newStatus}.`,
            actionUrl: 'squad',
            actionLabel: 'Open Squad',
            priority: newStatus === 'BROKEN' ? 'HIGH' : 'NORMAL',
          });
        }
      }
    }

    // Contextual playing-time complaint generation for human club (sparingly, max 1 per 14 days per player)
    if (cs.humanManager.currentClubId) {
      const hClubId = cs.humanManager.currentClubId;
      const monthTag = curDate.slice(0, 7);
      const hSquad = this.players.filter((p) => p.clubId === hClubId && !p.isRetired);
      for (const p of hSquad) {
        const pt = p.playingTimeStats;
        const hap = p.happiness;
        if (
          pt &&
          hap &&
          pt.eligibleFixtures >= 4 &&
          pt.consecutiveOmissions >= 3 &&
          hap.playingTimeSatisfaction < 45
        ) {
          const hasActiveProm = (cs.promises ?? []).some(
            (pr) => pr.playerId === p.id && pr.status === 'ACTIVE'
          );
          if (!hasActiveProm) {
            InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
              eventKey: `pt_complaint_${p.id}_${monthTag}`,
              category: 'PLAYER_COMPLAINT',
              date: curDate,
              title: `${p.name} Unhappy With Playing Time`,
              content: `${p.name} has requested a meeting regarding recent omissions (${pt.starts} starts in ${pt.eligibleFixtures} eligible matches).`,
              actionUrl: 'inbox',
              actionLabel: 'Respond to Player',
              priority: 'NORMAL',
              decisionType: 'PLAYER_COMPLAINT',
              operationId: `pt_complaint_${p.id}_${monthTag}`,
              actionStatus: 'PENDING',
              mandatory: false,
              metadata: {
                playerId: p.id,
                playerName: p.name,
                clubId: hClubId,
                complaintType: 'PLAYING_TIME',
              },
            });
          }
        }
      }
    }
  }

  /**
   * Returns all SCHEDULED fixtures involving a human-controlled club
   * whose scheduled date is on or before referenceDate (YYYY-MM-DD), sorted chronologically.
   */
  public findDueHumanFixtures(referenceDate: Date = this.currentDate): Fixture[] {
    if (this._humanClubs.size === 0) return [];
    const refStr = referenceDate.toISOString().slice(0, 10);
    return this.fixtures
      .filter((f) => {
        if (f.status !== 'SCHEDULED') return false;
        if (!this.isHumanControlled(f.homeClubId) && !this.isHumanControlled(f.awayClubId)) return false;
        const dateStr = f.scheduledDate instanceof Date
          ? f.scheduledDate.toISOString().slice(0, 10)
          : String(f.scheduledDate).slice(0, 10);
        return dateStr <= refStr;
      })
      .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
  }

  /**
   * Advances simulation by exactly one calendar day.
   * Simulates player recovery, AI manager decisions, and scheduled fixtures.
   * When options.humanMatchPolicy === 'SKIP_HUMAN_FIXTURES', fixtures involving
   * human-controlled clubs remain SCHEDULED so the manager can prepare and play them.
   */
  public async advanceDay(options?: {
    humanMatchPolicy?: 'SIMULATE_ALL' | 'SKIP_HUMAN_FIXTURES';
  }): Promise<DayAdvanceResult> {
    if (
      this._indexedFixtureCount !== this.fixtures.length ||
      this._indexedClubCount !== this.clubs.length ||
      this._indexedPlayerCount !== this.players.length
    ) {
      this.rebuildWorldIndexes();
    }
    const humanMatchPolicy = options?.humanMatchPolicy ?? 'SIMULATE_ALL';
    const previousSeason = this.currentSeason;
    const clubMedicalBonusPct = new Map<string, number>();
    const clubScoutingBonusPct = new Map<string, number>();
    if (this._clubOrgState) {
      for (const cid of Object.keys(this._clubOrgState.infrastructureByClub)) {
        const infra = this._clubOrgState.infrastructureByClub[cid];
        const staff = this._clubOrgState.staffByClub[cid] ?? [];
        const effects = StaffEngine.computeStaffEffects(staff, infra);
        const medFacilityPct = Math.max(0, (infra.medicalFacilities - 50) * 0.2);
        const combinedMedPct = Math.min(25, medFacilityPct + effects.injuryRecoveryReductionPct);
        if (combinedMedPct > 0) clubMedicalBonusPct.set(cid, combinedMedPct);

        const scoutNetPct = Math.max(0, (infra.scoutingNetworkLevel - 50) * 0.4);
        const combinedScoutPct = Math.min(40, scoutNetPct);
        if (combinedScoutPct > 0) clubScoutingBonusPct.set(cid, combinedScoutPct);
      }
    }

    const nextDateKey = new Date(this._calendar.currentDate.getTime() + 86_400_000).toISOString().slice(0, 10);
    const dayResult = this._calendar.advanceDay(this.fixtures, this.players, {
      clubMedicalBonusPct,
      preIndexedFixturesToday: this._fixturesByDateKey.get(nextDateKey) ?? [],
    });

    // Advance transfer market state (loans, contract expiries, negotiations, AI recruitment)
    const isWindowOpen = this._calendar.seasonCalendar.isTransferWindowOpen(this.currentDate, this.currentSeason);
    const isDeadline = this._calendar.seasonCalendar.isDeadlineDay(this.currentDate, this.currentSeason);
    const marketReport = this._transferMarket.processDay(
      this.currentDate,
      this.currentSeason,
      isWindowOpen,
      isDeadline,
      clubScoutingBonusPct
    );
    this.lastMarketReport = marketReport;
    if (this._careerState) {
      const curDateStr = this.currentDate.toISOString().slice(0, 10);
      const humanClubId = this._careerState.humanManager.currentClubId;
      if (humanClubId) {
        const allOffers = this._transferMarket.negotiations.getAllActiveOffers();
        for (const offer of allOffers) {
          const isIncoming = offer.sellingClubId === humanClubId && offer.status === 'OFFER_SUBMITTED';
          const isCounter = offer.buyingClubId === humanClubId && offer.status === 'COUNTER_OFFER';
          if (!isIncoming && !isCounter) continue;
          const player = this._playerById.get(offer.playerId);
          const otherClub = this._clubById.get(
            isIncoming ? offer.buyingClubId : offer.sellingClubId
          );
          const isLoan = offer.type === 'LOAN';
          InboxEngine.addMessage(this._careerState.inbox, this._careerState.processedEventKeys, {
            eventKey: `${isIncoming ? 'tr_in' : 'tr_ctr'}_${offer.id}_r${offer.round}`,
            category: isLoan ? 'LOAN_OFFER' : 'TRANSFER_OFFER',
            date: curDateStr,
            title: isIncoming
              ? `Incoming ${isLoan ? 'Loan' : 'Transfer'} Offer for ${player?.name ?? offer.playerId}`
              : `Counter-Offer for ${player?.name ?? offer.playerId}`,
            content: isIncoming
              ? `${otherClub?.name ?? offer.buyingClubId} submitted a ${isLoan ? 'loan' : 'transfer'} offer (${offer.offeredFeeEur ? `€${offer.offeredFeeEur.toLocaleString()}` : 'Loan terms'}).`
              : `${otherClub?.name ?? offer.sellingClubId} countered at €${(offer.counterOfferFeeEur ?? offer.offeredFeeEur).toLocaleString()}.`,
            actionUrl: 'transfers',
            actionLabel: 'Open Transfers',
            priority: isDeadline ? 'URGENT' : 'HIGH',
            decisionType: isIncoming
              ? (isLoan ? 'LOAN_INCOMING' : 'TRANSFER_INCOMING')
              : (isLoan ? 'LOAN_COUNTER' : 'TRANSFER_COUNTER'),
            operationId: offer.id,
            actionStatus: 'PENDING',
            mandatory: isDeadline,
            metadata: {
              playerId: offer.playerId,
              playerName: player?.name,
              clubId: otherClub?.id,
              clubName: otherClub?.name,
              offeredFeeEur: offer.offeredFeeEur,
              counterOfferFeeEur: offer.counterOfferFeeEur,
              loanDurationMonths: offer.loanDurationMonths,
            },
          });
        }
      }
      InboxEngine.expireStaleDecisions(this._careerState.inbox, curDateStr);
    }
    if (
      marketReport.expiredContractsCount > 0 ||
      marketReport.completedTransfers.length > 0 ||
      (marketReport.freeAgentSigningsCount ?? 0) > 0 ||
      marketReport.returnedLoansCount > 0
    ) {
      this._competitionManager.syncPlayerRosters(this.players);
      if (
        marketReport.completedTransfers.length > 0 ||
        (marketReport.freeAgentSigningsCount ?? 0) > 0 ||
        marketReport.returnedLoansCount > 0
      ) {
        const regDate = this.currentDate.toISOString().slice(0, 10);
        const affectedClubIds = new Set<string>();
        for (const tr of marketReport.completedTransfers) {
          affectedClubIds.add(tr.toClubId);
        }
        if ((marketReport.freeAgentSigningsCount ?? 0) > 0 || marketReport.returnedLoansCount > 0) {
          for (const c of this.clubs) affectedClubIds.add(c.id);
        }
        for (const cid of affectedClubIds) {
          if (this.isHumanControlled(cid)) continue;
          const club = this._clubById.get(cid);
          if (!club) continue;
          this._transferMarket.registrations.autoRegisterSquad(
            club.competitionId,
            this.currentSeason,
            cid,
            this._competitionManager.getPlayersForClub(cid),
            regDate
          );
        }
      }
    }

    const todayMatchIds =
      dayResult.isMatchday && dayResult.fixturesToday.length > 0
        ? dayResult.fixturesToday.map((f) => f.id)
        : [];
    await this.prefetchDailyFinancialIdempotencyKeys(todayMatchIds);

    if (dayResult.isMatchday && dayResult.fixturesToday.length > 0) {
      for (let i = 0; i < dayResult.fixturesToday.length; i++) {
        const fixture = dayResult.fixturesToday[i];

        // 1. Skip if not scheduled (already completed, abandoned, postponed, or cancelled)
        if (fixture.status !== 'SCHEDULED') {
          continue;
        }

        // 1b. S9.2: In human-interactive progression mode, never auto-simulate human fixtures
        if (
          humanMatchPolicy === 'SKIP_HUMAN_FIXTURES' &&
          (this.isHumanControlled(fixture.homeClubId) || this.isHumanControlled(fixture.awayClubId))
        ) {
          continue;
        }

        // 2. Fetch authoritative eligible players for both clubs (no synthetic fallback in production)
        const matchDateStr = fixture.scheduledDate instanceof Date
          ? fixture.scheduledDate.toISOString().split('T')[0]
          : String(fixture.scheduledDate).split('T')[0];

        let homePlayers = this.getEligiblePlayersForMatch(
          fixture.homeClubId,
          fixture.competitionId,
          fixture.season || this.currentSeason,
          matchDateStr
        );
        let awayPlayers = this.getEligiblePlayersForMatch(
          fixture.awayClubId,
          fixture.competitionId,
          fixture.season || this.currentSeason,
          matchDateStr
        );

        if (this._allowSyntheticMatchdayFallback) {
          if (homePlayers.length < 11) {
            homePlayers = this.getOrGenerateLineup(fixture.homeClubId, fixture.id, fixture.competitionId);
          }
          if (awayPlayers.length < 11) {
            awayPlayers = this.getOrGenerateLineup(fixture.awayClubId, fixture.id, fixture.competitionId);
          }
        }

        if ((homePlayers.length < 11 || awayPlayers.length < 11) && !this._allowSyntheticMatchdayFallback) {
          // Attempt legitimate AI loan recall + academy promotion recovery before postponing
          for (const cid of [fixture.homeClubId, fixture.awayClubId]) {
            const curLen = cid === fixture.homeClubId ? homePlayers.length : awayPlayers.length;
            if (curLen >= 11 || this.isHumanControlled(cid)) continue;

            // 1. Permitted loan recall if club has fit players out on loan
            const activeLoansOut = this._transferMarket.loans
              .getAllActiveLoans()
              .filter((l) => l.parentClubId === cid);
            for (const loan of activeLoansOut) {
              const loanedPlayer = this._playerById.get(loan.playerId);
              if (
                loanedPlayer &&
                !loanedPlayer.isRetired &&
                !loanedPlayer.isInjured &&
                !loanedPlayer.activeInjury &&
                !loanedPlayer.isSuspended &&
                (loanedPlayer.suspensionMatchesRemaining ?? 0) <= 0
              ) {
                try {
                  this._transferMarket.loans.recallLoan(
                    loan.id,
                    loanedPlayer,
                    this._transferMarket.finances,
                    this._transferMarket.contracts
                  );
                  this._competitionManager.syncPlayerRosters(this.players);
                  break;
                } catch {
                  // recall not permitted under loan terms; continue to academy promotion
                }
              }
            }

            // 2. Academy promotion (allowing minimum youth wage when critically short < 11)
            const ac = this._clubOrgState?.academyByClub[cid];
            if (ac) {
              const cands = YouthAcademyEngine.selectAiPromotionCandidates({
                academy: ac,
                clubSquad: this._competitionManager.getPlayersForClub(cid),
                dateStr: matchDateStr,
                season: this.currentSeason,
                canAffordWage: (w) =>
                  this._transferMarket.finances.canAffordWage(cid, w).canAfford ||
                  (w <= 1500 && (this._clubById.get(cid)?.balanceEur ?? 0) > 0),
                maxPromotionsPerSeason: 5,
              });
              for (const cand of cands) {
                this.promoteAcademyPlayerToFirstTeam(cid, cand.playerId, cand.weeklyWageEur);
              }
            }

            // Ensure newly recalled/promoted players are registered for competition
            const clubObj = this._clubById.get(cid);
            if (clubObj) {
              this._transferMarket.registrations.autoRegisterSquad(
                clubObj.competitionId,
                this.currentSeason,
                cid,
                this._competitionManager.getPlayersForClub(cid),
                matchDateStr
              );
            }
          }
          homePlayers = this.getEligiblePlayersForMatch(
            fixture.homeClubId,
            fixture.competitionId,
            fixture.season || this.currentSeason,
            matchDateStr
          );
          awayPlayers = this.getEligiblePlayersForMatch(
            fixture.awayClubId,
            fixture.competitionId,
            fixture.season || this.currentSeason,
            matchDateStr
          );
        }

        if (homePlayers.length < 11 || awayPlayers.length < 11) {
          const shortClubId = homePlayers.length < 11 ? fixture.homeClubId : fixture.awayClubId;
          const shortCount = Math.min(homePlayers.length, awayPlayers.length);
          const reason = `INSUFFICIENT_ELIGIBLE_SQUAD: Club ${shortClubId} has only ${shortCount}/11 eligible players for ${fixture.competitionId}`;
          const reschedCount = (fixture as any).rescheduledCount || 0;
          const schedule = this._calendar.seasonCalendar.getSeasonSchedule(this.currentSeason);
          const nextDate = new Date(this.currentDate.getTime() + 14 * 86400000);
          if (reschedCount < 2 && nextDate.getTime() <= schedule.leagueConclusionDate.getTime()) {
            (fixture as any).rescheduledCount = reschedCount + 1;
            this.rescheduleFixtureDate(fixture, nextDate.toISOString().split('T')[0]);
            fixture.status = 'SCHEDULED';
            fixture.postponedReason = reason;
          } else {
            fixture.status = 'POSTPONED';
            fixture.postponedReason = reason;
          }
          if (this.blockedFixtures.length < 200) {
            this.blockedFixtures.push({
              fixtureId: fixture.id,
              competitionId: fixture.competitionId,
              season: fixture.season || this.currentSeason,
              date: matchDateStr,
              homeClubId: fixture.homeClubId,
              awayClubId: fixture.awayClubId,
              reason,
            });
          }
          continue;
        }

        const homeClub = this._clubById.get(fixture.homeClubId);
        const awayClub = this._clubById.get(fixture.awayClubId);

        // 3. Prepare Home Lineup (protect human manager choice)
        let homeLineup: TeamLineup;
        const homeManager = this.getManager(fixture.homeClubId);

        if (this.isHumanControlled(fixture.homeClubId) && this._humanLineups.has(fixture.homeClubId)) {
          // Strictly protect human player's team selection & tactical instructions
          homeLineup = this._humanLineups.get(fixture.homeClubId)!;
        } else if (homeManager) {
          const congestion = RecoveryEngine.checkCongestion(
            fixture.homeClubId,
            new Date(fixture.scheduledDate),
            this.fixtures
          );
          const context: TacticalDecisionContext = {
            competitionId: fixture.competitionId,
            isHome: true,
            opponentClubId: fixture.awayClubId,
            opponentReputation: awayClub?.reputation,
            ownReputation: homeClub?.reputation,
            fixtureImportance: 'NORMAL',
          };
          const { lineup } = homeManager.prepareMatchSelection(homePlayers, context, congestion);
          homeLineup = lineup;
        } else {
          homeLineup = {
            clubId: fixture.homeClubId,
            clubName: homeClub?.name || 'Home Team',
            tactics: {
              formation: '4-3-3',
              mentality: 'BALANCED',
              tempo: 'NORMAL',
              pressingIntensity: 'BALANCED',
            },
            starters: homePlayers.slice(0, 11),
            substitutes: homePlayers.slice(11, 16),
          };
        }

        // 4. Prepare Away Lineup (protect human manager choice)
        let awayLineup: TeamLineup;
        const awayManager = this.getManager(fixture.awayClubId);

        if (this.isHumanControlled(fixture.awayClubId) && this._humanLineups.has(fixture.awayClubId)) {
          awayLineup = this._humanLineups.get(fixture.awayClubId)!;
        } else if (awayManager) {
          const congestion = RecoveryEngine.checkCongestion(
            fixture.awayClubId,
            new Date(fixture.scheduledDate),
            this.fixtures
          );
          const context: TacticalDecisionContext = {
            competitionId: fixture.competitionId,
            isHome: false,
            opponentClubId: fixture.homeClubId,
            opponentReputation: homeClub?.reputation,
            ownReputation: awayClub?.reputation,
            fixtureImportance: 'NORMAL',
          };
          const { lineup } = awayManager.prepareMatchSelection(awayPlayers, context, congestion);
          awayLineup = lineup;
        } else {
          awayLineup = {
            clubId: fixture.awayClubId,
            clubName: awayClub?.name || 'Away Team',
            tactics: {
              formation: '4-3-3',
              mentality: 'BALANCED',
              tempo: 'NORMAL',
              pressingIntensity: 'BALANCED',
            },
            starters: awayPlayers.slice(0, 11),
            substitutes: awayPlayers.slice(11, 16),
          };
        }

        // 5. Setup Match Simulation Options with AI Manager in-match substitution deciders
        const matchOptions: MatchSimulationOptions = {
          homeSubDecider:
            homeManager && !this.isHumanControlled(fixture.homeClubId)
              ? snapshot => homeManager.makeSubstitutionDecision(snapshot)
              : undefined,
          awaySubDecider:
            awayManager && !this.isHumanControlled(fixture.awayClubId)
              ? snapshot => awayManager.makeSubstitutionDecision(snapshot)
              : undefined,
          maxSubs: 5,
        };

        // Deterministic fixture seed derived from world seed + fixture properties
        const fixtureSeed = (this._seed + i * 1013 + fixture.round * 37) >>> 0;

        const matchResult = this._competitionManager.simulateFixtureWithLineups(
          fixture,
          homeLineup,
          awayLineup,
          fixtureSeed,
          matchOptions
        );

        // 6. Post-match updates: disciplinary tracking, condition updates, suspensions, injuries
        if (matchResult) {
          this.legalMatchesCount++;
          const participatingIds = new Set([
            ...homeLineup.starters,
            ...homeLineup.substitutes,
            ...awayLineup.starters,
            ...awayLineup.substitutes,
          ].map(p => p.id));

          // 1. Decrement suspension count for players of these clubs who sat out the match
          // Must inspect the FULL club squads (not just eligible homePlayers/awayPlayers),
          // otherwise suspended players are excluded before serveSuspensionsForFixture sees them!
          const distinctClubPlayers = Array.from(new Set([...homePlayers, ...awayPlayers]));
          const fullClubSquads = Array.from(new Set([
            ...this._competitionManager.getPlayersForClub(fixture.homeClubId),
            ...this._competitionManager.getPlayersForClub(fixture.awayClubId),
          ]));
          DisciplinaryEngine.serveSuspensionsForFixture(
            fixture,
            participatingIds,
            fullClubSquads
          );

          // 2. Fast lookup map for participating match players
          const matchPlayersMap = new Map<string, SimPlayer>();
          for (const p of homePlayers) matchPlayersMap.set(p.id, p);
          for (const p of awayPlayers) matchPlayersMap.set(p.id, p);

          const matchDateStr = fixture.scheduledDate instanceof Date
            ? fixture.scheduledDate.toISOString().split('T')[0]
            : String(fixture.scheduledDate).split('T')[0];

          // 3. Record disciplinary cards and suspensions from match events
          DisciplinaryEngine.recordMatchDisciplinaryEvents(
            distinctClubPlayers,
            fixture,
            matchResult.events,
            {
              matchDate: matchDateStr,
              seed: fixtureSeed,
            }
          );

          // 4. Process injuries from match
          for (const ev of matchResult.events) {
            if (ev.type === 'INJURY') {
              const player = matchPlayersMap.get(ev.primaryPlayerId);
              if (player) {
                InjuryEngine.generateMatchInjury(player, {
                  eventMinute: ev.minute,
                  matchDate: matchDateStr,
                  seed: fixtureSeed + ev.minute,
                  detail: ev.detail,
                });
              }
            }
          }

          // 4b. S4: Apply match XP & progression for participating players
          const goalsByPlayer = new Map<string, number>();
          const cardsByPlayer = new Map<string, { yellow: number; red: number }>();
          const subbedInMinute = new Map<string, number>();
          const subbedOutMinute = new Map<string, number>();

          for (const ev of matchResult.events) {
            if (ev.type === 'GOAL' || ev.type === 'PENALTY_GOAL') {
              goalsByPlayer.set(ev.primaryPlayerId, (goalsByPlayer.get(ev.primaryPlayerId) || 0) + 1);
            } else if (ev.type === 'YELLOW_CARD') {
              const c = cardsByPlayer.get(ev.primaryPlayerId) || { yellow: 0, red: 0 };
              c.yellow++;
              cardsByPlayer.set(ev.primaryPlayerId, c);
            } else if (ev.type === 'RED_CARD') {
              const c = cardsByPlayer.get(ev.primaryPlayerId) || { yellow: 0, red: 0 };
              c.red++;
              cardsByPlayer.set(ev.primaryPlayerId, c);
            } else if (ev.type === 'SUBSTITUTION') {
              if (ev.primaryPlayerId) subbedOutMinute.set(ev.primaryPlayerId, ev.minute);
              if (ev.secondaryPlayerId) subbedInMinute.set(ev.secondaryPlayerId, ev.minute);
            }
          }

          const homeWin = matchResult.stats.homeScore > matchResult.stats.awayScore;
          const awayWin = matchResult.stats.awayScore > matchResult.stats.homeScore;
          const buildPerf = (
            p: SimPlayer,
            isStarter: boolean,
            minutesPlayed: number,
            rating: number,
            goals: number,
            cards: { yellow: number; red: number }
          ) => ({
            playerId: p.id,
            playerName: p.name,
            clubId: p.clubId || '',
            position: p.primaryPosition,
            isStarter,
            minutesPlayed,
            rating,
            goals,
            assists: 0,
            shots: goals,
            shotsOnTarget: goals,
            keyPasses: 0,
            passesAttempted: 0,
            passesCompleted: 0,
            tackles: 0,
            interceptions: 0,
            clearances: 0,
            saves: 0,
            foulsCommitted: cards.yellow + cards.red,
            foulsSuffered: 0,
            yellowCards: cards.yellow,
            redCards: cards.red,
            offsides: 0,
            conditionStart: p.condition,
            conditionEnd: p.condition,
          });

          const applyLineupProgression = (starters: SimPlayer[], isWinner: boolean) => {
            for (const sp of starters) {
              if (sp.isRetired || sp.id.includes('_gen_')) continue;
              const minutesPlayed = subbedOutMinute.get(sp.id) ?? 90;
              if (minutesPlayed <= 0) continue;
              const goals = goalsByPlayer.get(sp.id) || 0;
              const cards = cardsByPlayer.get(sp.id) || { yellow: 0, red: 0 };
              const rating = Math.max(
                5.0,
                Math.min(9.5, 6.4 + (isWinner ? 0.4 : 0) + goals * 0.5 - cards.yellow * 0.25 - cards.red * 0.8)
              );
              PlayerProgressionEngine.applyMatchProgression(
                sp,
                buildPerf(sp, true, minutesPlayed, rating, goals, cards),
                { matchDate: matchDateStr, seed: fixtureSeed }
              );
            }
          };

          applyLineupProgression(homeLineup.starters, homeWin);
          applyLineupProgression(awayLineup.starters, awayWin);
          const batchPerformances: Array<ReturnType<typeof buildPerf>> = [];
          for (const sp of homeLineup.starters) {
            const minutesPlayed = subbedOutMinute.get(sp.id) ?? 90;
            if (minutesPlayed <= 0) continue;
            const goals = goalsByPlayer.get(sp.id) || 0;
            const cards = cardsByPlayer.get(sp.id) || { yellow: 0, red: 0 };
            const rating = Math.max(5.0, Math.min(9.5, 6.4 + (homeWin ? 0.4 : 0) + goals * 0.5 - cards.yellow * 0.25 - cards.red * 0.8));
            batchPerformances.push(buildPerf(sp, true, minutesPlayed, rating, goals, cards));
          }
          for (const sp of awayLineup.starters) {
            const minutesPlayed = subbedOutMinute.get(sp.id) ?? 90;
            if (minutesPlayed <= 0) continue;
            const goals = goalsByPlayer.get(sp.id) || 0;
            const cards = cardsByPlayer.get(sp.id) || { yellow: 0, red: 0 };
            const rating = Math.max(5.0, Math.min(9.5, 6.4 + (awayWin ? 0.4 : 0) + goals * 0.5 - cards.yellow * 0.25 - cards.red * 0.8));
            batchPerformances.push(buildPerf(sp, true, minutesPlayed, rating, goals, cards));
          }
          for (const [subId, minIn] of subbedInMinute.entries()) {
            const subPlayer = matchPlayersMap.get(subId);
            if (!subPlayer || subPlayer.isRetired || subPlayer.id.includes('_gen_')) continue;
            const minutesPlayed = Math.max(1, 90 - minIn);
            const goals = goalsByPlayer.get(subId) || 0;
            const rating = Math.max(5.0, Math.min(9.5, 6.3 + goals * 0.5));
            const perf = buildPerf(subPlayer, false, minutesPlayed, rating, goals, { yellow: 0, red: 0 });
            batchPerformances.push(perf);
            PlayerProgressionEngine.applyMatchProgression(
              subPlayer,
              perf,
              { matchDate: matchDateStr, seed: fixtureSeed }
            );
          }

          // 4c. S9.3: Shared canonical morale update
          const homeSquadForMatch = this._competitionManager.getPlayersForClub(fixture.homeClubId);
          const awaySquadForMatch = this._competitionManager.getPlayersForClub(fixture.awayClubId);
          PostMatchConsequenceEngine.applyMatchMorale({
            fixture,
            homeScore: matchResult.stats.homeScore,
            awayScore: matchResult.stats.awayScore,
            homeSquad: homeSquadForMatch,
            awaySquad: awaySquadForMatch,
            performances: batchPerformances,
          });
          const contractsMap = new Map<string, PlayerContract>();
          for (const pl of [...homeSquadForMatch, ...awaySquadForMatch]) {
            const c = this._transferMarket.contracts.getActiveContract(pl.id);
            if (c) contractsMap.set(pl.id, c);
          }
          PromiseEngine.recordFixturePlayingTime({
            fixture,
            squad: [...homeSquadForMatch, ...awaySquadForMatch],
            performances: batchPerformances,
            contractsByPlayerId: contractsMap,
            currentDate: matchDateStr,
          });

          // 5. Attribute match to active career stint if applicable
          this.recordCompletedMatchForCareer(
            fixture.id,
            fixture.homeClubId,
            fixture.awayClubId,
            matchResult.stats.homeScore,
            matchResult.stats.awayScore
          );

          // 6. Phase 8: Matchday gate receipts for initialized/human home clubs
          if (this._clubOrgState && homeClub && this._clubOrgState.stadiumOpsByClub[homeClub.id]) {
            const comp = this.competitions.find((c) => c.id === fixture.competitionId);
            OrganizationFinanceEngine.processMatchdayGateReceipts(
              fixture,
              homeClub,
              awayClub,
              comp,
              this._clubOrgState.stadiumOpsByClub[homeClub.id],
              this._transferMarket.finances,
              this._clubOrgState.idempotency,
              matchDateStr,
              this._durableIdempotencyGuard
            );
          }
        }
      }
    }

    this.processCareerDailyTick();
    this.processClubOrgDailyTick();

    if (this.currentSeason !== previousSeason) {
      this.transitionSeason(previousSeason, this.currentSeason);
    }

    this.syncClubFinancesToWorldClubs();
    return dayResult;
  }

  /**
   * Advances day by day until the next matchday with scheduled matches is reached.
   * When options.humanMatchPolicy === 'SKIP_HUMAN_FIXTURES', stops on the earliest day
   * where a human-controlled club has a due SCHEDULED fixture without simulating it.
   */
  public async advanceToNextMatchday(
    maxDaysAhead: number = 60,
    options?: {
      humanMatchPolicy?: 'SIMULATE_ALL' | 'SKIP_HUMAN_FIXTURES';
    }
  ): Promise<{
    daysAdvanced: number;
    result: DayAdvanceResult | null;
    stoppedForHumanMatchday?: boolean;
    dueFixtureId?: string | null;
  }> {
    const humanMatchPolicy = options?.humanMatchPolicy ?? 'SIMULATE_ALL';
    let daysAdvanced = 0;
    let lastResult: DayAdvanceResult | null = null;

    if (humanMatchPolicy === 'SKIP_HUMAN_FIXTURES') {
      const alreadyDue = this.findDueHumanFixtures();
      if (alreadyDue.length > 0) {
        return {
          daysAdvanced: 0,
          result: null,
          stoppedForHumanMatchday: true,
          dueFixtureId: alreadyDue[0].id,
        };
      }
    }

    while (daysAdvanced < maxDaysAhead) {
      const result = await this.advanceDay({ humanMatchPolicy });
      daysAdvanced++;
      lastResult = result;

      if (humanMatchPolicy === 'SKIP_HUMAN_FIXTURES') {
        const due = this.findDueHumanFixtures();
        if (due.length > 0) {
          return {
            daysAdvanced,
            result,
            stoppedForHumanMatchday: true,
            dueFixtureId: due[0].id,
          };
        }
        if (
          this._careerState &&
          InboxEngine.findMandatoryBlockingDecisions(
            this._careerState.inbox,
            this.currentDate.toISOString().slice(0, 10)
          ).length > 0
        ) {
          return {
            daysAdvanced,
            result,
            stoppedForHumanMatchday: false,
            dueFixtureId: null,
          };
        }
      } else if (result.isMatchday && result.fixturesToday.length > 0) {
        return { daysAdvanced, result };
      }
    }

    return { daysAdvanced, result: lastResult };
  }

  /**
   * Canonical, idempotent, atomic season-transition operation.
   * Finalizes previousSeason standings/champions, executes promotion/relegation,
   * resets league tables for nextSeason, generates nextSeason fixtures, and records
   * seasonal career attribution.
   */
  public transitionSeason(
    previousSeason: string,
    nextSeason: string
  ): {
    season: string;
    championClubId: string;
    transitions: PromotionRelegationTransition[];
    alreadyTransitioned?: boolean;
    skippedReason?: string;
  } {
    if (
      this._indexedFixtureCount !== this.fixtures.length ||
      this._indexedClubCount !== this.clubs.length ||
      this._indexedPlayerCount !== this.players.length
    ) {
      this.rebuildWorldIndexes();
    }
    // 1. Idempotency guard (persisted + legacy save compatibility)
    if (this.completedSeasonTransitions.includes(previousSeason)) {
      return {
        season: previousSeason,
        championClubId: '',
        transitions: [],
        alreadyTransitioned: true,
      };
    }

    const legacyHasTransition = this.completedTransitions.some(t => t.season === previousSeason);
    const legacyHasNextFixtures = this.fixtures.some(f => f.season === nextSeason);
    if (legacyHasTransition && legacyHasNextFixtures) {
      this.completedSeasonTransitions.push(previousSeason);
      return {
        season: previousSeason,
        championClubId: '',
        transitions: [],
        alreadyTransitioned: true,
      };
    }

    // 2. Unfinished human-controlled fixture guard
    const unfinishedHumanFixtures = this.fixtures.filter(
      f =>
        f.season === previousSeason &&
        f.status === 'SCHEDULED' &&
        (this.isHumanControlled(f.homeClubId) || this.isHumanControlled(f.awayClubId))
    );
    if (unfinishedHumanFixtures.length > 0) {
      return {
        season: previousSeason,
        championClubId: '',
        transitions: [],
        skippedReason: 'UNFINISHED_HUMAN_FIXTURES',
      };
    }

    // 3. Atomic rollback snapshot before mutating world state
    const prevClubCompetitions = new Map(this.clubs.map(c => [c.id, c.competitionId]));
    const prevFixturesLen = this.fixtures.length;
    const prevTransitionsLen = this.completedTransitions.length;
    const prevSeasonTransitionsLen = this.completedSeasonTransitions.length;
    const prevPrngState = typeof (this._prng as any).getState === 'function' ? (this._prng as any).getState() : null;
    const prevCareerState = this._careerState ? structuredClone(this._careerState) : null;
    const prevFinancesSnapshot = this._transferMarket.finances.serialize();
    const prevOrgProfiles = this._clubOrgState
      ? structuredClone(this._clubOrgState.financialProfilesByClub)
      : null;

    try {
      // Determine primary champion
      const tier1Comp =
        this.competitions.find(c => {
          if (c.tier !== 1 || c.format !== 'LEAGUE') return false;
          const s = this.getStandings(c.id);
          return s.some(entry => entry.played > 0);
        }) || this.competitions.find(c => c.tier === 1 && c.format === 'LEAGUE');

      let championClubId = '';
      if (tier1Comp) {
        const standings = this.getStandings(tier1Comp.id);
        if (standings.length > 0) {
          championClubId = standings[0].clubId;
        }
      }

      // Snapshot final league standings before promotion/relegation & table reset
      const finalStandingsByComp = new Map<string, ReturnType<FootballWorld['getStandings']>>();
      for (const comp of this.competitions) {
        if (comp.format === 'LEAGUE') {
          finalStandingsByComp.set(comp.id, this.getStandings(comp.id));
        }
      }

      // Execute Promotion and Relegation across linked tiers
      const transitions: PromotionRelegationTransition[] = [];
      const tier1Comps = this.competitions.filter(c => c.tier === 1 && c.format === 'LEAGUE');
      const tier2Comps = this.competitions.filter(c => c.tier === 2 && c.format === 'LEAGUE');

      for (const t1 of tier1Comps) {
        const matchingT2 = tier2Comps.find(t2 => t2.country === t1.country);
        if (matchingT2) {
          const table1 = this._competitionManager.getLeagueTable(t1.id);
          const table2 = this._competitionManager.getLeagueTable(matchingT2.id);
          if (table1 && table2) {
            const trans = PromotionRelegationManager.executeTransition(
              previousSeason,
              table1,
              table2,
              this.clubs
            );
            transitions.push(trans);
            this.completedTransitions.push(trans);
          }
        }
      }

      // Reset league tables for nextSeason using updated club memberships
      this._competitionManager.resetLeagueTablesForNewSeason(this.clubs);

      // Generate next season's league fixtures (avoiding duplicates)
      const nextSeasonExistingComps = new Set(
        (this._fixturesBySeason.get(nextSeason) ?? []).map(f => f.competitionId)
      );
      const clubIdsByComp = new Map<string, string[]>();
      for (const c of this.clubs) {
        let arr = clubIdsByComp.get(c.competitionId);
        if (!arr) {
          arr = [];
          clubIdsByComp.set(c.competitionId, arr);
        }
        arr.push(c.id);
      }

      for (const comp of this.competitions) {
        if (comp.format === 'LEAGUE') {
          if (nextSeasonExistingComps.has(comp.id)) continue;

          const compClubs = clubIdsByComp.get(comp.id) ?? [];
          if (compClubs.length >= 2) {
            const nextFixtures = RoundRobinGenerator.generateDoubleRoundRobin(
              comp.id,
              nextSeason,
              compClubs,
              this._calendar.seasonCalendar,
              { seed: this._seed }
            );
            for (let fi = 0; fi < nextFixtures.length; fi++) {
              this.fixtures.push(nextFixtures[fi]);
              this.indexFixture(nextFixtures[fi]);
            }
          }
        }
      }

      // S5: Award seasonal prize money, apply promotion/relegation financial & budget adjustments,
      // and reset seasonal transfer counters.
      this.applySeasonTransitionFinancials(previousSeason, finalStandingsByComp, transitions);

      // S4: Apply annual aging, position-specific decline, and deterministic retirements.
      this.applySeasonTransitionLifecycles();

      // S6: Auto-register AI clubs for nextSeason so competition eligibility stays current.
      const regDate = this.currentDate.toISOString().slice(0, 10);
      for (const club of this.clubs) {
        if (this.isHumanControlled(club.id)) continue;
        const clubSquad = this._competitionManager.getPlayersForClub(club.id);
        this._transferMarket.registrations.autoRegisterSquad(
          club.competitionId,
          nextSeason,
          club.id,
          clubSquad,
          regDate
        );
      }

      // Phase 7: Seasonal career attribution, reputation & new-season board objectives
      if (this._careerState && this._careerState.humanManager.employmentStatus === 'EMPLOYED' && this._careerState.humanManager.currentClubId) {
        const cs = this._careerState;
        const curClubId = cs.humanManager.currentClubId!;
        const curClub = this.clubs.find(c => c.id === curClubId);
        const curDate = this.currentDate.toISOString().slice(0, 10);
        if (curClub) {
          const comp = this.competitions.find(c => c.id === curClub.competitionId);
          const standings = this.getStandings(curClub.competitionId);
          const isChampion = standings.length > 0 && standings[0].clubId === curClubId;
          const isPromoted = transitions.some(t => t.promotedClubIds.includes(curClubId));
          const isRelegated = transitions.some(t => t.relegatedClubIds.includes(curClubId));

          const outcome = CareerHistoryTracker.recordSeasonOutcome({
            history: cs.careerHistory,
            achievements: cs.achievements,
            activeStintId: cs.boardState?.stintId ?? null,
            managedClubId: curClubId,
            season: previousSeason,
            date: curDate,
            competitionId: curClub.competitionId,
            competitionName: comp?.name || curClub.competitionId,
            isChampion,
            isPromoted,
            isRelegated,
          });
          if (outcome.reputationDelta !== 0) {
            cs.humanManager.reputation = CareerHistoryTracker.applyBoundedReputationChange(
              cs.humanManager.reputation,
              outcome.reputationDelta
            );
          }
          cs.humanManager.experienceYears += 1;
          cs.humanManager.age += 1;

          if (cs.boardState) {
            const stint = cs.careerHistory.find(h => h.stintId === cs.boardState!.stintId);
            BoardEngine.evaluate({
              boardState: cs.boardState,
              evaluationId: `eval_${cs.boardState.stintId}_${previousSeason}_SEASONAL`,
              date: curDate,
              type: 'SEASONAL',
              standings,
              recentFixtures: this.fixtures,
              clubFinances: this._transferMarket.finances.getFinances(curClubId),
              managerWeeklyWageEur: cs.activeContract?.weeklyWageEur ?? 0,
              matchesManagedInStint: stint?.matchesManaged ?? 0,
            });
            cs.boardState.objectives = BoardEngine.generateObjectives({
              stintId: cs.boardState.stintId,
              club: curClub,
              season: nextSeason,
              leagueStandings: standings,
              competitions: this.competitions,
              clubPlayers: this.players.filter(p => p.clubId === curClubId),
              clubFinances: this._transferMarket.finances.getFinances(curClubId),
            });
          }
        }
      }

      // Mark season transition complete ONLY after all operations succeed
      this.completedSeasonTransitions.push(previousSeason);

      return {
        season: previousSeason,
        championClubId,
        transitions,
      };
    } catch (err) {
      // Atomic rollback on failure
      for (const c of this.clubs) {
        const orig = prevClubCompetitions.get(c.id);
        if (orig !== undefined) c.competitionId = orig;
      }
      this.fixtures.length = prevFixturesLen;
      this.completedTransitions.length = prevTransitionsLen;
      this.completedSeasonTransitions.length = prevSeasonTransitionsLen;
      if (prevPrngState !== null && typeof (this._prng as any).setState === 'function') {
        (this._prng as any).setState(prevPrngState);
      }
      this._competitionManager.resetLeagueTablesForNewSeason(this.clubs);
      if (prevCareerState) this._careerState = prevCareerState;
      this._transferMarket.finances.restoreFromSerialized(prevFinancesSnapshot);
      if (this._clubOrgState && prevOrgProfiles) {
        this._clubOrgState.financialProfilesByClub = prevOrgProfiles;
      }
      this.syncClubFinancesToWorldClubs();
      this.rebuildWorldIndexes();
      throw err;
    }
  }

  private applySeasonTransitionFinancials(
    previousSeason: string,
    finalStandingsByComp: Map<string, ReturnType<FootballWorld['getStandings']>>,
    transitions: PromotionRelegationTransition[]
  ): void {
    const finEngine = this._transferMarket.finances;
    const curDate = this.currentDate.toISOString().slice(0, 10);
    const monthKey = curDate.slice(0, 7);

    // 1. Award seasonal competition prize money only for competitions that concluded without unresolved fixtures
    for (const comp of this.competitions) {
      if (comp.format !== 'LEAGUE') continue;
      const hasUnresolved = this.fixtures.some(
        (f) =>
          f.competitionId === comp.id &&
          f.season === previousSeason &&
          (f.status === 'SCHEDULED' || f.status === 'POSTPONED')
      );
      if (hasUnresolved) continue;
      const standings = finalStandingsByComp.get(comp.id) ?? [];
      const hasPlayed = standings.some((s) => s.played > 0);
      if (!hasPlayed || standings.length === 0) continue;

      const repFactor = Math.max(0.4, (comp.reputation || 70) / 80);
      const baseTopPrize = (comp.tier === 1 ? 12_000_000 : comp.tier === 2 ? 3_200_000 : 1_200_000) * repFactor;
      const n = standings.length;
      for (let idx = 0; idx < n; idx++) {
        const entry = standings[idx];
        const share = Math.max(0.15, 1 - (idx / Math.max(1, n - 1)) * 0.85);
        const prizeEur = Math.round((baseTopPrize * share) / 1000) * 1000;
        if (prizeEur > 0) {
          finEngine.awardPrizeMoney(
            entry.clubId,
            prizeEur,
            `${comp.name} ${previousSeason} final position #${idx + 1} prize money`,
            curDate
          );
        }
      }
    }

    // 2. Apply relegation impact and sync commercial/broadcasting profile for promoted/relegated clubs
    const promotedSet = new Set(transitions.flatMap((t) => t.promotedClubIds));
    const relegatedSet = new Set(transitions.flatMap((t) => t.relegatedClubIds));

    for (const clubId of relegatedSet) {
      finEngine.applyRelegationFinancialImpact(clubId, curDate);
    }

    const org = this._clubOrgState;
    if (org) {
      for (const club of this.clubs) {
        const profile = org.financialProfilesByClub[club.id];
        const infra = org.infrastructureByClub[club.id];
        const stadiumOps = org.stadiumOpsByClub[club.id];
        if (!profile || !infra || !stadiumOps) continue;

        if (promotedSet.has(club.id) || relegatedSet.has(club.id)) {
          const newComp = this.competitions.find((c) => c.id === club.competitionId);
          OrganizationFinanceEngine.syncFinancialProfileForCompetition(club, newComp, profile);
        }

        const isHuman = this._humanClubs.has(club.id);
        const managerWeeklyWageEur =
          isHuman && this._careerState?.activeContract?.clubId === club.id
            ? this._careerState.activeContract.weeklyWageEur
            : 0;
        OrganizationFinanceEngine.reviewClubBudgets({
          club,
          infra,
          stadiumOps,
          profile,
          financialEngine: finEngine,
          idempotency: org.idempotency,
          monthKey,
          isHumanClub: isHuman,
          managerWeeklyWageEur,
          force: true,
        });
      }
    }

    finEngine.resetSeasonTransferCounters();
    this.syncClubFinancesToWorldClubs();
  }

  private applySeasonTransitionLifecycles(): void {
    const curDate = this.currentDate.toISOString().slice(0, 10);
    const finEngine = this._transferMarket.finances;
    const contracts = this._transferMarket.contracts;
    let retiredCount = 0;

    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (p.isRetired) continue;

      PlayerProgressionEngine.applyAnnualAging(p, curDate, this._seed + i * 13);

      const activeContract = contracts.getActiveContract(p.id);
      const ret = PlayerProgressionEngine.evaluateRetirement(
        p,
        curDate,
        this._seed + i * 29,
        Boolean(activeContract)
      );

      if (ret.shouldRetire) {
        p.isRetired = true;
        p.retiredAt = curDate;
        if (activeContract) {
          finEngine.updateWageCommitment(activeContract.clubId, -activeContract.weeklyWageEur);
          contracts.terminateContract(p.id);
        }
        p.clubId = undefined;
        retiredCount++;
      }
    }

    if (retiredCount > 0) {
      this._transferMarket.finances.reconcileWageCommitments(
        this._transferMarket.contracts.getAllActiveContracts(),
        this._transferMarket.loans.getAllActiveLoans()
      );
      this._competitionManager.syncPlayerRosters(this.players);
      this._transferMarket.rebuildPlayerIndexes();
      this.syncClubFinancesToWorldClubs();
    }

    for (let i = 0; i < this.players.length; i++) {
      if (!this.players[i].personality) {
        PersonalityEngine.normalizePersonality(this.players[i], this._seed);
      }
    }
  }

  /**
   * Advances simulation through the entire remainder of the football season
   * using the canonical advanceDay() lifecycle.
   */
  public async advanceSeason(): Promise<{
    season: string;
    championClubId: string;
    transitions: PromotionRelegationTransition[];
  }> {
    const season = this.currentSeason;
    const schedule = this._calendar.seasonCalendar.getSeasonSchedule(season);
    const conclusionTime = schedule.leagueConclusionDate.getTime();

    while (this.currentDate.getTime() <= conclusionTime) {
      await this.advanceDay();
    }

    // Advance through off-season days until the calendar rolls into nextSeason (July 1),
    // which triggers canonical transitionSeason() inside advanceDay().
    let offSeasonGuard = 0;
    while (this.currentSeason === season && offSeasonGuard < 60) {
      await this.advanceDay();
      offSeasonGuard++;
    }

    const transitions = this.completedTransitions.filter(t => t.season === season);
    const tier1Comp =
      this.competitions.find(c => {
        if (c.tier !== 1 || c.format !== 'LEAGUE') return false;
        const compFix = this.fixtures.filter(f => f.competitionId === c.id && f.season === season);
        return compFix.some(f => f.status === 'COMPLETED');
      }) || this.competitions.find(c => c.tier === 1 && c.format === 'LEAGUE');

    let championClubId = '';
    if (tier1Comp) {
      const seasonFixtures = this.fixtures.filter(
        f => f.competitionId === tier1Comp.id && f.season === season && f.status === 'COMPLETED'
      );
      if (seasonFixtures.length > 0) {
        const standings = this.getStandings(tier1Comp.id);
        if (standings.length > 0) {
          championClubId = standings[0].clubId;
        }
      }
    }

    return {
      season,
      championClubId,
      transitions,
    };
  }

  public getStandings(competitionId: string): StandingEntry[] {
    return this._competitionManager.getStandings(competitionId);
  }

  private _archiveManifest: ArchiveManifest | null = null;
  private _durableIdempotencyKeys: Set<string> = new Set();
  private _knownAbsentIdempotencyKeys: Set<string> = new Set();
  private _boundAdapter: IWorldStorageAdapter | null = null;
  private _pendingFinancialIdempotency: ArchivedFinancialIdempotencyRecord[] = [];
  public get durableIdempotencyGuard(): DurableIdempotencyGuard {
    return this._durableIdempotencyGuard;
  }

  public invalidateFinancialKeyCache(): void {
    this._knownAbsentIdempotencyKeys.clear();
  }

  public async hasDurableIdempotencyKey(category: string, key: string): Promise<boolean> {
    const composite = `${category}::${key}`;
    if (this._durableIdempotencyKeys.has(composite)) return true;
    if (this._knownAbsentIdempotencyKeys.has(composite)) return false;
    const adapter = (this._boundAdapter || this.storageAdapter) as (IWorldStorageAdapter & {
      hasFinancialIdempotencyKey?: (category: string, key: string) => Promise<boolean>;
    }) | null;
    if (adapter && typeof adapter.hasFinancialIdempotencyKey === 'function') {
      const exists = await adapter.hasFinancialIdempotencyKey(category, key);
      if (exists) {
        this._durableIdempotencyKeys.add(composite);
        return true;
      }
      if (this._knownAbsentIdempotencyKeys.size > 50000) {
        this._knownAbsentIdempotencyKeys.clear();
      }
      this._knownAbsentIdempotencyKeys.add(composite);
    }
    return false;
  }

  private async prefetchDailyFinancialIdempotencyKeys(fixtureIds: string[]): Promise<void> {
    const adapter = (this._boundAdapter || this.storageAdapter) as (IWorldStorageAdapter & {
      getExistingFinancialIdempotencyKeys?: (
        keys: Array<{ eventCategory: string; eventKey: string }>
      ) => Promise<string[]>;
    }) | null;
    if (!adapter || typeof adapter.getExistingFinancialIdempotencyKeys !== 'function') {
      return;
    }
    const org = this._clubOrgState;
    const curDate = this.currentDate.toISOString().slice(0, 10);
    const monthKey = curDate.slice(0, 7);
    const weekBucket = String(Math.floor(this.currentDate.getTime() / (7 * 86400000)));
    const isMonthStart = curDate.endsWith('-01');
    const candidates: Array<{ eventCategory: string; eventKey: string }> = [];

    const consider = (eventCategory: string, eventKey: string) => {
      const composite = `${eventCategory}::${eventKey}`;
      if (
        !this._durableIdempotencyKeys.has(composite) &&
        !this._knownAbsentIdempotencyKeys.has(composite)
      ) {
        candidates.push({ eventCategory, eventKey });
      }
    };

    for (const fId of fixtureIds) {
      consider('GATE_REVENUE', fId);
    }
    if (org) {
      for (const clubId of Object.keys(org.infrastructureByClub)) {
        const staffWeekKey = `${clubId}_w${weekBucket}`;
        consider('STAFF_PAYROLL', staffWeekKey);
        consider('PLAYER_PAYROLL', staffWeekKey);
        if (isMonthStart) {
          const mKey = `${clubId}_${monthKey}`;
          consider('SPONSORSHIP', mKey);
          consider('BROADCASTING', mKey);
          consider('MAINTENANCE', mKey);
          consider('DEBT_SERVICING', mKey);
        }
      }
    }

    if (candidates.length === 0) return;
    const existing = await adapter.getExistingFinancialIdempotencyKeys(candidates);
    const existingSet = new Set(existing);
    for (const k of existing) {
      this._durableIdempotencyKeys.add(k);
    }
    if (this._knownAbsentIdempotencyKeys.size > 50000) {
      this._knownAbsentIdempotencyKeys.clear();
    }
    for (const c of candidates) {
      const composite = `${c.eventCategory}::${c.eventKey}`;
      if (!existingSet.has(composite)) {
        this._knownAbsentIdempotencyKeys.add(composite);
      }
    }
  }

  private _durableIdempotencyGuard: DurableIdempotencyGuard = {
    hasKey: (category: string, key: string): boolean => {
      return this._durableIdempotencyKeys.has(`${category}::${key}`);
    },
    recordKey: (
      category: string,
      key: string,
      clubId: string,
      txId: string | null,
      amountEur: number
    ): void => {
      const composite = `${category}::${key}`;
      this._knownAbsentIdempotencyKeys.delete(composite);
      if (!this._durableIdempotencyKeys.has(composite)) {
        this._durableIdempotencyKeys.add(composite);
        this._pendingFinancialIdempotency.push({
          eventCategory: category,
          eventKey: key,
          clubId,
          txId,
          amountEur,
        });
      }
    },
  };

  public get archiveManifest(): ArchiveManifest | null {
    return this._archiveManifest;
  }

  /**
   * Serializes complete football world state for persistence (legacy full-snapshot format).
   */
  public serializeWorld(): SerializedWorldState {
    const standingsByCompetition: Record<string, StandingEntry[]> = {};
    for (const comp of this.competitions) {
      standingsByCompetition[comp.id] = this.getStandings(comp.id);
    }

    const managers = Array.from(this._managers.values()).map(m => m.serialize());
    const humanClubs = Array.from(this._humanClubs);
    const humanLineups: Record<string, TeamLineup> = {};
    for (const [cId, l] of this._humanLineups.entries()) {
      humanLineups[cId] = l;
    }

    return {
      version: '1.0.0',
      seed: this._seed,
      calendar: this._calendar.serializeState(),
      competitions: this.competitions,
      clubs: this.clubs,
      players: this.players,
      fixtures: this.fixtures,
      standingsByCompetition,
      completedTransitions: this.completedTransitions,
      completedSeasonTransitions: this.completedSeasonTransitions,
      savedAt: new Date().toISOString(),
      managers,
      humanClubs,
      humanLineups,
      transferMarket: this._transferMarket.serialize(),
      careerState: this._careerState ?? undefined,
      clubOrgState: this._clubOrgState ?? undefined,
      ...(this._archiveManifest ? { archiveManifest: this._archiveManifest } : {}),
    };
  }

  /**
   * Non-destructively serializes the lean active world state (v2.0.0) and extracts
   * completed-fixture events, manager decision-log overflow, and old-season financial
   * transactions for atomic, idempotent SQLite archival.
   */
  public serializeActiveWorld(options?: {
    keepRecentManagerLogs?: number;
    keepRecentTxPerClub?: number;
  }): { state: SerializedWorldState; archive: WorldArchiveDelta } {
    const keepRecentManagerLogs = options?.keepRecentManagerLogs ?? 50;
    const keepRecentTxPerClub = options?.keepRecentTxPerClub ?? 60;

    const standingsByCompetition: Record<string, StandingEntry[]> = {};
    for (const comp of this.competitions) {
      standingsByCompetition[comp.id] = this.getStandings(comp.id);
    }

    // 1. Partition completed fixture matchEventsJson and evict prior-season completed fixtures
    const fixtureEvents: ArchivedFixtureEventRecord[] = [];
    const activeFixtures: Fixture[] = [];
    const curSeason = this.currentSeason;
    for (let i = 0; i < this.fixtures.length; i++) {
      const f = this.fixtures[i];
      const hasEvents = f.status === 'COMPLETED' && typeof f.matchEventsJson === 'string' && f.matchEventsJson.length > 0;
      if (hasEvents) {
        const scheduledDateStr =
          f.scheduledDate instanceof Date
            ? f.scheduledDate.toISOString().split('T')[0]
            : String(f.scheduledDate).split('T')[0];
        fixtureEvents.push({
          fixtureId: f.id,
          competitionId: f.competitionId,
          season: f.season || curSeason,
          scheduledDate: scheduledDateStr,
          homeClubId: f.homeClubId,
          awayClubId: f.awayClubId,
          homeScore: f.homeScore ?? null,
          awayScore: f.awayScore ?? null,
          matchEventsJson: f.matchEventsJson!,
        });
      }

      // Evict completed fixtures from prior seasons (their full metadata + events live in career_fixture_archives)
      if (f.status === 'COMPLETED' && f.season && f.season !== curSeason) {
        continue;
      }

      if (hasEvents) {
        const { matchEventsJson: _omitted, ...rest } = f;
        activeFixtures.push(rest as Fixture);
      } else {
        activeFixtures.push(f);
      }
    }

    // 2. Partition manager decision logs (keep recent operational tail)
    const managerLogs: ArchivedManagerLogEntry[] = [];
    const activeManagers = Array.from(this._managers.values()).map((m) => {
      const { activeData, overflowEntries } = m.partitionDecisionLogs(keepRecentManagerLogs);
      if (overflowEntries.length > 0) {
        managerLogs.push(...overflowEntries);
      }
      return activeData;
    });

    // 3. Partition prior-season financial transactions (keep current season + recent 60/club)
    const seasonStartYear = parseInt(String(this.currentSeason).split('/')[0] || '2024', 10);
    const cutoffDateStr = `${isNaN(seasonStartYear) ? 2024 : seasonStartYear}-07-01`;
    const { state: activeTransferMarket, archivableTransactions } =
      this._transferMarket.serializeActive(cutoffDateStr, keepRecentTxPerClub);

    const transactions: ArchivedTransactionRecord[] = archivableTransactions.map((t) => ({
      txId: t.id,
      clubId: t.clubId,
      txType: t.type,
      amountEur: t.amountEur,
      txDate: (t.date || '').slice(0, 10),
      season: undefined,
      description: t.description,
      referenceId: t.referenceId,
      payloadJson: JSON.stringify(t),
    }));

    // 4. Archive retired players & released/prior-season promoted academy players losslessly,
    //    and evict retired players from the active snapshot once archived (preserving active dependencies).
    const protectedActivePlayerIds = new Set<string>();
    for (const c of this._transferMarket.contracts.getAllActiveContracts()) {
      protectedActivePlayerIds.add(c.playerId);
    }
    for (const l of this._transferMarket.loans.getAllActiveLoans()) {
      protectedActivePlayerIds.add(l.playerId);
    }
    for (const o of this._transferMarket.negotiations.getAllActiveOffers()) {
      protectedActivePlayerIds.add(o.playerId);
    }

    const archivedPlayers: ArchivedPlayerRecord[] = [];
    const activePlayers: SimPlayer[] = [];
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (p.isRetired && !protectedActivePlayerIds.has(p.id)) {
        if (!p.isArchived) {
          archivedPlayers.push({
            playerId: p.id,
            recordType: 'RETIRED_PLAYER',
            name: p.name,
            clubId: p.clubId ?? null,
            primaryPosition: p.primaryPosition,
            overallRating: p.overallRating,
            potentialRating: p.potentialRating,
            dateOfBirth: p.dateOfBirth ?? null,
            nationality: p.nationality ?? null,
            retiredAt: p.retiredAt ?? null,
            promotedDate: null,
            payloadJson: JSON.stringify(p),
          });
        }
        // Evicted from activePlayers (authoritative record lives in career_player_archives)
        continue;
      }
      activePlayers.push(p);
    }

    let activeClubOrgState = this._clubOrgState ?? undefined;
    if (this._clubOrgState?.academyByClub) {
      let clonedAcademyMap: Record<string, typeof this._clubOrgState.academyByClub[string]> | null = null;
      for (const [clubId, academy] of Object.entries(this._clubOrgState.academyByClub)) {
        if (!academy?.players?.length) continue;
        const archivableYp = academy.players.filter(
          (yp) =>
            yp.status === 'RELEASED' ||
            (yp.status === 'PROMOTED' && yp.promotedDate && yp.promotedDate < cutoffDateStr)
        );
        if (archivableYp.length === 0) continue;
        for (const yp of archivableYp) {
          archivedPlayers.push({
            playerId: yp.id,
            recordType: yp.status === 'PROMOTED' ? 'ACADEMY_GRADUATE' : 'ACADEMY_RELEASED',
            name: yp.name,
            clubId: yp.clubId,
            primaryPosition: yp.primaryPosition,
            overallRating: yp.overallRating,
            potentialRating: yp.potentialRating,
            dateOfBirth: yp.dateOfBirth ?? null,
            nationality: yp.nationality ?? null,
            retiredAt: null,
            promotedDate: yp.promotedDate ?? null,
            payloadJson: JSON.stringify(yp),
          });
        }
        if (!clonedAcademyMap) {
          clonedAcademyMap = { ...this._clubOrgState.academyByClub };
        }
        const archivableIds = new Set(archivableYp.map((yp) => yp.id));
        clonedAcademyMap[clubId] = {
          ...academy,
          players: academy.players.filter((yp) => !archivableIds.has(yp.id)),
        };
      }
      if (clonedAcademyMap) {
        activeClubOrgState = {
          ...this._clubOrgState,
          academyByClub: clonedAcademyMap,
        };
      }
    }

    const financialIdempotency = [...this._pendingFinancialIdempotency];

    const humanClubs = Array.from(this._humanClubs);
    const humanLineups: Record<string, TeamLineup> = {};
    for (const [cId, l] of this._humanLineups.entries()) {
      humanLineups[cId] = l;
    }

    const nowIso = new Date().toISOString();
    const prevManifest = this._archiveManifest;
    const archiveManifest: ArchiveManifest = {
      formatVersion: '2.0.0',
      archivedFixtureEventsCount: (prevManifest?.archivedFixtureEventsCount ?? 0) + fixtureEvents.length,
      archivedManagerLogsCount: (prevManifest?.archivedManagerLogsCount ?? 0) + managerLogs.length,
      archivedTransactionsCount: (prevManifest?.archivedTransactionsCount ?? 0) + transactions.length,
      archivedPlayersCount: (prevManifest?.archivedPlayersCount ?? 0) + archivedPlayers.length,
      archivedIdempotencyCount: (prevManifest?.archivedIdempotencyCount ?? 0) + financialIdempotency.length,
      lastArchivedAt: nowIso,
    };

    return {
      state: {
        version: '2.0.0',
        seed: this._seed,
        calendar: this._calendar.serializeState(),
        competitions: this.competitions,
        clubs: this.clubs,
        players: activePlayers,
        fixtures: activeFixtures,
        standingsByCompetition,
        completedTransitions: this.completedTransitions,
        completedSeasonTransitions: this.completedSeasonTransitions,
        savedAt: nowIso,
        managers: activeManagers,
        humanClubs,
        humanLineups,
        transferMarket: activeTransferMarket,
        careerState: this._careerState ?? undefined,
        clubOrgState: activeClubOrgState,
        archiveManifest,
      },
      archive: {
        fixtureEvents,
        managerLogs,
        transactions,
        players: archivedPlayers,
        financialIdempotency,
      },
    };
  }

  /**
   * Trims already-archived historical payloads from in-memory structures ONLY AFTER
   * the durable storage transaction has committed.
   */
  public commitArchivedState(archive: WorldArchiveDelta): void {
    let evictedFixtures = false;
    let evictedPlayers = false;
    const curSeason = this.currentSeason;

    const archivedFixIds = new Set(archive.fixtureEvents.map((e) => e.fixtureId));
    if (this.fixtures.length > 0) {
      const keptFixtures: Fixture[] = [];
      for (let i = 0; i < this.fixtures.length; i++) {
        const f = this.fixtures[i];
        if (archivedFixIds.has(f.id) && f.matchEventsJson !== undefined) {
          f.matchEventsJson = undefined;
        }
        if (f.status === 'COMPLETED' && f.season && f.season !== curSeason && f.matchEventsJson === undefined) {
          evictedFixtures = true;
          continue;
        }
        keptFixtures.push(f);
      }
      if (evictedFixtures) {
        this.fixtures = keptFixtures;
      }
    }

    if (archive.managerLogs.length > 0) {
      const countsByMgr = new Map<string, number>();
      for (const entry of archive.managerLogs) {
        countsByMgr.set(entry.managerId, (countsByMgr.get(entry.managerId) || 0) + 1);
      }
      for (const m of this._managers.values()) {
        const cnt = countsByMgr.get(m.profile.id) || 0;
        if (cnt > 0) {
          m.commitDecisionLogArchive(cnt);
        }
      }
    }

    if (archive.transactions.length > 0) {
      this._transferMarket.finances.commitTransactionArchive(
        new Set(archive.transactions.map((t) => t.txId))
      );
    }

    if (archive.players && archive.players.length > 0) {
      const retiredIds = new Set(
        archive.players.filter((p) => p.recordType === 'RETIRED_PLAYER').map((p) => p.playerId)
      );
      if (retiredIds.size > 0) {
        const keptPlayers: SimPlayer[] = [];
        for (let i = 0; i < this.players.length; i++) {
          const p = this.players[i];
          if (retiredIds.has(p.id) && p.isRetired) {
            p.isArchived = true;
            p.provenanceJson = undefined;
            evictedPlayers = true;
            continue;
          }
          keptPlayers.push(p);
        }
        if (evictedPlayers) {
          this.players = keptPlayers;
        }
      }
      const academyIds = new Set(
        archive.players
          .filter((p) => p.recordType === 'ACADEMY_GRADUATE' || p.recordType === 'ACADEMY_RELEASED')
          .map((p) => p.playerId)
      );
      if (academyIds.size > 0 && this._clubOrgState?.academyByClub) {
        for (const academy of Object.values(this._clubOrgState.academyByClub)) {
          if (academy?.players?.length) {
            academy.players = academy.players.filter((yp) => !academyIds.has(yp.id));
          }
        }
      }
    }

    if (archive.financialIdempotency && archive.financialIdempotency.length > 0) {
      const committedKeys = new Set(
        archive.financialIdempotency.map((r) => `${r.eventCategory}::${r.eventKey}`)
      );
      this._pendingFinancialIdempotency = this._pendingFinancialIdempotency.filter(
        (r) => !committedKeys.has(`${r.eventCategory}::${r.eventKey}`)
      );
    }

    const prev = this._archiveManifest;
    this._archiveManifest = {
      formatVersion: '2.0.0',
      archivedFixtureEventsCount: (prev?.archivedFixtureEventsCount ?? 0) + archive.fixtureEvents.length,
      archivedManagerLogsCount: (prev?.archivedManagerLogsCount ?? 0) + archive.managerLogs.length,
      archivedTransactionsCount: (prev?.archivedTransactionsCount ?? 0) + archive.transactions.length,
      archivedPlayersCount: (prev?.archivedPlayersCount ?? 0) + (archive.players?.length ?? 0),
      archivedIdempotencyCount: (prev?.archivedIdempotencyCount ?? 0) + (archive.financialIdempotency?.length ?? 0),
      lastArchivedAt: new Date().toISOString(),
    };

    if (evictedFixtures || evictedPlayers) {
      this.rebuildWorldIndexes();
      if (evictedPlayers) {
        this._transferMarket.rebuildPlayerIndexes();
      }
    }
  }

  /**
   * Saves world state using configured storage adapter.
   * Uses hybrid active+archive persistence when supported by the adapter.
   */
  public async saveWorld(adapter?: IWorldStorageAdapter): Promise<void> {
    const targetAdapter = adapter || this.storageAdapter;
    if (!targetAdapter) {
      throw new Error('No storage adapter provided to saveWorld()');
    }
    this._boundAdapter = targetAdapter;
    const archiveAdapter = targetAdapter as IWorldStorageAdapter & {
      saveActiveWithArchive?: (state: SerializedWorldState, archive: WorldArchiveDelta) => Promise<void>;
    };
    if (typeof archiveAdapter.saveActiveWithArchive === 'function') {
      const { state, archive } = this.serializeActiveWorld();
      await archiveAdapter.saveActiveWithArchive(state, archive);
      this.commitArchivedState(archive);
      return;
    }
    const state = this.serializeWorld();
    await targetAdapter.save(state);
  }

  /**
   * Loads world state from configured storage adapter and restores simulation.
   */
  public async loadWorld(adapter?: IWorldStorageAdapter): Promise<void> {
    const targetAdapter = adapter || this.storageAdapter;
    if (!targetAdapter) {
      throw new Error('No storage adapter provided to loadWorld()');
    }
    this._boundAdapter = targetAdapter;
    const state = await targetAdapter.load();
    if (!state) {
      throw new Error('Failed to load world state: empty data');
    }

    this._seed = state.seed;
    this._prng = new DeterministicPRNG(this._seed);
    this.competitions = state.competitions;
    this.clubs = state.clubs;
    for (let i = 0; i < state.players.length; i++) {
      WorldStateNormalizer.normalizePlayer(state.players[i]);
      PersonalityEngine.normalizePersonality(state.players[i], this._seed);
    }
    this.players = state.players;
    this.fixtures = state.fixtures;
    this.completedTransitions = state.completedTransitions || [];
    this.completedSeasonTransitions = state.completedSeasonTransitions || [];
    this._archiveManifest = state.archiveManifest ?? null;

    this._durableIdempotencyKeys.clear();
    this._knownAbsentIdempotencyKeys.clear();
    this._pendingFinancialIdempotency = [];
    const archiveAdapter = targetAdapter as IWorldStorageAdapter & {
      loadActiveFinancialIdempotencyKeys?: (limit?: number) => Promise<string[]>;
      loadFinancialIdempotencyKeys?: () => Promise<string[]>;
    };
    if (typeof archiveAdapter.loadActiveFinancialIdempotencyKeys === 'function') {
      const keys = await archiveAdapter.loadActiveFinancialIdempotencyKeys(15000);
      for (const k of keys) {
        this._durableIdempotencyKeys.add(k);
      }
    } else if (typeof archiveAdapter.loadFinancialIdempotencyKeys === 'function') {
      const keys = await archiveAdapter.loadFinancialIdempotencyKeys();
      for (const k of keys) {
        this._durableIdempotencyKeys.add(k);
      }
    }

    this._calendar.loadState(state.calendar);

    // Rebuild competition manager
    this._competitionManager = new CompetitionManager(
      this.competitions,
      this.clubs,
      this.players
    );

    for (const f of this.fixtures) {
      if (f.status === 'COMPLETED' && f.homeScore !== null && f.homeScore !== undefined) {
        this._competitionManager.recordMatchResult(f, f.homeScore, f.awayScore ?? 0);
      }
    }

    // Restore human clubs
    this._humanClubs.clear();
    if (state.humanClubs) {
      for (const hId of state.humanClubs) {
        this._humanClubs.add(hId);
      }
    }

    // Restore human lineups
    this._humanLineups.clear();
    if (state.humanLineups) {
      for (const [cId, l] of Object.entries(state.humanLineups)) {
        this._humanLineups.set(cId, l);
      }
    }

    // Restore managers
    this._managers.clear();
    if (state.managers) {
      for (const mData of state.managers) {
        this.registerManager(AIManager.deserialize(mData));
      }
    }

    // Restore Transfer Market
    const curDateStr = this._calendar.currentDate.toISOString().split('T')[0];
    this._transferMarket = new TransferMarket(
      this.clubs,
      this.players,
      this._managers,
      this._humanClubs,
      this._seed,
      state.transferMarket,
      curDateStr
    );

    this._careerState = state.careerState ?? null;
    this._clubOrgState = state.clubOrgState ?? null;
    this.syncClubFinancesToWorldClubs();
    this.rebuildWorldIndexes();
  }

  /**
   * Returns the authoritative match-eligible player pool for a club in a competition/season,
   * filtering out retired, injured, suspended, and competition-ineligible players.
   */
  public getEligiblePlayersForMatch(
    clubId: string,
    competitionId: string,
    season: string,
    matchDateStr: string
  ): SimPlayer[] {
    const squad = this._competitionManager.getPlayersForClub(clubId);
    const registrations = this._transferMarket?.registrations;
    const eligible: SimPlayer[] = [];

    for (let i = 0; i < squad.length; i++) {
      const p = squad[i];
      if (p.clubId !== clubId || p.isRetired) continue;
      if (
        p.isInjured ||
        (p.injuryDaysRemaining && p.injuryDaysRemaining > 0) ||
        (p.injuryWeeksRemaining && p.injuryWeeksRemaining > 0)
      ) {
        continue;
      }
      if (isPlayerSuspendedInCompetition(p, competitionId).suspended) continue;
      if (registrations) {
        const regCheck = registrations.isPlayerEligible(competitionId, season, clubId, p, matchDateStr);
        if (!regCheck.eligible) continue;
      }
      eligible.push(p);
    }

    return eligible;
  }

  private getOrGenerateLineup(clubId: string, fixtureId?: string, competitionId?: string): SimPlayer[] {
    const clubPlayers = this._competitionManager.getPlayersForClub(clubId);
    if (clubPlayers.length >= 11) {
      return clubPlayers;
    }

    const needed = 16 - clubPlayers.length;
    this.fallbackMatchesCount++;
    this.fallbackPlayersSynthesized += Math.max(0, needed);
    if (this.fallbackEvents.length < 100) {
      this.fallbackEvents.push({
        fixtureId: fixtureId || 'unknown',
        clubId,
        competitionId: competitionId || 'unknown',
        rosterCount: clubPlayers.length,
        synthesizedCount: Math.max(0, needed),
      });
    }

    // If club does not have enough players in database, generate balanced players matching club reputation
    const club = this.clubs.find(c => c.id === clubId);
    const baseRep = club?.reputation ?? 75;

    const positions: Position[] = [
      'GK',
      'LB',
      'CB',
      'CB',
      'RB',
      'DM',
      'CM',
      'CAM',
      'LW',
      'RW',
      'ST',
      'GK',
      'CB',
      'CM',
      'RW',
      'ST',
    ];

    const generated: SimPlayer[] = positions.map((pos, idx) => ({
      id: `${clubId}_gen_${idx}`,
      clubId,
      name: `${club?.shortName || 'Club'} Squad Player ${idx + 1}`,
      primaryPosition: pos,
      overallRating: baseRep,
      potentialRating: baseRep + 3,
      condition: 100,
      attributes: {
        ballControl: baseRep,
        crossing: baseRep,
        curve: baseRep,
        dribbling: baseRep,
        finishing: baseRep,
        freeKickAccuracy: baseRep,
        headingAccuracy: baseRep,
        longPassing: baseRep,
        longShots: baseRep,
        marking: baseRep,
        penalties: baseRep,
        shortPassing: baseRep,
        shotPower: baseRep,
        slidingTackle: baseRep,
        standingTackle: baseRep,
        volleys: baseRep,
        aggression: baseRep,
        anticipation: baseRep,
        composure: baseRep,
        concentration: baseRep,
        decisions: baseRep,
        determination: baseRep,
        flair: baseRep,
        leadership: baseRep,
        offTheBall: baseRep,
        positioning: baseRep,
        teamwork: baseRep,
        vision: baseRep,
        workRateAttacking: baseRep,
        workRateDefending: baseRep,
        acceleration: baseRep,
        agility: baseRep,
        balance: baseRep,
        jumpingReach: baseRep,
        naturalFitness: baseRep,
        pace: baseRep,
        stamina: baseRep,
        strength: baseRep,
        gkDiving: pos === 'GK' ? baseRep : 10,
        gkHandling: pos === 'GK' ? baseRep : 10,
        gkKicking: pos === 'GK' ? baseRep : 10,
        gkPositioning: pos === 'GK' ? baseRep : 10,
        gkReflexes: pos === 'GK' ? baseRep : 10,
        gkOneOnOnes: pos === 'GK' ? baseRep : 10,
        injuryProneness: 20,
        consistency: 80,
        bigMatchTemperament: 80,
        controversy: 20,
        ambition: 80,
        loyalty: 80,
      },
    }));

    for (const p of generated) {
      PersonalityEngine.normalizePersonality(p, this._seed);
      this._competitionManager.registerPlayer(clubId, p);
      this.players.push(p);
      this._playerById.set(p.id, p);
    }

    return generated;
  }

  /**
   * Computes a comprehensive, read-only economic telemetry snapshot across all clubs
   * without mutating balances or injecting artificial adjustments.
   */
  public computeWorldEconomySnapshot(): {
    season: string;
    clubsCount: number;
    medianTransferFeeEur: number;
    medianPlayerWeeklyWageEur: number;
    medianWageToRevenueRatio: number;
    totalOperatingProfitLossEur: number;
    insolventClubsCount: number;
    clubCashDistribution: {
      minEur: number;
      p25Eur: number;
      medianEur: number;
      p75Eur: number;
      maxEur: number;
      top10SharePct: number;
    };
    freeAgentCount: number;
    activeContractsCount: number;
    transferCountByDivision: Record<string, number>;
    ledgerIntegrityErrors: number;
  } {
    const median = (vals: number[]): number => {
      if (vals.length === 0) return 0;
      const s = [...vals].sort((a, b) => a - b);
      const mid = Math.floor(s.length / 2);
      return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
    };
    const percentile = (sorted: number[], p: number): number => {
      if (sorted.length === 0) return 0;
      const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
      return sorted[idx];
    };

    const finEngine = this._transferMarket.finances;
    const compById = new Map(this.competitions.map((c) => [c.id, c]));
    const balances: number[] = [];
    const wageToRevRatios: number[] = [];
    let totalOperatingProfitLossEur = 0;
    let insolventClubsCount = 0;
    let ledgerIntegrityErrors = 0;

    for (const club of this.clubs) {
      const fin = finEngine.getFinances(club.id);
      if (!fin) continue;
      if (!Number.isFinite(fin.balanceEur) || !Number.isFinite(club.balanceEur) || fin.balanceEur !== club.balanceEur) {
        ledgerIntegrityErrors += 1;
      }
      balances.push(fin.balanceEur);
      if (fin.balanceEur < 0) insolventClubsCount += 1;

      const annualRev = Math.max(1, (fin as any).seasonRevenueEur ?? fin.weeklyWageBudgetEur * 52);
      const annualWage = ((fin as any).committedWeeklyWageEur ?? 0) * 52;
      wageToRevRatios.push(Math.round((annualWage / annualRev) * 1000) / 1000);
      totalOperatingProfitLossEur += ((fin as any).seasonRevenueEur ?? 0) - ((fin as any).seasonExpensesEur ?? 0);
    }

    const sortedBal = [...balances].sort((a, b) => a - b);
    const totalPositiveCash = balances.reduce((acc, b) => acc + Math.max(0, b), 0);
    const top10Count = Math.max(1, Math.ceil(sortedBal.length * 0.1));
    const top10Cash = sortedBal.slice(-top10Count).reduce((acc, b) => acc + Math.max(0, b), 0);

    const activeContracts = this._transferMarket.contracts.getAllActiveContracts();
    const wages = activeContracts.map((c) => c.weeklyWageEur);

    let freeAgentCount = 0;
    for (const p of this.players) {
      if (!p.isRetired && !p.clubId) freeAgentCount += 1;
    }

    const transferHistory = (this._transferMarket as any).executions?.getHistory?.() ?? [];
    const transferFees: number[] = [];
    const transferCountByDivision: Record<string, number> = {};
    for (const tr of transferHistory) {
      if (typeof tr.feeEur === 'number' && tr.feeEur > 0) {
        transferFees.push(tr.feeEur);
      }
      const toClub = this._clubById.get(tr.toClubId);
      const div = toClub ? (compById.get(toClub.competitionId)?.code ?? toClub.competitionId) : 'UNKNOWN';
      transferCountByDivision[div] = (transferCountByDivision[div] ?? 0) + 1;
    }

    return {
      season: this.currentSeason,
      clubsCount: this.clubs.length,
      medianTransferFeeEur: median(transferFees),
      medianPlayerWeeklyWageEur: median(wages),
      medianWageToRevenueRatio: median(wageToRevRatios),
      totalOperatingProfitLossEur: Math.round(totalOperatingProfitLossEur),
      insolventClubsCount,
      clubCashDistribution: {
        minEur: sortedBal[0] ?? 0,
        p25Eur: percentile(sortedBal, 0.25),
        medianEur: median(sortedBal),
        p75Eur: percentile(sortedBal, 0.75),
        maxEur: sortedBal[sortedBal.length - 1] ?? 0,
        top10SharePct: totalPositiveCash > 0 ? Math.round((top10Cash / totalPositiveCash) * 1000) / 10 : 0,
      },
      freeAgentCount,
      activeContractsCount: activeContracts.length,
      transferCountByDivision,
      ledgerIntegrityErrors,
    };
  }
}
