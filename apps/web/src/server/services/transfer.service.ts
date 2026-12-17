import type {
  TransferOffer,
  ContractProposal,
  TransferRecord,
  SquadRole,
  TransferType,
  NegotiationStatus,
  ScheduledInstallment,
} from '@fbm/engine';
import { CareerService } from './career.service.ts';

export interface ClubFinancesSummaryDto {
  clubId: string;
  clubName: string;
  balanceEur: number;
  transferBudgetEur: number;
  weeklyWageBudgetEur: number;
  committedWeeklyWagesEur: number;
  wageHeadroomEur: number;
  transferSpendingSeasonEur: number;
  transferIncomeSeasonEur: number;
}

export interface EnrichedTransferOfferDto extends TransferOffer {
  playerName: string;
  playerPosition: string;
  playerOverallRating?: number | null;
  buyingClubName: string;
  sellingClubName: string;
}

export interface EnrichedContractProposalDto extends ContractProposal {
  playerName: string;
  playerPosition: string;
  clubName: string;
}

export interface TransferHubDto {
  finances: ClubFinancesSummaryDto;
  isWindowOpen: boolean;
  isDeadlineDay: boolean;
  currentDate: string;
  season: string;
  incomingOffers: EnrichedTransferOfferDto[];
  outgoingOffers: EnrichedTransferOfferDto[];
  contractProposals: EnrichedContractProposalDto[];
  installments: ScheduledInstallment[];
  recentCompletedTransfers: TransferRecord[];
}

export interface SubmitTransferOfferDto {
  playerId: string;
  type: TransferType;
  offeredFeeEur: number;
  installments?: Array<{ amountEur: number; dueDate: string }>;
  sellOnPercentage?: number;
  loanDurationMonths?: number;
  loanFeeEur?: number;
  loanWageContributionPct?: number;
  buyOptionEur?: number;
}

export interface SubmitContractProposalDto {
  playerId: string;
  weeklyWageEur: number;
  durationYears: number;
  squadRole: SquadRole;
  signingBonusEur?: number;
  releaseClauseEur?: number;
}

