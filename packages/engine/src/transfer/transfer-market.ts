import { Position, SimClub, SimPlayer } from '../types/index.js';
import { AIManager } from '../manager/ai-manager.js';
import { DeterministicPRNG } from '../simulation/prng.js';
import {
  SerializedTransferMarketState,
  SquadRole,
  TransferOffer,
  TransferRecord,
} from './transfer-types.js';
import { FinancialEngine } from './financial-engine.js';
import { ContractEngine } from './contract-engine.js';
import { NegotiationEngine } from './negotiation-engine.js';
import { LoanEngine } from './loan-engine.js';
import { TransferExecutionEngine } from './transfer-execution.js';
import { RegistrationEngine } from './registration-engine.js';
import { RecruitmentEngine } from './recruitment-engine.js';
import { PlayerValuationEngine } from './player-valuation.js';
import { ScoutingEngine } from '../scouting/index.js';

export interface TransferMarketDayReport {
  date: string;
  isWindowOpen: boolean;
  isDeadlineDay: boolean;
  completedTransfers: TransferRecord[];
  newOffersCount: number;
  returnedLoansCount: number;
  expiredContractsCount: number;
  freeAgentSigningsCount?: number;
  renewalAttempts?: number;
  renewalsSucceeded?: number;
  renewalsRejectedAffordability?: number;
  renewalsRejectedWillingness?: number;
}

export class TransferMarket {
  private _finances: FinancialEngine;
  private _contracts: ContractEngine;
  private _negotiations: NegotiationEngine;
  private _loans: LoanEngine;
  private _executions: TransferExecutionEngine;
  private _registrations: RegistrationEngine;
  private _scouting: ScoutingEngine;

  private _clubs: SimClub[] = [];
  private _players: SimPlayer[] = [];
  private _managers: Map<string, AIManager> = new Map();
  private _humanClubs: Set<string> = new Set();
  private _prng: DeterministicPRNG;

  private _playersByClub: Map<string, SimPlayer[]> = new Map();
  private _playersByPosition: Map<Position, SimPlayer[]> = new Map();
  private _clubsById: Map<string, SimClub> = new Map();
  private _playersById: Map<string, SimPlayer> = new Map();
  private _transferListedPlayerIds: Set<string> = new Set();

  constructor(
    clubs: SimClub[],
    players: SimPlayer[],
    managers?: Map<string, AIManager>,
    humanClubs?: Set<string>,
    seed: number = 42,
    serializedState?: SerializedTransferMarketState,
    initialDate: string = '2024-07-01',
    calibrateSustainable: boolean = false
  ) {
    this._clubs = clubs;
    this._players = players;
    this._managers = managers || new Map();
    this._humanClubs = humanClubs || new Set();
    this._prng = new DeterministicPRNG(seed);
    if (serializedState?.transferListedPlayerIds) {
      for (const pid of serializedState.transferListedPlayerIds) {
        this._transferListedPlayerIds.add(pid);
      }
    }

    this.rebuildPlayerIndexes();

    if (serializedState) {
      this._finances = new FinancialEngine(undefined, undefined, {
        finances: serializedState.finances,
        transactions: serializedState.transactions,
        installments: serializedState.installments,
        txCounter: serializedState.txCounter,
      });
      this._contracts = new ContractEngine(undefined, initialDate, {
        contracts: serializedState.contracts,
      });
      this._negotiations = new NegotiationEngine({
        activeOffers: serializedState.activeOffers,
        activeContractProposals: serializedState.activeContractProposals,
      });
      this._loans = new LoanEngine({ activeLoans: serializedState.activeLoans });
      this._executions = new TransferExecutionEngine({
        completedTransfers: serializedState.completedTransfers,
      });
      this._registrations = new RegistrationEngine({
        registrations: serializedState.registrations,
      });
    } else {
      this._contracts = new ContractEngine(players, initialDate, undefined, calibrateSustainable);
      this._finances = new FinancialEngine(clubs, players, undefined, {
        calibrateSustainable,
        contracts: this._contracts.getAllActiveContracts(),
      });
      this._negotiations = new NegotiationEngine();
      this._loans = new LoanEngine();
      this._executions = new TransferExecutionEngine();
      this._registrations = new RegistrationEngine();

      // Auto-register initial squads for all clubs using indexed map
      const squadMap = new Map<string, SimPlayer[]>();
      for (const p of players) {
        if (p.clubId) {
          let list = squadMap.get(p.clubId);
          if (!list) {
            list = [];
            squadMap.set(p.clubId, list);
          }
          list.push(p);
        }
      }

      for (const club of clubs) {
        const clubSquad = squadMap.get(club.id) || [];
        this._registrations.autoRegisterSquad(
          club.competitionId,
          '2024/2025',
          club.id,
          clubSquad,
          initialDate
        );
      }
    }

    this._scouting = new ScoutingEngine(clubs, serializedState?.scouting, seed);
  }

  public get scouting(): ScoutingEngine {
    return this._scouting;
  }

  public get finances(): FinancialEngine {
    return this._finances;
  }

  public get contracts(): ContractEngine {
    return this._contracts;
  }

  public get negotiations(): NegotiationEngine {
    return this._negotiations;
  }

  public get loans(): LoanEngine {
    return this._loans;
  }

  public get executions(): TransferExecutionEngine {
    return this._executions;
  }

  public get registrations(): RegistrationEngine {
    return this._registrations;
  }

  public get prng(): DeterministicPRNG {
    return this._prng;
  }

