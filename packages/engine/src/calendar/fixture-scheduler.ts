import { createHash } from 'node:crypto';
import { Fixture, FixtureStatusHistoryEntry } from '../types/index.js';
import { SeasonCalendar } from './season-calendar.js';
import { RescheduleResult, SlotType } from './types.js';

export const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

export const AUTHORIZED_SCHEDULING_ROLES = [
  'LEAGUE_OFFICIAL',
  'COMPETITION_GOVERNANCE_BOARD',
  'COMPETITION_SCHEDULING_COMMITTEE',
  'UEFA_MATCH_DELEGATE',
  'POLICE_SAFETY_ADVISORY',
  'REGULATORY_COMMISSION',
] as const;

export function isAuthorizedSchedulingAuthority(authority: string): boolean {
  if (!authority || typeof authority !== 'string') return false;
  const normalized = authority.trim().toUpperCase().replace(/[\s-]+/g, '_');
  return AUTHORIZED_SCHEDULING_ROLES.some(role => {
    const normRole = role.toUpperCase().replace(/[\s-]+/g, '_');
    return normalized.includes(normRole) || normRole.includes(normalized);
  });
}

export class FixtureScheduler {
  /**
   * Distinguishes historical real-world fixtures from future generated fixtures.
   * Real-world fixtures have isVerified = true or isHistorical = true.
   */
  public static isHistorical(fixture: Fixture): boolean {
    return fixture.isVerified === true || fixture.isHistorical === true;
  }

  /**
   * Validates that an administrative reason is non-empty and meets minimum audit length.
   */
  public static validateReason(reason: string): string {
    if (!reason || typeof reason !== 'string' || reason.trim().length < 5) {
      throw new Error(
        'ValidationFailed: Fixture postponement/rescheduling reason must be a valid non-empty string of at least 5 characters'
      );
    }
    return reason.trim();
  }

  /**
   * Validates that an administrative authority is non-empty and represents a valid governing body.
   */
  public static validateAuthority(authority: string): string {
    if (!authority || typeof authority !== 'string' || authority.trim().length < 4) {
      throw new Error(
        'ValidationFailed: Scheduling authority must be a recognized official governing body of at least 4 characters'
      );
    }
    if (!isAuthorizedSchedulingAuthority(authority)) {
      throw new Error(
        `AuthorizationFailed: Authority '${authority}' is not authorized to reschedule or postpone fixtures. Authorized bodies: ${AUTHORIZED_SCHEDULING_ROLES.join(', ')}`
      );
    }
    return authority.trim();
  }

  /**
   * Computes a deterministic SHA-256 hash for a fixture status history entry, creating an immutable cryptographic chain.
   */
  public static computeHistoryEntryHash(
    sequenceNumber: number,
    previousHash: string,
    timestamp: string,
    previousStatus: string,
    newStatus: string,
    date: string | Date,
    reason: string,
    authority: string
  ): string {
    const dateStr = typeof date === 'string' ? date : date.toISOString();
    const payload = `${sequenceNumber}:${previousHash}:${timestamp}:${previousStatus}:${newStatus}:${dateStr}:${reason}:${authority}`;
    return createHash('sha256').update(payload).digest('hex');
  }

  /**
   * Verifies the cryptographic and logical integrity of a fixture's status transition history.
   * Confirms chronological consistency, valid state transition chaining, SHA-256 hash linkage, and reschedule count alignment.
   */
  public static verifyHistoryIntegrity(fixture: Fixture): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    if (!fixture.statusHistory || fixture.statusHistory.length === 0) {
      return { valid: true, errors: [] };
    }

    let previousTimestamp = 0;
    let rescheduleTransitionsCount = 0;

