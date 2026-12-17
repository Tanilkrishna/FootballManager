import { SimPlayer } from '../types/index.js';
import {
  ContractProposal,
  NegotiationStatus,
  PlayerContract,
  SquadRole,
  TransferOffer,
  TransferType,
} from './transfer-types.js';
import { PlayerValuationEngine } from './player-valuation.js';
import { ContractEngine } from './contract-engine.js';

export class NegotiationEngine {
  private _activeOffers: Map<string, TransferOffer> = new Map();
  private _activeContractProposals: Map<string, ContractProposal> = new Map();
  private _offerCounter = 0;
  private _proposalCounter = 0;

  constructor(serialized?: {
    activeOffers: TransferOffer[];
    activeContractProposals: ContractProposal[];
  }) {
    if (serialized) {
      for (const o of serialized.activeOffers) {
        this._activeOffers.set(o.id, { ...o });
      }
      for (const p of serialized.activeContractProposals) {
        this._activeContractProposals.set(p.id, { ...p });
      }
      const maxSuffix = (ids: string[]): number =>
        ids.reduce((mx, id) => {
          const m = /_(\d+)$/.exec(id);
          return m ? Math.max(mx, Number(m[1])) : mx;
        }, 0);
      this._offerCounter = Math.max(serialized.activeOffers.length, maxSuffix(serialized.activeOffers.map((o) => o.id)));
      this._proposalCounter = Math.max(
        serialized.activeContractProposals.length,
        maxSuffix(serialized.activeContractProposals.map((p) => p.id))
      );
    }
  }

  public getOffer(offerId: string): TransferOffer | undefined {
    return this._activeOffers.get(offerId);
  }

  public getAllActiveOffers(): TransferOffer[] {
    return Array.from(this._activeOffers.values()).map(o => ({ ...o }));
  }

  /**
   * Authoritatively updates an offer's status in the internal map so state transitions
   * persist across ticks and serialization.
   */
  public updateOfferStatus(
    offerId: string,
    status: TransferOffer['status'],
    rejectionReason?: string,
    updatedAt?: string
  ): void {
    const stored = this._activeOffers.get(offerId);
    if (!stored) return;
    stored.status = status;
    if (rejectionReason !== undefined) stored.rejectionReason = rejectionReason;
    if (updatedAt !== undefined) stored.updatedAt = updatedAt;
  }

  /**
   * Prunes resolved (COMPLETED, REJECTED, CANCELLED) offers from the active map
   * to prevent unbounded growth across multi-decade careers.
   */
  public pruneResolvedOffers(currentDate?: string): number {
    let pruned = 0;
    for (const [id, offer] of this._activeOffers.entries()) {
      if (offer.status === 'COMPLETED' || offer.status === 'REJECTED' || offer.status === 'CANCELLED') {
        this._activeOffers.delete(id);
        pruned++;
      }
    }
    const cutoffMs = currentDate ? Date.parse(currentDate) - 14 * 86400_000 : NaN;
    for (const [id, prop] of this._activeContractProposals.entries()) {
      if (
        prop.status === 'COMPLETED' ||
        prop.status === 'REJECTED' ||
        prop.status === 'CANCELLED' ||
        (prop.status === 'TERMS_AGREED' && Number.isFinite(cutoffMs) && Date.parse(prop.createdAt) < cutoffMs)
      ) {
        this._activeContractProposals.delete(id);
        pruned++;
      }
    }
    return pruned;
  }

  public getOffersForClub(clubId: string): { buying: TransferOffer[]; selling: TransferOffer[] } {
    const buying: TransferOffer[] = [];
    const selling: TransferOffer[] = [];
    for (const o of this._activeOffers.values()) {
      if (o.buyingClubId === clubId) buying.push({ ...o });
      if (o.sellingClubId === clubId) selling.push({ ...o });
    }
    return { buying, selling };
  }

  public getContractProposal(proposalId: string): ContractProposal | undefined {
    return this._activeContractProposals.get(proposalId);
  }

  public getAllContractProposals(): ContractProposal[] {
    return Array.from(this._activeContractProposals.values()).map(p => ({ ...p }));
  }