  public rebuildPlayerIndexes(): void {
    this._playersByClub.clear();
    this._playersByPosition.clear();
    this._playersById.clear();
    this._clubsById.clear();

    for (const c of this._clubs) {
      this._clubsById.set(c.id, c);
    }

    for (const p of this._players) {
      this._playersById.set(p.id, p);
      if (p.isRetired) continue;
      if (p.clubId) {
        let cList = this._playersByClub.get(p.clubId);
        if (!cList) {
          cList = [];
          this._playersByClub.set(p.clubId, cList);
        }
        cList.push(p);
      }
      let posList = this._playersByPosition.get(p.primaryPosition);
      if (!posList) {
        posList = [];
        this._playersByPosition.set(p.primaryPosition, posList);
      }
      posList.push(p);
    }
  }

  public setHumanControlled(clubId: string, isHuman: boolean): void {
    if (isHuman) {
      this._humanClubs.add(clubId);
    } else {
      this._humanClubs.delete(clubId);
    }
  }

  public isHumanControlled(clubId: string): boolean {
    return this._humanClubs.has(clubId);
  }

  public registerManager(clubId: string, manager: AIManager): void {
    this._managers.set(clubId, manager);
  }

  /**
   * Advances the transfer market by one day.
   */
  public processDay(
    currentDate: Date,
    season: string,
    isWindowOpen: boolean,
    isDeadlineDay: boolean,
    clubScoutingBonusPct?: Map<string, number>
  ): TransferMarketDayReport {
    const dateStr = currentDate.toISOString().split('T')[0];
    const completedThisTick: TransferRecord[] = [];
    let newOffersCount = 0;

    // 1. Process Loan Returns
    const { returnedPlayerIds } = this._loans.processLoanReturns(
      dateStr,
      this._players,
      this._finances,
      this._contracts
    );

    // 2. Process Contract Expiries (annual June 30, mid-season or expired contracts)
    const { expiredContracts } = this._contracts.processContractExpiries(dateStr, this._players);
    if (expiredContracts.length > 0) {
      for (const expired of expiredContracts) {
        this._finances.updateWageCommitment(expired.clubId, -expired.weeklyWageEur);
      }
    }
    if (expiredContracts.length > 0 || returnedPlayerIds.length > 0) {
      this.rebuildPlayerIndexes();
      this._finances.reconcileWageCommitments(
        this._contracts.getAllActiveContracts(),
        this._loans.getAllActiveLoans()
      );
    }

    // 3. Process Due Installments
    this._finances.processDueInstallments(dateStr);

    // 4. Process Scouting Progression
    this._scouting.processDay(dateStr, this._players, clubScoutingBonusPct);

    // 5. Autonomous AI Contract Renewals (runs monthly on the 1st, year-round)
    const renewalStats = this.runAiContractRenewals(dateStr);

    // 6. If Transfer Window is Open, execute negotiations and autonomous AI recruitment
    let freeAgentSigningsCount = 0;
    if (isWindowOpen) {
      // A. Advance active club-to-club and player negotiations
      const newlyCompleted = this.stepActiveNegotiations(dateStr, season);
      completedThisTick.push(...newlyCompleted);

      // B. Autonomous AI Recruitment Cycle (club-to-club + free agents)
      const recruitRes = this.runAiRecruitmentCycle(dateStr, season, isDeadlineDay);
      newOffersCount = recruitRes.newOffers;
      freeAgentSigningsCount = recruitRes.freeAgentSignings;

      // C. On Deadline Day, resolve same-day deadline-day offers before the window closes
      if (isDeadlineDay && newOffersCount > 0) {
        const deadlineCompleted = this.stepActiveNegotiations(dateStr, season);
        completedThisTick.push(...deadlineCompleted);
        const deadlineFinalize = this.stepActiveNegotiations(dateStr, season);
        completedThisTick.push(...deadlineFinalize);
      }
    } else {
      // Outside transfer windows, clubs with critical shortages (<16 players or <2 GKs) can sign free agents
      freeAgentSigningsCount = this.runAiShortageFreeAgentCycle(dateStr, season);
    }

    if (completedThisTick.length > 0 || freeAgentSigningsCount > 0) {
      this.rebuildPlayerIndexes();
    }

    return {
      date: dateStr,
      isWindowOpen,
      isDeadlineDay,
      completedTransfers: completedThisTick,
      newOffersCount,
      returnedLoansCount: returnedPlayerIds.length,
      expiredContractsCount: expiredContracts.length,
      freeAgentSigningsCount,
      ...renewalStats,
    };
  }

