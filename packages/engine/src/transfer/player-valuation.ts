import { SimPlayer } from '../types/index.js';
import {
  PlayerContract,
  ValuationBreakdown,
} from './transfer-types.js';

export class PlayerValuationEngine {
  /**
   * Deterministically calculates comprehensive valuation metrics for a player.
   * Differentiates estimated market value, asking price, maximum buyer offer,
   * and player wage expectations.
   */
  public static calculateValuation(
    player: SimPlayer,
    sellingClubReputation: number = 70,
    contract?: PlayerContract,
    buyingClubReputation: number = 70,
    referenceDate: string = '2024-07-01'
  ): ValuationBreakdown {
    const ovr = Math.max(1, Math.min(100, player.overallRating));
    const pot = Math.max(ovr, Math.min(100, player.potentialRating));

    // 1. Base value exponentially scales with OVR
    const ovrFactor = Math.pow(ovr / 50, 4.8);
    const ovrBase = 50000 * ovrFactor;

    // 2. Potential factor: rewards high ceiling prospects
    const potDelta = Math.max(0, pot - ovr);
    const potFactor = 1 + potDelta * 0.035;

    // 3. Age factor based on verified birthDate (neutral 1.0 if DOB is unknown)
    const age = this.calculatePlayerAge(player, referenceDate);
    let ageFactor = 1.0;
    if (age !== null) {
      if (age <= 20) ageFactor = 1.25;
      else if (age <= 23) ageFactor = 1.20;
      else if (age <= 28) ageFactor = 1.10;
      else if (age <= 31) ageFactor = 0.90;
      else if (age <= 33) ageFactor = 0.60;
      else ageFactor = 0.35;
    }

    // 4. Contract duration remaining factor
    let contractFactor = 1.0;
    if (contract) {
      const refYear = parseInt(referenceDate.slice(0, 4), 10) || 2024;
      const expiryYear = parseInt(contract.endDate.slice(0, 4), 10) || (refYear + 2);
      const yearsRemaining = expiryYear - refYear;

      if (yearsRemaining <= 0) contractFactor = 0.40;
      else if (yearsRemaining === 1) contractFactor = 0.70;
      else if (yearsRemaining === 2) contractFactor = 0.95;
      else if (yearsRemaining === 3) contractFactor = 1.10;
      else contractFactor = 1.20;
    } else {
      // Free agent has zero contract lock-in value
      contractFactor = 0.30;
    }

    // 5. Club reputation & competition prestige factor
    const repFactor = 0.70 + (sellingClubReputation / 100) * 0.45;

    // 6. Form, injury & consistency factor
    let formFactor = 1.0;
    if (player.isInjured) {
      formFactor *= 0.85;
    }
    if (player.attributes?.injuryProneness && player.attributes.injuryProneness > 75) {
      formFactor *= 0.90;
    }

    // Compute Estimated Baseline Market Value
    let estimatedMarketValueEur = Math.round(
      ovrBase * potFactor * ageFactor * contractFactor * repFactor * formFactor
    );

    // Round cleanly to significant figures
    estimatedMarketValueEur = this.roundValuation(estimatedMarketValueEur);

    // 7. Selling Club Asking Price
    // Clubs add a premium to protect key assets or when player has long contract
    let askingMultiplier = 1.20;
    if (contract) {
      if (contract.squadRole === 'KEY_PLAYER') askingMultiplier = 1.45;
      else if (contract.squadRole === 'FIRST_TEAM') askingMultiplier = 1.30;
      else if (contract.squadRole === 'BACKUP') askingMultiplier = 1.05;

      // Desperation discount if contract is expiring within 1 year
      const refYear = parseInt(referenceDate.slice(0, 4), 10) || 2024;
      const expiryYear = parseInt(contract.endDate.slice(0, 4), 10) || (refYear + 2);
      if (expiryYear <= refYear) {
        askingMultiplier = 0.80; // sell now before losing on free transfer
      }
    }

    let sellingClubAskingPrice = Math.round(estimatedMarketValueEur * askingMultiplier);

    // Respect release clause ceiling if applicable
    if (contract?.releaseClauseEur && contract.releaseClauseEur > 0) {
      sellingClubAskingPrice = Math.min(sellingClubAskingPrice, contract.releaseClauseEur);
    }

    // 8. Buying Club Maximum Offer
    // Determined by buyer's stature and financial capacity
    const buyerStatureFactor = 0.85 + (buyingClubReputation / 100) * 0.30;
    const buyingClubMaxOffer = Math.round(estimatedMarketValueEur * buyerStatureFactor);

    // 9. Player Wage Expectations
    // High OVR, high reputation and star roles command proportional weekly wages
    const ovrWageFactor = Math.pow(ovr / 50, 4.2);
    const wageMultiplier = 0.8 + (buyingClubReputation / 100) * 0.4;
    let baseWeeklyWage = Math.round(ovrWageFactor * 1250 * wageMultiplier);

    if (contract && contract.weeklyWageEur > baseWeeklyWage) {
      // Player expects at least a 10-20% raise on existing wage
      baseWeeklyWage = Math.round(contract.weeklyWageEur * 1.15);
    } else if (!contract) {
      // Unattached free agents accept realistic market adjustment
      baseWeeklyWage = Math.round(baseWeeklyWage * 0.78);
    }
    const playerWageExpectations = Math.max(500, Math.min(650000, baseWeeklyWage));

    return {
      playerId: player.id,
      estimatedMarketValueEur,
      sellingClubAskingPrice,
      buyingClubMaxOffer,
      playerWageExpectations,
      factors: {
        ovrFactor,
        potFactor,
        ageFactor,
        contractRemainingFactor: contractFactor,
        reputationFactor: repFactor,
        formFactor,
      },
      isSimulated: true,
      dataSource: 'SIMULATION_INITIALIZED',
    };
  }