    for (let i = 0; i < fixture.statusHistory.length; i++) {
      const entry = fixture.statusHistory[i];
      if (i > 0) {
        const preceding = fixture.statusHistory[i - 1];
        const expectedPrevious = preceding.newStatus === 'RESCHEDULED' ? 'SCHEDULED' : preceding.newStatus;
        if (entry.previousStatus !== expectedPrevious) {
          errors.push(
            `History broken at index ${i}: previousStatus '${entry.previousStatus}' does not match expected '${expectedPrevious}' (preceding newStatus was '${preceding.newStatus}')`
          );
        }
      }
      const entryTime = new Date(entry.timestamp).getTime();
      if (isNaN(entryTime)) {
        errors.push(`Invalid timestamp at index ${i}: '${entry.timestamp}'`);
      } else if (entryTime < previousTimestamp) {
        errors.push(`Non-chronological timestamp at index ${i}: '${entry.timestamp}'`);
      }
      previousTimestamp = entryTime;

      if (!entry.authority || entry.authority.trim().length < 4) {
        errors.push(`Invalid authority at index ${i}: '${entry.authority}'`);
      }
      if (!entry.reason || entry.reason.trim().length < 5) {
        errors.push(`Invalid reason at index ${i}: '${entry.reason}'`);
      }
      if (entry.newStatus === 'RESCHEDULED') {
        rescheduleTransitionsCount++;
      }

      // Cryptographic hash chain validation
      if (entry.sequenceNumber !== undefined && entry.currentHash && entry.previousHash) {
        if (entry.sequenceNumber !== i) {
          errors.push(`Sequence number mismatch at index ${i}: reports ${entry.sequenceNumber}`);
        }
        const expectedPrevHash = i === 0 ? GENESIS_HASH : (fixture.statusHistory[i - 1].currentHash || GENESIS_HASH);
        if (entry.previousHash !== expectedPrevHash) {
          errors.push(
            `Cryptographic chain broken at index ${i}: previousHash '${entry.previousHash}' does not match preceding hash '${expectedPrevHash}'`
          );
        }
        const recomputedHash = this.computeHistoryEntryHash(
          i,
          entry.previousHash,
          entry.timestamp,
          entry.previousStatus,
          entry.newStatus,
          entry.date,
          entry.reason || '',
          entry.authority || ''
        );
        if (entry.currentHash !== recomputedHash) {
          errors.push(
            `Tamper detected at index ${i}: currentHash '${entry.currentHash}' does not match cryptographic hash '${recomputedHash}'`
          );
        }
      }
    }

    if (fixture.rescheduledCount !== undefined && fixture.rescheduledCount !== rescheduleTransitionsCount) {
      errors.push(
        `rescheduledCount mismatch: fixture reports ${fixture.rescheduledCount}, but history contains ${rescheduleTransitionsCount} RESCHEDULED transitions`
      );
    }