  /**
   * Submits a formal transfer or loan offer from buying club to selling club.
   */
  public submitTransferOffer(
    data: {
      playerId: string;
      buyingClubId: string;
      sellingClubId: string;
      type: TransferType;
      offeredFeeEur: number;
      installments?: Array<{ amountEur: number; dueDate: string }>;
      performanceAddOns?: Array<{ condition: string; bonusEur: number }>;
      sellOnPercentage?: number;
      loanDurationMonths?: number;
      loanFeeEur?: number;
      loanWageContributionPct?: number;
      buyOptionEur?: number;
    },
    currentDate: string
  ): TransferOffer {
    this._offerCounter++;
    const offer: TransferOffer = {
      id: `off_${Date.now()}_${this._offerCounter}`,
      playerId: data.playerId,
      buyingClubId: data.buyingClubId,
      sellingClubId: data.sellingClubId,
      type: data.type,
      offeredFeeEur: data.offeredFeeEur,
      installments: data.installments,
      performanceAddOns: data.performanceAddOns,
      sellOnPercentage: data.sellOnPercentage,
      loanDurationMonths: data.loanDurationMonths,
      loanFeeEur: data.loanFeeEur,
      loanWageContributionPct: data.loanWageContributionPct,
      buyOptionEur: data.buyOptionEur,
      status: 'OFFER_SUBMITTED',
      round: 1,
      createdAt: currentDate,
      updatedAt: currentDate,
      isSimulated: true,
      dataSource: 'SIMULATED_TRANSACTION',
    };

    this._activeOffers.set(offer.id, offer);
    return offer;
  }

  /**
   * Selling club evaluates an incoming transfer offer.
   * STRICT HUMAN PROTECTION: If selling club is human-controlled, automated resolution is withheld.
   */
  public evaluateOfferBySellingClub(
    offerId: string,
    player: SimPlayer,
    contract: PlayerContract | undefined,
    sellingClubReputation: number,
    buyingClubReputation: number,
    isHumanSellingClub: boolean = false,
    currentDate: string = '2024-07-01'
  ): { status: NegotiationStatus; counterOfferFeeEur?: number; reason?: string } {
    const offer = this._activeOffers.get(offerId);
    if (!offer) {
      throw new Error(`Offer ${offerId} not found`);
    }

    // HUMAN PROTECTION: Do not auto-decide for human manager!
    if (isHumanSellingClub) {
      offer.status = 'PENDING_RESPONSE';
      offer.updatedAt = currentDate;
      return {
        status: 'PENDING_RESPONSE',
        reason: 'Awaiting human manager review and manual response.',
      };
    }

    // Calculate objective valuation & asking price
    const val = PlayerValuationEngine.calculateValuation(
      player,
      sellingClubReputation,
      contract,
      buyingClubReputation,
      currentDate
    );

    const askingPrice = val.sellingClubAskingPrice;

    // Handle Loans
    if (offer.type === 'LOAN') {
      const offeredWagePct = offer.loanWageContributionPct || 0;
      if (offeredWagePct >= 70 || (offer.loanFeeEur && offer.loanFeeEur > 500000)) {
        offer.status = 'TERMS_AGREED';
        offer.updatedAt = currentDate;
        return { status: 'TERMS_AGREED', reason: 'Loan wage contribution and fees acceptable' };
      } else {
        offer.status = 'COUNTER_OFFER';
        offer.counterOfferFeeEur = Math.round(askingPrice * 0.1);
        offer.loanWageContributionPct = 100;
        offer.updatedAt = currentDate;
        return {
          status: 'COUNTER_OFFER',
          reason: 'Selling club requests 100% wage coverage for loan',
        };
      }
    }

    // Handle Permanent Transfers
    const offeredFee = offer.offeredFeeEur;

    // 1. Full acceptance (at or above 90% of asking price)
    if (offeredFee >= askingPrice * 0.90) {
      offer.status = 'TERMS_AGREED';
      offer.updatedAt = currentDate;
      return {
        status: 'TERMS_AGREED',
        reason: `Offered fee €${offeredFee.toLocaleString()} meets or exceeds acceptable threshold (€${Math.round(askingPrice * 0.90).toLocaleString()})`,
      };
    }

    // 2. Counter-offer range: within 65% - 89% of asking price
    if (offeredFee >= askingPrice * 0.65) {
      if (offer.round >= 3) {
        // After 3 rounds of stalemate, reject if gap remains
        offer.status = 'REJECTED';
        offer.rejectionReason = 'Valuation gap could not be bridged after repeated negotiation rounds';
        offer.updatedAt = currentDate;
        return { status: 'REJECTED', reason: offer.rejectionReason };
      }

      // Propose counteroffer between offer and asking price
      const counterFee = Math.round((offeredFee + askingPrice) / 2);
      offer.status = 'COUNTER_OFFER';
      offer.counterOfferFeeEur = counterFee;
      offer.round++;
      offer.updatedAt = currentDate;
      return {
        status: 'COUNTER_OFFER',
        counterOfferFeeEur: counterFee,
        reason: `Selling club countered with €${counterFee.toLocaleString()}`,
      };
    }

    // 3. Lowball offer (< 75% of asking price)
    if (offer.round >= 2 || offeredFee < askingPrice * 0.50) {
      offer.status = 'REJECTED';
      offer.rejectionReason = `Offered fee €${offeredFee.toLocaleString()} is unacceptably below valuation (€${askingPrice.toLocaleString()})`;
      offer.updatedAt = currentDate;
      return { status: 'REJECTED', reason: offer.rejectionReason };
    }

    // First round counter at full asking price
    offer.status = 'COUNTER_OFFER';
    offer.counterOfferFeeEur = askingPrice;
    offer.round++;
    offer.updatedAt = currentDate;
    return {
      status: 'COUNTER_OFFER',
      counterOfferFeeEur: askingPrice,
      reason: `Selling club insists on asking price of €${askingPrice.toLocaleString()}`,
    };
  }