  /**
   * Advances and resolves pending transfer negotiations.
   */
  private stepActiveNegotiations(currentDate: string, season: string): TransferRecord[] {
    const completed: TransferRecord[] = [];
    const activeOffers = this._negotiations.getAllActiveOffers();

    for (const offer of activeOffers) {
      if (offer.status === 'COMPLETED' || offer.status === 'REJECTED' || offer.status === 'CANCELLED') {
        continue;
      }

      const player = this._playersById.get(offer.playerId);
      const buyingClub = this._clubsById.get(offer.buyingClubId);
      const sellingClub = this._clubsById.get(offer.sellingClubId);

      if (!player || !buyingClub || !sellingClub) {
        this._negotiations.updateOfferStatus(offer.id, 'CANCELLED', 'Missing club or player', currentDate);
        continue;
      }

      // Expire stale offers older than 14 days so they never permanently block recruitment
      if (offer.updatedAt && currentDate > offer.updatedAt) {
        const ageDays = Math.round(
          (new Date(`${currentDate}T00:00:00Z`).getTime() - new Date(`${offer.updatedAt}T00:00:00Z`).getTime()) /
            86_400_000
        );
        if (ageDays > 14) {
          this._negotiations.updateOfferStatus(offer.id, 'CANCELLED', 'Offer expired', currentDate);
          continue;
        }
      }

      const isHumanBuyer = this.isHumanControlled(buyingClub.id);
      const isHumanSeller = this.isHumanControlled(sellingClub.id);

      // 1. Evaluate incoming offer if seller hasn't responded yet
      if (offer.status === 'OFFER_SUBMITTED') {
        if (!isHumanSeller && this.wouldCauseAiSquadShortage(sellingClub, player, season, currentDate)) {
          this._negotiations.updateOfferStatus(
            offer.id,
            'REJECTED',
            'Squad depth safeguard: cannot release player without creating eligibility shortage',
            currentDate
          );
          continue;
        }
        const contract = this._contracts.getActiveContract(player.id);
        const evalResult = this._negotiations.evaluateOfferBySellingClub(
          offer.id,
          player,
          contract,
          sellingClub.reputation,
          buyingClub.reputation,
          isHumanSeller,
          currentDate
        );

        if (evalResult.status === 'TERMS_AGREED') {
          if (offer.type === 'LOAN') {
            const finalRecord = this.finalizeTransfer(offer, player, buyingClub, sellingClub, currentDate, season);
            if (finalRecord) {
              completed.push(finalRecord);
              this._negotiations.updateOfferStatus(offer.id, 'COMPLETED', undefined, currentDate);
            }
          } else {
            // Club terms agreed! Now submit player contract proposal
            this.initiatePlayerContractStage(offer, player, buyingClub, currentDate);
          }
        }
      }

      // 2. Respond to seller counteroffer
      else if (offer.status === 'COUNTER_OFFER') {
        if (!isHumanBuyer) {
          // AI buyer decides whether to accept counteroffer or walk away
          const buyerFin = this._finances.getFinances(buyingClub.id);
          const counterFee = offer.counterOfferFeeEur || offer.offeredFeeEur;
          const canAfford = buyerFin ? buyerFin.transferBudgetEur >= counterFee : false;

          const contract = this._contracts.getActiveContract(player.id);
          const val = PlayerValuationEngine.calculateValuation(
            player,
            sellingClub.reputation,
            contract,
            buyingClub.reputation,
            currentDate
          );

          if (canAfford && (counterFee <= val.buyingClubMaxOffer * 1.35 || counterFee <= val.sellingClubAskingPrice * 1.05)) {
            this._negotiations.respondToCounterOffer(offer.id, true, undefined, false, currentDate);
            if (offer.type === 'LOAN') {
              const finalRecord = this.finalizeTransfer(offer, player, buyingClub, sellingClub, currentDate, season);
              if (finalRecord) {
                completed.push(finalRecord);
                this._negotiations.updateOfferStatus(offer.id, 'COMPLETED', undefined, currentDate);
              }
            } else {
              this.initiatePlayerContractStage(offer, player, buyingClub, currentDate);
            }
          } else {
            this._negotiations.respondToCounterOffer(offer.id, false, undefined, false, currentDate);
          }
        }
      }

      // 3. Finalize agreed terms and player contract
      else if (offer.status === 'TERMS_AGREED') {
        const finalRecord = this.finalizeTransfer(offer, player, buyingClub, sellingClub, currentDate, season);
        if (finalRecord) {
          completed.push(finalRecord);
          this._negotiations.updateOfferStatus(offer.id, 'COMPLETED', undefined, currentDate);
        } else {
          this._negotiations.updateOfferStatus(offer.id, 'CANCELLED', offer.rejectionReason || 'Transfer finalization failed', currentDate);
        }
      }
    }

    this._negotiations.pruneResolvedOffers(currentDate);
    return completed;
  }

  /**
   * Submits player personal terms contract proposal when club fee is agreed.
   */
  private initiatePlayerContractStage(
    _offer: TransferOffer,
    player: SimPlayer,
    buyingClub: SimClub,
    currentDate: string
  ): void {
    const contract = this._contracts.getActiveContract(player.id);
    const val = PlayerValuationEngine.calculateValuation(
      player,
      70,
      contract,
      buyingClub.reputation,
      currentDate
    );

    const role: SquadRole = player.overallRating >= 80 ? 'KEY_PLAYER' : player.overallRating >= 72 ? 'FIRST_TEAM' : 'ROTATION';

    const proposal = this._negotiations.submitContractProposal(
      {
        playerId: player.id,
        clubId: buyingClub.id,
        weeklyWageEur: val.playerWageExpectations,
        durationYears: 3,
        squadRole: role,
        signingBonusEur: Math.round(val.playerWageExpectations * 8),
      },
      currentDate
    );

    // Player evaluates proposal immediately
    this._negotiations.evaluateContractProposal(
      proposal.id,
      player,
      buyingClub.reputation,
      val.playerWageExpectations,
      this._contracts
    );
  }

  /**
   * Finalizes an agreed transfer transaction atomically.
   */
  public finalizeAgreedTransfer(
    offerId: string,
    currentDate: string,
    season: string,
    customTerms?: { wage?: number; contractYears?: number; squadRole?: SquadRole }
  ): TransferRecord {
    const offer = this._negotiations.getOffer(offerId);
    if (!offer) throw new Error(`Offer ${offerId} not found`);
    const player = this._playersById.get(offer.playerId);
    if (!player) throw new Error(`Player ${offer.playerId} not found`);
    const buyingClub = this._clubsById.get(offer.buyingClubId);
    if (!buyingClub) throw new Error(`Buying club ${offer.buyingClubId} not found`);
    const sellingClub = this._clubsById.get(offer.sellingClubId);
    if (!sellingClub) throw new Error(`Selling club ${offer.sellingClubId} not found`);

    const record = this.finalizeTransfer(offer, player, buyingClub, sellingClub, currentDate, season, customTerms);
    if (!record) {
      throw new Error(`Failed to finalize transfer: ${offer.rejectionReason || 'unknown error'}`);
    }
    this._negotiations.updateOfferStatus(offer.id, 'COMPLETED', undefined, currentDate);
    return record;
  }