export class TransferService {
  /**
   * Retrieves the comprehensive transfer hub state for the active career.
   */
  public static async getTransferHub(saveId: string): Promise<TransferHubDto> {
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    const humanClubId = CareerService.requireClubId(metadata);
    const humanClub = world.clubs.find(c => c.id === humanClubId);
    if (!humanClub) throw new Error(`Club "${humanClubId}" not found`);

    const market = world.transferMarket;
    const currentDate = world.currentDate.toISOString().split('T')[0];
    const season = world.calendar.currentSeason;

    // Fast maps
    const playersMap = new Map<string, { name: string; position: string; ovr: number }>();
    for (const p of world.players) {
      playersMap.set(p.id, { name: p.name, position: p.primaryPosition, ovr: p.overallRating });
    }

    const clubsMap = new Map<string, string>();
    for (const c of world.clubs) {
      clubsMap.set(c.id, c.name);
    }

    // Finances
    const rawFinances = market.finances.getFinances(humanClubId);
    const balance = Number(rawFinances?.balanceEur ?? humanClub.balanceEur ?? 0);
    const transferBudget = Number(rawFinances?.transferBudgetEur ?? humanClub.transferBudgetEur ?? 0);
    const wageBudget = Number(rawFinances?.weeklyWageBudgetEur ?? humanClub.weeklyWageBudgetEur ?? 0);
    const committedWages = Number(rawFinances?.committedWeeklyWagesEur ?? 0);
    const wageHeadroom = Math.max(0, wageBudget - committedWages);

    const finances: ClubFinancesSummaryDto = {
      clubId: humanClubId,
      clubName: humanClub.name,
      balanceEur: balance,
      transferBudgetEur: transferBudget,
      weeklyWageBudgetEur: wageBudget,
      committedWeeklyWagesEur: committedWages,
      wageHeadroomEur: wageHeadroom,
      transferSpendingSeasonEur: Number(rawFinances?.transferSpendingSeasonEur ?? 0),
      transferIncomeSeasonEur: Number(rawFinances?.transferIncomeSeasonEur ?? 0),
    };

    // Negotiations
    const allOffers = market.negotiations.getAllActiveOffers();
    const incomingOffers: EnrichedTransferOfferDto[] = [];
    const outgoingOffers: EnrichedTransferOfferDto[] = [];

    for (const off of allOffers) {
      const p = playersMap.get(off.playerId);
      const buyingName = clubsMap.get(off.buyingClubId) || 'Unknown Club';
      const sellingName = clubsMap.get(off.sellingClubId) || 'Unknown Club';

      const enriched: EnrichedTransferOfferDto = {
        ...off,
        playerName: p?.name || 'Unknown Player',
        playerPosition: p?.position || 'N/A',
        playerOverallRating: off.sellingClubId === humanClubId ? p?.ovr : null, // Masked if buying from external club!
        buyingClubName: buyingName,
        sellingClubName: sellingName,
      };

      if (off.sellingClubId === humanClubId) {
        incomingOffers.push(enriched);
      } else if (off.buyingClubId === humanClubId) {
        outgoingOffers.push(enriched);
      }
    }

    // Contract proposals
    const allProposals = market.negotiations.getAllContractProposals();
    const contractProposals: EnrichedContractProposalDto[] = [];

    for (const prop of allProposals) {
      if (prop.clubId === humanClubId) {
        const p = playersMap.get(prop.playerId);
        contractProposals.push({
          ...prop,
          playerName: p?.name || 'Unknown Player',
          playerPosition: p?.position || 'N/A',
          clubName: humanClub.name,
        });
      }
    }

    // Installments
    const installments = market.finances.getInstallments()
      .filter(i => i.buyerClubId === humanClubId || i.sellerClubId === humanClubId);

    // Completed transfers
    const recentCompletedTransfers = market.executions.getHistory()
      .slice(-20)
      .reverse();

    // Check window status
    const isWindowOpen = world.calendar.seasonCalendar.isTransferWindowOpen(world.currentDate);
    const isDeadlineDay = world.calendar.seasonCalendar.isDeadlineDay(world.currentDate);

    return {
      finances,
      isWindowOpen,
      isDeadlineDay,
      currentDate,
      season,
      incomingOffers,
      outgoingOffers,
      contractProposals,
      installments,
      recentCompletedTransfers,
    };
  }

  /**
   * Submits a transfer offer on behalf of the human manager.
   */
  public static async submitTransferOffer(
    saveId: string,
    dto: SubmitTransferOfferDto
  ): Promise<{ offer: TransferOffer; status: NegotiationStatus; counterFeeEur?: number; reason?: string }> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const humanClubId = CareerService.requireClubId(metadata);
    const humanClub = world.clubs.find(c => c.id === humanClubId);
    if (!humanClub) throw new Error(`Club "${humanClubId}" not found`);

    const player = world.players.find(p => p.id === dto.playerId);
    if (!player) throw new Error(`Player "${dto.playerId}" not found`);

    if (player.clubId === humanClubId) {
      throw new Error(`Cannot submit a transfer offer for a player already at your club`);
    }

    const sellingClubId = player.clubId || 'free_agent';
    const sellingClub = sellingClubId !== 'free_agent'
      ? world.clubs.find(c => c.id === sellingClubId)
      : undefined;

    // Check transfer budget
    const finances = world.transferMarket.finances.getFinances(humanClubId);
    const availableBudget = finances?.transferBudgetEur ?? 0;
    if (dto.offeredFeeEur > availableBudget) {
      throw new Error(
        `Insufficient transfer budget: Offered fee €${dto.offeredFeeEur.toLocaleString()} exceeds available budget of €${availableBudget.toLocaleString()}`
      );
    }

