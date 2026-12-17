import { InboxEngine, PromiseEngine, MoraleEngine } from '@fbm/engine';
import type { CareerInboxMessage, InboxActionStatus } from '@fbm/engine';
import { CareerService } from './career.service.ts';
import { TransferService } from './transfer.service.ts';
import { BoardService } from './board.service.ts';
import { JobMarketService } from './job-market.service.ts';
import { SquadOperationsService } from './squad-operations.service.ts';

export type InboxAllowedAction =
  | 'ACCEPT'
  | 'REJECT'
  | 'COUNTER'
  | 'FINALIZE'
  | 'ACKNOWLEDGE'
  | 'PROMISE_PLAYING_TIME'
  | 'PROMISE_LOAN'
  | 'TRANSFER_LIST';

export interface EnrichedInboxMessage extends CareerInboxMessage {
  availableActions: InboxAllowedAction[];
  linkedContext?: Record<string, unknown>;
}

export interface InboxDecisionDto {
  action: InboxAllowedAction;
  expectedVersion?: number;
  counterFeeEur?: number;
  requestedWeeklyWageEur?: number;
  requestedDurationYears?: number;
  requestedSigningBonusEur?: number;
}

export class InboxService {
  private static projectMessage(
    msg: CareerInboxMessage,
    world: Awaited<ReturnType<typeof CareerService.loadCareerWorld>>['world'],
    cs: ReturnType<Awaited<ReturnType<typeof CareerService.loadCareerWorld>>['world']['getOrHydrateCareerState']>,
    curDate: string
  ): EnrichedInboxMessage {
    let actionStatus: InboxActionStatus | undefined = msg.actionStatus;
    let availableActions: InboxAllowedAction[] = [];
    let linkedContext: Record<string, unknown> | undefined = msg.metadata ? { ...msg.metadata } : undefined;

    if (!msg.decisionType) {
      return { ...msg, actionStatus, availableActions, linkedContext };
    }

    const isOpenStatus = actionStatus === 'PENDING' || actionStatus === 'COUNTERED';
    const isExpiredByDate = Boolean(msg.deadlineDate && curDate > msg.deadlineDate);

    if (isOpenStatus && isExpiredByDate) {
      actionStatus = 'EXPIRED';
    }

    if (msg.decisionType === 'TRANSFER_INCOMING' || msg.decisionType === 'LOAN_INCOMING') {
      const offer = msg.operationId ? world.transferMarket.negotiations.getOffer(msg.operationId) : undefined;
      if (!offer) {
        if (isOpenStatus) actionStatus = 'RESOLVED';
      } else {
        linkedContext = {
          ...(linkedContext ?? {}),
          offerStatus: offer.status,
          offeredFeeEur: offer.offeredFeeEur,
          counterOfferFeeEur: offer.counterOfferFeeEur,
          loanDurationMonths: offer.loanDurationMonths,
          type: offer.type,
        };
        if (offer.status === 'OFFER_SUBMITTED' && actionStatus !== 'EXPIRED') {
          availableActions = ['ACCEPT', 'REJECT', 'COUNTER'];
        } else if (offer.status === 'TERMS_AGREED' && isOpenStatus) {
          actionStatus = 'ACCEPTED';
        } else if ((offer.status === 'CANCELLED' || offer.status === 'REJECTED') && isOpenStatus) {
          actionStatus = 'REJECTED';
        } else if (offer.status === 'COMPLETED' && isOpenStatus) {
          actionStatus = 'RESOLVED';
        }
      }
    } else if (msg.decisionType === 'TRANSFER_COUNTER' || msg.decisionType === 'LOAN_COUNTER') {
      const offer = msg.operationId ? world.transferMarket.negotiations.getOffer(msg.operationId) : undefined;
      if (!offer) {
        if (isOpenStatus) actionStatus = 'RESOLVED';
      } else {
        linkedContext = {
          ...(linkedContext ?? {}),
          offerStatus: offer.status,
          offeredFeeEur: offer.offeredFeeEur,
          counterOfferFeeEur: offer.counterOfferFeeEur,
          loanDurationMonths: offer.loanDurationMonths,
          type: offer.type,
        };
        if (offer.status === 'COUNTER_OFFER' && actionStatus !== 'EXPIRED') {
          availableActions = ['ACCEPT', 'REJECT', 'COUNTER'];
        } else if (offer.status === 'TERMS_AGREED' && isOpenStatus) {
          actionStatus = 'ACCEPTED';
        } else if ((offer.status === 'CANCELLED' || offer.status === 'REJECTED') && isOpenStatus) {
          actionStatus = 'REJECTED';
        } else if (offer.status === 'COMPLETED' && isOpenStatus) {
          actionStatus = 'RESOLVED';
        }
      }
    } else if (msg.decisionType === 'MANAGER_RENEWAL') {
      const offer = cs.boardState?.pendingRenewalOffer;
      if (!offer || (msg.operationId && offer.id !== msg.operationId)) {
        if (isOpenStatus) actionStatus = 'RESOLVED';
      } else {
        linkedContext = {
          ...(linkedContext ?? {}),
          weeklyWageEur: offer.weeklyWageEur,
          durationYears: offer.durationYears,
          signingBonusEur: offer.signingBonusEur,
          expiresDate: offer.expiresDate,
          offerStatus: offer.status,
        };
        if ((offer.status === 'PENDING' || offer.status === 'COUNTERED') && actionStatus !== 'EXPIRED') {
          availableActions = ['ACCEPT', 'REJECT', 'COUNTER'];
        } else if (isOpenStatus) {
          actionStatus = offer.status;
        }
      }
    } else if (msg.decisionType === 'JOB_OFFER') {
      const offer = msg.operationId ? cs.jobMarket.offers.find((o) => o.id === msg.operationId) : undefined;
      if (!offer) {
        if (isOpenStatus) actionStatus = 'RESOLVED';
      } else {
        linkedContext = {
          ...(linkedContext ?? {}),
          clubName: offer.clubName,
          weeklyWageEur: offer.weeklyWageEur,
          durationYears: offer.durationYears,
          signingBonusEur: offer.signingBonusEur,
          expiresDate: offer.expiresDate,
          offerStatus: offer.status,
        };
        if ((offer.status === 'PENDING' || offer.status === 'NEGOTIATING') && actionStatus !== 'EXPIRED') {
          availableActions = ['ACCEPT', 'REJECT', 'COUNTER'];
        } else if (offer.status === 'ACCEPTED' || offer.status === 'REJECTED' || offer.status === 'EXPIRED') {
          if (isOpenStatus) actionStatus = offer.status;
        }
      }
    } else if (msg.decisionType === 'PLAYER_CONTRACT_RENEWAL') {
      const proposal = msg.operationId
        ? world.transferMarket.negotiations.getContractProposal(msg.operationId)
        : undefined;
      if (!proposal) {
        if (isOpenStatus) actionStatus = 'RESOLVED';
      } else {
        linkedContext = {
          ...(linkedContext ?? {}),
          playerId: proposal.playerId,
          weeklyWageEur: proposal.weeklyWageEur,
          durationYears: proposal.durationYears,
          signingBonusEur: proposal.signingBonusEur,
          proposalStatus: proposal.status,
        };
        if (proposal.status === 'COUNTER_OFFER' && actionStatus !== 'EXPIRED') {
          availableActions = ['ACCEPT', 'REJECT'];
        } else if (proposal.status === 'TERMS_AGREED' && actionStatus !== 'EXPIRED') {
          availableActions = ['FINALIZE', 'REJECT'];
        } else if (proposal.status === 'REJECTED' && isOpenStatus) {
          actionStatus = 'REJECTED';
        }
      }
    } else if (msg.decisionType === 'BOARD_DECISION') {
      if (isOpenStatus && !isExpiredByDate) {
        availableActions = ['ACKNOWLEDGE'];
      }
    } else if (msg.decisionType === 'PLAYER_COMPLAINT') {
      if (isOpenStatus && !isExpiredByDate) {
        availableActions = ['PROMISE_PLAYING_TIME', 'PROMISE_LOAN', 'TRANSFER_LIST', 'REJECT'];
      }
    }

    return {
      ...msg,
      actionStatus,
      availableActions,
      linkedContext,
    };
  }