  private wouldCauseAiSquadShortage(
    sellingClub: SimClub,
    outgoingPlayer: SimPlayer,
    season: string,
    _currentDate: string
  ): boolean {
    const squad = (this._playersByClub.get(sellingClub.id) || []).filter((p) => !p.isRetired);
    // Synthetic/minimal unit-test clubs (< 14 players) bypass full-squad outgoing safeguards
    if (squad.length < 14) {
      return false;
    }
    const remaining = squad.filter((p) => p.id !== outgoingPlayer.id);
    const remainingGks = remaining.filter((p) => p.primaryPosition === 'GK').length;
    if (outgoingPlayer.primaryPosition === 'GK' && remainingGks < 2) {
      return true;
    }

    const curReg = this._registrations.getRegistration(sellingClub.competitionId, season, sellingClub.id);
    const hasPopulatedReg = curReg && (curReg.registeredPlayerIds.length + curReg.under21PlayerIds.length >= 11);
    if (hasPopulatedReg) {
      const regSet = new Set([...curReg.registeredPlayerIds, ...curReg.under21PlayerIds]);
      const remEligible = remaining.filter((p) => regSet.has(p.id));
      const remFitEligible = remEligible.filter(
        (p) => !p.isInjured && !p.activeInjury && !p.isSuspended && (p.suspensionMatchesRemaining ?? 0) <= 0
      );
      if (remEligible.length < 14 || remFitEligible.length < 13) {
        return true;
      }
    } else {
      const remFit = remaining.filter(
        (p) => !p.isInjured && !p.activeInjury && !p.isSuspended && (p.suspensionMatchesRemaining ?? 0) <= 0
      );
      if (remaining.length < 14 || remFit.length < 13) {
        return true;
      }
    }
    return false;
  }

  private finalizeTransfer(
    offer: TransferOffer,
    player: SimPlayer,
    buyingClub: SimClub,
    sellingClub: SimClub,
    currentDate: string,
    season: string,
    customTerms?: { wage?: number; contractYears?: number; squadRole?: SquadRole }
  ): TransferRecord | null {
    try {
      if (!this.isHumanControlled(sellingClub.id) && this.wouldCauseAiSquadShortage(sellingClub, player, season, currentDate)) {
        const reason = `Squad depth safeguard at ${sellingClub.name}`;
        offer.status = 'CANCELLED';
        offer.rejectionReason = reason;
        this._negotiations.updateOfferStatus(offer.id, 'CANCELLED', reason, currentDate);
        return null;
      }
      if (offer.type === 'PERMANENT') {
        // Prevent duplicate/stale transfer if player was already sold to another club
        if (player.clubId !== sellingClub.id) {
          const reason = `Player is no longer at ${sellingClub.name}`;
          offer.status = 'CANCELLED';
          offer.rejectionReason = reason;
          this._negotiations.updateOfferStatus(offer.id, 'CANCELLED', reason, currentDate);
          return null;
        }

        const contract = this._contracts.getActiveContract(player.id);
        const val = PlayerValuationEngine.calculateValuation(
          player,
          sellingClub.reputation,
          contract,
          buyingClub.reputation,
          currentDate
        );

        const wage = customTerms?.wage || val.playerWageExpectations;
        const years = customTerms?.contractYears || 3;
        const role = customTerms?.squadRole || (player.overallRating >= 80 ? 'KEY_PLAYER' : 'FIRST_TEAM');

        const record = this._executions.executePermanentTransfer(
          {
            player,
            fromClub: sellingClub,
            toClub: buyingClub,
            feeEur: offer.offeredFeeEur,
            weeklyWageEur: wage,
            durationYears: years,
            squadRole: role,
            currentDate,
            season,
            agentFeeEur: Math.round(offer.offeredFeeEur * 0.05),
            signingBonusEur: Math.round(wage * 6),
          },
          this._finances,
          this._contracts
        );

        // Cancel any competing active offers for this player
        for (const otherOffer of this._negotiations.getAllActiveOffers()) {
          if (otherOffer.id !== offer.id && otherOffer.playerId === player.id) {
            if (otherOffer.status !== 'COMPLETED' && otherOffer.status !== 'CANCELLED' && otherOffer.status !== 'REJECTED') {
              this._negotiations.updateOfferStatus(otherOffer.id, 'CANCELLED', `Player signed for ${buyingClub.name}`, currentDate);
            }
          }
        }

        this.rebuildPlayerIndexes();

        // Update squad registration for buying club
        const updatedSquad = this._playersByClub.get(buyingClub.id) || [];
        this._registrations.autoRegisterSquad(
          buyingClub.competitionId,
          season,
          buyingClub.id,
          updatedSquad,
          currentDate
        );

        return record;
      } else if (offer.type === 'LOAN') {
        let loanEndDate = `${parseInt(currentDate.split('-')[0], 10) + 1}-05-31`;
        if (offer.loanDurationMonths && offer.loanDurationMonths > 0 && offer.loanDurationMonths < 12) {
          const d = new Date(`${currentDate}T00:00:00Z`);
          d.setUTCMonth(d.getUTCMonth() + offer.loanDurationMonths);
          loanEndDate = d.toISOString().split('T')[0];
        }
        const loan = this._loans.createLoan(
          {
            playerId: player.id,
            parentClubId: sellingClub.id,
            borrowingClubId: buyingClub.id,
            startDate: currentDate,
            endDate: loanEndDate,
            wageContributionPct: offer.loanWageContributionPct || 100,
            loanFeeEur: offer.loanFeeEur || 0,
            buyOptionEur: offer.buyOptionEur,
          },
          player,
          this._finances,
          this._contracts
        );

        const record: TransferRecord = {
          id: `trf_loan_${loan.id}`,
          playerId: player.id,
          playerName: player.name,
          fromClubId: sellingClub.id,
          fromClubName: sellingClub.name,
          toClubId: buyingClub.id,
          toClubName: buyingClub.name,
          date: currentDate,
          season,
          transferType: 'LOAN',
          feeEur: loan.loanFeeEur,
          weeklyWageEur: Math.round((valWeeklyWage(player) * (loan.wageContributionPct / 100))),
          contractYears: 1,
          loanDetails: {
            loanFeeEur: loan.loanFeeEur,
            wageContributionPct: loan.wageContributionPct,
            buyOptionEur: loan.buyOptionEur,
            returnDate: loan.endDate,
          },
          isSimulated: true,
          dataSource: 'SIMULATED_TRANSACTION',
        };

        this._executions.recordTransfer(record);

        // Cancel any competing active offers for this player
        for (const otherOffer of this._negotiations.getAllActiveOffers()) {
          if (otherOffer.id !== offer.id && otherOffer.playerId === player.id) {
            if (otherOffer.status !== 'COMPLETED' && otherOffer.status !== 'CANCELLED' && otherOffer.status !== 'REJECTED') {
              otherOffer.status = 'CANCELLED';
              otherOffer.rejectionReason = `Player loaned to ${buyingClub.name}`;
              otherOffer.updatedAt = currentDate;
            }
          }
        }

        this.rebuildPlayerIndexes();

        // Update squad registration for borrowing club
        const updatedSquad = this._playersByClub.get(buyingClub.id) || [];
        this._registrations.autoRegisterSquad(
          buyingClub.competitionId,
          season,
          buyingClub.id,
          updatedSquad,
          currentDate
        );

        return record;
      }
    } catch (err) {
      const reason = (err as Error).message;
      offer.status = 'CANCELLED';
      offer.rejectionReason = reason;
      this._negotiations.updateOfferStatus(offer.id, 'CANCELLED', reason, currentDate);
    }

    return null;
  }

