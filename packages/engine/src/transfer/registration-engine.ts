import { createHmac, timingSafeEqual } from 'node:crypto';
import { SimPlayer } from '../types/index.js';
import {
  AgeVerificationOverrideRecord,
  CompetitionRegistrationRules,
  HomegrownClassification,
  OverrideAuditEntry,
  PlayerTrainingPeriod,
  SquadRegistration,
} from './transfer-types.js';

export class RegistrationEngine {
  /**
   * Resolves the server-authoritative HMAC secret.
   * Fails securely if the secret is missing outside explicit test environments.
   */
  public static getServerHmacSecret(): string {
    const envSecret = typeof process !== 'undefined' ? process.env?.FBM_OVERRIDE_HMAC_SECRET : undefined;
    if (envSecret && envSecret.trim().length >= 16) {
      return envSecret.trim();
    }
    if (
      typeof process !== 'undefined' &&
      process.env?.NODE_ENV !== 'production' &&
      (process.env?.NODE_ENV === 'test' || process.env?.npm_lifecycle_event === 'test')
    ) {
      return 'fbm_test_environment_ephemeral_hmac_key_test_only_min16chars';
    }
    throw new Error(
      'SecurityConfigurationError: Mandatory server secret FBM_OVERRIDE_HMAC_SECRET is missing or under 16 characters. Server runtime must provide a cryptographically secure key.'
    );
  }

  private _rules: Map<string, CompetitionRegistrationRules> = new Map();
  private _registrations: Map<string, SquadRegistration> = new Map(); // key: `${competitionId}_${season}_${clubId}`
  private _overrides: Map<string, AgeVerificationOverrideRecord> = new Map(); // key: `${competitionId}_${season}_${playerId}`

  constructor(serialized?: {
    registrations: SquadRegistration[];
    customRules?: CompetitionRegistrationRules[];
  }) {
    this.initializeDefaultRules();

    if (serialized) {
      if (serialized.customRules) {
        for (const r of serialized.customRules) {
          this._rules.set(r.competitionId, r);
        }
      }
      for (const reg of serialized.registrations) {
        const key = `${reg.competitionId}_${reg.season}_${reg.clubId}`;
        this._registrations.set(key, { ...reg });
        if (reg.ageVerificationOverrides) {
          for (const ov of reg.ageVerificationOverrides) {
            this._overrides.set(`${ov.competitionId}_${ov.season}_${ov.playerId}`, { ...ov });
          }
        }
      }
    }
  }

  /**
   * Computes server-authoritative HMAC-SHA256 signature over override payload.
   * Protects against unauthorized payload modification or signature forging.
   */
  public static computeOverrideSignature(
    override: Omit<AgeVerificationOverrideRecord, 'signatureHash'>,
    secretKey?: string
  ): string {
    const payload = [
      override.id || '',
      override.playerId,
      override.competitionId,
      override.season,
      override.authorizedBy,
      override.reason,
      override.documentReference,
      override.verifiedAgeBracket || 'SENIOR',
      override.previousOverrideId || '',
    ].join(':');
    const key = secretKey || RegistrationEngine.getServerHmacSecret();
    const hmac = createHmac('sha256', key).update(payload).digest('hex');
    return `hmac_sha256_${hmac}`;
  }