  /**
   * Calculates player age from date of birth relative to referenceDate.
   * Returns exact integer age if birth date is verified and valid.
   * Returns null if birth date is missing, UNKNOWN, or unparseable.
   * Never fabricates a synthetic age or uses deterministic hash fallbacks.
   */
  public static calculatePlayerAge(player: SimPlayer, referenceDate: string = '2024-07-01'): number | null {
    const rawBirthDate = (player as any).birthDate || (player as any).dateOfBirth;
    if (!rawBirthDate || typeof rawBirthDate !== 'string' || rawBirthDate === 'UNKNOWN') {
      return null;
    }

    // Extract clean YYYY-MM-DD string
    const dobClean = rawBirthDate.trim().split('T')[0].split(' ')[0];
    const refClean = referenceDate.trim().split('T')[0].split(' ')[0];

    const dobParts = dobClean.split('-');
    const refParts = refClean.split('-');

    if (dobParts.length !== 3 || refParts.length !== 3) {
      return null;
    }

    const birthYear = parseInt(dobParts[0], 10);
    const birthMonth = parseInt(dobParts[1], 10);
    const birthDay = parseInt(dobParts[2], 10);

    const refYear = parseInt(refParts[0], 10);
    const refMonth = parseInt(refParts[1], 10);
    const refDay = parseInt(refParts[2], 10);

    if (
      isNaN(birthYear) || isNaN(birthMonth) || isNaN(birthDay) ||
      isNaN(refYear) || isNaN(refMonth) || isNaN(refDay) ||
      birthMonth < 1 || birthMonth > 12 || birthDay < 1 || birthDay > 31 ||
      refMonth < 1 || refMonth > 12 || refDay < 1 || refDay > 31
    ) {
      return null;
    }

    let age = refYear - birthYear;

    // Has birthday occurred yet in the reference year?
    if (refMonth < birthMonth || (refMonth === birthMonth && refDay < birthDay)) {
      age--;
    }

    if (age < 0 || age > 100) {
      return null;
    }

    return age;
  }

  private static roundValuation(val: number): number {
    if (val < 100000) return Math.round(val / 5000) * 5000;
    if (val < 1000000) return Math.round(val / 25000) * 25000;
    if (val < 10000000) return Math.round(val / 100000) * 100000;
    return Math.round(val / 250000) * 250000;
  }
}