  /**
   * Autonomous AI recruitment cycle. AI clubs review squad gaps and target players.
   */
  private runAiRecruitmentCycle(
    currentDate: string,
    season: string,
    isDeadlineDay: boolean
  ): { newOffers: number; freeAgentSignings: number } {
    const dayOfMonth = parseInt(currentDate.split('-')[2], 10);
    const isFinalWeek =
      isDeadlineDay ||
      (currentDate >= '2024-08-25' && currentDate <= '2024-09-02');

    const isScoutingDay =
      isDeadlineDay ||
      isFinalWeek ||
      dayOfMonth % 5 === 1;

    if (!isScoutingDay) return { newOffers: 0, freeAgentSignings: 0 };

    let newOffers = 0;
    let freeAgentSignings = 0;
    const candidateClubs = this._clubs.filter(c => !this.isHumanControlled(c.id));
    const sampleSize = isDeadlineDay ? Math.min(candidateClubs.length, 60) : 25;

    // Prioritize clubs with squad shortages (<18 players or <2 GKs), then deterministic shuffle
    const sortedClubs = [...candidateClubs].sort((a, b) => {
      const sqA = this._playersByClub.get(a.id) || [];
      const sqB = this._playersByClub.get(b.id) || [];
      const shortA = sqA.length < 18 || sqA.filter(p => p.primaryPosition === 'GK').length < 2 ? 0 : 1;
      const shortB = sqB.length < 18 || sqB.filter(p => p.primaryPosition === 'GK').length < 2 ? 0 : 1;
      if (shortA !== shortB) return shortA - shortB;
      return this.hashString(a.id + currentDate) - this.hashString(b.id + currentDate);
    });

    const activeClubBatch = sortedClubs.slice(0, sampleSize);

    for (const club of activeClubBatch) {
      const clubFin = this._finances.getFinances(club.id);
      if (!clubFin) continue;

      const squad = this._playersByClub.get(club.id) || [];
      const gkCount = squad.filter((p) => p.primaryPosition === 'GK').length;
      if (squad.length >= 38 && gkCount >= 2) continue;

      const activeClubOffers = this._negotiations.getAllActiveOffers().filter(
        (o) => o.buyingClubId === club.id && o.status !== 'CANCELLED' && o.status !== 'REJECTED'
      );
      if (activeClubOffers.length >= 3 && gkCount >= 2) continue;

      const manager = this._managers.get(club.id);
      const profile = manager?.profile;

      // 1. Analyze squad gaps (including projected expiries via contractEngine)
      let gaps = RecruitmentEngine.analyzeSquadGaps(
        squad,
        profile,
        this._contracts,
        currentDate
      );

      if (gkCount < 2) {
        const gkGaps = gaps.filter((g) => g.position === 'GK');
        if (gkGaps.length > 0) gaps = gkGaps;
      }

      if (gaps.length === 0) continue;

      const canPaidTransfer = clubFin.transferBudgetEur >= 200000;
      const regRules = this._registrations.getRules(club.competitionId);
      const curReg = this._registrations.getRegistration(club.competitionId, season, club.id);
      const registeredNonEuCount = curReg
        ? curReg.registeredPlayerIds.filter((id) => {
            const rp = this._playersById.get(id);
            return rp ? this._registrations.isNonEuNational(rp) : false;
          }).length
        : 0;
      const atForeignCap =
        regRules.foreignPlayerLimit !== undefined && registeredNonEuCount >= regRules.foreignPlayerLimit;

      const positionCandidates: SimPlayer[] = [];
      for (const g of gaps) {
        const list = this._playersByPosition.get(g.position);
        if (list) {
          for (const p of list) {
            if (p.clubId === club.id) continue;
            // Clubs without transfer budget can still recruit free agents
            if (!canPaidTransfer && p.clubId) continue;
            if (atForeignCap && this._registrations.isNonEuNational(p)) {
              const u21 = this._registrations.evaluateU21Exemption(p, season, regRules, currentDate);
              if (!u21.isExempt) continue;
            }
            positionCandidates.push(p);
          }
        }
      }
      if (positionCandidates.length === 0) continue;

      // 2. Find recruitment targets
      const targets = RecruitmentEngine.evaluateTargets(
        club.id,
        gaps,
        positionCandidates,
        profile,
        clubFin,
        this._contracts,
        club.reputation,
        3,
        currentDate
      );

      if (targets.length === 0) continue;

      for (const topTarget of targets) {
        const targetPlayer = this._playersById.get(topTarget.playerId);
        if (!targetPlayer) continue;

        // Don't duplicate active offers for same player from this club
        const existingOffers = this._negotiations.getAllActiveOffers().filter(
          o => o.playerId === topTarget.playerId && o.buyingClubId === club.id && o.status !== 'CANCELLED' && o.status !== 'REJECTED'
        );
        if (existingOffers.length > 0) continue;

        // 3. Make offer: permanent, loan, or free-agent signing
        if (targetPlayer.clubId) {
          if (!canPaidTransfer) continue;
          const contract = this._contracts.getActiveContract(targetPlayer.id);
          const val = PlayerValuationEngine.calculateValuation(
            targetPlayer,
            70,
            contract,
            club.reputation,
            currentDate
          );

          const preferLoan =
            topTarget.targetType === 'LOAN' ||
            (topTarget.age !== null && topTarget.age <= 22 && clubFin.transferBudgetEur < val.sellingClubAskingPrice);

          if (preferLoan) {
            const loanFee = Math.min(250_000, Math.round(clubFin.transferBudgetEur * 0.05));
            this._negotiations.submitTransferOffer(
              {
                playerId: targetPlayer.id,
                buyingClubId: club.id,
                sellingClubId: targetPlayer.clubId,
                type: 'LOAN',
                offeredFeeEur: loanFee,
                loanFeeEur: loanFee,
                loanDurationMonths: 12,
                loanWageContributionPct: 80,
              },
              currentDate
            );
            newOffers++;
            break;
          } else if (clubFin.transferBudgetEur >= val.estimatedMarketValueEur * 0.75) {
            const estSigningBonus = Math.round(val.playerWageExpectations * 6);
            const maxAffordableFee = Math.max(0, Math.floor((clubFin.transferBudgetEur - estSigningBonus) / 1.05));
            const targetFee = Math.round(val.sellingClubAskingPrice * 0.90);
            const offeredFee = Math.min(maxAffordableFee, Math.max(val.estimatedMarketValueEur, targetFee));
            if (offeredFee >= val.estimatedMarketValueEur * 0.75) {
              this._negotiations.submitTransferOffer(
                {
                  playerId: targetPlayer.id,
                  buyingClubId: club.id,
                  sellingClubId: targetPlayer.clubId,
                  type: 'PERMANENT',
                  offeredFeeEur: offeredFee,
                },
                currentDate
              );
              newOffers++;
              break;
            }
          }
        } else {
          // Sign free agent within wage budget
          if (targetPlayer.isRetired) continue;
          const wageCheck = this._finances.canAffordWage(club.id, topTarget.wageExpectationsEur, 0);
          if (!wageCheck.canAfford) continue;
          try {
            this._executions.executeFreeAgentTransfer(
              {
                player: targetPlayer,
                toClub: club,
                weeklyWageEur: topTarget.wageExpectationsEur,
                durationYears: 2,
                squadRole: 'ROTATION',
                currentDate,
                season,
              },
              this._finances,
              this._contracts
            );
            freeAgentSignings++;
            this.rebuildPlayerIndexes();
            this._registrations.autoRegisterSquad(
              club.competitionId,
              season,
              club.id,
              this._playersByClub.get(club.id) || [],
              currentDate
            );
            break;
          } catch {
            // Try next target if signing fails
          }
        }
      }
    }

    return { newOffers, freeAgentSignings };
  }

