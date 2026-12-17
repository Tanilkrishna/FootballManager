import { createHash } from 'node:crypto';
import { IWorldStorageAdapter, SerializedWorldState, WorldArchiveDelta } from './types.js';

/**
 * Universal in-memory storage adapter for simulation runs and unit tests.
 */
export class InMemoryStorageAdapter implements IWorldStorageAdapter {
  private savedState: SerializedWorldState | null = null;

  public async save(state: SerializedWorldState): Promise<void> {
    // Deep clone state to ensure true persistence isolation
    this.savedState = JSON.parse(JSON.stringify(state));
  }

  public async load(): Promise<SerializedWorldState | null> {
    if (!this.savedState) return null;
    return JSON.parse(JSON.stringify(this.savedState));
  }
}

/**
 * Delegated JSON storage adapter allowing platform-specific persistence:
 * Node.js (fs.writeFile), Browser (localStorage / IndexedDB), or Mobile (AsyncStorage).
 */
export class DelegatedStorageAdapter implements IWorldStorageAdapter {
  private saveFn: (serializedJson: string) => Promise<void>;
  private loadFn: () => Promise<string | null>;

  constructor(
    saveFn: (serializedJson: string) => Promise<void>,
    loadFn: () => Promise<string | null>
  ) {
    this.saveFn = saveFn;
    this.loadFn = loadFn;
  }

  public async save(state: SerializedWorldState): Promise<void> {
    const json = JSON.stringify(state);
    await this.saveFn(json);
  }

  public async load(): Promise<SerializedWorldState | null> {
    const json = await this.loadFn();
    if (!json) return null;
    return JSON.parse(json) as SerializedWorldState;
  }
}

export interface ISqliteWorldRepository {
  supportsChunkedSnapshots?: boolean;
  insertNewCareerWorld(params: {
    id: string;
    name: string;
    season: string;
    currentDate: string;
    payloadJson: string;
  }): Promise<{ version: number }>;
  saveWorldSnapshot(
    id: string,
    name: string,
    season: string,
    currentDate: string,
    payloadJson: string,
    expectedVersion: number
  ): Promise<{ version: number }>;
  loadWorldSnapshotWithMeta?(id: string): Promise<{ payload_json: string; version: number } | null>;
  loadWorldSnapshot(id: string): Promise<string | null>;
  saveWorldWithArchive?(params: {
    id: string;
    name: string;
    season: string;
    currentDate: string;
    payloadJson: string;
    expectedVersion?: number;
    baseMeta?: Record<string, any>;
    slices?: Array<{
      sliceKey: string;
      chunkHash: string;
      payloadJson?: string;
      uncompressedBytes: number;
    }>;
    archive: WorldArchiveDelta;
  }): Promise<{ version: number }>;
  getFinancialIdempotencyKeys?(careerId: string): Promise<string[]>;
  loadActiveFinancialIdempotencyKeys?(careerId: string, limit?: number): Promise<string[]>;
  hasFinancialIdempotencyKey?(careerId: string, eventCategory: string, eventKey: string): Promise<boolean>;
  getExistingFinancialIdempotencyKeys?(
    careerId: string,
    keys: Array<{ eventCategory: string; eventKey: string }>
  ): Promise<string[]>;
}

/**
 * SQLite Database storage adapter connecting simulation world state persistence directly to SQLite.
 * Tracks current save version and enforces mandatory optimistic concurrency.
 */
export class SqliteStorageAdapter implements IWorldStorageAdapter {
  private repo: ISqliteWorldRepository;
  private saveId: string;
  private currentVersion: number | null = null;
  private lastSavedSliceHashes: Map<string, string> = new Map();

  constructor(repo: ISqliteWorldRepository, saveId: string = 'default_save') {
    this.repo = repo;
    this.saveId = saveId;
  }

  public getCurrentVersion(): number | null {
    return this.currentVersion;
  }