    const currentDate = world.currentDate.toISOString().split('T')[0];
    const market = world.transferMarket;

    // Submit offer
    const offer = market.negotiations.submitTransferOffer(
      {
        playerId: dto.playerId,
        buyingClubId: humanClubId,
        sellingClubId,
        type: dto.type,
        offeredFeeEur: dto.offeredFeeEur,
        installments: dto.installments,
        sellOnPercentage: dto.sellOnPercentage,
        loanDurationMonths: dto.loanDurationMonths,
        loanFeeEur: dto.loanFeeEur,
        loanWageContributionPct: dto.loanWageContributionPct,
        buyOptionEur: dto.buyOptionEur,
      },
      currentDate
    );

    let finalStatus: NegotiationStatus = offer.status;
    let counterFeeEur: number | undefined;
    let responseReason: string | undefined;

    // If selling club is AI, evaluate immediately
    if (sellingClub) {
      const contract = market.contracts.getActiveContract(player.id);
      const evalResult = market.negotiations.evaluateOfferBySellingClub(
        offer.id,
        player,
        contract,
        sellingClub.reputation,
        humanClub.reputation,
        false, // AI seller
        currentDate
      );

      finalStatus = evalResult.status;
      counterFeeEur = evalResult.counterOfferFeeEur;
      responseReason = evalResult.reason;
    } else {
      // Free agent transfer: terms automatically agreed on fee
      offer.status = 'TERMS_AGREED';
      finalStatus = 'TERMS_AGREED';
    }

    await CareerService.saveCareerWorld(saveId, world, metadata, version);