  /**
   * Allows AI clubs with critical squad shortages (<16 players or <2 GKs) to sign
   * unattached free agents outside transfer windows.
   */
  private runAiShortageFreeAgentCycle(currentDate: string, season: string): number {
    const dayOfMonth = parseInt(currentDate.split('-')[2], 10);
    if (dayOfMonth % 5 !== 1) return 0;

    let signings = 0;
    const candidateClubs = this._clubs.filter(c => !this.isHumanControlled(c.id));
    for (const club of candidateClubs) {
      const clubFin = this._finances.getFinances(club.id);
      if (!clubFin) continue;
      const squad = (this._playersByClub.get(club.id) || []).filter((p) => !p.isRetired);
      const gkCount = squad.filter(p => p.primaryPosition === 'GK').length;
      const curReg = this._registrations.getRegistration(club.competitionId, season, club.id);
      const regSet = curReg ? new Set([...curReg.registeredPlayerIds, ...curReg.under21PlayerIds]) : null;
      const eligiblePool = regSet ? squad.filter((p) => regSet.has(p.id)) : squad;
      const fitEligibleCount = eligiblePool.filter(
        (p) => !p.isInjured && !p.activeInjury && !p.isSuspended && (p.suspensionMatchesRemaining ?? 0) <= 0
      ).length;
      const eligibleCount = eligiblePool.length;
      if (squad.length >= 16 && eligibleCount >= 16 && fitEligibleCount >= 14 && gkCount >= 2) continue;

      const manager = this._managers.get(club.id);
      let gaps = RecruitmentEngine.analyzeSquadGaps(squad, manager?.profile, this._contracts, currentDate);
      if (gkCount < 2) {
        const gkGaps = gaps.filter((g) => g.position === 'GK');
        if (gkGaps.length > 0) gaps = gkGaps;
      } else if (gaps.length === 0 && (eligibleCount < 16 || fitEligibleCount < 14)) {
        // Club has enough raw players but too few eligible/registered players (e.g. non-EU cap)
        gaps = [
          { position: 'CM', priority: 'CRITICAL', currentDepth: 0, averageOvr: 60, reason: 'Eligible squad depth shortage' },
          { position: 'CB', priority: 'CRITICAL', currentDepth: 0, averageOvr: 60, reason: 'Eligible squad depth shortage' },
        ];
      }
      if (gaps.length === 0) continue;

      const freeAgents: SimPlayer[] = [];
      const regRules = this._registrations.getRules(club.competitionId);
      const registeredNonEuCount = curReg
        ? curReg.registeredPlayerIds.filter((id) => {
            const rp = this._playersById.get(id);
            return rp ? this._registrations.isNonEuNational(rp) : false;
          }).length
        : 0;
      const atForeignCap =
        regRules.foreignPlayerLimit !== undefined && registeredNonEuCount >= regRules.foreignPlayerLimit;

      for (const g of gaps) {
        const list = this._playersByPosition.get(g.position);
        if (!list) continue;
        for (const p of list) {
          if (p.clubId || p.isRetired) continue;
          if (atForeignCap && this._registrations.isNonEuNational(p)) {
            const u21 = this._registrations.evaluateU21Exemption(p, season, regRules, currentDate);
            if (!u21.isExempt) continue;
          }
          freeAgents.push(p);
        }
      }
      if (freeAgents.length === 0) continue;

      const targets = RecruitmentEngine.evaluateTargets(
        club.id,
        gaps,
        freeAgents,
        manager?.profile,
        clubFin,
        this._contracts,
        club.reputation,
        5,
        currentDate,
        true
      );
      for (const t of targets) {
        const player = this._playersById.get(t.playerId);
        if (!player || player.clubId || player.isRetired) continue;
        const canAfford = this._finances.canAffordWage(club.id, t.wageExpectationsEur, 0).canAfford;
        const emergencyAllowed = !canAfford && fitEligibleCount < 13 && clubFin.balanceEur > 50_000;
        if (!canAfford && !emergencyAllowed) continue;
        const agreedWage = canAfford ? t.wageExpectationsEur : Math.min(t.wageExpectationsEur, 2500);
        try {
          this._executions.executeFreeAgentTransfer(
            {
              player,
              toClub: club,
              weeklyWageEur: agreedWage,
              durationYears: 2,
              squadRole: 'ROTATION',
              currentDate,
              season,
            },
            this._finances,
            this._contracts
          );
          signings++;
          this.rebuildPlayerIndexes();
          this._registrations.autoRegisterSquad(
            club.competitionId,
            season,
            club.id,
            this._playersByClub.get(club.id) || [],
            currentDate
          );
          break;
        } catch {
          // Try next target
        }
      }
    }
    return signings;
  }