  public static async getInbox(saveId: string) {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const cs = world.getOrHydrateCareerState({
      managerName: metadata.managerName,
      managerNationality: metadata.managerNationality,
      tacticalPhilosophy: metadata.tacticalPhilosophy as any,
      clubId: metadata.clubId,
    });
    const curDate = world.currentDate.toISOString().slice(0, 10);
    const messages = cs.inbox.map((m) => this.projectMessage(m, world, cs, curDate));
    const pendingDecisions = messages.filter(
      (m) => m.availableActions.length > 0 && (m.actionStatus === 'PENDING' || m.actionStatus === 'COUNTERED')
    );
    const mandatoryDecisions = pendingDecisions.filter((m) => m.mandatory === true);

    return {
      version,
      currentDate: curDate,
      messages,
      unreadCount: messages.filter((m) => !m.read).length,
      pendingDecisionCount: pendingDecisions.length,
      mandatoryDecisionCount: mandatoryDecisions.length,
    };
  }

  public static async markRead(
    saveId: string,
    messageId: string,
    expectedVersion?: number,
    unread: boolean = false
  ) {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    if (expectedVersion !== undefined && expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Expected save version ${expectedVersion}, current is ${version}.`);
    }
    const cs = world.getOrHydrateCareerState({
      managerName: metadata.managerName,
      managerNationality: metadata.managerNationality,
      tacticalPhilosophy: metadata.tacticalPhilosophy as any,
      clubId: metadata.clubId,
    });

    if (messageId === 'ALL') {
      if (!unread) {
        InboxEngine.markAllRead(cs.inbox);
      }
    } else if (unread) {
      InboxEngine.markUnread(cs.inbox, messageId);
    } else {
      InboxEngine.markRead(cs.inbox, messageId);
    }

    const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version);
    return {
      success: true,
      version: newVersion,
      unreadCount: cs.inbox.filter((m) => !m.read).length,
    };
  }

  public static async resolveDecision(saveId: string, messageId: string, dto: InboxDecisionDto) {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    if (dto.expectedVersion !== undefined && dto.expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Expected save version ${dto.expectedVersion}, current is ${version}.`);
    }
    const cs = world.getOrHydrateCareerState({
      managerName: metadata.managerName,
      managerNationality: metadata.managerNationality,
      tacticalPhilosophy: metadata.tacticalPhilosophy as any,
      clubId: metadata.clubId,
    });