  /**
   * Explicitly inserts a new career save game.
   */
  public async create(
    state: SerializedWorldState,
    name: string = 'FootballWorld Save'
  ): Promise<{ version: number }> {
    const json = JSON.stringify(state);
    const result = await this.repo.insertNewCareerWorld({
      id: this.saveId,
      name,
      season: state.calendar.currentSeason,
      currentDate: state.calendar.currentDate,
      payloadJson: json,
    });
    this.currentVersion = result.version;
    return result;
  }

  /**
   * Updates an existing career world snapshot. Requires a known expectedVersion either passed
   * explicitly or tracked via preceding load() or create() calls, or auto-resolves against DB.
   */
  public async save(state: SerializedWorldState, expectedVersion?: number): Promise<void> {
    const json = JSON.stringify(state);

    if (expectedVersion !== undefined) {
      const result = await this.repo.saveWorldSnapshot(
        this.saveId,
        'FootballWorld Save',
        state.calendar.currentSeason,
        state.calendar.currentDate,
        json,
        expectedVersion
      );
      this.currentVersion = result.version;
      return;
    }

    if (this.currentVersion !== null) {
      const result = await this.repo.saveWorldSnapshot(
        this.saveId,
        'FootballWorld Save',
        state.calendar.currentSeason,
        state.calendar.currentDate,
        json,
        this.currentVersion
      );
      this.currentVersion = result.version;
      return;
    }

    // currentVersion is null: check if save exists in DB
    if (this.repo.loadWorldSnapshotWithMeta) {
      const meta = await this.repo.loadWorldSnapshotWithMeta(this.saveId);
      if (meta) {
        this.currentVersion = meta.version;
        const result = await this.repo.saveWorldSnapshot(
          this.saveId,
          'FootballWorld Save',
          state.calendar.currentSeason,
          state.calendar.currentDate,
          json,
          this.currentVersion
        );
        this.currentVersion = result.version;
        return;
      }
    } else {
      const existingJson = await this.repo.loadWorldSnapshot(this.saveId);
      if (existingJson) {
        this.currentVersion = 1;
        const result = await this.repo.saveWorldSnapshot(
          this.saveId,
          'FootballWorld Save',
          state.calendar.currentSeason,
          state.calendar.currentDate,
          json,
          this.currentVersion
        );
        this.currentVersion = result.version;
        return;
      }
    }

    // Save does not exist in DB: insert as new career world
    const result = await this.repo.insertNewCareerWorld({
      id: this.saveId,
      name: 'FootballWorld Save',
      season: state.calendar.currentSeason,
      currentDate: state.calendar.currentDate,
      payloadJson: json,
    });
    this.currentVersion = result.version;
  }