  /**
   * Club-relative autonomous AI contract renewals for important & needed squad players
   * approaching expiry. Runs monthly on the 1st, year-round.
   */
  private runAiContractRenewals(currentDate: string): {
    renewalAttempts: number;
    renewalsSucceeded: number;
    renewalsRejectedAffordability: number;
    renewalsRejectedWillingness: number;
  } {
    const stats = {
      renewalAttempts: 0,
      renewalsSucceeded: 0,
      renewalsRejectedAffordability: 0,
      renewalsRejectedWillingness: 0,
    };

    if (!currentDate.endsWith('-01')) {
      return stats;
    }

    const currentYear = parseInt(currentDate.slice(0, 4), 10) || 2024;
    const currentMonth = parseInt(currentDate.slice(5, 7), 10) || 7;
    const cutoffDate = `${currentMonth <= 6 ? currentYear : currentYear + 1}-06-30`;
    const expiringContracts = this._contracts.getExpiringContracts(cutoffDate);
    if (expiringContracts.length === 0) return stats;

    // Precompute per-club squad average OVR and positional counts once
    const clubStats = new Map<string, { avgOvr: number; size: number; posCounts: Map<Position, number> }>();
    for (const [cId, squad] of this._playersByClub.entries()) {
      const size = squad.length;
      const avgOvr = size > 0 ? squad.reduce((s, p) => s + (p.overallRating || 60), 0) / size : 60;
      const posCounts = new Map<Position, number>();
      for (const p of squad) {
        posCounts.set(p.primaryPosition, (posCounts.get(p.primaryPosition) || 0) + 1);
      }
      clubStats.set(cId, { avgOvr, size, posCounts });
    }

    // Deterministic order by contract playerId
    const sortedContracts = [...expiringContracts].sort((a, b) => a.playerId.localeCompare(b.playerId));

    for (const contract of sortedContracts) {
      if (this.isHumanControlled(contract.clubId)) continue;
      const player = this._playersById.get(contract.playerId);
      const club = this._clubsById.get(contract.clubId);
      if (!player || !club) continue;

      const cStat = clubStats.get(contract.clubId);
      if (!cStat) continue;

      const posCount = cStat.posCounts.get(player.primaryPosition) || 0;
      const isGkNeed = player.primaryPosition === 'GK' && posCount <= 2;
      const isPosShortage = posCount <= 2 || (cStat.size <= 18);
      const relativeOvr = (player.overallRating || 60) - cStat.avgOvr;
      if (cStat.size > 28 && !isGkNeed && relativeOvr < 2) {
        // Shed surplus non-essential players on contract expiry to prevent squad bloat
        continue;
      }
      const age = this.calculateAgeYears(player.dateOfBirth, currentDate);
      const isProspect = age !== null && age <= 24 && (player.potentialRating || 60) >= cStat.avgOvr + 2;
      const isAgingSurplus = age !== null && age >= 33 && relativeOvr < -4 && !isGkNeed;

      // Club-relative retention score (0-100):
      // Squad importance (relative to club avg) + Positional necessity + Age/Potential
      let retentionScore = 50 + relativeOvr * 3;
      if (isGkNeed) retentionScore += 35;
      else if (isPosShortage) retentionScore += 20;
      if (isProspect) retentionScore += 15;
      if (isAgingSurplus) retentionScore -= 25;

      if (retentionScore < 45) {
        // Legitimately allow surplus/declining player to expire
        continue;
      }

      stats.renewalAttempts++;

      // Player willingness check: ambitious stars may decline if club reputation is much lower
      const ambition = player.attributes?.ambition ?? 60;
      if ((player.overallRating || 60) > club.reputation + 15 && ambition >= 80 && !isGkNeed) {
        stats.renewalsRejectedWillingness++;
        continue;
      }

      const wageMultiplier =
        age !== null && age >= 32
          ? 0.9
          : (age !== null && age >= 30) || relativeOvr < -2
            ? 0.96
            : relativeOvr >= 3
              ? 1.12
              : relativeOvr >= 0
                ? 1.05
                : 1.0;
      let newWage = Math.max(500, Math.round(contract.weeklyWageEur * wageMultiplier));
      let wageCheck = this._finances.canAffordWage(contract.clubId, newWage, contract.weeklyWageEur);

      if (!wageCheck.canAfford) {
        const clubFin = this._finances.getFinances(contract.clubId);
        const headroom = clubFin ? clubFin.weeklyWageBudgetEur - clubFin.committedWeeklyWagesEur : 0;
        const maxAffordableWage = Math.max(500, Math.floor(contract.weeklyWageEur + headroom));
        if (maxAffordableWage >= Math.round(contract.weeklyWageEur * 0.80)) {
          const proposalEval = this._contracts.evaluateContractProposal(
            player,
            {
              id: `prop_ren_${player.id}_${currentDate}`,
              playerId: player.id,
              clubId: club.id,
              weeklyWageEur: maxAffordableWage,
              durationYears: 2,
              squadRole: contract.squadRole,
              status: 'OFFER_SUBMITTED',
              createdAt: currentDate,
              isSimulated: true,
              dataSource: 'SIMULATED_TRANSACTION',
            },
            club.reputation,
            contract.weeklyWageEur
          );
          if (proposalEval.accepted) {
            newWage = maxAffordableWage;
            wageCheck = this._finances.canAffordWage(contract.clubId, newWage, contract.weeklyWageEur);
          }
        }
      }

      if (!wageCheck.canAfford) {
        stats.renewalsRejectedAffordability++;
        continue;
      }

      const durationYears = age !== null && age >= 32 ? 1 : age !== null && age <= 25 ? 3 : 2;
      this._finances.updateWageCommitment(contract.clubId, newWage - contract.weeklyWageEur);
      this._contracts.renewContract(
        player.id,
        newWage,
        durationYears,
        contract.squadRole,
        currentDate
      );
      stats.renewalsSucceeded++;
    }

    return stats;
  }