    const msg = cs.inbox.find((m) => m.id === messageId);
    if (!msg) {
      throw new Error(`InboxMessageNotFound: Message "${messageId}" not found.`);
    }
    if (!msg.decisionType) {
      throw new Error(`InvalidInboxAction: Message "${messageId}" does not carry an actionable decision.`);
    }

    const curDate = world.currentDate.toISOString().slice(0, 10);
    const projected = this.projectMessage(msg, world, cs, curDate);

    if (projected.actionStatus === 'EXPIRED' || (msg.deadlineDate && curDate > msg.deadlineDate)) {
      msg.actionStatus = 'EXPIRED';
      msg.resolvedAt = curDate;
      msg.resolvedAction = 'EXPIRED';
      await CareerService.saveCareerWorld(saveId, world, metadata, version);
      throw new Error(`DecisionExpired: Decision "${messageId}" expired on ${msg.deadlineDate ?? curDate}.`);
    }

    if (
      projected.actionStatus !== 'PENDING' &&
      projected.actionStatus !== 'COUNTERED'
    ) {
      throw new Error(
        `DecisionAlreadyResolved: Decision "${messageId}" has status "${projected.actionStatus}".`
      );
    }

    if (!projected.availableActions.includes(dto.action)) {
      throw new Error(
        `InvalidInboxAction: Action "${dto.action}" is not permitted for "${messageId}". Permitted: ${projected.availableActions.join(', ')}`
      );
    }