  /**
   * Selling club (especially human managers) responds directly to an incoming offer.
   */
  public respondAsSeller(
    offerId: string,
    action: 'ACCEPT' | 'REJECT' | 'COUNTER',
    counterFeeEur?: number,
    currentDate: string = '2024-07-01'
  ): { status: NegotiationStatus; offer: TransferOffer; reason?: string } {
    const offer = this._activeOffers.get(offerId);
    if (!offer) {
      throw new Error(`Offer ${offerId} not found`);
    }

    if (action === 'ACCEPT') {
      offer.status = 'TERMS_AGREED';
      offer.updatedAt = currentDate;
      return { status: 'TERMS_AGREED', offer, reason: 'Offer accepted by selling club' };
    }

    if (action === 'REJECT') {
      offer.status = 'REJECTED';
      offer.rejectionReason = 'Rejected by selling club manager';
      offer.updatedAt = currentDate;
      return { status: 'REJECTED', offer, reason: 'Rejected by selling club manager' };
    }

    // COUNTER
    offer.status = 'COUNTER_OFFER';
    offer.counterOfferFeeEur = counterFeeEur || offer.offeredFeeEur;
    offer.round++;
    offer.updatedAt = currentDate;
    return {
      status: 'COUNTER_OFFER',
      offer,
      reason: `Selling club countered with €${offer.counterOfferFeeEur.toLocaleString()}`,
    };
  }

  /**
   * Buying club responds to a selling club's counter-offer.
   * STRICT HUMAN PROTECTION: If buying club is human-controlled, automated response is withheld.
   */
  public respondToCounterOffer(
    offerId: string,
    accepted: boolean,
    newFeeEur?: number,
    isHumanBuyingClub: boolean = false,
    currentDate: string = '2024-07-01'
  ): { status: NegotiationStatus; offer: TransferOffer; reason?: string } {
    const offer = this._activeOffers.get(offerId);
    if (!offer) {
      throw new Error(`Offer ${offerId} not found`);
    }

    if (isHumanBuyingClub && newFeeEur === undefined && !accepted) {
      return {
        status: offer.status,
        offer,
        reason: 'Awaiting human manager action.',
      };
    }

    if (accepted) {
      if (offer.counterOfferFeeEur) {
        offer.offeredFeeEur = offer.counterOfferFeeEur;
      }
      offer.status = 'TERMS_AGREED';
      offer.updatedAt = currentDate;
      return { status: 'TERMS_AGREED', offer };
    }

    if (newFeeEur && newFeeEur > offer.offeredFeeEur) {
      offer.offeredFeeEur = newFeeEur;
      offer.status = 'OFFER_SUBMITTED';
      offer.round++;
      offer.updatedAt = currentDate;
      return { status: 'OFFER_SUBMITTED', offer };
    }

    // Buyer walks away
    offer.status = 'CANCELLED';
    offer.rejectionReason = 'Buying club withdrew from negotiations';
    offer.updatedAt = currentDate;
    return { status: 'CANCELLED', offer, reason: offer.rejectionReason };
  }