  /**
   * Atomically persists the active world snapshot together with historical archive deltas
   * when supported by the underlying repository; falls back to standard save() otherwise.
   */
  public async saveActiveWithArchive(
    state: SerializedWorldState,
    archive: WorldArchiveDelta,
    expectedVersion?: number
  ): Promise<void> {
    if (typeof this.repo.saveWorldWithArchive !== 'function') {
      await this.save(state, expectedVersion);
      return;
    }

    let resolvedExpected = expectedVersion ?? this.currentVersion ?? undefined;
    if (resolvedExpected === undefined && this.repo.loadWorldSnapshotWithMeta) {
      const meta = await this.repo.loadWorldSnapshotWithMeta(this.saveId);
      if (meta) {
        resolvedExpected = meta.version;
      }
    }

    if (!this.repo.supportsChunkedSnapshots) {
      const json = JSON.stringify(state);
      const result = await this.repo.saveWorldWithArchive({
        id: this.saveId,
        name: 'FootballWorld Save',
        season: state.calendar.currentSeason,
        currentDate: state.calendar.currentDate,
        payloadJson: json,
        expectedVersion: resolvedExpected,
        archive,
      });
      this.currentVersion = result.version;
      return;
    }

    const baseMeta: Record<string, any> = {
      version: '3.0.0',
      seed: state.seed,
      calendar: state.calendar,
      completedTransitions: state.completedTransitions,
      completedSeasonTransitions: state.completedSeasonTransitions,
      savedAt: state.savedAt,
      humanClubs: state.humanClubs,
      humanLineups: state.humanLineups,
      archiveManifest: state.archiveManifest,
    };

    const sliceEntries: Array<[string, unknown]> = [
      ['competitions', state.competitions],
      ['clubs', state.clubs],
      ['players', state.players],
      ['fixtures', state.fixtures],
      ['standingsByCompetition', state.standingsByCompetition],
      ['managers', state.managers],
      ['transferMarket', state.transferMarket],
      ['careerState', state.careerState ?? null],
      ['clubOrgState', state.clubOrgState ?? null],
    ];

    const slices: Array<{
      sliceKey: string;
      chunkHash: string;
      payloadJson?: string;
      uncompressedBytes: number;
    }> = [];

    for (const [sliceKey, value] of sliceEntries) {
      const sliceJson = JSON.stringify(value);
      const chunkHash = createHash('sha256').update(sliceJson, 'utf8').digest('hex');
      const prevHash = this.lastSavedSliceHashes.get(sliceKey);
      slices.push({
        sliceKey,
        chunkHash,
        ...(prevHash === chunkHash ? {} : { payloadJson: sliceJson }),
        uncompressedBytes: Buffer.byteLength(sliceJson, 'utf8'),
      });
    }

    const result = await this.repo.saveWorldWithArchive({
      id: this.saveId,
      name: 'FootballWorld Save',
      season: state.calendar.currentSeason,
      currentDate: state.calendar.currentDate,
      payloadJson: '',
      expectedVersion: resolvedExpected,
      baseMeta,
      slices,
      archive,
    });
    for (const s of slices) {
      this.lastSavedSliceHashes.set(s.sliceKey, s.chunkHash);
    }
    this.currentVersion = result.version;
  }

  public async loadFinancialIdempotencyKeys(): Promise<string[]> {
    if (typeof this.repo.getFinancialIdempotencyKeys === 'function') {
      return await this.repo.getFinancialIdempotencyKeys(this.saveId);
    }
    return [];
  }

  public async loadActiveFinancialIdempotencyKeys(limit = 15000): Promise<string[]> {
    if (typeof this.repo.loadActiveFinancialIdempotencyKeys === 'function') {
      return await this.repo.loadActiveFinancialIdempotencyKeys(this.saveId, limit);
    }
    return this.loadFinancialIdempotencyKeys();
  }

  public async hasFinancialIdempotencyKey(eventCategory: string, eventKey: string): Promise<boolean> {
    if (typeof this.repo.hasFinancialIdempotencyKey === 'function') {
      return await this.repo.hasFinancialIdempotencyKey(this.saveId, eventCategory, eventKey);
    }
    return false;
  }

  public async getExistingFinancialIdempotencyKeys(
    keys: Array<{ eventCategory: string; eventKey: string }>
  ): Promise<string[]> {
    if (typeof this.repo.getExistingFinancialIdempotencyKeys === 'function') {
      return await this.repo.getExistingFinancialIdempotencyKeys(this.saveId, keys);
    }
    return [];
  }

  /**
   * Loads the world state and updates the internal version tracker.
   */
  public async load(): Promise<SerializedWorldState | null> {
    if (this.repo.loadWorldSnapshotWithMeta) {
      const meta = await this.repo.loadWorldSnapshotWithMeta(this.saveId);
      if (!meta) {
        this.currentVersion = null;
        return null;
      }
      this.currentVersion = meta.version;
      return JSON.parse(meta.payload_json) as SerializedWorldState;
    }

    const json = await this.repo.loadWorldSnapshot(this.saveId);
    if (!json) {
      this.currentVersion = null;
      return null;
    }
    this.currentVersion = 1;
    return JSON.parse(json) as SerializedWorldState;
  }
}