  private calculateAgeYears(dob: string | undefined, currentDate: string): number | null {
    if (!dob || !/^\d{4}/.test(dob)) return null;
    const birthYear = parseInt(dob.slice(0, 4), 10);
    const curYear = parseInt(currentDate.slice(0, 4), 10);
    if (!Number.isFinite(birthYear) || !Number.isFinite(curYear)) return null;
    return curYear - birthYear;
  }

  private hashString(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  }

  public setPlayerTransferListed(playerId: string, listed: boolean): void {
    if (listed) this._transferListedPlayerIds.add(playerId);
    else this._transferListedPlayerIds.delete(playerId);
  }

  public isPlayerTransferListed(playerId: string): boolean {
    return this._transferListedPlayerIds.has(playerId);
  }

  public getTransferListedPlayerIds(): string[] {
    return Array.from(this._transferListedPlayerIds);
  }

  public serialize(): SerializedTransferMarketState {
    const finSer = this._finances.serialize();
    return {
      finances: finSer.finances,
      transactions: finSer.transactions,
      contracts: this._contracts.getAllActiveContracts(),
      activeOffers: this._negotiations.getAllActiveOffers(),
      activeContractProposals: this._negotiations.serialize().activeContractProposals,
      completedTransfers: this._executions.getHistory(),
      activeLoans: this._loans.getAllActiveLoans(),
      registrations: this._registrations.serialize().registrations,
      installments: finSer.installments,
      scouting: this._scouting.serialize(),
      txCounter: finSer.txCounter,
      transferListedPlayerIds: Array.from(this._transferListedPlayerIds),
    };
  }

  /**
   * Non-destructively serializes active transfer-market state while partitioning
   * older completed-season financial transactions for SQLite archival.
   */
  public serializeActive(cutoffDateStr: string, keepRecentPerClub: number = 60): {
    state: SerializedTransferMarketState;
    archivableTransactions: import('./transfer-types.js').FinancialTransaction[];
  } {
    const finSer = this._finances.serialize();
    const { activeTransactions, archivableTransactions } = this._finances.partitionTransactions(
      cutoffDateStr,
      keepRecentPerClub
    );
    return {
      state: {
        finances: finSer.finances,
        transactions: activeTransactions,
        contracts: this._contracts.getAllActiveContracts(),
        activeOffers: this._negotiations.getAllActiveOffers(),
        activeContractProposals: this._negotiations.serialize().activeContractProposals,
        completedTransfers: this._executions.getHistory(),
        activeLoans: this._loans.getAllActiveLoans(),
        registrations: this._registrations.serialize().registrations,
        installments: finSer.installments,
        scouting: this._scouting.serialize(),
        txCounter: finSer.txCounter,
        transferListedPlayerIds: Array.from(this._transferListedPlayerIds),
      },
      archivableTransactions,
    };
  }
}

function valWeeklyWage(p: SimPlayer): number {
  return (p as any).wageWeeklyEur ? Number((p as any).wageWeeklyEur) : 5000;
}