    let nextStatus: InboxActionStatus = 'RESOLVED';
    let domainResult: unknown = null;

    if (msg.decisionType === 'TRANSFER_INCOMING' || msg.decisionType === 'LOAN_INCOMING') {
      if (!msg.operationId) throw new Error('InvalidInboxAction: Missing offer operationId.');
      const res = await TransferService.respondToIncomingOffer(
        saveId,
        msg.operationId,
        dto.action as 'ACCEPT' | 'REJECT' | 'COUNTER',
        dto.counterFeeEur
      );
      domainResult = res;
      if (res.status === 'TERMS_AGREED') nextStatus = 'ACCEPTED';
      else if (res.status === 'CANCELLED' || res.status === 'REJECTED') nextStatus = 'REJECTED';
      else if (res.status === 'COUNTER_OFFER') nextStatus = 'COUNTERED';
    } else if (msg.decisionType === 'TRANSFER_COUNTER' || msg.decisionType === 'LOAN_COUNTER') {
      if (!msg.operationId) throw new Error('InvalidInboxAction: Missing offer operationId.');
      const res = await TransferService.respondToOutgoingCounter(
        saveId,
        msg.operationId,
        dto.action as 'ACCEPT' | 'REJECT' | 'COUNTER',
        dto.counterFeeEur
      );
      domainResult = res;
      if (res.status === 'TERMS_AGREED') nextStatus = 'ACCEPTED';
      else if (res.status === 'CANCELLED' || res.status === 'REJECTED') nextStatus = 'REJECTED';
      else if (res.status === 'COUNTER_OFFER') nextStatus = 'COUNTERED';
    } else if (msg.decisionType === 'PLAYER_CONTRACT_RENEWAL') {
      const playerId = String(msg.metadata?.playerId ?? '');
      if (!playerId) throw new Error('InvalidInboxAction: Missing playerId for contract renewal.');
      const mappedAction =
        dto.action === 'ACCEPT'
          ? 'ACCEPT_COUNTER'
          : dto.action === 'REJECT'
            ? 'WITHDRAW'
            : 'FINALIZE';
      const res = await SquadOperationsService.handleContractRenewal(saveId, playerId, {
        action: mappedAction,
        expectedVersion: version,
      });
      domainResult = res;
      nextStatus = mappedAction === 'WITHDRAW' ? 'REJECTED' : mappedAction === 'FINALIZE' ? 'RESOLVED' : 'ACCEPTED';
    } else if (msg.decisionType === 'MANAGER_RENEWAL') {
      const res = await BoardService.respondToRenewalOffer(
        saveId,
        dto.action as 'ACCEPT' | 'REJECT' | 'COUNTER',
        {
          requestedWeeklyWageEur: dto.requestedWeeklyWageEur,
          requestedDurationYears: dto.requestedDurationYears,
          expectedVersion: version,
        }
      );
      domainResult = res;
      nextStatus =
        res.offer.status === 'ACCEPTED'
          ? 'ACCEPTED'
          : res.offer.status === 'REJECTED'
            ? 'REJECTED'
            : 'COUNTERED';
    } else if (msg.decisionType === 'JOB_OFFER') {
      if (!msg.operationId) throw new Error('InvalidInboxAction: Missing job offer operationId.');
      const res = await JobMarketService.respondToOffer(
        saveId,
        msg.operationId,
        dto.action as 'ACCEPT' | 'REJECT' | 'COUNTER',
        {
          requestedWeeklyWageEur: dto.requestedWeeklyWageEur,
          requestedDurationYears: dto.requestedDurationYears,
          requestedSigningBonusEur: dto.requestedSigningBonusEur,
          expectedVersion: version,
        }
      );
      domainResult = res;
      nextStatus =
        res.offer.status === 'ACCEPTED'
          ? 'ACCEPTED'
          : res.offer.status === 'REJECTED'
            ? 'REJECTED'
            : 'COUNTERED';
    } else if (msg.decisionType === 'BOARD_DECISION') {
      nextStatus = 'RESOLVED';
    } else if (msg.decisionType === 'PLAYER_COMPLAINT') {
      const playerId = String((msg.metadata as any)?.playerId || '');
      const clubId = String((msg.metadata as any)?.clubId || metadata.clubId || '');
      const curDate = world.currentDate.toISOString().slice(0, 10);
      const targetPlayer = world.players.find((p) => p.id === playerId && p.clubId === clubId);
      if (!targetPlayer) {
        throw new Error('PlayerComplaintInvalid: Player is no longer at the club.');
      }
      if (!cs.promises) cs.promises = [];

      if (dto.action === 'PROMISE_PLAYING_TIME') {
        PromiseEngine.createPromise({
          promises: cs.promises,
          playerId,
          clubId,
          type: 'PLAYING_TIME',
          createdDate: curDate,
          durationDays: 45,
          targetValue: (targetPlayer.playingTimeStats?.starts ?? 0) + 3,
          linkedOperationId: msg.id,
        });
        MoraleEngine.applyEvent({
          player: targetPlayer,
          eventKey: `complaint_prom_pt_${msg.id}`,
          category: 'MANAGER',
          label: 'Manager promised upcoming first-team appearances',
          baseShortTermDelta: 4,
          baseLongTermDelta: 4,
          currentDate: curDate,
          decayDays: 14,
        });
        nextStatus = 'ACCEPTED';
      } else if (dto.action === 'PROMISE_LOAN') {
        PromiseEngine.createPromise({
          promises: cs.promises,
          playerId,
          clubId,
          type: 'LOAN_OPPORTUNITY',
          createdDate: curDate,
          durationDays: 60,
          targetValue: 1,
          linkedOperationId: msg.id,
        });
        nextStatus = 'ACCEPTED';
      } else if (dto.action === 'TRANSFER_LIST') {
        world.transferMarket.setPlayerTransferListed(playerId, true);
        PromiseEngine.createPromise({
          promises: cs.promises,
          playerId,
          clubId,
          type: 'TRANSFER_CONSIDERATION',
          createdDate: curDate,
          durationDays: 60,
          targetValue: 1,
          linkedOperationId: msg.id,
        });
        nextStatus = 'RESOLVED';
      } else if (dto.action === 'REJECT') {
        MoraleEngine.applyEvent({
          player: targetPlayer,
          eventKey: `complaint_rej_${msg.id}`,
          category: 'MANAGER',
          label: 'Manager rejected playing-time request',
          baseShortTermDelta: -5,
          baseLongTermDelta: -6,
          currentDate: curDate,
          decayDays: 14,
          personalityEvent: 'DROPPED',
        });
        nextStatus = 'REJECTED';
      } else {
        throw new Error(`Unsupported action "${dto.action}" for PLAYER_COMPLAINT.`);
      }
      await CareerService.saveCareerWorld(saveId, world, metadata, version);
    }

    // Persist resolved decision state on the inbox message using the latest world version
    const reloaded = await CareerService.loadCareerWorld(saveId);
    const reloadedCs = reloaded.world.getOrHydrateCareerState({
      managerName: reloaded.metadata.managerName,
      managerNationality: reloaded.metadata.managerNationality,
      tacticalPhilosophy: reloaded.metadata.tacticalPhilosophy as any,
      clubId: reloaded.metadata.clubId,
    });
    const resolvedMsg = InboxEngine.resolveDecision(
      reloadedCs.inbox,
      messageId,
      nextStatus,
      reloaded.world.currentDate.toISOString().slice(0, 10),
      dto.action
    );
    const { version: finalVersion } = await CareerService.saveCareerWorld(
      saveId,
      reloaded.world,
      reloaded.metadata,
      reloaded.version
    );

    const progression = await CareerService.deriveProgressionState(
      saveId,
      reloaded.world,
      finalVersion
    );

    return {
      success: true,
      version: finalVersion,
      message: resolvedMsg,
      actionStatus: nextStatus,
      domainResult,
      progression,
    };
  }
}