  /**
   * Cryptographically verifies that the override record was signed by an authorized server
   * and has not been altered, using constant-time comparison to prevent timing attacks.
   */
  public static verifyOverrideSignature(
    override: AgeVerificationOverrideRecord,
    secretKey?: string
  ): boolean {
    if (!override.signatureHash || typeof override.signatureHash !== 'string') return false;
    let expected: string;
    try {
      expected = RegistrationEngine.computeOverrideSignature(override, secretKey);
    } catch {
      return false;
    }
    const sigBuf = Buffer.from(override.signatureHash, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return timingSafeEqual(sigBuf, expBuf);
  }

  public hasAgeVerificationOverride(competitionId: string, season: string, playerId: string): boolean {
    const ov = this._overrides.get(`${competitionId}_${season}_${playerId}`);
    if (!ov) return false;
    return RegistrationEngine.verifyOverrideSignature(ov);
  }

  /**
   * Registers or updates an auditable age verification override record with tamper detection.
   */
  public addAgeVerificationOverride(override: AgeVerificationOverrideRecord): AgeVerificationOverrideRecord {
    if (!override.reason || typeof override.reason !== 'string' || override.reason.trim().length < 5) {
      throw new Error(`InvalidOverride: Mandatory reason is required (min 5 chars). Provided: "${override.reason}"`);
    }
    if (!override.authorizedBy || typeof override.authorizedBy !== 'string' || override.authorizedBy.trim().length < 3) {
      throw new Error(`InvalidOverride: Authorized authority is required (min 3 chars). Provided: "${override.authorizedBy}"`);
    }
    if (!override.documentReference || typeof override.documentReference !== 'string' || override.documentReference.trim().length < 3) {
      throw new Error(`InvalidOverride: Official document reference is required (min 3 chars). Provided: "${override.documentReference}"`);
    }

    const key = `${override.competitionId}_${override.season}_${override.playerId}`;
    const existing = this._overrides.get(key);

    const recordId = override.id || `ovr_${override.competitionId}_${override.season}_${override.playerId}_${Date.now()}`;
    const nowIso = new Date().toISOString();

    const auditLog: OverrideAuditEntry[] = existing?.auditLog ? [...existing.auditLog] : [];
    auditLog.push({
      timestamp: nowIso,
      action: existing ? 'AMENDED' : 'CREATED',
      actor: override.authorizedBy,
      details: override.reason,
    });

    const recordToSign: AgeVerificationOverrideRecord = {
      ...override,
      id: recordId,
      verifiedAgeBracket: override.verifiedAgeBracket || 'SENIOR',
      previousOverrideId: existing ? existing.id || null : null,
      auditLog,
    };

    const signatureHash = override.signatureHash && RegistrationEngine.verifyOverrideSignature(override)
      ? override.signatureHash
      : RegistrationEngine.computeOverrideSignature(recordToSign);

    const finalizedRecord: AgeVerificationOverrideRecord = {
      ...recordToSign,
      signatureHash,
    };

    this._overrides.set(key, finalizedRecord);

    for (const reg of this._registrations.values()) {
      if (reg.competitionId === override.competitionId && reg.season === override.season) {
        if (!reg.ageVerificationOverrides) {
          reg.ageVerificationOverrides = [];
        }
        const existingIdx = reg.ageVerificationOverrides.findIndex(o => o.playerId === override.playerId);
        if (existingIdx >= 0) {
          reg.ageVerificationOverrides[existingIdx] = { ...finalizedRecord };
        } else {
          reg.ageVerificationOverrides.push({ ...finalizedRecord });
        }
      }
    }

    return finalizedRecord;
  }

  public getAgeVerificationOverride(competitionId: string, season: string, playerId: string): AgeVerificationOverrideRecord | undefined {
    return this._overrides.get(`${competitionId}_${season}_${playerId}`);
  }

  private initializeDefaultRules(): void {
    // English Premier League (GB1)
    this._rules.set('GB1', {
      competitionId: 'GB1',
      competitionName: 'Premier League',
      country: 'England',
      maxSquadSize: 25,
      minHomegrownPlayers: 8,
      under21Exempt: true,
      minGoalkeepers: 1,
      registrationWindows: [
        { startDate: '2024-06-14', endDate: '2024-09-02' },
        { startDate: '2025-01-01', endDate: '2025-02-03' },
      ],
    });

    // Spanish La Liga (ES1)
    this._rules.set('ES1', {
      competitionId: 'ES1',
      competitionName: 'La Liga',
      country: 'Spain',
      maxSquadSize: 25,
      minHomegrownPlayers: 4,
      under21Exempt: true,
      foreignPlayerLimit: 3, // Max 3 non-EU players
      minGoalkeepers: 2,
      registrationWindows: [
        { startDate: '2024-07-01', endDate: '2024-09-02' },
        { startDate: '2025-01-02', endDate: '2025-02-03' },
      ],
    });

    // Italian Serie A (IT1)
    this._rules.set('IT1', {
      competitionId: 'IT1',
      competitionName: 'Serie A',
      country: 'Italy',
      maxSquadSize: 25,
      minHomegrownPlayers: 8,
      minClubTrained: 4,
      minAssociationTrained: 4,
      under21Exempt: true,
      foreignPlayerLimit: 3,
      minGoalkeepers: 2,
      registrationWindows: [
        { startDate: '2024-07-01', endDate: '2024-09-02' },
        { startDate: '2025-01-02', endDate: '2025-02-03' },
      ],
    });

    // German Bundesliga (L1)
    this._rules.set('L1', {
      competitionId: 'L1',
      competitionName: 'Bundesliga',
      country: 'Germany',
      maxSquadSize: 30,
      minHomegrownPlayers: 8,
      minClubTrained: 4,
      minAssociationTrained: 4,
      under21Exempt: true,
      minGoalkeepers: 2,
      registrationWindows: [
        { startDate: '2024-07-01', endDate: '2024-09-02' },
        { startDate: '2025-01-01', endDate: '2025-02-03' },
      ],
    });

    // French Ligue 1 (FR1)
    this._rules.set('FR1', {
      competitionId: 'FR1',
      competitionName: 'Ligue 1',
      country: 'France',
      maxSquadSize: 25,
      minHomegrownPlayers: 8,
      foreignPlayerLimit: 4, // Max 4 non-EU players
      under21Exempt: true,
      minGoalkeepers: 2,
      registrationWindows: [
        { startDate: '2024-07-01', endDate: '2024-09-02' },
        { startDate: '2025-01-01', endDate: '2025-02-03' },
      ],
    });

    // UEFA Champions League (CL)
    this._rules.set('CL', {
      competitionId: 'CL',
      competitionName: 'UEFA Champions League',
      country: 'Europe',
      maxSquadSize: 25,
      minHomegrownPlayers: 8,
      minClubTrained: 4,
      minAssociationTrained: 4,
      under21Exempt: true, // List B eligible
      minGoalkeepers: 2,
      registrationWindows: [
        { startDate: '2024-07-01', endDate: '2024-09-03' },
        { startDate: '2025-01-01', endDate: '2025-02-06' },
      ],
    });

    // UEFA Europa League (EL)
    this._rules.set('EL', {
      competitionId: 'EL',
      competitionName: 'UEFA Europa League',
      country: 'Europe',
      maxSquadSize: 25,
      minHomegrownPlayers: 8,
      minClubTrained: 4,
      minAssociationTrained: 4,
      under21Exempt: true, // List B eligible
      minGoalkeepers: 2,
      registrationWindows: [
        { startDate: '2024-07-01', endDate: '2024-09-03' },
        { startDate: '2025-01-01', endDate: '2025-02-06' },
      ],
    });
  }

  public registerRules(rules: CompetitionRegistrationRules): void {
    this._rules.set(rules.competitionId, rules);
  }

  public getRules(competitionId: string): CompetitionRegistrationRules {
    return this._rules.get(competitionId) || {
      competitionId,
      maxSquadSize: 25,
      minHomegrownPlayers: 8,
      under21Exempt: true,
      registrationWindows: [
        { startDate: '2024-06-15', endDate: '2024-09-02' },
        { startDate: '2025-01-01', endDate: '2025-02-03' },
      ],
    };
  }

  /**
   * Evaluates whether a player is a non-EU national for competitions with foreign-player caps (e.g. La Liga, Ligue 1).
   */
  public isNonEuNational(player: SimPlayer): boolean {
    if ((player as any).isEuNational === true) return false;
    if ((player as any).isEuNational === false) return true;
    const nat = ((player as any).nationality || '').toLowerCase();
    if (!nat) return false;
    const EU_EEA_COUNTRIES = new Set([
      'austria', 'belgium', 'bulgaria', 'croatia', 'cyprus', 'czech republic', 'czechia',
      'denmark', 'estonia', 'finland', 'france', 'germany', 'greece', 'hungary',
      'ireland', 'republic of ireland', 'italy', 'latvia', 'lithuania', 'luxembourg',
      'malta', 'netherlands', 'poland', 'portugal', 'romania', 'slovakia', 'slovenia',
      'spain', 'sweden', 'norway', 'iceland', 'liechtenstein', 'switzerland',
    ]);
    return !EU_EEA_COUNTRIES.has(nat);
  }

  /**
   * Deterministically classifies a player's locally trained / homegrown status based strictly
   * on verified training history, NOT nationality.
   *
   * Premier League Rule A.1.109:
   * A player who, irrespective of nationality or age, has been registered with any club affiliated
   * to The Football Association or the Football Association of Wales for a period of 36 months (or 3 seasons)
   * prior to their 21st birthday (or end of season turning 21).
   *
   * - CLUB_TRAINED: Trained by current club for 36+ months between ages 15 and 21.
   * - ASSOCIATION_TRAINED: Trained by another club in the same national association for 36+ months between 15 and 21.
   * - NONE: Verified training history shows player did not meet the 36-month local training threshold.
   * - UNVERIFIED: No training history available in record (cannot be treated as homegrown without verification).
   */
  public classifyHomegrown(
    player: SimPlayer,
    competitionCountry: string = 'England',
    clubId?: string
  ): HomegrownClassification {
    // 1. Explicit verified homegrown status
    if ((player as any).homegrownStatus) {
      return (player as any).homegrownStatus;
    }

    // 2. Explicit verified club-trained flag or training club ID
    if ((player as any).isClubTrained === true) {
      return 'CLUB_TRAINED';
    }
    if (clubId && ((player as any).trainingClubId === clubId || (player as any).trainedAtClubId === clubId)) {
      return 'CLUB_TRAINED';
    }

    // 3. Granular training history array
    const history: PlayerTrainingPeriod[] | undefined = (player as any).trainingHistory;
    if (Array.isArray(history) && history.length > 0) {
      let monthsAtClub = 0;
      let monthsInAssociation = 0;
      const compCountryLower = competitionCountry.toLowerCase();

      for (const period of history) {
        const periodCountryLower = (period.country || '').toLowerCase();
        const isCompAssoc = periodCountryLower === compCountryLower ||
          (compCountryLower === 'england' && (periodCountryLower === 'wales' || periodCountryLower === 'united kingdom'));

        if (clubId && period.clubId === clubId) {
          monthsAtClub += period.monthsTrainedBetween15And21 || 0;
        }
        if (isCompAssoc) {
          monthsInAssociation += period.monthsTrainedBetween15And21 || 0;
        }
      }

      if (monthsAtClub >= 36) return 'CLUB_TRAINED';
      if (monthsInAssociation >= 36) return 'ASSOCIATION_TRAINED';
      return 'NONE';
    }

    // 4. Explicit association-trained flag
    if ((player as any).isAssociationTrained === true) {
      return 'ASSOCIATION_TRAINED';
    }

    // 5. Explicit training country verification
    const trainCountry = ((player as any).trainingCountry || (player as any).trainedInCountry || '').toLowerCase();
    const compCountry = competitionCountry.toLowerCase();
    if (trainCountry) {
      if (compCountry === 'europe') {
        const isEuTrained = !this.isNonEuNational({ ...player, nationality: trainCountry } as any);
        if (isEuTrained) return 'ASSOCIATION_TRAINED';
        return 'NONE';
      }

      const isMatch = trainCountry === compCountry ||
        (compCountry === 'england' && (trainCountry === 'wales' || trainCountry === 'united kingdom'));
      if (isMatch) {
        return 'ASSOCIATION_TRAINED';
      } else {
        return 'NONE';
      }
    }

    // 6. Explicit boolean flags from verified data sources
    if ((player as any).isHomegrown === true) {
      return 'ASSOCIATION_TRAINED';
    }
    if ((player as any).isHomegrown === false) {
      return 'NONE';
    }

    // 7. Strict rule: If training history is unavailable, do NOT guess based on nationality or hash!
    // Return UNVERIFIED.
    return 'UNVERIFIED';
  }

  /**
   * Evaluates if a player counts as Homegrown for a club and country.
   */
  public isHomegrown(player: SimPlayer, competitionCountry: string = 'England', clubId?: string): boolean {
    if ((player as any).isHomegrown === true) return true;
    if ((player as any).isHomegrown === false) return false;
    const classification = this.classifyHomegrown(player, competitionCountry, clubId);
    return classification === 'CLUB_TRAINED' || classification === 'ASSOCIATION_TRAINED';
  }

  /**
   * Extracts the four-digit starting year of the season.
   * e.g. "2024/2025" or "2024-2025" or "2024" -> 2024.
   */
  public getSeasonStartYear(season: string, referenceDate: string = '2024-09-02'): number {
    if (season && typeof season === 'string') {
      const match = season.match(/^(\d{4})/);
      if (match) {
        const year = parseInt(match[1], 10);
        if (!isNaN(year) && year >= 1900 && year <= 2100) return year;
      }
    }
    const refMatch = referenceDate.match(/^(\d{4})/);
    if (refMatch) {
      const year = parseInt(refMatch[1], 10);
      if (!isNaN(year)) return year;
    }
    return 2024;
  }

  /**
   * Derives the official season-specific Under-21 birth date cutoff.
   *
   * Official Rule Source:
   * Premier League Handbook Rule V.1 / U.33 (and standard UEFA / domestic league regulations):
   * "An Under 21 player is a Player who is under the age of 21 on 1 January in the year in which the Season commences."
   *
   * For season Y/Y+1 (commencing in year Y):
   * - Players must have reached at most 20 years of age on 1 January of year Y.
   * - Cutoff birth date: 1 January of (Y - 21).
   * - Season 2024/25 (Y = 2024): Born on or after 1 January 2003 ("2003-01-01").
   * - Season 2025/26 (Y = 2025): Born on or after 1 January 2004 ("2004-01-01").
   */
  public getU21CutoffDate(season: string, referenceDate: string = '2024-09-02'): string {
    const startYear = this.getSeasonStartYear(season, referenceDate);
    const cutoffYear = startYear - 21;
    return `${cutoffYear}-01-01`;
  }

  /**
   * Evaluates whether a player qualifies for Under-21 registration exemption.
   *
   * Enforces strict integrity rules:
   * 1. Verified DOBs on or after the season-specific cutoff are exempt.
   * 2. Verified DOBs before the season-specific cutoff are senior players.
   * 3. Unknown, missing, or unparseable DOBs receive AGE_VERIFICATION_REQUIRED:
   *    they CANNOT obtain automatic U21 exemption and cannot be silently assumed senior or youth.
   */
  public evaluateU21Exemption(
    player: SimPlayer,
    season: string,
    rules: CompetitionRegistrationRules,
    referenceDate: string = '2024-09-02'
  ): {
    isExempt: boolean;
    requiresAgeVerification: boolean;
    cutoffDate: string;
    reason?: string;
  } {
    const cutoffDate = this.getU21CutoffDate(season, referenceDate);

    if (!rules.under21Exempt) {
      return {
        isExempt: false,
        requiresAgeVerification: false,
        cutoffDate,
        reason: 'Competition does not permit Under-21 exemptions',
      };
    }

    const rawBirthDate = (player as any).birthDate || (player as any).dateOfBirth;
    if (!rawBirthDate || typeof rawBirthDate !== 'string' || rawBirthDate === 'UNKNOWN') {
      return {
        isExempt: false,
        requiresAgeVerification: true,
        cutoffDate,
        reason: 'AGE_VERIFICATION_REQUIRED: Player date of birth is unknown; cannot determine Under-21 exemption.',
      };
    }

    const cleanDob = rawBirthDate.trim().split('T')[0].split(' ')[0];
    const parts = cleanDob.split('-');
    if (parts.length !== 3) {
      return {
        isExempt: false,
        requiresAgeVerification: true,
        cutoffDate,
        reason: 'AGE_VERIFICATION_REQUIRED: Invalid date of birth format.',
      };
    }

    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    const d = parseInt(parts[2], 10);
    if (isNaN(y) || isNaN(m) || isNaN(d) || m < 1 || m > 12 || d < 1 || d > 31) {
      return {
        isExempt: false,
        requiresAgeVerification: true,
        cutoffDate,
        reason: 'AGE_VERIFICATION_REQUIRED: Malformed date of birth numbers.',
      };
    }

    // Comparison against season-specific cutoff (e.g. >= '2003-01-01' for 2024/25)
    if (cleanDob >= cutoffDate) {
      return {
        isExempt: true,
        requiresAgeVerification: false,
        cutoffDate,
        reason: `Under-21 exempt player (born ${cleanDob} on or after ${cutoffDate})`,
      };
    }

    return {
      isExempt: false,
      requiresAgeVerification: false,
      cutoffDate,
      reason: `Senior player (born ${cleanDob} before ${cutoffDate})`,
    };
  }

  /**
   * Registers a squad submission against competition registration rules.
   */
  public registerSquad(
    competitionId: string,
    season: string,
    clubId: string,
    playerIds: string[],
    allPlayers: SimPlayer[],
    referenceDate: string = '2024-09-02'
  ): { success: boolean; registration?: SquadRegistration; errors?: string[] } {
    const rules = this.getRules(competitionId);
    const errors: string[] = [];

    const selectedPlayers = allPlayers.filter(p => playerIds.includes(p.id));

    const under21Players: SimPlayer[] = [];
    const seniorPlayers: SimPlayer[] = [];
    const unverifiedPlayers: SimPlayer[] = [];
    const homegrownPlayers: SimPlayer[] = [];
    const clubTrainedPlayers: SimPlayer[] = [];
    const associationTrainedPlayers: SimPlayer[] = [];
    const foreignPlayers: SimPlayer[] = [];

    const compCountry = rules.country || (competitionId === 'ES1' ? 'Spain' : competitionId === 'IT1' ? 'Italy' : competitionId === 'L1' ? 'Germany' : competitionId === 'FR1' ? 'France' : 'England');

    for (const player of selectedPlayers) {
      const u21Eval = this.evaluateU21Exemption(player, season, rules, referenceDate);
      if (u21Eval.requiresAgeVerification) {
        const hasOverride = (player as any).ageVerificationOverride === true || this.hasAgeVerificationOverride(competitionId, season, player.id);
        if (hasOverride) {
          const overrideRecord = this.getAgeVerificationOverride(competitionId, season, player.id);
          if (overrideRecord?.verifiedAgeBracket === 'U21_ELIGIBLE') {
            under21Players.push(player);
          } else {
            seniorPlayers.push(player);
          }
        } else {
          unverifiedPlayers.push(player);
          errors.push(
            `Player ${player.name} cannot be registered: date of birth is unknown and requires official age verification (AGE_VERIFICATION_REQUIRED).`
          );
        }
      } else if (u21Eval.isExempt) {
        under21Players.push(player);
      } else {
        seniorPlayers.push(player);
      }

      const hgClass = this.classifyHomegrown(player, compCountry, clubId);
      if (hgClass === 'CLUB_TRAINED') {
        clubTrainedPlayers.push(player);
        homegrownPlayers.push(player);
      } else if (hgClass === 'ASSOCIATION_TRAINED') {
        associationTrainedPlayers.push(player);
        homegrownPlayers.push(player);
      }

      if (this.isNonEuNational(player)) {
        foreignPlayers.push(player);
      }
    }

    // Check minimum goalkeepers
    if (rules.minGoalkeepers && rules.minGoalkeepers > 0) {
      const gks = seniorPlayers.filter(p => p.primaryPosition === 'GK');
      if (gks.length < rules.minGoalkeepers) {
        errors.push(
          `Senior squad must include at least ${rules.minGoalkeepers} registered goalkeepers (found ${gks.length})`
        );
      }
    }

    // Check non-EU foreign player quota (e.g. La Liga: max 3 non-EU, Ligue 1: max 4 non-EU)
    if (rules.foreignPlayerLimit !== undefined && rules.foreignPlayerLimit >= 0) {
      const seniorForeign = seniorPlayers.filter(p => this.isNonEuNational(p));
      if (seniorForeign.length > rules.foreignPlayerLimit) {
        errors.push(
          `Too many non-EU players (${seniorForeign.length}). Maximum allowed in ${rules.competitionName || competitionId} is ${rules.foreignPlayerLimit}`
        );
      }
    }

    // Check UEFA club-trained shortfall rule:
    // If club lacks club-trained players, maximum senior squad size is reduced by the deficit
    let effectiveMaxSquadSize = rules.maxSquadSize;
    if (rules.minClubTrained && rules.minClubTrained > 0) {
      const seniorClubTrained = seniorPlayers.filter(p => this.classifyHomegrown(p, compCountry, clubId) === 'CLUB_TRAINED');
      const shortfall = Math.max(0, rules.minClubTrained - seniorClubTrained.length);
      effectiveMaxSquadSize -= shortfall;
    }

    // Check squad size limit for senior players
    if (seniorPlayers.length > effectiveMaxSquadSize) {
      const reason = effectiveMaxSquadSize < rules.maxSquadSize
        ? ` due to shortfall of club-trained players (effective limit: ${effectiveMaxSquadSize})`
        : '';
      errors.push(
        `Senior squad size (${seniorPlayers.length}) exceeds competition maximum of ${effectiveMaxSquadSize}${reason}`
      );
    }

    // Check overall homegrown requirement
    const seniorHomegrown = seniorPlayers.filter(p => this.isHomegrown(p, compCountry, clubId));
    const maxNonHomegrown = rules.maxSquadSize - rules.minHomegrownPlayers;
    const seniorNonHomegrown = seniorPlayers.length - seniorHomegrown.length;

    if (seniorNonHomegrown > maxNonHomegrown) {
      errors.push(
        `Too many non-homegrown players (${seniorNonHomegrown}). Maximum allowed is ${maxNonHomegrown} to reserve slots for ${rules.minHomegrownPlayers} homegrown players.`
      );
    }

    if (errors.length > 0) {
      return { success: false, errors };
    }

    const reg: SquadRegistration = {
      competitionId,
      season,
      clubId,
      registeredPlayerIds: seniorPlayers.map(p => p.id),
      under21PlayerIds: under21Players.map(p => p.id),
      unverifiedPlayerIds: unverifiedPlayers.map(p => p.id),
      homegrownPlayerIds: homegrownPlayers.map(p => p.id),
      clubTrainedPlayerIds: clubTrainedPlayers.map(p => p.id),
      associationTrainedPlayerIds: associationTrainedPlayers.map(p => p.id),
      foreignPlayerIds: foreignPlayers.map(p => p.id),
      ageVerificationOverrides: Array.from(this._overrides.values()).filter(
        ov => ov.competitionId === competitionId && ov.season === season && playerIds.includes(ov.playerId)
      ),
      updatedAt: referenceDate,
    };

    const key = `${competitionId}_${season}_${clubId}`;
    this._registrations.set(key, reg);

    return { success: true, registration: reg };
  }

  /**
   * Helper to validate squad eligibility without mutating registration state.
   */
  public validateSquadRegistration(
    competitionId: string,
    season: string,
    clubId: string,
    selectedPlayers: SimPlayer[],
    allPlayers: SimPlayer[],
    referenceDate: string = '2024-09-02'
  ): { isValid: boolean; errors: string[] } {
    const res = this.registerSquad(
      competitionId,
      season,
      clubId,
      selectedPlayers.map(p => p.id),
      allPlayers,
      referenceDate
    );
    return { isValid: res.success, errors: res.errors || [] };
  }

  /**
   * Automatically prepares and validates an optimal squad registration for AI clubs.
   */
  public autoRegisterSquad(
    competitionId: string,
    season: string,
    clubId: string,
    squad: SimPlayer[],
    referenceDate: string = '2024-09-02'
  ): SquadRegistration {
    const rules = this.getRules(competitionId);

    // 1. Separate U21 players, senior players, and unverified players
    const u21: SimPlayer[] = [];
    const seniors: SimPlayer[] = [];
    const unverified: SimPlayer[] = [];

    for (const p of squad) {
      const u21Eval = this.evaluateU21Exemption(p, season, rules, referenceDate);
      if (u21Eval.requiresAgeVerification) {
        if ((p as any).ageVerificationOverride === true || this.hasAgeVerificationOverride(competitionId, season, p.id)) {
          seniors.push(p);
        } else {
          unverified.push(p);
        }
      } else if (u21Eval.isExempt) {
        u21.push(p);
      } else {
        seniors.push(p);
      }
    }

    // 2. Separate senior homegrown and non-homegrown
    const compCountry = rules.country || (competitionId === 'ES1' ? 'Spain' : competitionId === 'IT1' ? 'Italy' : competitionId === 'L1' ? 'Germany' : competitionId === 'FR1' ? 'France' : 'England');
    const seniorHg = seniors.filter(p => this.isHomegrown(p, compCountry, clubId));
    const seniorNonHg = seniors.filter(p => !this.isHomegrown(p, compCountry, clubId));

    // Sort both descending by OVR
    seniorHg.sort((a, b) => b.overallRating - a.overallRating);
    seniorNonHg.sort((a, b) => b.overallRating - a.overallRating);

    // 3. Fill non-homegrown up to quota: (maxSquadSize - minHomegrown)
    // Also respect non-EU foreign player limit if configured
    const maxNonHg = rules.maxSquadSize - rules.minHomegrownPlayers;
    let selectedNonHg: SimPlayer[] = [];
    if (rules.foreignPlayerLimit !== undefined) {
      let foreignCount = 0;
      for (const p of seniorNonHg) {
        const isNonEu = this.isNonEuNational(p);
        if (isNonEu && foreignCount >= rules.foreignPlayerLimit) continue;
        if (selectedNonHg.length >= maxNonHg) break;
        selectedNonHg.push(p);
        if (isNonEu) foreignCount++;
      }
    } else {
      selectedNonHg = seniorNonHg.slice(0, maxNonHg);
    }

    // 4. Fill remainder with senior homegrown players
    const remainingSlots = rules.maxSquadSize - selectedNonHg.length;
    const selectedHg = seniorHg.slice(0, remainingSlots);

    const registeredSeniors = [...selectedNonHg, ...selectedHg];

    // Ensure at least minGoalkeepers are included if squad has goalkeepers
    if (rules.minGoalkeepers && rules.minGoalkeepers > 0) {
      const gks = registeredSeniors.filter(p => p.primaryPosition === 'GK');
      if (gks.length < rules.minGoalkeepers) {
        const availableGk = seniors.find(p => p.primaryPosition === 'GK' && !registeredSeniors.some(r => r.id === p.id));
        if (availableGk && registeredSeniors.length > 0) {
          // Replace lowest rated outfield player with goalkeeper
          registeredSeniors.pop();
          registeredSeniors.push(availableGk);
        }
      }
    }

    const registeredSeniorIds = registeredSeniors.map(p => p.id);
    const u21Ids = u21.map(p => p.id);
    const allHgIds = squad.filter(p => this.isHomegrown(p, compCountry, clubId)).map(p => p.id);
    const clubTrainedIds = squad.filter(p => this.classifyHomegrown(p, compCountry, clubId) === 'CLUB_TRAINED').map(p => p.id);
    const assocTrainedIds = squad.filter(p => this.classifyHomegrown(p, compCountry, clubId) === 'ASSOCIATION_TRAINED').map(p => p.id);
    const foreignIds = squad.filter(p => this.isNonEuNational(p)).map(p => p.id);

    const reg: SquadRegistration = {
      competitionId,
      season,
      clubId,
      registeredPlayerIds: registeredSeniorIds,
      under21PlayerIds: u21Ids,
      unverifiedPlayerIds: unverified.map(p => p.id),
      homegrownPlayerIds: allHgIds,
      clubTrainedPlayerIds: clubTrainedIds,
      associationTrainedPlayerIds: assocTrainedIds,
      foreignPlayerIds: foreignIds,
      updatedAt: referenceDate,
    };

    const key = `${competitionId}_${season}_${clubId}`;
    this._registrations.set(key, reg);

    return reg;
  }

  /**
   * Checks if a player is registered and eligible to play for a club in a competition.
   * Disaggregates eligibility status:
   * - REGISTERED_SENIOR: verified senior player registered on the 25-man squad list
   * - U21_EXEMPT: player with verified DOB meeting the season-specific Under-21 cutoff
   * - UNREGISTERED_SENIOR: verified senior player not registered on squad list
   * - AGE_VERIFICATION_REQUIRED: player with unknown DOB; eligibility cannot be determined
   */
  public isPlayerEligible(
    competitionId: string,
    season: string,
    clubId: string,
    player: SimPlayer,
    referenceDate: string = '2024-09-02'
  ): {
    eligible: boolean;
    status?: 'REGISTERED_SENIOR' | 'U21_EXEMPT' | 'UNREGISTERED_SENIOR' | 'AGE_VERIFICATION_REQUIRED';
    reason?: string;
  } {
    const rules = this.getRules(competitionId);
    const u21Eval = this.evaluateU21Exemption(player, season, rules, referenceDate);

    // If DOB is unknown and no explicit authorized override was granted, eligibility cannot be determined
    const hasOverride = (player as any).ageVerificationOverride === true || this.hasAgeVerificationOverride(competitionId, season, player.id);
    if (u21Eval.requiresAgeVerification && !hasOverride) {
      return {
        eligible: false,
        status: 'AGE_VERIFICATION_REQUIRED',
        reason: `Player ${player.name} has unknown date of birth; registration eligibility cannot be determined without official age verification (AGE_VERIFICATION_REQUIRED)`,
      };
    }

    const key = `${competitionId}_${season}_${clubId}`;
    const reg = this._registrations.get(key);

    if (!reg) {
      // If registration hasn't been submitted yet:
      if (u21Eval.isExempt) {
        return { eligible: true, status: 'U21_EXEMPT' };
      }
      return { eligible: true, status: 'REGISTERED_SENIOR' };
    }

    // Check if player is on senior registered list
    if (reg.registeredPlayerIds.includes(player.id)) {
      return { eligible: true, status: 'REGISTERED_SENIOR' };
    }

    // Check if player is on U21 exempt list or meets verified U21 season cutoff
    if (reg.under21PlayerIds.includes(player.id) || u21Eval.isExempt) {
      return { eligible: true, status: 'U21_EXEMPT' };
    }

    return {
      eligible: false,
      status: 'UNREGISTERED_SENIOR',
      reason: `Player ${player.name} is not registered in the ${competitionId} 25-man squad list`,
    };
  }

  public getRegistration(competitionId: string, season: string, clubId: string): SquadRegistration | undefined {
    return this._registrations.get(`${competitionId}_${season}_${clubId}`);
  }

  public serialize(): { registrations: SquadRegistration[] } {
    return {
      registrations: Array.from(this._registrations.values()).map(r => ({ ...r })),
    };
  }
}