  public updateContractProposalStatus(
    proposalId: string,
    status: NegotiationStatus,
    rejectionReason?: string
  ): ContractProposal {
    const proposal = this._activeContractProposals.get(proposalId);
    if (!proposal) throw new Error(`Contract proposal ${proposalId} not found`);
    proposal.status = status;
    if (rejectionReason !== undefined) {
      proposal.rejectionReason = rejectionReason;
    }
    return proposal;
  }

  /**
   * Submits a contract proposal to the player after transfer terms are agreed.
   */
  public submitContractProposal(
    data: {
      playerId: string;
      clubId: string;
      weeklyWageEur: number;
      durationYears: number;
      squadRole: SquadRole;
      signingBonusEur?: number;
      agentFeeEur?: number;
      releaseClauseEur?: number;
      appearanceBonusEur?: number;
      goalBonusEur?: number;
      isRenewal?: boolean;
    },
    currentDate: string
  ): ContractProposal {
    this._proposalCounter++;
    const proposal: ContractProposal = {
      id: `prop_${Date.now()}_${this._proposalCounter}`,
      playerId: data.playerId,
      clubId: data.clubId,
      weeklyWageEur: data.weeklyWageEur,
      durationYears: data.durationYears,
      squadRole: data.squadRole,
      signingBonusEur: data.signingBonusEur,
      agentFeeEur: data.agentFeeEur,
      releaseClauseEur: data.releaseClauseEur,
      appearanceBonusEur: data.appearanceBonusEur,
      goalBonusEur: data.goalBonusEur,
      isRenewal: data.isRenewal,
      status: 'OFFER_SUBMITTED',
      createdAt: currentDate,
      isSimulated: true,
      dataSource: 'SIMULATED_TRANSACTION',
    };

    this._activeContractProposals.set(proposal.id, proposal);
    return proposal;
  }

  /**
   * Player evaluates personal terms contract proposal.
   */
  public evaluateContractProposal(
    proposalId: string,
    player: SimPlayer,
    clubReputation: number,
    wageExpectationsEur: number,
    contractEngine: ContractEngine
  ): { status: NegotiationStatus; proposal: ContractProposal; reason?: string } {
    const proposal = this._activeContractProposals.get(proposalId);
    if (!proposal) throw new Error(`Contract proposal ${proposalId} not found`);

    const result = contractEngine.evaluateContractProposal(
      player,
      proposal,
      clubReputation,
      wageExpectationsEur
    );

    if (result.accepted) {
      proposal.status = 'TERMS_AGREED';
      return { status: 'TERMS_AGREED', proposal };
    }

    if (result.counterWage) {
      proposal.status = 'COUNTER_OFFER';
      proposal.weeklyWageEur = result.counterWage;
      return {
        status: 'COUNTER_OFFER',
        proposal,
        reason: result.reason,
      };
    }

    proposal.status = 'REJECTED';
    proposal.rejectionReason = result.reason;
    return { status: 'REJECTED', proposal, reason: result.reason };
  }

  public serialize(): {
    activeOffers: TransferOffer[];
    activeContractProposals: ContractProposal[];
  } {
    return {
      activeOffers: this.getAllActiveOffers(),
      activeContractProposals: Array.from(this._activeContractProposals.values()).map(p => ({
        ...p,
      })),
    };
  }
}