    return {
      offer,
      status: finalStatus,
      counterFeeEur,
      reason: responseReason,
    };
  }

  /**
   * Responds to an incoming transfer offer on a human club's player.
   */
  public static async respondToIncomingOffer(
    saveId: string,
    offerId: string,
    action: 'ACCEPT' | 'REJECT' | 'COUNTER',
    counterFeeEur?: number
  ): Promise<{ offer: TransferOffer; status: NegotiationStatus; reason?: string }> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const humanClubId = CareerService.requireClubId(metadata);
    const market = world.transferMarket;
    const currentDate = world.currentDate.toISOString().split('T')[0];

    const offer = market.negotiations.getOffer(offerId);
    if (!offer) throw new Error(`Offer "${offerId}" not found`);
    if (offer.sellingClubId !== humanClubId) {
      throw new Error(`Unauthorized: Offer ${offerId} is not directed to your club`);
    }

    const res = market.negotiations.respondAsSeller(offerId, action, counterFeeEur, currentDate);

    // If human manager countered, AI buyer evaluates the counter-offer
    if (action === 'COUNTER' && res.status === 'COUNTER_OFFER') {
      const player = world.players.find(p => p.id === offer.playerId);
      const buyingClub = world.clubs.find(c => c.id === offer.buyingClubId);
      const humanClub = world.clubs.find(c => c.id === humanClubId);

      if (player && buyingClub && humanClub) {
        const buyerFin = market.finances.getFinances(buyingClub.id);
        const fee = offer.counterOfferFeeEur || offer.offeredFeeEur;
        const canAfford = buyerFin ? buyerFin.transferBudgetEur >= fee : false;

        const contract = market.contracts.getActiveContract(player.id);
        const val = (market as any)._valuationEngine
          ? (market as any)._valuationEngine.calculateValuation(player, humanClub.reputation, contract, buyingClub.reputation)
          : { buyingClubMaxOffer: fee * 1.1, sellingClubAskingPrice: fee };

        if (canAfford && fee <= val.buyingClubMaxOffer * 1.25) {
          offer.status = 'TERMS_AGREED';
          offer.updatedAt = currentDate;
          res.status = 'TERMS_AGREED';
          res.reason = `${buyingClub.name} accepted your counter-offer of €${fee.toLocaleString()}`;
        } else {
          offer.status = 'CANCELLED';
          offer.rejectionReason = `${buyingClub.name} withdrew: counter-fee of €${fee.toLocaleString()} exceeded valuation.`;
          offer.updatedAt = currentDate;
          res.status = 'CANCELLED';
          res.reason = offer.rejectionReason;
        }
      }
    }

    await CareerService.saveCareerWorld(saveId, world, metadata, version);
    return {
      offer: res.offer,
      status: res.status,
      reason: res.reason,
    };
  }

  /**
   * Responds to an outgoing counter-offer from an AI seller.
   */
  public static async respondToOutgoingCounter(
    saveId: string,
    offerId: string,
    action: 'ACCEPT' | 'REJECT' | 'COUNTER',
    newFeeEur?: number
  ): Promise<{ offer: TransferOffer; status: NegotiationStatus; reason?: string }> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const humanClubId = CareerService.requireClubId(metadata);
    const market = world.transferMarket;
    const currentDate = world.currentDate.toISOString().split('T')[0];

    const offer = market.negotiations.getOffer(offerId);
    if (!offer) throw new Error(`Offer "${offerId}" not found`);
    if (offer.buyingClubId !== humanClubId) {
      throw new Error(`Unauthorized: Offer ${offerId} was not initiated by your club`);
    }

    if (action === 'ACCEPT') {
      const acceptedFee = offer.counterOfferFeeEur || offer.offeredFeeEur;
      // Budget check
      const finances = market.finances.getFinances(humanClubId);
      if (finances && acceptedFee > finances.transferBudgetEur) {
        throw new Error(`Insufficient transfer budget to accept counter-offer fee of €${acceptedFee.toLocaleString()}`);
      }
      offer.offeredFeeEur = acceptedFee;
      offer.status = 'TERMS_AGREED';
      offer.updatedAt = currentDate;
      await CareerService.saveCareerWorld(saveId, world, metadata, version);
      return { offer, status: 'TERMS_AGREED', reason: 'You accepted the seller counter-offer' };
    }

    if (action === 'REJECT') {
      offer.status = 'CANCELLED';
      offer.rejectionReason = 'Withdrawn by human manager';
      offer.updatedAt = currentDate;
      await CareerService.saveCareerWorld(saveId, world, metadata, version);
      return { offer, status: 'CANCELLED', reason: 'You withdrew from negotiations' };
    }

    // COUNTER with new fee
    if (action === 'COUNTER') {
      if (!newFeeEur || newFeeEur <= 0) {
        throw new Error('Please specify a valid counter-offer fee');
      }
      offer.offeredFeeEur = newFeeEur;
      offer.round++;
      offer.status = 'OFFER_SUBMITTED';
      offer.updatedAt = currentDate;

      const player = world.players.find(p => p.id === offer.playerId);
      const sellingClub = world.clubs.find(c => c.id === offer.sellingClubId);
      const humanClub = world.clubs.find(c => c.id === humanClubId);

      let finalStatus: NegotiationStatus = 'OFFER_SUBMITTED';
      let reason: string | undefined;

      if (player && sellingClub && humanClub) {
        const contract = market.contracts.getActiveContract(player.id);
        const evalRes = market.negotiations.evaluateOfferBySellingClub(
          offer.id,
          player,
          contract,
          sellingClub.reputation,
          humanClub.reputation,
          false,
          currentDate
        );
        finalStatus = evalRes.status;
        reason = evalRes.reason;
      }

      await CareerService.saveCareerWorld(saveId, world, metadata, version);
      return { offer, status: finalStatus, reason };
    }

    throw new Error(`Unsupported action: ${action}`);
  }

  /**
   * Submits a contract proposal to a player after transfer terms have been agreed.
   */
  public static async submitContractProposal(
    saveId: string,
    dto: SubmitContractProposalDto
  ): Promise<{ proposal: ContractProposal; status: NegotiationStatus; reason?: string }> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const humanClubId = CareerService.requireClubId(metadata);
    const humanClub = world.clubs.find(c => c.id === humanClubId);
    if (!humanClub) throw new Error(`Club "${humanClubId}" not found`);

    const player = world.players.find(p => p.id === dto.playerId);
    if (!player) throw new Error(`Player "${dto.playerId}" not found`);

    const market = world.transferMarket;
    const currentDate = world.currentDate.toISOString().split('T')[0];

    // Check wage headroom with transfer budget flexibility
    const finances = market.finances.getFinances(humanClubId);
    if (finances) {
      const wageHeadroom = finances.weeklyWageBudgetEur - finances.committedWeeklyWagesEur;
      if (wageHeadroom <= 0 || dto.weeklyWageEur > wageHeadroom) {
        const annualWageDeficit = Math.max(0, (dto.weeklyWageEur - Math.max(0, wageHeadroom)) * 52);
        if (finances.transferBudgetEur < annualWageDeficit && finances.balanceEur < annualWageDeficit) {
          throw new Error(
            `Wage budget exceeded: Offered wage €${dto.weeklyWageEur.toLocaleString()}/wk exceeds available headroom of €${Math.max(0, wageHeadroom).toLocaleString()}/wk and club treasury cannot cover annual commitment`
          );
        }
      }
    }

    // Submit proposal
    const proposal = market.negotiations.submitContractProposal(
      {
        playerId: dto.playerId,
        clubId: humanClubId,
        weeklyWageEur: dto.weeklyWageEur,
        durationYears: dto.durationYears,
        squadRole: dto.squadRole,
        signingBonusEur: dto.signingBonusEur,
        releaseClauseEur: dto.releaseClauseEur,
      },
      currentDate
    );

    // Evaluate proposal with contract engine
    const contract = market.contracts.getActiveContract(player.id);
    const baseWage = contract ? contract.weeklyWageEur : Number((player as any).wageWeeklyEur || 5000);
    const evalRes = market.negotiations.evaluateContractProposal(
      proposal.id,
      player,
      humanClub.reputation,
      baseWage,
      market.contracts
    );

    await CareerService.saveCareerWorld(saveId, world, metadata, version);

    return {
      proposal: evalRes.proposal,
      status: evalRes.status,
      reason: evalRes.reason,
    };
  }

  /**
   * Finalizes an agreed transfer transaction atomically.
   */
  public static async finalizeTransfer(
    saveId: string,
    offerId: string
  ): Promise<TransferRecord> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const humanClubId = CareerService.requireClubId(metadata);
    const market = world.transferMarket;
    const currentDate = world.currentDate.toISOString().split('T')[0];
    const season = world.calendar.currentSeason;

    const offer = market.negotiations.getOffer(offerId);
    if (!offer) throw new Error(`Offer "${offerId}" not found`);
    if (offer.status !== 'TERMS_AGREED') {
      throw new Error(`Cannot finalize transfer: offer status is "${offer.status}", expected "TERMS_AGREED"`);
    }

    // Check if contract proposal is needed and agreed for permanent incoming transfers
    if (offer.buyingClubId === humanClubId && offer.type === 'PERMANENT') {
      const proposals = market.negotiations.getAllContractProposals()
        .filter(p => p.playerId === offer.playerId && p.clubId === humanClubId);
      const agreedProp = proposals.find(p => p.status === 'TERMS_AGREED');

      const customTerms = agreedProp
        ? {
            wage: agreedProp.weeklyWageEur,
            contractYears: agreedProp.durationYears,
            squadRole: agreedProp.squadRole,
          }
        : undefined;

      const record = market.finalizeAgreedTransfer(offerId, currentDate, season, customTerms);
      await CareerService.saveCareerWorld(saveId, world, metadata, version);
      return record;
    }

    // Outgoing or loan transfer
    const record = market.finalizeAgreedTransfer(offerId, currentDate, season);
    await CareerService.saveCareerWorld(saveId, world, metadata, version);
    return record;
  }
}
