import { ManagerContractEngine, InboxEngine, BoardEngine } from '@fbm/engine';
import { CareerService } from './career.service.ts';

export class BoardService {
  public static async getBoardState(saveId: string) {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const cs = world.getOrHydrateCareerState({
      managerName: metadata.managerName,
      managerNationality: metadata.managerNationality,
      tacticalPhilosophy: metadata.tacticalPhilosophy as any,
      clubId: metadata.clubId,
    });
    const club = cs.humanManager.currentClubId
      ? world.clubs.find((c) => c.id === cs.humanManager.currentClubId) ?? null
      : null;

    if (cs.boardState) {
      BoardEngine.ensureSupporterState(cs.boardState);
    }

    return {
      version,
      employmentStatus: cs.humanManager.employmentStatus,
      jobSecurity: cs.humanManager.jobSecurity,
      club: club ? { id: club.id, name: club.name, shortName: club.shortName, reputation: club.reputation } : null,
      boardState: cs.boardState,
      activeContract: cs.activeContract,
      outstandingObligations: cs.outstandingObligations,
    };
  }

  public static async respondToRenewalOffer(
    saveId: string,
    action: 'ACCEPT' | 'REJECT' | 'COUNTER',
    params?: { requestedWeeklyWageEur?: number; requestedDurationYears?: number; expectedVersion?: number }
  ) {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    if (params?.expectedVersion !== undefined && params.expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Expected save version ${params.expectedVersion}, current is ${version}.`);
    }
    const cs = world.getOrHydrateCareerState({
      managerName: metadata.managerName,
      managerNationality: metadata.managerNationality,
      tacticalPhilosophy: metadata.tacticalPhilosophy as any,
      clubId: metadata.clubId,
    });

    if (!cs.boardState || !cs.boardState.pendingRenewalOffer || !cs.activeContract) {
      throw new Error('RenewalOfferNotFound: No active renewal offer is available.');
    }

    const offer = cs.boardState.pendingRenewalOffer;
    const curDate = world.currentDate.toISOString().slice(0, 10);

    if (offer.status !== 'PENDING' && offer.status !== 'COUNTERED') {
      throw new Error(`InvalidRenewalOfferStatus: Offer status is "${offer.status}".`);
    }
    if (curDate > offer.expiresDate) {
      offer.status = 'EXPIRED';
      await CareerService.saveCareerWorld(saveId, world, metadata, version);
      throw new Error('RenewalOfferExpired: The board renewal offer has expired.');
    }

    if (action === 'REJECT') {
      offer.status = 'REJECTED';
      InboxEngine.resolveDecision(cs.inbox, offer.id, 'REJECTED', curDate, 'REJECT');
      const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version);
      if (cs.boardState) {
      BoardEngine.ensureSupporterState(cs.boardState);
    }

    return { success: true, version: newVersion, offer };
    }

    if (action === 'COUNTER') {
      const reqWage = params?.requestedWeeklyWageEur ?? offer.weeklyWageEur;
      const reqYears = params?.requestedDurationYears ?? offer.durationYears;
      offer.counterRoundsUsed += 1;
      if (offer.counterRoundsUsed > offer.maxCounterRounds || reqWage > offer.weeklyWageEur * 1.4 || reqYears > 5) {
        offer.status = 'REJECTED';
        offer.rejectionReason = 'Board rejected excessive renewal demands.';
        InboxEngine.resolveDecision(cs.inbox, offer.id, 'REJECTED', curDate, 'COUNTER_REJECTED');
      } else {
        offer.weeklyWageEur = Math.min(Math.round(offer.weeklyWageEur * 1.25), Math.max(1500, Math.round(reqWage / 100) * 100));
        offer.durationYears = Math.max(1, Math.min(4, reqYears));
        offer.status = 'COUNTERED';
      }
      const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version);
      if (cs.boardState) {
      BoardEngine.ensureSupporterState(cs.boardState);
    }

    return { success: true, version: newVersion, offer };
    }

    // ACCEPT
    offer.status = 'ACCEPTED';
    InboxEngine.resolveDecision(cs.inbox, offer.id, 'ACCEPTED', curDate, 'ACCEPT');
    const oldContract = cs.activeContract;
    oldContract.status = 'TERMINATED';
    oldContract.terminationReason = 'MUTUAL_TERMINATION';
    oldContract.terminatedAt = curDate;
    cs.contractHistory.unshift({ ...oldContract });

    const newContract = ManagerContractEngine.createContract({
      id: `ctr_ren_${oldContract.clubId}_${curDate}_${cs.contractHistory.length + 1}`,
      managerId: cs.humanManager.id,
      clubId: oldContract.clubId,
      startDate: curDate,
      durationYears: offer.durationYears,
      weeklyWageEur: offer.weeklyWageEur,
      signingBonusEur: offer.signingBonusEur,
      renewalCount: oldContract.renewalCount + 1,
    });
    ManagerContractEngine.paySigningBonus(newContract, curDate, world['_transferMarket'].finances, cs.processedEventKeys);
    cs.activeContract = newContract;

    InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
      eventKey: `ren_acc_${newContract.id}`,
      category: 'RENEWAL_OFFER',
      date: curDate,
      title: 'Contract Renewal Signed',
      content: `You signed a ${offer.durationYears}-year extension at €${newContract.weeklyWageEur.toLocaleString()}/week.`,
      actionUrl: 'board',
      actionLabel: 'View Contract',
    });

    const { version: newVersion } = await CareerService.commitEmploymentMutation(saveId, world, metadata, version);
    if (cs.boardState) {
      BoardEngine.ensureSupporterState(cs.boardState);
    }

    return { success: true, version: newVersion, activeContract: newContract, offer };
  }
}