    return { valid: errors.length === 0, errors };
  }

  /**
   * Postpones a scheduled fixture due to congestion, cup clashes, or other reasons.
   * Preserves original date, postponement reason, and immutable cryptographic audit history.
   */
  public static postponeFixture(
    fixture: Fixture,
    reason: string,
    authority: string = 'Competition Governance Board',
    timestamp?: string
  ): Fixture {
    if (fixture.status === 'COMPLETED') {
      throw new Error(`Cannot postpone completed fixture ${fixture.id}`);
    }
    if (fixture.status === 'CANCELLED') {
      throw new Error(`Cannot postpone cancelled fixture ${fixture.id}`);
    }
    if (fixture.status === 'ABANDONED') {
      throw new Error(`Cannot postpone abandoned fixture ${fixture.id}`);
    }

    const validReason = this.validateReason(reason);
    const validAuthority = this.validateAuthority(authority);

    const origDate = fixture.originalScheduledDate || fixture.scheduledDate;
    const nowIso = timestamp || new Date().toISOString();

    const history: FixtureStatusHistoryEntry[] = fixture.statusHistory ? [...fixture.statusHistory] : [];
    const seq = history.length;
    const prevHash = seq === 0 ? GENESIS_HASH : (history[seq - 1].currentHash || GENESIS_HASH);
    const dateStr = typeof fixture.scheduledDate === 'string' ? fixture.scheduledDate : fixture.scheduledDate.toISOString();
    const currentHash = this.computeHistoryEntryHash(
      seq,
      prevHash,
      nowIso,
      fixture.status,
      'POSTPONED',
      dateStr,
      validReason,
      validAuthority
    );

    history.push({
      sequenceNumber: seq,
      timestamp: nowIso,
      previousStatus: fixture.status,
      newStatus: 'POSTPONED',
      date: fixture.scheduledDate,
      reason: validReason,
      authority: validAuthority,
      previousHash: prevHash,
      currentHash,
    });

    fixture.status = 'POSTPONED';
    fixture.originalScheduledDate = origDate;
    fixture.postponedReason = validReason;
    fixture.statusHistory = history;

    return fixture;
  }

  /**
   * Reschedules a postponed fixture to the next available valid calendar slot.
   * Maintains fixture identity, increments reschedule count, and records audit history.
   */
  public static rescheduleFixture(
    fixture: Fixture,
    calendar: SeasonCalendar,
    allFixtures: Fixture[],
    fromDate: Date,
    preferredSlotType?: SlotType,
    authority: string = 'Competition Scheduling Committee',
    timestamp?: string
  ): RescheduleResult {
    if (fixture.status === 'COMPLETED') {
      throw new Error(`Cannot reschedule completed fixture ${fixture.id}`);
    }

    const origDate = new Date(fixture.originalScheduledDate || fixture.scheduledDate);

    const newSlot = calendar.findNextAvailableSlot(
      fixture.homeClubId,
      fixture.awayClubId,
      fromDate,
      allFixtures,
      preferredSlotType
    );

    if (!newSlot) {
      return {
        success: false,
        fixtureId: fixture.id,
        originalDate: origDate,
        error: `No valid available match slot found before end of season for clubs ${fixture.homeClubId} and ${fixture.awayClubId}`,
      };
    }

    const validAuthority = this.validateAuthority(authority);
    const validReason = this.validateReason(fixture.postponedReason || 'Calendar rescheduling due to fixture congestion');

    const nowIso = timestamp || new Date().toISOString();
    const history: FixtureStatusHistoryEntry[] = fixture.statusHistory ? [...fixture.statusHistory] : [];
    const seq = history.length;
    const prevHash = seq === 0 ? GENESIS_HASH : (history[seq - 1].currentHash || GENESIS_HASH);
    const dateStr = typeof newSlot === 'string' ? newSlot : newSlot.toISOString();
    const currentHash = this.computeHistoryEntryHash(
      seq,
      prevHash,
      nowIso,
      fixture.status,
      'RESCHEDULED',
      dateStr,
      validReason,
      validAuthority
    );

    history.push({
      sequenceNumber: seq,
      timestamp: nowIso,
      previousStatus: fixture.status,
      newStatus: 'RESCHEDULED',
      date: newSlot,
      reason: validReason,
      authority: validAuthority,
      previousHash: prevHash,
      currentHash,
    });

    // Update fixture in-place preserving unique identity
    fixture.scheduledDate = newSlot;
    fixture.status = 'SCHEDULED';
    fixture.rescheduledCount = (fixture.rescheduledCount || 0) + 1;
    fixture.statusHistory = history;

    return {
      success: true,
      fixtureId: fixture.id,
      originalDate: origDate,
      newDate: newSlot,
      reason: fixture.postponedReason || undefined,
    };
  }

  /**
   * Reschedules a postponed fixture directly to a specific target date.
   * Maintains fixture identity, increments reschedule count, and records audit history.
   */
  public static rescheduleFixtureToDate(
    fixture: Fixture,
    targetDate: Date | string,
    reason?: string,
    authority: string = 'Competition Scheduling Committee',
    timestamp?: string
  ): Fixture {
    if (fixture.status === 'COMPLETED') {
      throw new Error(`Cannot reschedule completed fixture ${fixture.id}`);
    }

    const validAuthority = this.validateAuthority(authority);
    const validReason = this.validateReason(reason || fixture.postponedReason || 'Calendar rescheduling allocation');

    const origDate = fixture.originalScheduledDate || fixture.scheduledDate;
    const nowIso = timestamp || new Date().toISOString();
    const history: FixtureStatusHistoryEntry[] = fixture.statusHistory ? [...fixture.statusHistory] : [];
    const seq = history.length;
    const prevHash = seq === 0 ? GENESIS_HASH : (history[seq - 1].currentHash || GENESIS_HASH);
    const dateStr = typeof targetDate === 'string' ? targetDate : targetDate.toISOString();
    const currentHash = this.computeHistoryEntryHash(
      seq,
      prevHash,
      nowIso,
      fixture.status,
      'RESCHEDULED',
      dateStr,
      validReason,
      validAuthority
    );

    history.push({
      sequenceNumber: seq,
      timestamp: nowIso,
      previousStatus: fixture.status,
      newStatus: 'RESCHEDULED',
      date: targetDate,
      reason: validReason,
      authority: validAuthority,
      previousHash: prevHash,
      currentHash,
    });

    fixture.scheduledDate = targetDate;
    fixture.originalScheduledDate = origDate;
    fixture.status = 'SCHEDULED';
    fixture.rescheduledCount = (fixture.rescheduledCount || 0) + 1;
    fixture.statusHistory = history;

    return fixture;
  }

  /**
   * Normalizes a date into YYYY-MM-DD string for comparison.
   */
  public static toDateKey(date: Date | string): string {
    const d = typeof date === 'string' ? new Date(date) : date;
    const year = d.getUTCFullYear();
    const month = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * Filters fixtures scheduled on a specific calendar day (UTC date match).
   */
  public static getFixturesForDay(fixtures: Fixture[], targetDate: Date): Fixture[] {
    const targetKey = this.toDateKey(targetDate);
    return fixtures.filter(f => {
      if (f.status === 'POSTPONED' || f.status === 'CANCELLED') return false;
      return this.toDateKey(f.scheduledDate) === targetKey;
    });
  }

  /**
   * Retrieves fixtures between two dates (inclusive).
   */
  public static getFixturesInRange(
    fixtures: Fixture[],
    startDate: Date,
    endDate: Date
  ): Fixture[] {
    const startMs = startDate.getTime();
    const endMs = endDate.getTime();

    return fixtures.filter(f => {
      if (f.status === 'POSTPONED' || f.status === 'CANCELLED') return false;
      const fixtureMs = new Date(f.scheduledDate).getTime();
      return fixtureMs >= startMs && fixtureMs <= endMs;
    });
  }
}
