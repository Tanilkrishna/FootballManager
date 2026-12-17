import { PrismaClient, Prisma } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID, createHash } from 'crypto';
import { gzipSync, gunzipSync } from 'zlib';
import {
  assertDatabaseAccessAllowed,
  resolveDatabaseFilePath,
  isTestEnvironment,
} from './security.js';

export class StaleFencingTokenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StaleFencingTokenError';
  }
}

export class ConcurrencyConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConcurrencyConflictError';
  }
}

export class SaveNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaveNotFoundError';
  }
}

export class ArchiveConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArchiveConflictError';
  }
}

export class CorruptedSnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CorruptedSnapshotError';
  }
}

export interface WorldSliceInput {
  sliceKey: string;
  chunkHash: string;
  payloadJson?: string;
  uncompressedBytes: number;
}

const ARCHIVE_GZ_PREFIX = 'gz:';
export const ARCHIVE_BIN_MAGIC = Buffer.from([0x46, 0x42, 0x4d, 0x01]); // "FBM\x01" codec v1

export function encodeArchivePayload(raw: string): Buffer | string {
  if (!raw || raw.length <= 128) {
    return raw;
  }
  const canonical = raw.startsWith(ARCHIVE_GZ_PREFIX) ? decodeArchivePayload(raw) : raw;
  return Buffer.concat([ARCHIVE_BIN_MAGIC, gzipSync(Buffer.from(canonical, 'utf8'))]);
}

export function decodeArchivePayload(stored: string | Buffer | Uint8Array): string {
  if (!stored) return '';
  if (Buffer.isBuffer(stored) || stored instanceof Uint8Array) {
    const buf = Buffer.isBuffer(stored) ? stored : Buffer.from(stored);
    if (buf.length >= 4 && buf[0] === 0x46 && buf[1] === 0x42 && buf[2] === 0x4d) {
      const codecVersion = buf[3];
      if (codecVersion !== 1) {
        throw new CorruptedSnapshotError(
          `UnsupportedArchiveCodec: Unsupported binary archive codec version ${codecVersion}.`
        );
      }
      try {
        return gunzipSync(buf.subarray(4)).toString('utf8');
      } catch (err) {
        throw new CorruptedSnapshotError(
          `CorruptedBinaryArchive: gunzip failed: ${(err as Error).message}`
        );
      }
    }
    const asText = buf.toString('utf8');
    if (asText.startsWith(ARCHIVE_GZ_PREFIX)) {
      return decodeArchivePayload(asText);
    }
    if (asText.startsWith('{') || asText.startsWith('[')) {
      return asText;
    }
    throw new CorruptedSnapshotError(
      `CorruptedBinaryArchive: Invalid binary archive magic header.`
    );
  }
  if (!stored.startsWith(ARCHIVE_GZ_PREFIX)) {
    // Prisma returns SQLite BLOB values stored in TEXT-declared columns as base64 strings.
    // "RkJN" is the base64 prefix of the 3-byte magic "FBM" (0x46 0x42 0x4d).
    if (stored.startsWith('RkJN')) {
      const binBuf = Buffer.from(stored, 'base64');
      if (binBuf.length >= 4 && binBuf[0] === 0x46 && binBuf[1] === 0x42 && binBuf[2] === 0x4d) {
        return decodeArchivePayload(binBuf);
      }
    }
    return stored;
  }
  try {
    const buf = Buffer.from(stored.slice(ARCHIVE_GZ_PREFIX.length), 'base64');
    return gunzipSync(buf).toString('utf8');
  } catch (err) {
    throw new CorruptedSnapshotError(
      `CorruptedArchivePayload: gz base64 decode failed: ${(err as Error).message}`
    );
  }
}

export type PrismaTransactionClient = Prisma.TransactionClient;

export interface SaveWorldSnapshotInTxParams {
  saveId: string;
  name: string;
  season: string;
  currentDate: string;
  payloadJson: string;
  expectedVersion: number;
}

export interface InsertNewCareerWorldParams {
  id: string;
  name: string;
  season: string;
  currentDate: string;
  payloadJson: string;
}

export interface PostMatchProcessingRecord {
  id: string;
  careerId: string;
  fixtureId: string;
  status: 'PENDING' | 'ACQUIRED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  lockToken: string | null;
  fencingVersion: number;
  attemptCount: number;
  startedAt: string | null;
  leaseExpiresAt: string | null;
  completedAt: string | null;
  lastError: string | null;
  payloadJson: string;
  createdAt: string;
  updatedAt: string;
}

export type PostMatchLockAcquireResult =
  | {
      status: 'ACQUIRED' | 'RECLAIMED';
      record: PostMatchProcessingRecord;
    }
  | {
      status: 'ALREADY_COMPLETED';
      record: PostMatchProcessingRecord;
    }
  | {
      status: 'CONCURRENT_IN_PROGRESS';
      record: PostMatchProcessingRecord;
    };

export interface MatchSessionRecord {
  careerId: string;
  fixtureId: string;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED';
  phase: string;
  minute: number;
  payloadJson: string;
  version: number;
  schemaVersion: number;
  engineVersion: string;
  baseWorldVersion: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface MatchSimulationRecord {
  id: string;
  careerId: string;
  fixtureId: string;
  homeClubId: string;
  awayClubId: string;
  seed: number;
  engineVersion: string;
  inputFingerprint: string;
  status: string;
  homeScore: number;
  awayScore: number;
  regularTimeHomeScore: number;
  regularTimeAwayScore: number;
  extraTimePlayed: boolean;
  extraTimeHomeScore?: number | null;
  extraTimeAwayScore?: number | null;
  penaltyShootoutPlayed: boolean;
  penaltyHomeScore?: number | null;
  penaltyAwayScore?: number | null;
  winnerClubId?: string | null;
  payloadJson: string;
  createdAt?: string;
  completedAt?: string;
}

export interface LoadedWorldData {
  competitions: any[];
  clubs: any[];
  players: any[];
  fixtures: any[];
}

function formatDbTimestamp(val: any): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string') {
    const d = new Date(val);
    return isNaN(d.getTime()) ? val : d.toISOString();
  }
  return String(val);
}

export class SqliteWorldRepository {
  public readonly supportsChunkedSnapshots = true;
  private prisma: PrismaClient;
  private runtimePragmasPromise: Promise<void> | null = null;
  private archiveTablesPromise: Promise<void> | null = null;
  private chunkTablesPromise: Promise<void> | null = null;

  constructor(prismaClient?: PrismaClient) {
    assertDatabaseAccessAllowed(process.env.DATABASE_URL, 'SqliteWorldRepository.constructor');
    if (process.env.DATABASE_URL) {
      const canonicalFile = resolveDatabaseFilePath(process.env.DATABASE_URL);
      if (canonicalFile) {
        process.env.DATABASE_URL = `file:${canonicalFile.replace(/\\/g, '/')}`;
        if (!fs.existsSync(canonicalFile) && isTestEnvironment()) {
          throw new Error(
            `[DatabaseSecurityGuard] Test database "${canonicalFile}" does not exist. Call prepareTestDatabase() from '@fbm/db/testing' before instantiating SqliteWorldRepository.`
          );
        }
      }
    }
    this.prisma = prismaClient || new PrismaClient();
  }

  public get client(): PrismaClient {
    return this.prisma;
  }

  /**
   * Loads real competitions from database.
   */
  public async loadCompetitions(onlyActive: boolean = false) {
    return this.prisma.competition.findMany({
      where: onlyActive ? { active: true } : undefined,
    });
  }

  /**
   * Loads real clubs from database.
   */
  public async loadClubs(competitionIds?: string[]) {
    return this.prisma.club.findMany({
      where: competitionIds ? { competitionId: { in: competitionIds } } : undefined,
    });
  }

  /**
   * Loads real players with full 1-100 attributes and primary positions.
   */
  public async loadPlayers(clubIds?: string[]) {
    return this.prisma.player.findMany({
      where: clubIds ? { clubId: { in: clubIds } } : undefined,
      include: {
        attributes: true,
        positions: true,
      },
    });
  }

  /**
   * Loads official fixtures from database.
   */
  public async loadFixtures(season: string = '2024/2025', competitionIds?: string[]) {
    return this.prisma.fixture.findMany({
      where: {
        season,
        competitionId: competitionIds ? { in: competitionIds } : undefined,
      },
      orderBy: {
        scheduledDate: 'asc',
      },
    });
  }

  /**
   * Loads complete world dataset for a given season or competition.
   */
  public async loadWorldData(
    season: string = '2024/2025',
    competitionIds?: string[]
  ): Promise<LoadedWorldData> {
    const competitions = await this.loadCompetitions();
    const targetCompIds = competitionIds || competitions.map(c => c.id);
    const clubs = await this.loadClubs(targetCompIds);
    const targetClubIds = clubs.map(c => c.id);
    const players = await this.loadPlayers(targetClubIds);
    const fixtures = await this.loadFixtures(season, targetCompIds);

    return {
      competitions,
      clubs,
      players,
      fixtures,
    };
  }

  /**
   * Updates a completed fixture's score and status in the database.
   */
  public async updateFixture(fixture: {
    id: string;
    homeScore?: number | null;
    awayScore?: number | null;
    status: string;
    matchEventsJson?: string | null;
  }) {
    return this.prisma.fixture.update({
      where: { id: fixture.id },
      data: {
        homeScore: fixture.homeScore,
        awayScore: fixture.awayScore,
        status: fixture.status,
        matchEventsJson: fixture.matchEventsJson,
      },
    });
  }

  /**
   * Persists newly generated fixtures to the database.
   */
  public async saveNewFixtures(
    fixtures: Array<{
      id: string;
      competitionId: string;
      season: string;
      round: number;
      homeClubId: string;
      awayClubId: string;
      scheduledDate: string;
      status: string;
      isVerified: boolean;
      matchEventsJson?: string | null;
    }>
  ) {
    return this.prisma.fixture.createMany({
      data: fixtures,
    });
  }

  /**
   * Configures safe SQLite runtime pragmas (WAL journal mode, busy_timeout,
   * synchronous=NORMAL, foreign_keys=ON) on writable runtime databases.
   * Never mutates the protected fbm_core.db.
   */
  public async ensureRuntimePragmas(): Promise<void> {
    if (!this.runtimePragmasPromise) {
      this.runtimePragmasPromise = (async () => {
        const dbFile = process.env.DATABASE_URL
          ? resolveDatabaseFilePath(process.env.DATABASE_URL)
          : null;
        const isProtectedCore =
          dbFile !== null && path.basename(dbFile).toLowerCase() === 'fbm_core.db';

        await this.prisma.$queryRawUnsafe(`PRAGMA busy_timeout = 5000;`).catch(() => {});
        await this.prisma.$queryRawUnsafe(`PRAGMA foreign_keys = ON;`).catch(() => {});
        if (!isProtectedCore) {
          await this.prisma.$queryRawUnsafe(`PRAGMA journal_mode = WAL;`).catch(() => {});
          await this.prisma.$queryRawUnsafe(`PRAGMA synchronous = NORMAL;`).catch(() => {});
        }
      })();
    }
    return this.runtimePragmasPromise;
  }

  /**
   * Ensures the SQLite world state save game table exists and has versioning support.
   */
  public async ensureSaveGameTable(): Promise<void> {
    await this.ensureRuntimePragmas();
    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS save_games (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        season TEXT NOT NULL,
        current_date TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        version INTEGER DEFAULT 1,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Ensure version column exists for existing tables without triggering duplicate column errors
    const cols = await this.prisma.$queryRawUnsafe<Array<{ name: string }>>(
      `PRAGMA table_info(save_games);`
    );
    if (!cols.some((c) => c.name === 'version')) {
      await this.prisma.$executeRawUnsafe(
        `ALTER TABLE save_games ADD COLUMN version INTEGER DEFAULT 1`
      );
    }
  }

  /**
   * Explicitly inserts a new career save game.
   * Rejects duplicate IDs without performing blind upserts.
   */
  public async insertNewCareerWorld(
    params: InsertNewCareerWorldParams,
    tx?: Prisma.TransactionClient
  ): Promise<{ version: number }> {
    await this.ensureSaveGameTable();
    const client = tx ?? this.prisma;
    await client.$executeRawUnsafe(
      `INSERT INTO save_games (id, name, season, current_date, payload_json, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      params.id,
      params.name,
      params.season,
      params.currentDate,
      params.payloadJson
    );
    return { version: 1 };
  }

  /**
   * Updates an existing career world snapshot within a transactional context using CAS optimistic concurrency.
   * Throws SaveNotFoundError if save does not exist, or ConcurrencyConflictError on version mismatch.
   */
  public async saveWorldSnapshotInTx(
    tx: Prisma.TransactionClient,
    params: SaveWorldSnapshotInTxParams
  ): Promise<{ version: number }> {
    const updated = await tx.$executeRawUnsafe(
      `
      UPDATE save_games
      SET name = ?, season = ?, current_date = ?, payload_json = ?, version = coalesce(version, 1) + 1, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND coalesce(version, 1) = ?
    `,
      params.name,
      params.season,
      params.currentDate,
      params.payloadJson,
      params.saveId,
      params.expectedVersion
    );

    if (updated === 0) {
      const existingRows = await tx.$queryRawUnsafe<Array<{ version: number | null }>>(
        `SELECT coalesce(version, 1) AS version FROM save_games WHERE id = ? LIMIT 1`,
        params.saveId
      );
      if (existingRows.length === 0) {
        throw new SaveNotFoundError(`SaveNotFound: Save game with id "${params.saveId}" does not exist.`);
      }
      const currentDbVersion = Number(existingRows[0]?.version ?? 1);
      throw new ConcurrencyConflictError(
        `ConcurrencyConflict: Save version conflict for saveId "${params.saveId}". Expected version ${params.expectedVersion}, but current DB version is ${currentDbVersion}.`
      );
    }

    const rows = await tx.$queryRawUnsafe<Array<{ version: number }>>(
      `SELECT coalesce(version, 1) as version FROM save_games WHERE id = ? LIMIT 1`,
      params.saveId
    );

    return { version: Number(rows[0]?.version ?? (params.expectedVersion + 1)) };
  }

  /**
   * Persists a full world state snapshot into SQLite with mandatory optimistic concurrency.
   */
  public async saveWorldSnapshot(
    id: string,
    name: string,
    season: string,
    currentDate: string,
    payloadJson: string,
    expectedVersion: number
  ): Promise<{ version: number }> {
    await this.ensureSaveGameTable();
    return await this.saveWorldSnapshotInTx(this.prisma, {
      saveId: id,
      name,
      season,
      currentDate,
      payloadJson,
      expectedVersion,
    });
  }

  /**
   * Atomically commits an authoritative Phase 7 career employment mutation (club switch,
   * resignation, dismissal, retirement, contract renewal) inside a single SQLite transaction,
   * guaranteeing zero races against interactive match-session creation or pending post-match processing.
   */
  public async commitCareerEmploymentMutationTx(params: {
    saveId: string;
    name: string;
    season: string;
    currentDate: string;
    payloadJson: string;
    expectedVersion: number;
    archive?: {
      fixtureEvents?: any[];
      managerLogs?: any[];
      transactions?: any[];
    };
  }): Promise<{ version: number }> {
    await this.ensureSaveGameTable();
    await this.ensureMatchSessionTable();
    await this.ensureMatchSimulationTable();
    await this.ensurePostMatchProcessingTable();
    if (params.archive) {
      await this.ensureArchiveTables();
    }

    return this.prisma.$transaction(async (tx) => {
      const activeSessions = await tx.$queryRawUnsafe<Array<{ fixture_id: string }>>(
        `SELECT fixture_id FROM match_sessions WHERE career_id = ? AND status = 'IN_PROGRESS' LIMIT 1`,
        params.saveId
      );
      if (activeSessions.length > 0) {
        throw new ConcurrencyConflictError(
          `ActiveMatchSessionPending: Cannot mutate employment while interactive match session "${activeSessions[0].fixture_id}" is IN_PROGRESS.`
        );
      }

      const activeBatchSims = await tx.$queryRawUnsafe<Array<{ fixture_id: string }>>(
        `SELECT fixture_id FROM match_simulations WHERE career_id = ? AND status = 'IN_PROGRESS' LIMIT 1`,
        params.saveId
      );
      if (activeBatchSims.length > 0) {
        throw new ConcurrencyConflictError(
          `BatchSimulationInProgress: Cannot mutate employment while batch simulation for fixture "${activeBatchSims[0].fixture_id}" is IN_PROGRESS.`
        );
      }

      const pendingPostMatch = await tx.$queryRawUnsafe<Array<{ fixture_id: string }>>(
        `SELECT ms.fixture_id
         FROM match_simulations ms
         LEFT JOIN post_match_processing pmp
           ON pmp.career_id = ms.career_id AND pmp.fixture_id = ms.fixture_id
         WHERE ms.career_id = ?
           AND ms.status = 'COMPLETED'
           AND (pmp.status IS NULL OR pmp.status != 'COMPLETED')
         LIMIT 1`,
        params.saveId
      );
      if (pendingPostMatch.length > 0) {
        throw new ConcurrencyConflictError(
          `PostMatchProcessingPending: Cannot mutate employment while post-match processing is pending for fixture "${pendingPostMatch[0].fixture_id}".`
        );
      }

      if (params.archive) {
        await this.writeArchiveDeltaInTx(tx, params.saveId, params.archive);
      }
      return await this.saveWorldSnapshotInTx(tx, params);
    }, { timeout: 30000 });
  }

  /**
   * Loads a full world state snapshot and version metadata from SQLite by save ID.
   * Supports legacy v1.0.0/v2.0.0 inline JSON payloads as well as v3.0.0
   * content-addressed manifest + chunked snapshots with SHA-256 verification.
   */
  public async loadWorldSnapshotWithMeta(id: string): Promise<{ payload_json: string; version: number } | null> {
    await this.ensureSaveGameTable();
    const rows = await this.prisma.$queryRawUnsafe<Array<{ payload_json: string; version: any }>>(`
      SELECT payload_json, coalesce(version, 1) as version FROM save_games WHERE id = ? LIMIT 1
    `, id);
    if (rows.length === 0) return null;

    const rawPayload = rows[0].payload_json;
    const dbVersion = Number(rows[0].version);

    if (rawPayload && rawPayload.startsWith('{"version":"3.0.0","manifestVersion":')) {
      let pointer: { version: string; manifestVersion: number; manifestSha256: string };
      try {
        pointer = JSON.parse(rawPayload);
      } catch (err) {
        throw new CorruptedSnapshotError(`CorruptedSnapshotPointer: Invalid JSON pointer for save "${id}": ${(err as Error).message}`);
      }

      await this.ensureChunkPersistenceTables();
      const manifestRows = await this.prisma.$queryRawUnsafe<Array<{ manifest_json: string; manifest_sha256: string }>>(
        `SELECT manifest_json, manifest_sha256 FROM save_world_manifests WHERE career_id = ? AND version = ? LIMIT 1`,
        id,
        pointer.manifestVersion
      );
      if (manifestRows.length === 0) {
        throw new CorruptedSnapshotError(
          `MissingWorldManifest: Manifest version ${pointer.manifestVersion} not found for save "${id}".`
        );
      }

      const manifestRow = manifestRows[0];
      const computedManifestSha = createHash('sha256').update(manifestRow.manifest_json, 'utf8').digest('hex');
      if (computedManifestSha !== manifestRow.manifest_sha256 || computedManifestSha !== pointer.manifestSha256) {
        throw new CorruptedSnapshotError(
          `CorruptedWorldManifest: Checksum mismatch for save "${id}" version ${pointer.manifestVersion}.`
        );
      }

      const manifest = JSON.parse(manifestRow.manifest_json) as {
        baseMeta: Record<string, any>;
        slices: Record<string, string>;
      };
      const sliceKeys = Object.keys(manifest.slices);
      const chunkHashes = Array.from(new Set(Object.values(manifest.slices)));

      const chunkMap = new Map<string, string>();
      if (chunkHashes.length > 0) {
        const placeholders = chunkHashes.map(() => '?').join(', ');
        const chunkRows = await this.prisma.$queryRawUnsafe<Array<{ chunk_hash: string; encoding: string; payload_blob: Buffer | Uint8Array }>>(
          `SELECT chunk_hash, encoding, payload_blob FROM save_world_chunks WHERE chunk_hash IN (${placeholders})`,
          ...chunkHashes
        );
        for (const cr of chunkRows) {
          const blobAsUtf8 = Buffer.isBuffer(cr.payload_blob)
            ? cr.payload_blob.toString('utf8')
            : cr.payload_blob instanceof Uint8Array
              ? Buffer.from(cr.payload_blob).toString('utf8')
              : String(cr.payload_blob);
          const decoded =
            cr.encoding === 'gzip_b64'
              ? (() => {
                  try {
                    return gunzipSync(Buffer.from(blobAsUtf8, 'base64')).toString('utf8');
                  } catch (e) {
                    throw new CorruptedSnapshotError(
                      `CorruptedWorldChunk: gunzip failed for "${cr.chunk_hash}" (type=${typeof cr.payload_blob}, ctor=${cr.payload_blob?.constructor?.name}, len=${blobAsUtf8.length}, head=${blobAsUtf8.slice(0, 24)}): ${(e as Error).message}`
                    );
                  }
                })()
              : cr.encoding === 'gzip'
                ? gunzipSync(Buffer.isBuffer(cr.payload_blob) ? cr.payload_blob : Buffer.from(cr.payload_blob)).toString('utf8')
                : blobAsUtf8;
          const actualHash = createHash('sha256').update(decoded, 'utf8').digest('hex');
          if (actualHash !== cr.chunk_hash) {
            throw new CorruptedSnapshotError(
              `CorruptedWorldChunk: SHA-256 mismatch for chunk "${cr.chunk_hash}" in save "${id}".`
            );
          }
          chunkMap.set(cr.chunk_hash, decoded);
        }
      }

      const assembled: Record<string, any> = { ...manifest.baseMeta };
      for (const sliceKey of sliceKeys) {
        const hash = manifest.slices[sliceKey];
        const sliceJson = chunkMap.get(hash);
        if (sliceJson === undefined) {
          throw new CorruptedSnapshotError(
            `MissingWorldChunk: Chunk "${hash}" for slice "${sliceKey}" missing in save "${id}".`
          );
        }
        assembled[sliceKey] = JSON.parse(sliceJson);
      }

      return { payload_json: JSON.stringify(assembled), version: dbVersion };
    }

    return { payload_json: rawPayload, version: dbVersion };
  }

  /**
   * Loads a full world state snapshot from SQLite by save ID.
   */
  public async loadWorldSnapshot(id: string): Promise<string | null> {
    const meta = await this.loadWorldSnapshotWithMeta(id);
    return meta ? meta.payload_json : null;
  }

  /**
   * Ensures the SQLite match_preparations table exists and has proper indexing.
   */
  public async ensureMatchPreparationTable(): Promise<void> {
    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS match_preparations (
        id TEXT PRIMARY KEY,
        career_id TEXT NOT NULL,
        fixture_id TEXT NOT NULL,
        club_id TEXT NOT NULL,
        opponent_club_id TEXT NOT NULL,
        formation_id TEXT NOT NULL,
        status TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        version INTEGER DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await this.prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS idx_match_prep_career_fixture
      ON match_preparations(career_id, fixture_id)
    `);
  }

  /**
   * Persists a match preparation record into SQLite with optimistic concurrency support.
   */
  public async saveMatchPreparation(
    prep: {
      id: string;
      careerId: string;
      fixtureId: string;
      clubId: string;
      opponentClubId: string;
      formationId: string;
      status: string;
      payloadJson: string;
    },
    expectedVersion?: number
  ): Promise<{ version: number }> {
    await this.ensureMatchPreparationTable();

    if (expectedVersion !== undefined) {
      const updated = await this.prisma.$executeRawUnsafe(
        `
        UPDATE match_preparations
        SET club_id = ?, opponent_club_id = ?, formation_id = ?, status = ?, payload_json = ?, version = coalesce(version, 1) + 1, updated_at = CURRENT_TIMESTAMP
        WHERE career_id = ? AND fixture_id = ? AND coalesce(version, 1) = ?
      `,
        prep.clubId,
        prep.opponentClubId,
        prep.formationId,
        prep.status,
        prep.payloadJson,
        prep.careerId,
        prep.fixtureId,
        expectedVersion
      );

      if (updated === 0) {
        if (expectedVersion === 1) {
          const existingRows = await this.prisma.$queryRawUnsafe<Array<{ version: any }>>(
            `SELECT coalesce(version, 1) as version FROM match_preparations WHERE career_id = ? AND fixture_id = ? LIMIT 1`,
            prep.careerId,
            prep.fixtureId
          );
          if (existingRows.length === 0) {
            try {
              await this.prisma.$executeRawUnsafe(
                `INSERT INTO match_preparations (id, career_id, fixture_id, club_id, opponent_club_id, formation_id, status, payload_json, version, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 2, CURRENT_TIMESTAMP)`,
                prep.id,
                prep.careerId,
                prep.fixtureId,
                prep.clubId,
                prep.opponentClubId,
                prep.formationId,
                prep.status,
                prep.payloadJson
              );
            } catch {
              throw new Error(
                `ConcurrencyConflict: MatchPreparation version conflict for career "${prep.careerId}", fixture "${prep.fixtureId}". Expected version ${expectedVersion}.`
              );
            }
          } else {
            throw new Error(
              `ConcurrencyConflict: MatchPreparation version conflict for career "${prep.careerId}", fixture "${prep.fixtureId}". Expected version ${expectedVersion}.`
            );
          }
        } else {
          throw new Error(
            `ConcurrencyConflict: MatchPreparation version conflict for career "${prep.careerId}", fixture "${prep.fixtureId}". Expected version ${expectedVersion}.`
          );
        }
      }
    } else {
      await this.prisma.$executeRawUnsafe(
        `
        INSERT INTO match_preparations (id, career_id, fixture_id, club_id, opponent_club_id, formation_id, status, payload_json, version, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP)
        ON CONFLICT(id) DO UPDATE SET
          club_id = excluded.club_id,
          opponent_club_id = excluded.opponent_club_id,
          formation_id = excluded.formation_id,
          status = excluded.status,
          payload_json = excluded.payload_json,
          version = coalesce(match_preparations.version, 1) + 1,
          updated_at = CURRENT_TIMESTAMP
      `,
        prep.id,
        prep.careerId,
        prep.fixtureId,
        prep.clubId,
        prep.opponentClubId,
        prep.formationId,
        prep.status,
        prep.payloadJson
      );
    }

    const rows = await this.prisma.$queryRawUnsafe<Array<{ version: any }>>(
      `
      SELECT coalesce(version, 1) as version FROM match_preparations WHERE career_id = ? AND fixture_id = ? LIMIT 1
    `,
      prep.careerId,
      prep.fixtureId
    );

    return { version: Number(rows[0]?.version ?? 1) };
  }

  /**
   * Loads a match preparation record by careerId and fixtureId.
   */
  public async loadMatchPreparation(
    careerId: string,
    fixtureId: string
  ): Promise<{
    id: string;
    career_id: string;
    fixture_id: string;
    club_id: string;
    opponent_club_id: string;
    formation_id: string;
    payload_json: string;
    version: number;
    status: string;
  } | null> {
    await this.ensureMatchPreparationTable();
    const rows = await this.prisma.$queryRawUnsafe<
      Array<{
        id: string;
        career_id: string;
        fixture_id: string;
        club_id: string;
        opponent_club_id: string;
        formation_id: string;
        payload_json: string;
        version: any;
        status: string;
      }>
    >(
      `
      SELECT id, career_id, fixture_id, club_id, opponent_club_id, formation_id, payload_json, coalesce(version, 1) as version, status
      FROM match_preparations
      WHERE career_id = ? AND fixture_id = ?
      LIMIT 1
    `,
      careerId,
      fixtureId
    );

    return rows.length > 0
      ? {
          id: rows[0].id,
          career_id: rows[0].career_id,
          fixture_id: rows[0].fixture_id,
          club_id: rows[0].club_id,
          opponent_club_id: rows[0].opponent_club_id,
          formation_id: rows[0].formation_id,
          payload_json: rows[0].payload_json,
          version: Number(rows[0].version),
          status: rows[0].status,
        }
      : null;
  }

  /**
   * Restores a match preparation record exactly to its previous state (used for rollback safety).
   */
  public async restoreMatchPreparation(prep: {
    id: string;
    careerId: string;
    fixtureId: string;
    clubId: string;
    opponentClubId: string;
    formationId: string;
    status: string;
    payloadJson: string;
    version: number;
  }): Promise<void> {
    await this.ensureMatchPreparationTable();
    await this.prisma.$executeRawUnsafe(
      `
      UPDATE match_preparations
      SET club_id = ?, opponent_club_id = ?, formation_id = ?, status = ?, payload_json = ?, version = ?, updated_at = CURRENT_TIMESTAMP
      WHERE career_id = ? AND fixture_id = ?
    `,
      prep.clubId,
      prep.opponentClubId,
      prep.formationId,
      prep.status,
      prep.payloadJson,
      prep.version,
      prep.careerId,
      prep.fixtureId
    );
  }

  /**
   * Deletes a single match preparation record for a fixture in a career.
   */
  public async deleteMatchPreparation(careerId: string, fixtureId: string): Promise<void> {
    await this.ensureMatchPreparationTable();
    await this.prisma.$executeRawUnsafe(
      `DELETE FROM match_preparations WHERE career_id = ? AND fixture_id = ?`,
      careerId,
      fixtureId
    );
  }

  /**
   * Ensures the match_simulations table and its unique index exist.
   */
  public async ensureMatchSimulationTable(): Promise<void> {
    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS match_simulations (
        id TEXT NOT NULL,
        career_id TEXT NOT NULL,
        fixture_id TEXT NOT NULL,
        home_club_id TEXT NOT NULL,
        away_club_id TEXT NOT NULL,
        seed INTEGER NOT NULL,
        engine_version TEXT NOT NULL,
        input_fingerprint TEXT NOT NULL,
        status TEXT NOT NULL,
        home_score INTEGER NOT NULL,
        away_score INTEGER NOT NULL,
        regular_time_home_score INTEGER NOT NULL,
        regular_time_away_score INTEGER NOT NULL,
        extra_time_played INTEGER NOT NULL DEFAULT 0,
        extra_time_home_score INTEGER,
        extra_time_away_score INTEGER,
        penalty_shootout_played INTEGER NOT NULL DEFAULT 0,
        penalty_home_score INTEGER,
        penalty_away_score INTEGER,
        winner_club_id TEXT,
        payload_json TEXT NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        completed_at DATETIME,
        PRIMARY KEY (career_id, fixture_id)
      );
    `);
    await this.prisma.$executeRawUnsafe(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_match_sim_career_fixture
      ON match_simulations (career_id, fixture_id);
    `);
  }

  /**
   * Loads a match simulation record by careerId and fixtureId.
   */
  public async loadMatchSimulation(
    careerId: string,
    fixtureId: string
  ): Promise<MatchSimulationRecord | null> {
    await this.ensureMatchSimulationTable();
    const rows = await this.prisma.$queryRawUnsafe<Array<any>>(
      `
      SELECT id, career_id, fixture_id, home_club_id, away_club_id, seed, engine_version, input_fingerprint,
             status, home_score, away_score, regular_time_home_score, regular_time_away_score,
             extra_time_played, extra_time_home_score, extra_time_away_score,
             penalty_shootout_played, penalty_home_score, penalty_away_score,
             winner_club_id, payload_json, created_at, completed_at
      FROM match_simulations
      WHERE career_id = ? AND fixture_id = ?
      LIMIT 1
    `,
      careerId,
      fixtureId
    );

    if (rows.length === 0) return null;
    const r = rows[0];

    return {
      id: r.id,
      careerId: r.career_id,
      fixtureId: r.fixture_id,
      homeClubId: r.home_club_id,
      awayClubId: r.away_club_id,
      seed: Number(r.seed),
      engineVersion: r.engine_version,
      inputFingerprint: r.input_fingerprint,
      status: r.status,
      homeScore: Number(r.home_score),
      awayScore: Number(r.away_score),
      regularTimeHomeScore: Number(r.regular_time_home_score),
      regularTimeAwayScore: Number(r.regular_time_away_score),
      extraTimePlayed: Boolean(r.extra_time_played),
      extraTimeHomeScore: r.extra_time_home_score !== null ? Number(r.extra_time_home_score) : null,
      extraTimeAwayScore: r.extra_time_away_score !== null ? Number(r.extra_time_away_score) : null,
      penaltyShootoutPlayed: Boolean(r.penalty_shootout_played),
      penaltyHomeScore: r.penalty_home_score !== null ? Number(r.penalty_home_score) : null,
      penaltyAwayScore: r.penalty_away_score !== null ? Number(r.penalty_away_score) : null,
      winnerClubId: r.winner_club_id,
      payloadJson: r.payload_json,
      createdAt: r.created_at,
      completedAt: r.completed_at,
    };
  }

  /**
   * Acquires a simulation lock or returns existing status for idempotency and concurrency.
   * Stale locks older than lockTimeoutMs (default 30s) are automatically reclaimed to recover from process crashes.
   */
  public async acquireSimulationLock(params: {
    id: string;
    careerId: string;
    fixtureId: string;
    homeClubId: string;
    awayClubId: string;
    seed: number;
    engineVersion: string;
    inputFingerprint: string;
    lockTimeoutMs?: number;
  }): Promise<'ACQUIRED' | 'RECLAIMED' | 'ALREADY_COMPLETED' | 'CONCURRENT_IN_PROGRESS'> {
    await this.ensureMatchSimulationTable();
    await this.ensureMatchSessionTable();

    const lockTimeoutMs = params.lockTimeoutMs ?? 30000;

    return this.prisma.$transaction(async (tx) => {
      // Mutual exclusion: reject batch simulation if an interactive session exists (IN_PROGRESS, COMPLETED, or ABANDONED)
      const sessionRows = await tx.$queryRawUnsafe<Array<{ status: string }>>(
        `SELECT status FROM match_sessions WHERE career_id = ? AND fixture_id = ? LIMIT 1`,
        params.careerId,
        params.fixtureId
      );
      if (sessionRows.length > 0) {
        const sessStatus = String(sessionRows[0].status);
        if (sessStatus === 'IN_PROGRESS') {
          throw new ConcurrencyConflictError(
            `ActiveInteractiveSessionConflict: Cannot run batch simulation for fixture "${params.fixtureId}" while an interactive match session is in progress.`
          );
        }
        if (sessStatus === 'ABANDONED') {
          throw new ConcurrencyConflictError(
            `FixtureAbandonedConflict: Cannot run batch simulation for abandoned fixture "${params.fixtureId}".`
          );
        }
      }

      let isReclaim = false;

      // Check existing simulation inside the same transaction
      const existingRows = await tx.$queryRawUnsafe<Array<{ status: string; created_at: any }>>(
        `SELECT status, created_at FROM match_simulations WHERE career_id = ? AND fixture_id = ? LIMIT 1`,
        params.careerId,
        params.fixtureId
      );
      if (existingRows.length > 0) {
        const simStatus = String(existingRows[0].status);
        if (simStatus === 'COMPLETED' || simStatus === 'ABANDONED') {
          return 'ALREADY_COMPLETED';
        }
        if (simStatus === 'IN_PROGRESS') {
          const createdAt = formatDbTimestamp(existingRows[0].created_at);
          const lockAge = createdAt ? Date.now() - new Date(createdAt).getTime() : 0;
          if (lockAge < lockTimeoutMs) {
            return 'CONCURRENT_IN_PROGRESS';
          }
          // Lock has expired / abandoned by a crashed process: reclaim it!
          isReclaim = true;
        }
      }

      // Insert or replace lock
      await tx.$executeRawUnsafe(
        `
        INSERT INTO match_simulations (
          id, career_id, fixture_id, home_club_id, away_club_id, seed, engine_version, input_fingerprint,
          status, home_score, away_score, regular_time_home_score, regular_time_away_score,
          extra_time_played, extra_time_home_score, extra_time_away_score,
          penalty_shootout_played, penalty_home_score, penalty_away_score,
          winner_club_id, payload_json, created_at, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'IN_PROGRESS', 0, 0, 0, 0, 0, NULL, NULL, 0, NULL, NULL, NULL, '{}', CURRENT_TIMESTAMP, NULL)
        ON CONFLICT(career_id, fixture_id) DO UPDATE SET
          id = excluded.id,
          status = 'IN_PROGRESS',
          engine_version = excluded.engine_version,
          seed = excluded.seed,
          input_fingerprint = excluded.input_fingerprint,
          created_at = CURRENT_TIMESTAMP,
          completed_at = NULL
        WHERE status NOT IN ('COMPLETED', 'ABANDONED')
      `,
        params.id,
        params.careerId,
        params.fixtureId,
        params.homeClubId,
        params.awayClubId,
        params.seed,
        params.engineVersion,
        params.inputFingerprint
      );

      return isReclaim ? 'RECLAIMED' : 'ACQUIRED';
    });
  }

  /**
   * Releases an uncompleted simulation lock (e.g. on execution cancellation or failure).
   */
  public async releaseSimulationLock(careerId: string, fixtureId: string): Promise<void> {
    await this.ensureMatchSimulationTable();
    await this.prisma.$executeRawUnsafe(
      `DELETE FROM match_simulations WHERE career_id = ? AND fixture_id = ? AND status = 'IN_PROGRESS'`,
      careerId,
      fixtureId
    );
  }

  /**
   * Atomically persists a completed match simulation result AND the updated career world snapshot
   * within a single SQLite transaction, guaranteeing zero partial writes or orphaned records on process crash.
   */
  public async saveMatchSimulationAndWorldSnapshot(
    simulationRecord: {
      id: string;
      careerId: string;
      fixtureId: string;
      homeClubId: string;
      awayClubId: string;
      seed: number;
      engineVersion: string;
      inputFingerprint: string;
      status: string;
      homeScore: number;
      awayScore: number;
      regularTimeHomeScore: number;
      regularTimeAwayScore: number;
      extraTimePlayed: boolean;
      extraTimeHomeScore?: number | null;
      extraTimeAwayScore?: number | null;
      penaltyShootoutPlayed: boolean;
      penaltyHomeScore?: number | null;
      penaltyAwayScore?: number | null;
      winnerClubId?: string | null;
      payloadJson: string;
    },
    worldSnapshotParams: {
      saveId: string;
      name: string;
      season: string;
      currentDate: string;
      payloadJson: string;
      expectedVersion?: number;
    }
  ): Promise<{ version: number }> {
    await this.ensureMatchSimulationTable();
    await this.ensureSaveGameTable();

    return await this.prisma.$transaction(async (tx) => {
      // 1. Write completed simulation record
      await tx.$executeRawUnsafe(
        `
        INSERT INTO match_simulations (
          id, career_id, fixture_id, home_club_id, away_club_id, seed, engine_version, input_fingerprint,
          status, home_score, away_score, regular_time_home_score, regular_time_away_score,
          extra_time_played, extra_time_home_score, extra_time_away_score,
          penalty_shootout_played, penalty_home_score, penalty_away_score,
          winner_club_id, payload_json, created_at, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT(career_id, fixture_id) DO UPDATE SET
          id = excluded.id,
          home_club_id = excluded.home_club_id,
          away_club_id = excluded.away_club_id,
          seed = excluded.seed,
          engine_version = excluded.engine_version,
          input_fingerprint = excluded.input_fingerprint,
          status = excluded.status,
          home_score = excluded.home_score,
          away_score = excluded.away_score,
          regular_time_home_score = excluded.regular_time_home_score,
          regular_time_away_score = excluded.regular_time_away_score,
          extra_time_played = excluded.extra_time_played,
          extra_time_home_score = excluded.extra_time_home_score,
          extra_time_away_score = excluded.extra_time_away_score,
          penalty_shootout_played = excluded.penalty_shootout_played,
          penalty_home_score = excluded.penalty_home_score,
          penalty_away_score = excluded.penalty_away_score,
          winner_club_id = excluded.winner_club_id,
          payload_json = excluded.payload_json,
          completed_at = CURRENT_TIMESTAMP
      `,
        simulationRecord.id,
        simulationRecord.careerId,
        simulationRecord.fixtureId,
        simulationRecord.homeClubId,
        simulationRecord.awayClubId,
        simulationRecord.seed,
        simulationRecord.engineVersion,
        simulationRecord.inputFingerprint,
        simulationRecord.status,
        simulationRecord.homeScore,
        simulationRecord.awayScore,
        simulationRecord.regularTimeHomeScore,
        simulationRecord.regularTimeAwayScore,
        simulationRecord.extraTimePlayed ? 1 : 0,
        simulationRecord.extraTimeHomeScore ?? null,
        simulationRecord.extraTimeAwayScore ?? null,
        simulationRecord.penaltyShootoutPlayed ? 1 : 0,
        simulationRecord.penaltyHomeScore ?? null,
        simulationRecord.penaltyAwayScore ?? null,
        simulationRecord.winnerClubId ?? null,
        simulationRecord.payloadJson
      );

      // 2. Write updated career world snapshot with optimistic concurrency check
      let expectedVersion = worldSnapshotParams.expectedVersion;
      if (expectedVersion === undefined) {
        const existingRows = await tx.$queryRawUnsafe<Array<{ version: number | null }>>(
          `SELECT coalesce(version, 1) AS version FROM save_games WHERE id = ? LIMIT 1`,
          worldSnapshotParams.saveId
        );
        if (existingRows.length === 0) {
          await this.insertNewCareerWorld(
            {
              id: worldSnapshotParams.saveId,
              name: worldSnapshotParams.name,
              season: worldSnapshotParams.season,
              currentDate: worldSnapshotParams.currentDate,
              payloadJson: worldSnapshotParams.payloadJson,
            },
            tx
          );
          return { version: 1 };
        }
        expectedVersion = Number(existingRows[0]?.version ?? 1);
      }

      return await this.saveWorldSnapshotInTx(tx, {
        saveId: worldSnapshotParams.saveId,
        name: worldSnapshotParams.name,
        season: worldSnapshotParams.season,
        currentDate: worldSnapshotParams.currentDate,
        payloadJson: worldSnapshotParams.payloadJson,
        expectedVersion,
      });
    });
  }

  /**
   * Persists a completed match simulation result.
   */
  public async saveMatchSimulation(record: {
    id: string;
    careerId: string;
    fixtureId: string;
    homeClubId: string;
    awayClubId: string;
    seed: number;
    engineVersion: string;
    inputFingerprint: string;
    status: string;
    homeScore: number;
    awayScore: number;
    regularTimeHomeScore: number;
    regularTimeAwayScore: number;
    extraTimePlayed: boolean;
    extraTimeHomeScore?: number | null;
    extraTimeAwayScore?: number | null;
    penaltyShootoutPlayed: boolean;
    penaltyHomeScore?: number | null;
    penaltyAwayScore?: number | null;
    winnerClubId?: string | null;
    payloadJson: string;
  }): Promise<void> {
    await this.ensureMatchSimulationTable();
    await this.prisma.$executeRawUnsafe(
      `
      INSERT INTO match_simulations (
        id, career_id, fixture_id, home_club_id, away_club_id, seed, engine_version, input_fingerprint,
        status, home_score, away_score, regular_time_home_score, regular_time_away_score,
        extra_time_played, extra_time_home_score, extra_time_away_score,
        penalty_shootout_played, penalty_home_score, penalty_away_score,
        winner_club_id, payload_json, created_at, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      ON CONFLICT(career_id, fixture_id) DO UPDATE SET
        home_club_id = excluded.home_club_id,
        away_club_id = excluded.away_club_id,
        seed = excluded.seed,
        engine_version = excluded.engine_version,
        input_fingerprint = excluded.input_fingerprint,
        status = excluded.status,
        home_score = excluded.home_score,
        away_score = excluded.away_score,
        regular_time_home_score = excluded.regular_time_home_score,
        regular_time_away_score = excluded.regular_time_away_score,
        extra_time_played = excluded.extra_time_played,
        extra_time_home_score = excluded.extra_time_home_score,
        extra_time_away_score = excluded.extra_time_away_score,
        penalty_shootout_played = excluded.penalty_shootout_played,
        penalty_home_score = excluded.penalty_home_score,
        penalty_away_score = excluded.penalty_away_score,
        winner_club_id = excluded.winner_club_id,
        payload_json = excluded.payload_json,
        completed_at = CURRENT_TIMESTAMP
    `,
      record.id,
      record.careerId,
      record.fixtureId,
      record.homeClubId,
      record.awayClubId,
      record.seed,
      record.engineVersion,
      record.inputFingerprint,
      record.status,
      record.homeScore,
      record.awayScore,
      record.regularTimeHomeScore,
      record.regularTimeAwayScore,
      record.extraTimePlayed ? 1 : 0,
      record.extraTimeHomeScore ?? null,
      record.extraTimeAwayScore ?? null,
      record.penaltyShootoutPlayed ? 1 : 0,
      record.penaltyHomeScore ?? null,
      record.penaltyAwayScore ?? null,
      record.winnerClubId ?? null,
      record.payloadJson
    );
  }

  /**
   * Deletes a match simulation record by careerId and fixtureId.
   */
  public async deleteMatchSimulation(careerId: string, fixtureId: string): Promise<void> {
    await this.ensureMatchSimulationTable();
    await this.prisma.$executeRawUnsafe(
      `DELETE FROM match_simulations WHERE career_id = ? AND fixture_id = ?`,
      careerId,
      fixtureId
    );
  }

  /**
   * Deletes all match simulations for a career.
   */
  public async deleteMatchSimulations(careerId: string): Promise<void> {
    await this.ensureMatchSimulationTable();
    await this.prisma.$executeRawUnsafe(
      `DELETE FROM match_simulations WHERE career_id = ?`,
      careerId
    );
  }


  /**
   * Deletes all match preparation records for a given career (for cleanup/isolation).
   */
  public async deleteMatchPreparations(careerId: string): Promise<void> {
    await this.ensureMatchPreparationTable();
    await this.prisma.$executeRawUnsafe(
      `DELETE FROM match_preparations WHERE career_id = ?`,
      careerId
    );
  }

  /**
   * Deletes a career save game record by ID (for cleanup/teardown).
   */
  public async deleteSaveGame(id: string): Promise<void> {
    await this.ensureSaveGameTable();
    await this.prisma.$executeRawUnsafe(
      `DELETE FROM save_games WHERE id = ?`,
      id
    );
  }

  /**
   * Ensures the post_match_processing table and indexes exist in SQLite.
   */
  public async ensurePostMatchProcessingTable(): Promise<void> {
    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS post_match_processing (
        id TEXT PRIMARY KEY,
        career_id TEXT NOT NULL,
        fixture_id TEXT NOT NULL,
        status TEXT NOT NULL,
        lock_token TEXT,
        fencing_version INTEGER NOT NULL DEFAULT 1,
        attempt_count INTEGER NOT NULL DEFAULT 0,
        started_at DATETIME,
        lease_expires_at DATETIME,
        completed_at DATETIME,
        last_error TEXT,
        payload_json TEXT DEFAULT '{}',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await this.prisma.$executeRawUnsafe(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_post_match_career_fixture
      ON post_match_processing(career_id, fixture_id);
    `);

    await this.prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS idx_post_match_lease
      ON post_match_processing(status, lease_expires_at);
    `);
  }

  /**
   * Loads a post-match processing record by careerId and fixtureId.
   */
  public async loadPostMatchProcessing(
    careerId: string,
    fixtureId: string
  ): Promise<PostMatchProcessingRecord | null> {
    await this.ensurePostMatchProcessingTable();
    const rows = await this.prisma.$queryRawUnsafe<Array<any>>(
      `
      SELECT id, career_id, fixture_id, status, lock_token, fencing_version,
             attempt_count, started_at, lease_expires_at, completed_at,
             last_error, payload_json, created_at, updated_at
      FROM post_match_processing
      WHERE career_id = ? AND fixture_id = ?
      LIMIT 1
    `,
      careerId,
      fixtureId
    );

    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      id: r.id,
      careerId: r.career_id,
      fixtureId: r.fixture_id,
      status: r.status,
      lockToken: r.lock_token,
      fencingVersion: Number(r.fencing_version),
      attemptCount: Number(r.attempt_count),
      startedAt: formatDbTimestamp(r.started_at),
      leaseExpiresAt: formatDbTimestamp(r.lease_expires_at),
      completedAt: formatDbTimestamp(r.completed_at),
      lastError: r.last_error,
      payloadJson: r.payload_json ?? '{}',
      createdAt: formatDbTimestamp(r.created_at) || '',
      updatedAt: formatDbTimestamp(r.updated_at) || '',
    };
  }

  /**
   * Acquires a processing lock for a fixture within a career.
   * Enforces fencing tokens with monotonically increasing fencing_version and fresh UUID lock_token.
   * Expired leases are automatically reclaimed.
   */
  public async acquirePostMatchLock(params: {
    careerId: string;
    fixtureId: string;
    lockTimeoutMs?: number;
  }): Promise<PostMatchLockAcquireResult> {
    await this.ensurePostMatchProcessingTable();

    const lockTimeoutMs = params.lockTimeoutMs ?? 30000;
    const existing = await this.loadPostMatchProcessing(params.careerId, params.fixtureId);

    if (existing) {
      if (existing.status === 'COMPLETED') {
        return { status: 'ALREADY_COMPLETED', record: existing };
      }

      // Reclaim expired lock or acquire from PENDING / FAILED
      // Single Authoritative Clock: SQLite evaluates expiration with millisecond precision via julianday(lease_expires_at) <= julianday('now')
      const newLockToken = randomUUID();

      const updated = await this.prisma.$executeRawUnsafe(
        `
        UPDATE post_match_processing
        SET status = 'ACQUIRED',
            lock_token = ?,
            fencing_version = fencing_version + 1,
            attempt_count = attempt_count + 1,
            started_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
            lease_expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', printf('%+.3f seconds', ? / 1000.0)),
            last_error = NULL,
            updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE career_id = ? AND fixture_id = ?
          AND (
            status IN ('PENDING', 'FAILED')
            OR (
              status IN ('ACQUIRED', 'PROCESSING')
              AND julianday(lease_expires_at) <= julianday('now')
            )
          )
      `,
        newLockToken,
        lockTimeoutMs,
        params.careerId,
        params.fixtureId
      );

      if (updated === 0) {
        // Race condition: lease is still active or completed by concurrent worker
        const fresh = await this.loadPostMatchProcessing(params.careerId, params.fixtureId);
        if (fresh && fresh.status === 'COMPLETED') {
          return { status: 'ALREADY_COMPLETED', record: fresh };
        }
        return { status: 'CONCURRENT_IN_PROGRESS', record: fresh || existing };
      }

      const fresh = (await this.loadPostMatchProcessing(params.careerId, params.fixtureId))!;
      return { status: 'RECLAIMED', record: fresh };
    }

    // Insert brand new record with SQLite authoritative timestamps
    const id = randomUUID();
    const newLockToken = randomUUID();

    try {
      await this.prisma.$executeRawUnsafe(
        `
        INSERT INTO post_match_processing (
          id, career_id, fixture_id, status, lock_token, fencing_version, attempt_count,
          started_at, lease_expires_at, last_error, payload_json, created_at, updated_at
        ) VALUES (
          ?, ?, ?, 'ACQUIRED', ?, 1, 1,
          strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
          strftime('%Y-%m-%dT%H:%M:%fZ', 'now', printf('%+.3f seconds', ? / 1000.0)),
          NULL, '{}',
          strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
          strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        )
      `,
        id,
        params.careerId,
        params.fixtureId,
        newLockToken,
        lockTimeoutMs
      );

      const fresh = (await this.loadPostMatchProcessing(params.careerId, params.fixtureId))!;
      return { status: 'ACQUIRED', record: fresh };
    } catch {
      // Race condition on insert: record already created by concurrent worker
      const fresh = await this.loadPostMatchProcessing(params.careerId, params.fixtureId);
      if (fresh && fresh.status === 'COMPLETED') {
        return { status: 'ALREADY_COMPLETED', record: fresh };
      }
      return {
        status: 'CONCURRENT_IN_PROGRESS',
        record: fresh || {
          id,
          careerId: params.careerId,
          fixtureId: params.fixtureId,
          status: 'ACQUIRED',
          lockToken: newLockToken,
          fencingVersion: 1,
          attemptCount: 1,
          startedAt: null,
          leaseExpiresAt: null,
          completedAt: null,
          lastError: null,
          payloadJson: '{}',
          createdAt: '',
          updatedAt: '',
        },
      };
    }
  }

  /**
   * Transitions an ACQUIRED lock to PROCESSING state before running pipeline steps.
   * Single Authoritative Clock: Verifies lock_token, fencing_version, status = 'ACQUIRED',
   * and that the lease has not expired according to SQLite's clock.
   */
  public async startPostMatchProcessing(params: {
    careerId: string;
    fixtureId: string;
    lockToken: string;
    fencingVersion: number;
  }): Promise<void> {
    await this.ensurePostMatchProcessingTable();
    const updated = await this.prisma.$executeRawUnsafe(
      `
      UPDATE post_match_processing
      SET status = 'PROCESSING',
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE career_id = ? AND fixture_id = ?
        AND lock_token = ?
        AND fencing_version = ?
        AND status = 'ACQUIRED'
        AND julianday(lease_expires_at) > julianday('now')
    `,
      params.careerId,
      params.fixtureId,
      params.lockToken,
      params.fencingVersion
    );

    if (updated === 0) {
      const cur = await this.loadPostMatchProcessing(params.careerId, params.fixtureId);
      throw new StaleFencingTokenError(
        `StaleFencingToken: Cannot transition to PROCESSING for career "${params.careerId}", fixture "${params.fixtureId}". ` +
          `Worker token: "${params.lockToken}", version: ${params.fencingVersion}. ` +
          `Current DB token: "${cur?.lockToken}", version: ${cur?.fencingVersion}, status: "${cur?.status}", leaseExpiresAt: "${cur?.leaseExpiresAt}".`
      );
    }
  }

  /**
   * Renews an active processing lease, extending lease_expires_at using SQLite's clock.
   * Enforces:
   * 1. lock_token and fencing_version must match.
   * 2. Existing lease MUST NOT have expired according to SQLite's clock (rejects expired owners).
   * 3. Status MUST be active ('ACQUIRED' or 'PROCESSING'), never 'COMPLETED' or 'FAILED'.
   * 4. Fencing version is NEVER modified during renewal.
   */
  public async renewPostMatchLease(params: {
    careerId: string;
    fixtureId: string;
    lockToken: string;
    fencingVersion: number;
    extendMs?: number;
  }): Promise<PostMatchProcessingRecord> {
    await this.ensurePostMatchProcessingTable();
    const extendMs = params.extendMs ?? 30000;

    const updated = await this.prisma.$executeRawUnsafe(
      `
      UPDATE post_match_processing
      SET lease_expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', printf('%+.3f seconds', ? / 1000.0)),
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE career_id = ? AND fixture_id = ?
        AND lock_token = ?
        AND fencing_version = ?
        AND status IN ('ACQUIRED', 'PROCESSING')
        AND julianday(lease_expires_at) > julianday('now')
    `,
      extendMs,
      params.careerId,
      params.fixtureId,
      params.lockToken,
      params.fencingVersion
    );

    if (updated === 0) {
      const cur = await this.loadPostMatchProcessing(params.careerId, params.fixtureId);
      throw new StaleFencingTokenError(
        `StaleFencingToken: Lease renewal rejected for career "${params.careerId}", fixture "${params.fixtureId}". ` +
          `Worker token: "${params.lockToken}", version: ${params.fencingVersion}. ` +
          `Current DB token: "${cur?.lockToken}", version: ${cur?.fencingVersion}, status: "${cur?.status}", leaseExpiresAt: "${cur?.leaseExpiresAt}".`
      );
    }

    return (await this.loadPostMatchProcessing(params.careerId, params.fixtureId))!;
  }

  /**
   * Commits post-match processing results atomically within a transaction.
   * CRITICAL FENCING GUARANTEE: Validates that lock_token, fencing_version,
   * status = 'PROCESSING', and active lease (lease_expires_at > now via SQLite clock) all match.
   * If the lease expired (even if not yet reclaimed) or was superseded by another worker,
   * the update affects 0 rows, throws StaleFencingTokenError, and rolls back the transaction.
   */
  public async commitPostMatchProcessing(params: {
    careerId: string;
    fixtureId: string;
    lockToken: string;
    fencingVersion: number;
    payloadJson?: string;
    worldSnapshotParams?: SaveWorldSnapshotInTxParams;
    onCommitInTransaction?: (tx: PrismaTransactionClient) => Promise<void>;
  }): Promise<PostMatchProcessingRecord> {
    await this.ensurePostMatchProcessingTable();
    await this.ensureSaveGameTable();

    return await this.prisma.$transaction(async (tx) => {
      // 1. If snapshot persistence requested, assert matching careerId and persist snapshot first to acquire SQLite write lock
      if (params.worldSnapshotParams) {
        if (params.careerId !== params.worldSnapshotParams.saveId) {
          throw new Error(
            `CareerIdMismatch: Processing careerId "${params.careerId}" does not match snapshot saveId "${params.worldSnapshotParams.saveId}".`
          );
        }
        await this.saveWorldSnapshotInTx(tx, params.worldSnapshotParams);
      }

      // 2. Enforce fencing token, status = 'PROCESSING', and active lease check (authoritative SQLite clock)
      const updated = await tx.$executeRawUnsafe(
        `
        UPDATE post_match_processing
        SET status = 'COMPLETED',
            completed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
            payload_json = ?,
            lock_token = NULL,
            lease_expires_at = NULL,
            updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE career_id = ? AND fixture_id = ?
          AND lock_token = ?
          AND fencing_version = ?
          AND status = 'PROCESSING'
          AND julianday(lease_expires_at) > julianday(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      `,
        params.payloadJson ?? '{}',
        params.careerId,
        params.fixtureId,
        params.lockToken,
        params.fencingVersion
      );

      if (updated === 0) {
        // Query current state to construct clear diagnostic error
        const currentRows = await tx.$queryRawUnsafe<Array<any>>(
          `SELECT lock_token, fencing_version, status, lease_expires_at FROM post_match_processing WHERE career_id = ? AND fixture_id = ?`,
          params.careerId,
          params.fixtureId
        );
        const cur = currentRows[0];
        throw new StaleFencingTokenError(
          `StaleFencingToken: Worker lost lock ownership or lease expired for career "${params.careerId}", fixture "${params.fixtureId}". ` +
            `Worker token: "${params.lockToken}", version: ${params.fencingVersion}. ` +
            `Current DB token: "${cur?.lock_token}", version: ${cur?.fencing_version}, status: "${cur?.status}", leaseExpiresAt: "${cur?.lease_expires_at}".`
        );
      }

      // 2. Execute any transactional persistence callbacks (e.g. world state snapshot)
      if (params.onCommitInTransaction) {
        await params.onCommitInTransaction(tx);
      }

      // 3. Return updated record
      const rows = await tx.$queryRawUnsafe<Array<any>>(
        `
        SELECT id, career_id, fixture_id, status, lock_token, fencing_version,
               attempt_count, started_at, lease_expires_at, completed_at,
               last_error, payload_json, created_at, updated_at
        FROM post_match_processing
        WHERE career_id = ? AND fixture_id = ?
        LIMIT 1
      `,
        params.careerId,
        params.fixtureId
      );

      const r = rows[0];
      return {
        id: r.id,
        careerId: r.career_id,
        fixtureId: r.fixture_id,
        status: r.status,
        lockToken: r.lock_token,
        fencingVersion: Number(r.fencing_version),
        attemptCount: Number(r.attempt_count),
        startedAt: formatDbTimestamp(r.started_at),
        leaseExpiresAt: formatDbTimestamp(r.lease_expires_at),
        completedAt: formatDbTimestamp(r.completed_at),
        lastError: r.last_error,
        payloadJson: r.payload_json,
        createdAt: formatDbTimestamp(r.created_at) || '',
        updatedAt: formatDbTimestamp(r.updated_at) || '',
      };
    });
  }

  /**
   * Marks a post-match processing record as FAILED and releases the lock.
   * Single Authoritative Clock: Requires active lease (julianday(lease_expires_at) > julianday('now')),
   * active status ('ACQUIRED' or 'PROCESSING'), and matching token/version.
   * Expired workers cannot fail a processing attempt.
   */
  public async failPostMatchProcessing(params: {
    careerId: string;
    fixtureId: string;
    lockToken: string;
    fencingVersion: number;
    error: string;
  }): Promise<void> {
    await this.ensurePostMatchProcessingTable();
    const updated = await this.prisma.$executeRawUnsafe(
      `
      UPDATE post_match_processing
      SET status = 'FAILED',
          last_error = ?,
          lock_token = NULL,
          lease_expires_at = NULL,
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE career_id = ? AND fixture_id = ?
        AND lock_token = ?
        AND fencing_version = ?
        AND status IN ('ACQUIRED', 'PROCESSING')
        AND julianday(lease_expires_at) > julianday('now')
    `,
      params.error,
      params.careerId,
      params.fixtureId,
      params.lockToken,
      params.fencingVersion
    );

    if (updated === 0) {
      const cur = await this.loadPostMatchProcessing(params.careerId, params.fixtureId);
      throw new StaleFencingTokenError(
        `StaleFencingToken: Failed to record failure for career "${params.careerId}", fixture "${params.fixtureId}". ` +
          `Worker token "${params.lockToken}", version ${params.fencingVersion} is stale, lease expired, or record is not in active state. ` +
          `Current DB token: "${cur?.lockToken}", version: ${cur?.fencingVersion}, status: "${cur?.status}", leaseExpiresAt: "${cur?.leaseExpiresAt}".`
      );
    }
  }

  /**
   * Releases an uncompleted processing lock (e.g. on clean cancellation).
   * Single Authoritative Clock: Requires active lease (julianday(lease_expires_at) > julianday('now')),
   * active status ('ACQUIRED' or 'PROCESSING'), and matching token/version.
   * Expired workers cannot release a lock after their lease has elapsed.
   */
  public async releasePostMatchLock(params: {
    careerId: string;
    fixtureId: string;
    lockToken: string;
    fencingVersion: number;
  }): Promise<void> {
    await this.ensurePostMatchProcessingTable();
    const updated = await this.prisma.$executeRawUnsafe(
      `
      UPDATE post_match_processing
      SET status = 'PENDING',
          lock_token = NULL,
          lease_expires_at = NULL,
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE career_id = ? AND fixture_id = ?
        AND lock_token = ?
        AND fencing_version = ?
        AND status IN ('ACQUIRED', 'PROCESSING')
        AND julianday(lease_expires_at) > julianday('now')
    `,
      params.careerId,
      params.fixtureId,
      params.lockToken,
      params.fencingVersion
    );

    if (updated === 0) {
      const cur = await this.loadPostMatchProcessing(params.careerId, params.fixtureId);
      throw new StaleFencingTokenError(
        `StaleFencingToken: Failed to release lock for career "${params.careerId}", fixture "${params.fixtureId}". ` +
          `Worker token "${params.lockToken}", version ${params.fencingVersion} is stale, lease expired, or record is not in active state. ` +
          `Current DB token: "${cur?.lockToken}", version: ${cur?.fencingVersion}, status: "${cur?.status}", leaseExpiresAt: "${cur?.leaseExpiresAt}".`
      );
    }
  }

  /**
   * Deletes a post-match processing record by careerId and fixtureId.
   */
  public async deletePostMatchProcessing(careerId: string, fixtureId?: string): Promise<void> {
    await this.ensurePostMatchProcessingTable();
    if (fixtureId) {
      await this.prisma.$executeRawUnsafe(
        `DELETE FROM post_match_processing WHERE career_id = ? AND fixture_id = ?`,
        careerId,
        fixtureId
      );
    } else {
      await this.prisma.$executeRawUnsafe(
        `DELETE FROM post_match_processing WHERE career_id = ?`,
        careerId
      );
    }
  }

  /**
   * Returns the first fixtureId for which a match simulation is COMPLETED
   * but post-match lifecycle processing has not yet reached COMPLETED.
   */
  public async findPendingPostMatchFixture(careerId: string): Promise<string | null> {
    await this.ensureMatchSimulationTable();
    await this.ensurePostMatchProcessingTable();

    const rows = await this.prisma.$queryRawUnsafe<Array<{ fixture_id: string }>>(
      `SELECT ms.fixture_id
       FROM match_simulations ms
       LEFT JOIN post_match_processing pmp
         ON ms.career_id = pmp.career_id AND ms.fixture_id = pmp.fixture_id
       WHERE ms.career_id = ?
         AND ms.status = 'COMPLETED'
         AND (pmp.status IS NULL OR pmp.status != 'COMPLETED')
       ORDER BY ms.completed_at ASC
       LIMIT 1`,
      careerId
    );

    return rows[0]?.fixture_id ?? null;
  }

  /**
   * Ensures the match_sessions table and indexes exist.
   */
  public async ensureMatchSessionTable(): Promise<void> {
    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS match_sessions (
        career_id TEXT NOT NULL,
        fixture_id TEXT NOT NULL,
        status TEXT NOT NULL,
        phase TEXT NOT NULL,
        minute INTEGER NOT NULL DEFAULT 0,
        payload_json TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        schema_version INTEGER NOT NULL DEFAULT 1,
        engine_version TEXT NOT NULL,
        base_world_version INTEGER NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        completed_at DATETIME,
        PRIMARY KEY (career_id, fixture_id)
      );
    `);
    await this.prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS idx_match_sessions_career_status
      ON match_sessions (career_id, status);
    `);
    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS match_session_requests (
        career_id TEXT NOT NULL,
        fixture_id TEXT NOT NULL,
        request_id TEXT NOT NULL,
        payload_hash TEXT NOT NULL,
        response_json TEXT NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (career_id, fixture_id, request_id)
      );
    `);
  }

  public async loadSessionRequest(
    careerId: string,
    fixtureId: string,
    requestId: string
  ): Promise<{ payloadHash: string; responseJson: string } | null> {
    await this.ensureMatchSessionTable();
    const rows = await this.prisma.$queryRawUnsafe<Array<{ payload_hash: string; response_json: string }>>(
      `SELECT payload_hash, response_json
       FROM match_session_requests
       WHERE career_id = ? AND fixture_id = ? AND request_id = ?
       LIMIT 1`,
      careerId,
      fixtureId,
      requestId
    );
    if (rows.length === 0) return null;
    return {
      payloadHash: String(rows[0].payload_hash),
      responseJson: String(rows[0].response_json),
    };
  }

  public async saveSessionRequest(
    careerId: string,
    fixtureId: string,
    requestId: string,
    payloadHash: string,
    responseJson: string
  ): Promise<void> {
    await this.ensureMatchSessionTable();
    await this.prisma.$executeRawUnsafe(
      `INSERT INTO match_session_requests (career_id, fixture_id, request_id, payload_hash, response_json)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(career_id, fixture_id, request_id) DO NOTHING`,
      careerId,
      fixtureId,
      requestId,
      payloadHash,
      responseJson
    );
  }

  private mapMatchSessionRow(row: any): MatchSessionRecord {
    return {
      careerId: String(row.career_id),
      fixtureId: String(row.fixture_id),
      status: String(row.status) as MatchSessionRecord['status'],
      phase: String(row.phase),
      minute: Number(row.minute),
      payloadJson: String(row.payload_json),
      version: Number(row.version),
      schemaVersion: Number(row.schema_version),
      engineVersion: String(row.engine_version),
      baseWorldVersion: Number(row.base_world_version),
      createdAt: formatDbTimestamp(row.created_at)!,
      updatedAt: formatDbTimestamp(row.updated_at)!,
      completedAt: formatDbTimestamp(row.completed_at),
    };
  }

  /**
   * Loads an interactive match session by careerId and fixtureId.
   */
  public async loadMatchSession(
    careerId: string,
    fixtureId: string
  ): Promise<MatchSessionRecord | null> {
    await this.ensureMatchSessionTable();
    const rows = await this.prisma.$queryRawUnsafe<Array<any>>(
      `SELECT career_id, fixture_id, status, phase, minute, payload_json, version,
              schema_version, engine_version, base_world_version, created_at, updated_at, completed_at
       FROM match_sessions
       WHERE career_id = ? AND fixture_id = ?
       LIMIT 1`,
      careerId,
      fixtureId
    );
    return rows.length > 0 ? this.mapMatchSessionRow(rows[0]) : null;
  }

  /**
   * Returns the first fixtureId with an active IN_PROGRESS interactive match session.
   */
  public async findActiveMatchSession(careerId: string): Promise<string | null> {
    await this.ensureMatchSessionTable();
    const rows = await this.prisma.$queryRawUnsafe<Array<{ fixture_id: string }>>(
      `SELECT fixture_id
       FROM match_sessions
       WHERE career_id = ? AND status = 'IN_PROGRESS'
       ORDER BY created_at ASC
       LIMIT 1`,
      careerId
    );
    return rows[0]?.fixture_id ?? null;
  }

  /**
   * Atomically creates an interactive match session if none exists, or returns the existing one.
   * Rejects if a batch simulation is already IN_PROGRESS or COMPLETED.
   */
  public async createMatchSessionIfAbsent(params: {
    careerId: string;
    fixtureId: string;
    phase: string;
    minute: number;
    payloadJson: string;
    schemaVersion: number;
    engineVersion: string;
    baseWorldVersion: number;
  }): Promise<{ created: boolean; record: MatchSessionRecord }> {
    await this.ensureMatchSimulationTable();
    await this.ensureMatchSessionTable();

    return this.prisma.$transaction(async (tx) => {
      const saveRows = await tx.$queryRawUnsafe<Array<{ version: number }>>(
        `SELECT version FROM save_games WHERE id = ? LIMIT 1`,
        params.careerId
      );
      if (saveRows.length === 0) {
        throw new Error(`CareerSaveNotFound: Career "${params.careerId}" not found.`);
      }
      if (Number(saveRows[0].version) !== params.baseWorldVersion) {
        throw new ConcurrencyConflictError(
          `WorldVersionMismatch: Cannot create interactive session for fixture "${params.fixtureId}" with stale baseWorldVersion ${params.baseWorldVersion} (current save version is ${saveRows[0].version}).`
        );
      }

      const simRows = await tx.$queryRawUnsafe<Array<{ status: string }>>(
        `SELECT status FROM match_simulations WHERE career_id = ? AND fixture_id = ? LIMIT 1`,
        params.careerId,
        params.fixtureId
      );
      if (simRows.length > 0) {
        if (simRows[0].status === 'COMPLETED') {
          throw new ConcurrencyConflictError(
            `FixtureAlreadySimulated: Fixture "${params.fixtureId}" is already completed.`
          );
        }
        throw new ConcurrencyConflictError(
          `BatchSimulationInProgress: Cannot start interactive session while batch simulation is "${simRows[0].status}".`
        );
      }

      const existingRows = await tx.$queryRawUnsafe<Array<any>>(
        `SELECT career_id, fixture_id, status, phase, minute, payload_json, version,
                schema_version, engine_version, base_world_version, created_at, updated_at, completed_at
         FROM match_sessions
         WHERE career_id = ? AND fixture_id = ?
         LIMIT 1`,
        params.careerId,
        params.fixtureId
      );

      if (existingRows.length > 0) {
        return {
          created: false,
          record: this.mapMatchSessionRow(existingRows[0]),
        };
      }

      await tx.$executeRawUnsafe(
        `INSERT INTO match_sessions (
          career_id, fixture_id, status, phase, minute, payload_json, version,
          schema_version, engine_version, base_world_version, created_at, updated_at, completed_at
        ) VALUES (?, ?, 'IN_PROGRESS', ?, ?, ?, 1, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, NULL)`,
        params.careerId,
        params.fixtureId,
        params.phase,
        params.minute,
        params.payloadJson,
        params.schemaVersion,
        params.engineVersion,
        params.baseWorldVersion
      );

      const insertedRows = await tx.$queryRawUnsafe<Array<any>>(
        `SELECT career_id, fixture_id, status, phase, minute, payload_json, version,
                schema_version, engine_version, base_world_version, created_at, updated_at, completed_at
         FROM match_sessions
         WHERE career_id = ? AND fixture_id = ?
         LIMIT 1`,
        params.careerId,
        params.fixtureId
      );

      return {
        created: true,
        record: this.mapMatchSessionRow(insertedRows[0]),
      };
    });
  }

  /**
   * Updates an IN_PROGRESS interactive match session using CAS version checking.
   */
  public async updateMatchSessionCAS(params: {
    careerId: string;
    fixtureId: string;
    expectedVersion: number;
    phase: string;
    minute: number;
    payloadJson: string;
  }): Promise<MatchSessionRecord> {
    await this.ensureMatchSessionTable();

    const affected = await this.prisma.$executeRawUnsafe(
      `UPDATE match_sessions
       SET phase = ?,
           minute = ?,
           payload_json = ?,
           version = version + 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE career_id = ?
         AND fixture_id = ?
         AND status = 'IN_PROGRESS'
         AND version = ?`,
      params.phase,
      params.minute,
      params.payloadJson,
      params.careerId,
      params.fixtureId,
      params.expectedVersion
    );

    if (affected === 0) {
      const cur = await this.loadMatchSession(params.careerId, params.fixtureId);
      throw new ConcurrencyConflictError(
        `SessionVersionConflict: Expected session version ${params.expectedVersion} for fixture "${params.fixtureId}", current version is ${cur?.version ?? 'none'} (status: ${cur?.status ?? 'missing'}).`
      );
    }

    return (await this.loadMatchSession(params.careerId, params.fixtureId))!;
  }

  /**
   * Atomically finalizes an interactive match session in a single SQLite transaction:
   * 1. Verifies session ownership & CAS version
   * 2. Verifies match_simulations is not already COMPLETED (idempotent if session also COMPLETED)
   * 3. Updates save_games snapshot with CAS expectedWorldVersion
   * 4. Inserts/updates match_simulations as COMPLETED
   * 5. Marks match_sessions as COMPLETED
   */
  public async finalizeInteractiveMatchTx(params: {
    careerId: string;
    fixtureId: string;
    expectedSessionVersion: number;
    sessionPhase: string;
    sessionMinute: number;
    sessionPayloadJson: string;
    finalStatus?: 'COMPLETED' | 'ABANDONED';
    simulation: {
      id: string;
      homeClubId: string;
      awayClubId: string;
      seed: number;
      engineVersion: string;
      inputFingerprint: string;
      homeScore: number;
      awayScore: number;
      regularTimeHomeScore: number;
      regularTimeAwayScore: number;
      extraTimePlayed: boolean;
      extraTimeHomeScore?: number | null;
      extraTimeAwayScore?: number | null;
      penaltyShootoutPlayed: boolean;
      penaltyHomeScore?: number | null;
      penaltyAwayScore?: number | null;
      winnerClubId?: string | null;
      payloadJson: string;
    };
    worldSnapshot: SaveWorldSnapshotInTxParams;
  }): Promise<{ alreadyFinalized: boolean; session: MatchSessionRecord }> {
    await this.ensureMatchSimulationTable();
    await this.ensureMatchSessionTable();
    await this.ensureSaveGameTable();

    return this.prisma.$transaction(async (tx) => {
      const sessRows = await tx.$queryRawUnsafe<Array<any>>(
        `SELECT career_id, fixture_id, status, phase, minute, payload_json, version,
                schema_version, engine_version, base_world_version, created_at, updated_at, completed_at
         FROM match_sessions
         WHERE career_id = ? AND fixture_id = ?
         LIMIT 1`,
        params.careerId,
        params.fixtureId
      );

      if (sessRows.length === 0) {
        throw new SaveNotFoundError(`MatchSessionNotFound: No interactive session for fixture "${params.fixtureId}".`);
      }

      const curSession = this.mapMatchSessionRow(sessRows[0]);
      const targetStatus = params.finalStatus ?? 'COMPLETED';
      if (curSession.status === 'COMPLETED' || curSession.status === 'ABANDONED') {
        return { alreadyFinalized: true, session: curSession };
      }

      if (curSession.version !== params.expectedSessionVersion) {
        throw new ConcurrencyConflictError(
          `SessionVersionConflict: Expected session version ${params.expectedSessionVersion}, current is ${curSession.version}.`
        );
      }

      const simRows = await tx.$queryRawUnsafe<Array<{ status: string }>>(
        `SELECT status FROM match_simulations WHERE career_id = ? AND fixture_id = ? LIMIT 1`,
        params.careerId,
        params.fixtureId
      );
      if (simRows.length > 0 && simRows[0].status === 'COMPLETED') {
        throw new ConcurrencyConflictError(
          `FixtureAlreadySimulated: match_simulations is already COMPLETED for fixture "${params.fixtureId}".`
        );
      }

      // CAS update on save_games
      await this.saveWorldSnapshotInTx(tx, params.worldSnapshot);

      // Persist match_simulations COMPLETED
      await tx.$executeRawUnsafe(
        `INSERT INTO match_simulations (
          id, career_id, fixture_id, home_club_id, away_club_id, seed, engine_version, input_fingerprint,
          status, home_score, away_score, regular_time_home_score, regular_time_away_score,
          extra_time_played, extra_time_home_score, extra_time_away_score,
          penalty_shootout_played, penalty_home_score, penalty_away_score,
          winner_club_id, payload_json, created_at, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT(career_id, fixture_id) DO UPDATE SET
          status = excluded.status,
          home_score = excluded.home_score,
          away_score = excluded.away_score,
          regular_time_home_score = excluded.regular_time_home_score,
          regular_time_away_score = excluded.regular_time_away_score,
          extra_time_played = excluded.extra_time_played,
          extra_time_home_score = excluded.extra_time_home_score,
          extra_time_away_score = excluded.extra_time_away_score,
          penalty_shootout_played = excluded.penalty_shootout_played,
          penalty_home_score = excluded.penalty_home_score,
          penalty_away_score = excluded.penalty_away_score,
          winner_club_id = excluded.winner_club_id,
          payload_json = excluded.payload_json,
          completed_at = CURRENT_TIMESTAMP`,
        params.simulation.id,
        params.careerId,
        params.fixtureId,
        params.simulation.homeClubId,
        params.simulation.awayClubId,
        params.simulation.seed,
        params.simulation.engineVersion,
        params.simulation.inputFingerprint,
        targetStatus,
        params.simulation.homeScore,
        params.simulation.awayScore,
        params.simulation.regularTimeHomeScore,
        params.simulation.regularTimeAwayScore,
        params.simulation.extraTimePlayed ? 1 : 0,
        params.simulation.extraTimeHomeScore ?? null,
        params.simulation.extraTimeAwayScore ?? null,
        params.simulation.penaltyShootoutPlayed ? 1 : 0,
        params.simulation.penaltyHomeScore ?? null,
        params.simulation.penaltyAwayScore ?? null,
        params.simulation.winnerClubId ?? null,
        params.simulation.payloadJson
      );

      // Mark match_sessions COMPLETED / ABANDONED
      const sessAffected = await tx.$executeRawUnsafe(
        `UPDATE match_sessions
         SET status = ?,
             phase = ?,
             minute = ?,
             payload_json = ?,
             version = version + 1,
             updated_at = CURRENT_TIMESTAMP,
             completed_at = CURRENT_TIMESTAMP
         WHERE career_id = ? AND fixture_id = ? AND version = ? AND status = 'IN_PROGRESS'`,
        targetStatus,
        params.sessionPhase,
        params.sessionMinute,
        params.sessionPayloadJson,
        params.careerId,
        params.fixtureId,
        params.expectedSessionVersion
      );

      if (sessAffected === 0) {
        throw new ConcurrencyConflictError(
          `SessionFinalizationConflict: Concurrent modification prevented finalizing session for fixture "${params.fixtureId}".`
        );
      }

      const finalRows = await tx.$queryRawUnsafe<Array<any>>(
        `SELECT career_id, fixture_id, status, phase, minute, payload_json, version,
                schema_version, engine_version, base_world_version, created_at, updated_at, completed_at
         FROM match_sessions
         WHERE career_id = ? AND fixture_id = ?
         LIMIT 1`,
        params.careerId,
        params.fixtureId
      );

      return {
        alreadyFinalized: false,
        session: this.mapMatchSessionRow(finalRows[0]),
      };
    });
  }

  /**
   * Deletes interactive match session records for a career (or specific fixture).
   */
  public async deleteMatchSessions(careerId: string, fixtureId?: string): Promise<void> {
    await this.ensureMatchSessionTable();
    if (fixtureId) {
      await this.prisma.$executeRawUnsafe(
        `DELETE FROM match_sessions WHERE career_id = ? AND fixture_id = ?`,
        careerId,
        fixtureId
      );
      await this.prisma.$executeRawUnsafe(
        `DELETE FROM match_session_requests WHERE career_id = ? AND fixture_id = ?`,
        careerId,
        fixtureId
      );
    } else {
      await this.prisma.$executeRawUnsafe(
        `DELETE FROM match_sessions WHERE career_id = ?`,
        careerId
      );
      await this.prisma.$executeRawUnsafe(
        `DELETE FROM match_session_requests WHERE career_id = ?`,
        careerId
      );
    }
  }

  // =========================================================================
  public async ensureChunkPersistenceTables(): Promise<void> {
    if (!this.chunkTablesPromise) {
      this.chunkTablesPromise = (async () => {
        await this.ensureRuntimePragmas();
        await this.prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS save_world_chunks (
            chunk_hash TEXT PRIMARY KEY,
            category TEXT NOT NULL,
            encoding TEXT NOT NULL DEFAULT 'gzip',
            uncompressed_bytes INTEGER NOT NULL,
            encoded_bytes INTEGER NOT NULL,
            payload_blob TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
          )
        `);
        await this.prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS save_world_manifests (
            career_id TEXT NOT NULL,
            version INTEGER NOT NULL,
            schema_version TEXT NOT NULL DEFAULT '3.0.0',
            generation_id TEXT,
            manifest_json TEXT NOT NULL,
            manifest_sha256 TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (career_id, version)
          )
        `);
        await this.prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS save_world_manifest_chunks (
            career_id TEXT NOT NULL,
            version INTEGER NOT NULL,
            slice_key TEXT NOT NULL,
            chunk_hash TEXT NOT NULL,
            PRIMARY KEY (career_id, version, slice_key)
          )
        `);
        await this.prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS idx_swmc_chunk_hash
          ON save_world_manifest_chunks (chunk_hash)
        `);
      })().catch((err) => {
        this.chunkTablesPromise = null;
        throw err;
      });
    }
    return this.chunkTablesPromise;
  }

  /**
   * Safely deletes orphaned chunks that are not referenced by any committed manifest
   * and are older than minAgeSeconds (default 300s to protect concurrent active writers).
   */
  public async gcOrphanedChunks(options?: { minAgeSeconds?: number }): Promise<{ deletedChunks: number }> {
    await this.ensureChunkPersistenceTables();
    const minAge = Math.max(0, Math.floor(options?.minAgeSeconds ?? 0));
    const deleted = minAge > 0
      ? await this.prisma.$executeRawUnsafe(
          `DELETE FROM save_world_chunks
           WHERE chunk_hash NOT IN (
             SELECT DISTINCT chunk_hash FROM save_world_manifest_chunks
           )
           AND created_at < datetime('now', ?)`,
          `-${minAge} seconds`
        )
      : await this.prisma.$executeRawUnsafe(`
          DELETE FROM save_world_chunks
          WHERE chunk_hash NOT IN (
            SELECT DISTINCT chunk_hash FROM save_world_manifest_chunks
          )
        `);
    return { deletedChunks: Number(deleted) };
  }

  // =========================================================================
  // S7: HYBRID ACTIVE-WORLD + HISTORICAL ARCHIVE PERSISTENCE
  // =========================================================================

  /**
   * Ensures the career-isolated S7 historical archive tables and indexes exist.
   */
  public async ensureArchiveTables(): Promise<void> {
    if (!this.archiveTablesPromise) {
      this.archiveTablesPromise = (async () => {
        await this.ensureRuntimePragmas();
        await this.prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS career_fixture_archives (
            career_id TEXT NOT NULL,
            fixture_id TEXT NOT NULL,
            competition_id TEXT NOT NULL,
            season TEXT NOT NULL,
            scheduled_date TEXT NOT NULL,
            home_club_id TEXT NOT NULL,
            away_club_id TEXT NOT NULL,
            home_score INTEGER,
            away_score INTEGER,
            match_events_json TEXT NOT NULL,
            archived_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (career_id, fixture_id)
          )
        `);
        await this.prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS idx_cfa_career_season_comp
          ON career_fixture_archives (career_id, season, competition_id)
        `);
        await this.prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS idx_cfa_career_clubs
          ON career_fixture_archives (career_id, home_club_id, away_club_id)
        `);

        await this.prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS career_manager_log_archives (
            career_id TEXT NOT NULL,
            manager_id TEXT NOT NULL,
            seq_index INTEGER NOT NULL,
            club_id TEXT,
            entry_text TEXT NOT NULL,
            archived_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (career_id, manager_id, seq_index)
          )
        `);
        await this.prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS idx_cmla_career_manager
          ON career_manager_log_archives (career_id, manager_id, seq_index)
        `);

        await this.prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS career_transaction_archives (
            career_id TEXT NOT NULL,
            tx_id TEXT NOT NULL,
            club_id TEXT NOT NULL,
            tx_type TEXT NOT NULL,
            amount_eur REAL NOT NULL,
            tx_date TEXT NOT NULL,
            season TEXT,
            description TEXT,
            reference_id TEXT,
            payload_json TEXT NOT NULL,
            archived_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (career_id, tx_id)
          )
        `);
        await this.prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS idx_cta_career_club_date
          ON career_transaction_archives (career_id, club_id, tx_date)
        `);
        await this.prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS idx_cta_career_season
          ON career_transaction_archives (career_id, season)
        `);
        await this.prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS career_player_archives (
            career_id TEXT NOT NULL,
            player_id TEXT NOT NULL,
            record_type TEXT NOT NULL,
            name TEXT NOT NULL,
            club_id TEXT,
            primary_position TEXT NOT NULL,
            overall_rating INTEGER NOT NULL,
            potential_rating INTEGER NOT NULL,
            date_of_birth TEXT,
            nationality TEXT,
            retired_at TEXT,
            promoted_date TEXT,
            payload_json TEXT NOT NULL,
            archived_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (career_id, player_id, record_type)
          )
        `);
        await this.prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS idx_cpa_career_type_club
          ON career_player_archives (career_id, record_type, club_id)
        `);
        await this.prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS career_financial_idempotency (
            career_id TEXT NOT NULL,
            event_category TEXT NOT NULL,
            event_key TEXT NOT NULL,
            club_id TEXT NOT NULL,
            tx_id TEXT,
            amount_eur REAL NOT NULL DEFAULT 0,
            generation_id TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (career_id, event_category, event_key)
          )
        `);
        await this.prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS save_generations (
            career_id TEXT NOT NULL,
            generation_id TEXT NOT NULL,
            expected_version INTEGER,
            status TEXT NOT NULL DEFAULT 'STAGED',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            committed_at DATETIME,
            PRIMARY KEY (career_id, generation_id)
          )
        `);
        await this.prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS idx_sg_career_status
          ON save_generations (career_id, status)
        `);

        const archiveTables = [
          'career_fixture_archives',
          'career_manager_log_archives',
          'career_transaction_archives',
          'career_player_archives',
          'career_financial_idempotency',
        ];
        for (const tbl of archiveTables) {
          const cols = await this.prisma.$queryRawUnsafe<Array<{ name: string }>>(`PRAGMA table_info(${tbl})`);
          if (!cols.some((c) => c.name === 'generation_id')) {
            await this.prisma.$executeRawUnsafe(`ALTER TABLE ${tbl} ADD COLUMN generation_id TEXT`);
          }
          if (
            (tbl === 'career_fixture_archives' ||
              tbl === 'career_transaction_archives' ||
              tbl === 'career_player_archives') &&
            !cols.some((c) => c.name === 'logical_bytes')
          ) {
            await this.prisma.$executeRawUnsafe(`ALTER TABLE ${tbl} ADD COLUMN logical_bytes INTEGER`);
          }
        }
      })().catch((err) => {
        this.archiveTablesPromise = null;
        throw err;
      });
    }
    return this.archiveTablesPromise;
  }

  /**
   * Idempotently writes S7 archive deltas inside an active SQLite transaction.
   * Batches rows to avoid excessive SQLite roundtrips, while detecting and rejecting
   * conflicting historical content for existing primary keys.
   */
  public async writeArchiveDeltaInTx(
    tx: Prisma.TransactionClient,
    careerId: string,
    archive: {
      fixtureEvents?: Array<{
        fixtureId: string;
        competitionId: string;
        season: string;
        scheduledDate: string;
        homeClubId: string;
        awayClubId: string;
        homeScore: number | null;
        awayScore: number | null;
        matchEventsJson: string;
      }>;
      managerLogs?: Array<{
        managerId: string;
        clubId: string;
        seqIndex: number;
        entryText: string;
      }>;
      transactions?: Array<{
        txId: string;
        clubId: string;
        txType: string;
        amountEur: number;
        txDate: string;
        season?: string;
        description: string;
        referenceId?: string;
        payloadJson: string;
      }>;
      players?: Array<{
        playerId: string;
        recordType: string;
        name: string;
        clubId?: string | null;
        primaryPosition: string;
        overallRating: number;
        potentialRating: number;
        dateOfBirth?: string | null;
        nationality?: string | null;
        retiredAt?: string | null;
        promotedDate?: string | null;
        payloadJson: string;
      }>;
      financialIdempotency?: Array<{
        eventCategory: string;
        eventKey: string;
        clubId: string;
        txId?: string | null;
        amountEur: number;
      }>;
    },
    generationId: string | null = null
  ): Promise<void> {
    const CHUNK_FIX = 500;
    const fixtureEvents = archive.fixtureEvents || [];
    for (let i = 0; i < fixtureEvents.length; i += CHUNK_FIX) {
      const batch = fixtureEvents.slice(i, i + CHUNK_FIX);
      const placeholders = batch.map(() => `(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).join(', ');
      const args: any[] = [];
      for (const f of batch) {
        args.push(
          careerId,
          f.fixtureId,
          f.competitionId,
          f.season,
          f.scheduledDate,
          f.homeClubId,
          f.awayClubId,
          f.homeScore ?? null,
          f.awayScore ?? null,
          encodeArchivePayload(f.matchEventsJson),
          Buffer.byteLength(f.matchEventsJson || '', 'utf8'),
          generationId
        );
      }
      const inserted = await tx.$executeRawUnsafe(
        `INSERT OR IGNORE INTO career_fixture_archives
         (career_id, fixture_id, competition_id, season, scheduled_date, home_club_id, away_club_id, home_score, away_score, match_events_json, logical_bytes, generation_id)
         VALUES ${placeholders}`,
        ...args
      );
      if (Number(inserted) < batch.length) {
        const idPlaceholders = batch.map(() => '?').join(', ');
        const existingRows = await tx.$queryRawUnsafe<Array<any>>(
          `SELECT a.fixture_id, a.competition_id, a.season, a.scheduled_date, a.home_club_id, a.away_club_id,
                  a.home_score, a.away_score, a.match_events_json, a.generation_id, sg.status as gen_status
           FROM career_fixture_archives a
           LEFT JOIN save_generations sg ON sg.career_id = a.career_id AND sg.generation_id = a.generation_id
           WHERE a.career_id = ? AND a.fixture_id IN (${idPlaceholders})`,
          careerId,
          ...batch.map((f) => f.fixtureId)
        );
        const existingMap = new Map(existingRows.map((r) => [r.fixture_id, r]));
        for (const f of batch) {
          const ex = existingMap.get(f.fixtureId);
          if (!ex) continue;
          const isCommitted = ex.generation_id === null || ex.gen_status === 'COMMITTED';
          const same =
            ex.competition_id === f.competitionId &&
            ex.season === f.season &&
            ex.scheduled_date === f.scheduledDate &&
            ex.home_club_id === f.homeClubId &&
            ex.away_club_id === f.awayClubId &&
            (ex.home_score === null ? null : Number(ex.home_score)) === (f.homeScore ?? null) &&
            (ex.away_score === null ? null : Number(ex.away_score)) === (f.awayScore ?? null) &&
            decodeArchivePayload(ex.match_events_json) === f.matchEventsJson;
          if (!same) {
            if (isCommitted) {
              throw new ArchiveConflictError(
                `ArchiveConflict: Fixture "${f.fixtureId}" in career "${careerId}" already exists in career_fixture_archives with conflicting content.`
              );
            }
            await tx.$executeRawUnsafe(
              `UPDATE career_fixture_archives
               SET competition_id = ?, season = ?, scheduled_date = ?, home_club_id = ?, away_club_id = ?,
                   home_score = ?, away_score = ?, match_events_json = ?, logical_bytes = ?, generation_id = ?
               WHERE career_id = ? AND fixture_id = ?`,
              f.competitionId,
              f.season,
              f.scheduledDate,
              f.homeClubId,
              f.awayClubId,
              f.homeScore ?? null,
              f.awayScore ?? null,
              encodeArchivePayload(f.matchEventsJson),
              Buffer.byteLength(f.matchEventsJson || '', 'utf8'),
              generationId,
              careerId,
              f.fixtureId
            );
          } else if (!isCommitted && generationId) {
            await tx.$executeRawUnsafe(
              `UPDATE career_fixture_archives SET generation_id = ? WHERE career_id = ? AND fixture_id = ?`,
              generationId,
              careerId,
              f.fixtureId
            );
          }
        }
      }
    }

    const CHUNK_LOG = 3000;
    const managerLogs = archive.managerLogs || [];
    for (let i = 0; i < managerLogs.length; i += CHUNK_LOG) {
      const batch = managerLogs.slice(i, i + CHUNK_LOG);
      const placeholders = batch.map(() => `(?, ?, ?, ?, ?, ?)`).join(', ');
      const args: any[] = [];
      for (const m of batch) {
        args.push(careerId, m.managerId, m.seqIndex, m.clubId ?? null, m.entryText, generationId);
      }
      const inserted = await tx.$executeRawUnsafe(
        `INSERT OR IGNORE INTO career_manager_log_archives
         (career_id, manager_id, seq_index, club_id, entry_text, generation_id)
         VALUES ${placeholders}`,
        ...args
      );
      if (Number(inserted) < batch.length) {
        const subChunk = 250;
        for (let j = 0; j < batch.length; j += subChunk) {
          const sub = batch.slice(j, j + subChunk);
          const keyPredicates = sub.map(() => `(a.manager_id = ? AND a.seq_index = ?)`).join(' OR ');
          const keyArgs: any[] = [careerId];
          for (const m of sub) {
            keyArgs.push(m.managerId, m.seqIndex);
          }
          const existingRows = await tx.$queryRawUnsafe<Array<any>>(
            `SELECT a.manager_id, a.seq_index, a.club_id, a.entry_text, a.generation_id, sg.status as gen_status
             FROM career_manager_log_archives a
             LEFT JOIN save_generations sg ON sg.career_id = a.career_id AND sg.generation_id = a.generation_id
             WHERE a.career_id = ? AND (${keyPredicates})`,
            ...keyArgs
          );
          const existingMap = new Map(existingRows.map((r) => [`${r.manager_id}::${Number(r.seq_index)}`, r]));
          for (const m of sub) {
            const ex = existingMap.get(`${m.managerId}::${m.seqIndex}`);
            if (!ex) continue;
            const isCommitted = ex.generation_id === null || ex.gen_status === 'COMMITTED';
            const same = (ex.club_id ?? null) === (m.clubId ?? null) && ex.entry_text === m.entryText;
            if (!same) {
              if (isCommitted) {
                throw new ArchiveConflictError(
                  `ArchiveConflict: Manager log (${m.managerId}, seq=${m.seqIndex}) in career "${careerId}" already exists with conflicting content.`
                );
              }
              await tx.$executeRawUnsafe(
                `UPDATE career_manager_log_archives
                 SET club_id = ?, entry_text = ?, generation_id = ?
                 WHERE career_id = ? AND manager_id = ? AND seq_index = ?`,
                m.clubId ?? null,
                m.entryText,
                generationId,
                careerId,
                m.managerId,
                m.seqIndex
              );
            } else if (!isCommitted && generationId) {
              await tx.$executeRawUnsafe(
                `UPDATE career_manager_log_archives SET generation_id = ? WHERE career_id = ? AND manager_id = ? AND seq_index = ?`,
                generationId,
                careerId,
                m.managerId,
                m.seqIndex
              );
            }
          }
        }
      }
    }

    const CHUNK_TX = 1500;
    const transactions = archive.transactions || [];
    for (let i = 0; i < transactions.length; i += CHUNK_TX) {
      const batch = transactions.slice(i, i + CHUNK_TX);
      const placeholders = batch.map(() => `(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).join(', ');
      const args: any[] = [];
      for (const t of batch) {
        args.push(
          careerId,
          t.txId,
          t.clubId,
          t.txType,
          t.amountEur,
          t.txDate,
          t.season ?? null,
          t.description,
          t.referenceId ?? null,
          encodeArchivePayload(t.payloadJson),
          Buffer.byteLength(t.payloadJson || '', 'utf8'),
          generationId
        );
      }
      const inserted = await tx.$executeRawUnsafe(
        `INSERT OR IGNORE INTO career_transaction_archives
         (career_id, tx_id, club_id, tx_type, amount_eur, tx_date, season, description, reference_id, payload_json, logical_bytes, generation_id)
         VALUES ${placeholders}`,
        ...args
      );
      if (Number(inserted) < batch.length) {
        const subChunk = 500;
        for (let j = 0; j < batch.length; j += subChunk) {
          const sub = batch.slice(j, j + subChunk);
          const idPlaceholders = sub.map(() => '?').join(', ');
          const existingRows = await tx.$queryRawUnsafe<Array<any>>(
            `SELECT a.tx_id, a.club_id, a.tx_type, a.amount_eur, a.tx_date, a.season, a.description, a.reference_id, a.payload_json, a.generation_id, sg.status as gen_status
             FROM career_transaction_archives a
             LEFT JOIN save_generations sg ON sg.career_id = a.career_id AND sg.generation_id = a.generation_id
             WHERE a.career_id = ? AND a.tx_id IN (${idPlaceholders})`,
            careerId,
            ...sub.map((t) => t.txId)
          );
          const existingMap = new Map(existingRows.map((r) => [r.tx_id, r]));
          for (const t of sub) {
            const ex = existingMap.get(t.txId);
            if (!ex) continue;
            const isCommitted = ex.generation_id === null || ex.gen_status === 'COMMITTED';
            const same =
              ex.club_id === t.clubId &&
              ex.tx_type === t.txType &&
              Number(ex.amount_eur) === Number(t.amountEur) &&
              ex.tx_date === t.txDate &&
              (ex.season ?? null) === (t.season ?? null) &&
              (ex.description ?? null) === (t.description ?? null) &&
              (ex.reference_id ?? null) === (t.referenceId ?? null) &&
              decodeArchivePayload(ex.payload_json) === t.payloadJson;
            if (!same) {
              if (isCommitted) {
                throw new ArchiveConflictError(
                  `ArchiveConflict: Transaction "${t.txId}" in career "${careerId}" already exists with conflicting content.`
                );
              }
              await tx.$executeRawUnsafe(
                `UPDATE career_transaction_archives
                 SET club_id = ?, tx_type = ?, amount_eur = ?, tx_date = ?, season = ?, description = ?, reference_id = ?, payload_json = ?, logical_bytes = ?, generation_id = ?
                 WHERE career_id = ? AND tx_id = ?`,
                t.clubId,
                t.txType,
                t.amountEur,
                t.txDate,
                t.season ?? null,
                t.description,
                t.referenceId ?? null,
                encodeArchivePayload(t.payloadJson),
                Buffer.byteLength(t.payloadJson || '', 'utf8'),
                generationId,
                careerId,
                t.txId
              );
            } else if (!isCommitted && generationId) {
              await tx.$executeRawUnsafe(
                `UPDATE career_transaction_archives SET generation_id = ? WHERE career_id = ? AND tx_id = ?`,
                generationId,
                careerId,
                t.txId
              );
            }
          }
        }
      }
    }

    const CHUNK_PLAYER = 200;
    const archivedPlayers = archive.players || [];
    for (let i = 0; i < archivedPlayers.length; i += CHUNK_PLAYER) {
      const batch = archivedPlayers.slice(i, i + CHUNK_PLAYER);
      const placeholders = batch.map(() => `(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).join(', ');
      const args: any[] = [];
      for (const p of batch) {
        args.push(
          careerId,
          p.playerId,
          p.recordType,
          p.name,
          p.clubId ?? null,
          p.primaryPosition,
          p.overallRating,
          p.potentialRating,
          p.dateOfBirth ?? null,
          p.nationality ?? null,
          p.retiredAt ?? null,
          p.promotedDate ?? null,
          encodeArchivePayload(p.payloadJson),
          Buffer.byteLength(p.payloadJson || '', 'utf8'),
          generationId
        );
      }
      await tx.$executeRawUnsafe(
        `INSERT OR IGNORE INTO career_player_archives
         (career_id, player_id, record_type, name, club_id, primary_position, overall_rating, potential_rating, date_of_birth, nationality, retired_at, promoted_date, payload_json, logical_bytes, generation_id)
         VALUES ${placeholders}`,
        ...args
      );
    }

    const CHUNK_IDEM = 1500;
    const idemRecords = archive.financialIdempotency || [];
    for (let i = 0; i < idemRecords.length; i += CHUNK_IDEM) {
      const batch = idemRecords.slice(i, i + CHUNK_IDEM);
      const placeholders = batch.map(() => `(?, ?, ?, ?, ?, ?, ?)`).join(', ');
      const args: any[] = [];
      for (const r of batch) {
        args.push(careerId, r.eventCategory, r.eventKey, r.clubId, r.txId ?? null, r.amountEur, generationId);
      }
      await tx.$executeRawUnsafe(
        `INSERT OR IGNORE INTO career_financial_idempotency
         (career_id, event_category, event_key, club_id, tx_id, amount_eur, generation_id)
         VALUES ${placeholders}`,
        ...args
      );
    }
  }

  /**
   * Retrieves an archived player or academy graduate/released record by playerId.
   */
  public async getArchivedPlayer(
    careerId: string,
    playerId: string,
    recordType?: string
  ): Promise<{
    playerId: string;
    recordType: string;
    name: string;
    clubId: string | null;
    primaryPosition: string;
    overallRating: number;
    potentialRating: number;
    dateOfBirth: string | null;
    nationality: string | null;
    retiredAt: string | null;
    promotedDate: string | null;
    payloadJson: string;
  } | null> {
    await this.ensureArchiveTables();
    const rows = recordType
      ? await this.prisma.$queryRawUnsafe<Array<any>>(
          `SELECT player_id, record_type, name, club_id, primary_position, overall_rating, potential_rating,
                  date_of_birth, nationality, retired_at, promoted_date, payload_json
           FROM career_player_archives
           WHERE career_id = ? AND player_id = ? AND record_type = ? AND ${SqliteWorldRepository.VISIBLE_GEN_SQL}
           LIMIT 1`,
          careerId,
          playerId,
          recordType,
          careerId
        )
      : await this.prisma.$queryRawUnsafe<Array<any>>(
          `SELECT player_id, record_type, name, club_id, primary_position, overall_rating, potential_rating,
                  date_of_birth, nationality, retired_at, promoted_date, payload_json
           FROM career_player_archives
           WHERE career_id = ? AND player_id = ? AND ${SqliteWorldRepository.VISIBLE_GEN_SQL}
           ORDER BY CASE record_type WHEN 'RETIRED_PLAYER' THEN 0 WHEN 'ACADEMY_GRADUATE' THEN 1 ELSE 2 END
           LIMIT 1`,
          careerId,
          playerId,
          careerId
        );
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      playerId: r.player_id,
      recordType: r.record_type,
      name: r.name,
      clubId: r.club_id ?? null,
      primaryPosition: r.primary_position,
      overallRating: Number(r.overall_rating),
      potentialRating: Number(r.potential_rating),
      dateOfBirth: r.date_of_birth ?? null,
      nationality: r.nationality ?? null,
      retiredAt: r.retired_at ?? null,
      promotedDate: r.promoted_date ?? null,
      payloadJson: decodeArchivePayload(r.payload_json),
    };
  }

  /**
   * Lists archived players / academy records for a career.
   */
  public async getArchivedPlayers(
    careerId: string,
    options?: { recordType?: string; clubId?: string; limit?: number; offset?: number }
  ): Promise<Array<{
    playerId: string;
    recordType: string;
    name: string;
    clubId: string | null;
    primaryPosition: string;
    overallRating: number;
    potentialRating: number;
    retiredAt: string | null;
    promotedDate: string | null;
    payloadJson: string;
  }>> {
    await this.ensureArchiveTables();
    const clauses = ['career_id = ?', SqliteWorldRepository.VISIBLE_GEN_SQL];
    const args: any[] = [careerId, careerId];
    if (options?.recordType) {
      clauses.push('record_type = ?');
      args.push(options.recordType);
    }
    if (options?.clubId) {
      clauses.push('club_id = ?');
      args.push(options.clubId);
    }
    const limit = options?.limit ?? 100;
    const offset = options?.offset ?? 0;
    args.push(limit, offset);
    const rows = await this.prisma.$queryRawUnsafe<Array<any>>(
      `SELECT player_id, record_type, name, club_id, primary_position, overall_rating, potential_rating,
              retired_at, promoted_date, payload_json
       FROM career_player_archives
       WHERE ${clauses.join(' AND ')}
       ORDER BY archived_at DESC, player_id ASC
       LIMIT ? OFFSET ?`,
      ...args
    );
    return rows.map((r) => ({
      playerId: r.player_id,
      recordType: r.record_type,
      name: r.name,
      clubId: r.club_id ?? null,
      primaryPosition: r.primary_position,
      overallRating: Number(r.overall_rating),
      potentialRating: Number(r.potential_rating),
      retiredAt: r.retired_at ?? null,
      promotedDate: r.promoted_date ?? null,
      payloadJson: decodeArchivePayload(r.payload_json),
    }));
  }

  /**
   * Loads bounded active financial idempotency working set (`eventCategory::eventKey`)
   * for fast world hydration while leaving full historical lookup backed by SQLite.
   */
  public async loadActiveFinancialIdempotencyKeys(careerId: string, limit = 15000): Promise<string[]> {
    await this.ensureArchiveTables();
    const safeLimit = Math.max(0, Math.min(100000, Math.floor(limit)));
    if (safeLimit === 0) return [];
    const rows = await this.prisma.$queryRawUnsafe<Array<{ composite_key: string }>>(
      `SELECT (event_category || '::' || event_key) AS composite_key
       FROM career_financial_idempotency
       WHERE career_id = ? AND ${SqliteWorldRepository.VISIBLE_GEN_SQL}
       ORDER BY rowid DESC
       LIMIT ?`,
      careerId,
      careerId,
      safeLimit
    );
    return rows.map((r) => r.composite_key);
  }

  /**
   * Batched point lookup of historical financial idempotency keys for a career.
   * Returns composite keys (`eventCategory::eventKey`) that exist in committed generations.
   */
  public async getExistingFinancialIdempotencyKeys(
    careerId: string,
    keys: Array<{ eventCategory: string; eventKey: string }>
  ): Promise<string[]> {
    if (!keys || keys.length === 0) return [];
    await this.ensureArchiveTables();
    const byCategory = new Map<string, string[]>();
    for (const k of keys) {
      let arr = byCategory.get(k.eventCategory);
      if (!arr) {
        arr = [];
        byCategory.set(k.eventCategory, arr);
      }
      arr.push(k.eventKey);
    }
    const found: string[] = [];
    const BATCH = 500;
    for (const [eventCategory, eventKeys] of byCategory.entries()) {
      for (let i = 0; i < eventKeys.length; i += BATCH) {
        const sub = eventKeys.slice(i, i + BATCH);
        const placeholders = sub.map(() => '?').join(', ');
        const rows = await this.prisma.$queryRawUnsafe<Array<{ composite_key: string }>>(
          `SELECT (event_category || '::' || event_key) AS composite_key
           FROM career_financial_idempotency
           WHERE career_id = ? AND event_category = ? AND event_key IN (${placeholders}) AND ${SqliteWorldRepository.VISIBLE_GEN_SQL}`,
          careerId,
          eventCategory,
          ...sub,
          careerId
        );
        for (const r of rows) {
          found.push(r.composite_key);
        }
      }
    }
    return found;
  }

  /**
   * Loads durable financial idempotency composite keys (`eventCategory::eventKey`) for a career.
   */
  public async getFinancialIdempotencyKeys(careerId: string): Promise<string[]> {
    await this.ensureArchiveTables();
    const rows = await this.prisma.$queryRawUnsafe<Array<{ composite_key: string }>>(
      `SELECT (event_category || '::' || event_key) AS composite_key
       FROM career_financial_idempotency
       WHERE career_id = ? AND ${SqliteWorldRepository.VISIBLE_GEN_SQL}`,
      careerId,
      careerId
    );
    return rows.map((r) => r.composite_key);
  }

  public async hasFinancialIdempotencyKey(
    careerId: string,
    eventCategory: string,
    eventKey: string
  ): Promise<boolean> {
    await this.ensureArchiveTables();
    const rows = await this.prisma.$queryRawUnsafe<Array<{ present: number }>>(
      `SELECT 1 AS present
       FROM career_financial_idempotency
       WHERE career_id = ? AND event_category = ? AND event_key = ? AND ${SqliteWorldRepository.VISIBLE_GEN_SQL}
       LIMIT 1`,
      careerId,
      eventCategory,
      eventKey,
      careerId
    );
    return rows.length > 0;
  }

  /**
   * Atomically persists an active world snapshot together with historical archive deltas.
   */
  private static readonly VISIBLE_GEN_SQL = `(generation_id IS NULL OR generation_id IN (SELECT generation_id FROM save_generations WHERE career_id = ? AND status = 'COMMITTED'))`;

  private async cleanupStagedGeneration(careerId: string, generationId: string): Promise<void> {
    const tables = [
      'career_fixture_archives',
      'career_manager_log_archives',
      'career_transaction_archives',
      'career_player_archives',
      'career_financial_idempotency',
    ];
    for (const tbl of tables) {
      await this.prisma.$executeRawUnsafe(
        `DELETE FROM ${tbl} WHERE career_id = ? AND generation_id = ?`,
        careerId,
        generationId
      );
    }
    await this.prisma.$executeRawUnsafe(
      `DELETE FROM save_generations WHERE career_id = ? AND generation_id = ? AND status = 'STAGED'`,
      careerId,
      generationId
    );
  }

  public async saveWorldWithArchive(params: {
    id: string;
    name: string;
    season: string;
    currentDate: string;
    payloadJson: string;
    expectedVersion?: number;
    baseMeta?: Record<string, any>;
    slices?: WorldSliceInput[];
    archive: {
      fixtureEvents?: any[];
      managerLogs?: any[];
      transactions?: any[];
      players?: any[];
      financialIdempotency?: any[];
    };
  }): Promise<{ version: number }> {
    await this.ensureSaveGameTable();
    await this.ensureArchiveTables();
    if (params.slices && params.slices.length > 0) {
      await this.ensureChunkPersistenceTables();
    }

    // 1. Pre-check optimistic concurrency before writing staged archive deltas
    if (params.expectedVersion !== undefined) {
      const metaRows = await this.prisma.$queryRawUnsafe<Array<{ version: number | null }>>(
        `SELECT coalesce(version, 1) AS version FROM save_games WHERE id = ? LIMIT 1`,
        params.id
      );
      if (metaRows.length === 0) {
        throw new SaveNotFoundError(`SaveNotFound: Save game with id "${params.id}" does not exist.`);
      }
      const currentDbVersion = Number(metaRows[0]?.version ?? 1);
      if (currentDbVersion !== params.expectedVersion) {
        throw new ConcurrencyConflictError(
          `ConcurrencyConflict: Save version conflict for saveId "${params.id}". Expected version ${params.expectedVersion}, but current DB version is ${currentDbVersion}.`
        );
      }
    }

    const generationId = `gen_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    await this.prisma.$executeRawUnsafe(
      `INSERT INTO save_generations (career_id, generation_id, expected_version, status) VALUES (?, ?, ?, 'STAGED')`,
      params.id,
      generationId,
      params.expectedVersion ?? null
    );

    try {
      // 2. Stage append-only archive deltas under generationId in bounded sub-batches (invisible until COMMITTED)
      const categories: Array<keyof typeof params.archive> = [
        'fixtureEvents',
        'managerLogs',
        'transactions',
        'players',
        'financialIdempotency',
      ];
      const ARCHIVE_TX_BATCH = 2000;
      for (const cat of categories) {
        const items = params.archive[cat];
        if (!items || items.length === 0) continue;
        for (let offset = 0; offset < items.length; offset += ARCHIVE_TX_BATCH) {
          const slice = items.slice(offset, offset + ARCHIVE_TX_BATCH);
          await this.prisma.$transaction(
            async (tx) => {
              await this.writeArchiveDeltaInTx(tx, params.id, { [cat]: slice }, generationId);
            },
            { maxWait: 10000, timeout: 30000 }
          );
        }
      }

      // 2b. Write any missing immutable gzip-compressed chunks before manifest commit
      let manifestJsonStr: string | null = null;
      let manifestSha256: string | null = null;
      let targetVersion = params.expectedVersion !== undefined ? params.expectedVersion + 1 : 1;

      if (params.slices && params.slices.length > 0 && params.baseMeta) {
        const allHashes = Array.from(new Set(params.slices.map((s) => s.chunkHash)));
        const existingSet = new Set<string>();
        if (allHashes.length > 0) {
          const placeholders = allHashes.map(() => '?').join(', ');
          const existingRows = await this.prisma.$queryRawUnsafe<Array<{ chunk_hash: string }>>(
            `SELECT chunk_hash FROM save_world_chunks WHERE chunk_hash IN (${placeholders})`,
            ...allHashes
          );
          for (const er of existingRows) {
            existingSet.add(er.chunk_hash);
          }
        }

        const missingSlices = params.slices.filter((s) => !existingSet.has(s.chunkHash));
        if (missingSlices.length > 0) {
          await this.prisma.$transaction(
            async (tx) => {
              for (const ms of missingSlices) {
                if (!ms.payloadJson) {
                  throw new CorruptedSnapshotError(
                    `MissingSlicePayload: Chunk "${ms.chunkHash}" for slice "${ms.sliceKey}" is not in DB and no payloadJson was provided.`
                  );
                }
                const compressed = gzipSync(Buffer.from(ms.payloadJson, 'utf8'));
                const b64 = compressed.toString('base64');
                await tx.$executeRawUnsafe(
                  `INSERT OR IGNORE INTO save_world_chunks
                   (chunk_hash, category, encoding, uncompressed_bytes, encoded_bytes, payload_blob)
                   VALUES (?, ?, 'gzip_b64', ?, ?, ?)`,
                  ms.chunkHash,
                  ms.sliceKey,
                  ms.uncompressedBytes,
                  b64.length,
                  b64
                );
              }
            },
            { maxWait: 10000, timeout: 30000 }
          );
        }

        const slicesRecord: Record<string, string> = {};
        for (const s of params.slices) {
          slicesRecord[s.sliceKey] = s.chunkHash;
        }
        manifestJsonStr = JSON.stringify({
          baseMeta: params.baseMeta,
          slices: slicesRecord,
        });
        manifestSha256 = createHash('sha256').update(manifestJsonStr, 'utf8').digest('hex');
      }

      const committedPayloadJson =
        manifestJsonStr && manifestSha256
          ? JSON.stringify({
              version: '3.0.0',
              manifestVersion: targetVersion,
              manifestSha256,
            })
          : params.payloadJson;

      // 3. Atomically commit manifest + save_games CAS + mark generation COMMITTED in one short transaction
      return await this.prisma.$transaction(
        async (tx) => {
          const res =
            params.expectedVersion === undefined
              ? await this.insertNewCareerWorld(
                  {
                    id: params.id,
                    name: params.name,
                    season: params.season,
                    currentDate: params.currentDate,
                    payloadJson: committedPayloadJson,
                  },
                  tx
                )
              : await this.saveWorldSnapshotInTx(tx, {
                  saveId: params.id,
                  name: params.name,
                  season: params.season,
                  currentDate: params.currentDate,
                  payloadJson: committedPayloadJson,
                  expectedVersion: params.expectedVersion,
                });

          if (manifestJsonStr && manifestSha256 && params.slices) {
            await tx.$executeRawUnsafe(
              `INSERT OR REPLACE INTO save_world_manifests
               (career_id, version, schema_version, generation_id, manifest_json, manifest_sha256)
               VALUES (?, ?, '3.0.0', ?, ?, ?)`,
              params.id,
              res.version,
              generationId,
              manifestJsonStr,
              manifestSha256
            );
            for (const s of params.slices) {
              await tx.$executeRawUnsafe(
                `INSERT OR REPLACE INTO save_world_manifest_chunks
                 (career_id, version, slice_key, chunk_hash)
                 VALUES (?, ?, ?, ?)`,
                params.id,
                res.version,
                s.sliceKey,
                s.chunkHash
              );
            }
          }

          await tx.$executeRawUnsafe(
            `UPDATE save_generations SET status = 'COMMITTED', committed_at = CURRENT_TIMESTAMP WHERE career_id = ? AND generation_id = ?`,
            params.id,
            generationId
          );
          return res;
        },
        { maxWait: 10000, timeout: 30000 }
      );
    } catch (err) {
      await this.cleanupStagedGeneration(params.id, generationId).catch(() => {});
      throw err;
    }
  }

  /**
   * Retrieves archived match events for a single fixture within a career.
   */
  public async getArchivedFixtureEvents(
    careerId: string,
    fixtureId: string
  ): Promise<{
    fixtureId: string;
    competitionId: string;
    season: string;
    scheduledDate: string;
    homeClubId: string;
    awayClubId: string;
    homeScore: number | null;
    awayScore: number | null;
    matchEventsJson: string;
  } | null> {
    await this.ensureArchiveTables();
    const rows = await this.prisma.$queryRawUnsafe<Array<any>>(
      `SELECT fixture_id, competition_id, season, scheduled_date, home_club_id, away_club_id,
              home_score, away_score, match_events_json
       FROM career_fixture_archives
       WHERE career_id = ? AND fixture_id = ? AND ${SqliteWorldRepository.VISIBLE_GEN_SQL}
       LIMIT 1`,
      careerId,
      fixtureId,
      careerId
    );
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      fixtureId: r.fixture_id,
      competitionId: r.competition_id,
      season: r.season,
      scheduledDate: r.scheduled_date,
      homeClubId: r.home_club_id,
      awayClubId: r.away_club_id,
      homeScore: r.home_score,
      awayScore: r.away_score,
      matchEventsJson: decodeArchivePayload(r.match_events_json),
    };
  }

  /**
   * Queries archived fixtures for a career using indexed season/competition/club filters.
   */
  public async queryArchivedFixtures(
    careerId: string,
    options?: {
      season?: string;
      competitionId?: string;
      clubId?: string;
      limit?: number;
      offset?: number;
    }
  ): Promise<Array<{
    fixtureId: string;
    competitionId: string;
    season: string;
    scheduledDate: string;
    homeClubId: string;
    awayClubId: string;
    homeScore: number | null;
    awayScore: number | null;
    matchEventsJson: string;
  }>> {
    await this.ensureArchiveTables();
    const clauses: string[] = ['career_id = ?', SqliteWorldRepository.VISIBLE_GEN_SQL];
    const args: any[] = [careerId, careerId];

    if (options?.season) {
      clauses.push('season = ?');
      args.push(options.season);
    }
    if (options?.competitionId) {
      clauses.push('competition_id = ?');
      args.push(options.competitionId);
    }
    if (options?.clubId) {
      clauses.push('(home_club_id = ? OR away_club_id = ?)');
      args.push(options.clubId, options.clubId);
    }

    const limit = Math.max(1, Math.min(2000, options?.limit ?? 200));
    const offset = Math.max(0, options?.offset ?? 0);
    args.push(limit, offset);

    const rows = await this.prisma.$queryRawUnsafe<Array<any>>(
      `SELECT fixture_id, competition_id, season, scheduled_date, home_club_id, away_club_id,
              home_score, away_score, match_events_json
       FROM career_fixture_archives
       WHERE ${clauses.join(' AND ')}
       ORDER BY scheduled_date DESC
       LIMIT ? OFFSET ?`,
      ...args
    );

    return rows.map((r) => ({
      fixtureId: r.fixture_id,
      competitionId: r.competition_id,
      season: r.season,
      scheduledDate: r.scheduled_date,
      homeClubId: r.home_club_id,
      awayClubId: r.away_club_id,
      homeScore: r.home_score,
      awayScore: r.away_score,
      matchEventsJson: decodeArchivePayload(r.match_events_json),
    }));
  }

  /**
   * Queries archived manager decision logs for a career and manager.
   */
  public async getArchivedManagerLogs(
    careerId: string,
    managerId: string,
    options?: { limit?: number; offset?: number }
  ): Promise<Array<{ seqIndex: number; clubId: string | null; entryText: string }>> {
    await this.ensureArchiveTables();
    const limit = Math.max(1, Math.min(2000, options?.limit ?? 200));
    const offset = Math.max(0, options?.offset ?? 0);
    const rows = await this.prisma.$queryRawUnsafe<Array<any>>(
      `SELECT seq_index, club_id, entry_text
       FROM career_manager_log_archives
       WHERE career_id = ? AND manager_id = ? AND ${SqliteWorldRepository.VISIBLE_GEN_SQL}
       ORDER BY seq_index ASC
       LIMIT ? OFFSET ?`,
      careerId,
      managerId,
      careerId,
      limit,
      offset
    );
    return rows.map((r) => ({
      seqIndex: Number(r.seq_index),
      clubId: r.club_id ?? null,
      entryText: r.entry_text,
    }));
  }

  /**
   * Queries archived financial transactions for a career with optional club/season filter.
   */
  public async queryArchivedTransactions(
    careerId: string,
    options?: { clubId?: string; season?: string; limit?: number; offset?: number }
  ): Promise<Array<{
    txId: string;
    clubId: string;
    txType: string;
    amountEur: number;
    txDate: string;
    season: string | null;
    description: string | null;
    referenceId: string | null;
    payloadJson: string;
  }>> {
    await this.ensureArchiveTables();
    const clauses: string[] = ['career_id = ?', SqliteWorldRepository.VISIBLE_GEN_SQL];
    const args: any[] = [careerId, careerId];

    if (options?.clubId) {
      clauses.push('club_id = ?');
      args.push(options.clubId);
    }
    if (options?.season) {
      clauses.push('season = ?');
      args.push(options.season);
    }

    const limit = Math.max(1, Math.min(2000, options?.limit ?? 200));
    const offset = Math.max(0, options?.offset ?? 0);
    args.push(limit, offset);

    const rows = await this.prisma.$queryRawUnsafe<Array<any>>(
      `SELECT tx_id, club_id, tx_type, amount_eur, tx_date, season, description, reference_id, payload_json
       FROM career_transaction_archives
       WHERE ${clauses.join(' AND ')}
       ORDER BY tx_date DESC
       LIMIT ? OFFSET ?`,
      ...args
    );
    return rows.map((r) => ({
      txId: r.tx_id,
      clubId: r.club_id,
      txType: r.tx_type,
      amountEur: Number(r.amount_eur),
      txDate: r.tx_date,
      season: r.season ?? null,
      description: r.description ?? null,
      referenceId: r.reference_id ?? null,
      payloadJson: decodeArchivePayload(r.payload_json),
    }));
  }

  /**
   * Returns active snapshot bytes and historical archive logical bytes & counts for a career.
   */
  public async getCareerStorageStats(careerId: string): Promise<{
    activeSnapshotBytes: number;
    activeChunkUncompressedBytes: number;
    activeChunkEncodedBytes: number;
    fixtureArchiveCount: number;
    fixtureArchiveBytes: number;
    managerLogArchiveCount: number;
    managerLogArchiveBytes: number;
    transactionArchiveCount: number;
    transactionArchiveBytes: number;
    totalLogicalArchiveBytes: number;
    totalEncodedArchiveBytes: number;
    totalCareerLogicalBytes: number;
    physicalDbBytes: number;
  }> {
    await this.ensureSaveGameTable();
    await this.ensureArchiveTables();
    await this.ensureChunkPersistenceTables();

    const saveRows = await this.prisma.$queryRawUnsafe<Array<{ b: number; version: number }>>(
      `SELECT coalesce(length(CAST(payload_json AS BLOB)), 0) as b, coalesce(version, 1) as version FROM save_games WHERE id = ? LIMIT 1`,
      careerId
    );
    const pointerBytes = Number(saveRows[0]?.b ?? 0);
    const latestVersion = Number(saveRows[0]?.version ?? 1);

    const chunkRows = await this.prisma.$queryRawUnsafe<Array<{ uncomp: number; enc: number }>>(
      `SELECT coalesce(SUM(c.uncompressed_bytes), 0) as uncomp, coalesce(SUM(c.encoded_bytes), 0) as enc
       FROM save_world_manifest_chunks mc
       JOIN save_world_chunks c ON c.chunk_hash = mc.chunk_hash
       WHERE mc.career_id = ? AND mc.version = ?`,
      careerId,
      latestVersion
    );
    const activeChunkUncompressedBytes = Number(chunkRows[0]?.uncomp ?? 0);
    const activeChunkEncodedBytes = Number(chunkRows[0]?.enc ?? 0);
    const activeSnapshotBytes =
      activeChunkEncodedBytes > 0 ? pointerBytes + activeChunkEncodedBytes : pointerBytes;

    const fixRows = await this.prisma.$queryRawUnsafe<Array<{ cnt: number; b: number; lb: number }>>(
      `SELECT COUNT(*) as cnt,
              coalesce(SUM(length(CAST(match_events_json AS BLOB))), 0) as b,
              coalesce(SUM(coalesce(logical_bytes, length(CAST(match_events_json AS BLOB)))), 0) as lb
       FROM career_fixture_archives WHERE career_id = ? AND ${SqliteWorldRepository.VISIBLE_GEN_SQL}`,
      careerId,
      careerId
    );
    const mgrRows = await this.prisma.$queryRawUnsafe<Array<{ cnt: number; b: number }>>(
      `SELECT COUNT(*) as cnt, coalesce(SUM(length(CAST(entry_text AS BLOB))), 0) as b
       FROM career_manager_log_archives WHERE career_id = ? AND ${SqliteWorldRepository.VISIBLE_GEN_SQL}`,
      careerId,
      careerId
    );
    const txRows = await this.prisma.$queryRawUnsafe<Array<{ cnt: number; b: number; lb: number }>>(
      `SELECT COUNT(*) as cnt,
              coalesce(SUM(length(CAST(payload_json AS BLOB))), 0) as b,
              coalesce(SUM(coalesce(logical_bytes, length(CAST(payload_json AS BLOB)))), 0) as lb
       FROM career_transaction_archives WHERE career_id = ? AND ${SqliteWorldRepository.VISIBLE_GEN_SQL}`,
      careerId,
      careerId
    );

    const pageRows = await this.prisma.$queryRawUnsafe<Array<{ page_count: number }>>(`PRAGMA page_count`);
    const sizeRows = await this.prisma.$queryRawUnsafe<Array<{ page_size: number }>>(`PRAGMA page_size`);
    const physicalDbBytes = Number(pageRows[0]?.page_count ?? 0) * Number(sizeRows[0]?.page_size ?? 4096);

    const fixtureArchiveCount = Number(fixRows[0]?.cnt ?? 0);
    const fixtureArchiveBytes = Number(fixRows[0]?.b ?? 0);
    const fixtureLogicalBytes = Number(fixRows[0]?.lb ?? fixtureArchiveBytes);
    const managerLogArchiveCount = Number(mgrRows[0]?.cnt ?? 0);
    const managerLogArchiveBytes = Number(mgrRows[0]?.b ?? 0);
    const transactionArchiveCount = Number(txRows[0]?.cnt ?? 0);
    const transactionArchiveBytes = Number(txRows[0]?.b ?? 0);
    const transactionLogicalBytes = Number(txRows[0]?.lb ?? transactionArchiveBytes);
    const totalEncodedArchiveBytes =
      fixtureArchiveBytes + managerLogArchiveBytes + transactionArchiveBytes;
    const totalLogicalArchiveBytes =
      fixtureLogicalBytes + managerLogArchiveBytes + transactionLogicalBytes;

    return {
      activeSnapshotBytes,
      activeChunkUncompressedBytes,
      activeChunkEncodedBytes,
      fixtureArchiveCount,
      fixtureArchiveBytes,
      managerLogArchiveCount,
      managerLogArchiveBytes,
      transactionArchiveCount,
      transactionArchiveBytes,
      totalLogicalArchiveBytes,
      totalEncodedArchiveBytes,
      totalCareerLogicalBytes: activeSnapshotBytes + totalLogicalArchiveBytes,
      physicalDbBytes,
    };
  }

  /**
   * Resumable, idempotent migration of legacy TEXT (`json` / `gz:` Base64) archive rows
   * into versioned `FBM\x01` raw gzip binary BLOBs in bounded transactions.
   */
  public async migrateCareerArchivesToBinary(
    careerId: string,
    opts?: { batchSize?: number; verifyCanonicalParity?: boolean }
  ): Promise<{
    migratedFixtures: number;
    migratedTransactions: number;
    migratedPlayers: number;
    bytesBefore: number;
    bytesAfter: number;
    verifiedCanonicalParity: boolean;
  }> {
    await this.ensureArchiveTables();
    const dbRows = await this.prisma.$queryRawUnsafe<Array<{ file: string }>>(`PRAGMA database_list`);
    const mainDbFile = String(dbRows.find((r) => (r as any).name === 'main')?.file ?? '');
    if (mainDbFile.toLowerCase().endsWith('fbm_core.db')) {
      throw new Error('SafetyGuard: Refusing to migrate protected core database fbm_core.db');
    }

    const batchSize = Math.max(100, Math.min(2000, opts?.batchSize ?? 1000));
    const verifyParity = opts?.verifyCanonicalParity ?? true;
    let migratedFixtures = 0;
    let migratedTransactions = 0;
    let migratedPlayers = 0;
    let bytesBefore = 0;
    let bytesAfter = 0;

    // 1. Fixture archives
    while (true) {
      const rows = await this.prisma.$queryRawUnsafe<Array<{ fixture_id: string; match_events_json: any }>>(
        `SELECT fixture_id, match_events_json
         FROM career_fixture_archives
         WHERE career_id = ? AND typeof(match_events_json) = 'text' AND length(match_events_json) > 128
         LIMIT ?`,
        careerId,
        batchSize
      );
      if (rows.length === 0) break;
      await this.prisma.$transaction(
        async (tx) => {
          for (const row of rows) {
            const rawText = String(row.match_events_json);
            const canonical = decodeArchivePayload(rawText);
            const encoded = encodeArchivePayload(canonical);
            if (verifyParity && decodeArchivePayload(encoded) !== canonical) {
              throw new CorruptedSnapshotError(
                `ArchiveMigrationParityError: fixture ${row.fixture_id} canonical mismatch`
              );
            }
            bytesBefore += Buffer.byteLength(rawText, 'utf8');
            bytesAfter += Buffer.isBuffer(encoded) ? encoded.length : Buffer.byteLength(encoded, 'utf8');
            await tx.$executeRawUnsafe(
              `UPDATE career_fixture_archives
               SET match_events_json = ?, logical_bytes = ?
               WHERE career_id = ? AND fixture_id = ?`,
              encoded,
              Buffer.byteLength(canonical, 'utf8'),
              careerId,
              row.fixture_id
            );
            migratedFixtures++;
          }
        },
        { timeout: 30000 }
      );
    }

    // 2. Transaction archives
    while (true) {
      const rows = await this.prisma.$queryRawUnsafe<Array<{ tx_id: string; payload_json: any }>>(
        `SELECT tx_id, payload_json
         FROM career_transaction_archives
         WHERE career_id = ? AND typeof(payload_json) = 'text' AND length(payload_json) > 128
         LIMIT ?`,
        careerId,
        batchSize
      );
      if (rows.length === 0) break;
      await this.prisma.$transaction(
        async (tx) => {
          for (const row of rows) {
            const rawText = String(row.payload_json);
            const canonical = decodeArchivePayload(rawText);
            const encoded = encodeArchivePayload(canonical);
            if (verifyParity && decodeArchivePayload(encoded) !== canonical) {
              throw new CorruptedSnapshotError(
                `ArchiveMigrationParityError: transaction ${row.tx_id} canonical mismatch`
              );
            }
            bytesBefore += Buffer.byteLength(rawText, 'utf8');
            bytesAfter += Buffer.isBuffer(encoded) ? encoded.length : Buffer.byteLength(encoded, 'utf8');
            await tx.$executeRawUnsafe(
              `UPDATE career_transaction_archives
               SET payload_json = ?, logical_bytes = ?
               WHERE career_id = ? AND tx_id = ?`,
              encoded,
              Buffer.byteLength(canonical, 'utf8'),
              careerId,
              row.tx_id
            );
            migratedTransactions++;
          }
        },
        { timeout: 30000 }
      );
    }

    // 3. Player archives
    while (true) {
      const rows = await this.prisma.$queryRawUnsafe<Array<{ player_id: string; record_type: string; payload_json: any }>>(
        `SELECT player_id, record_type, payload_json
         FROM career_player_archives
         WHERE career_id = ? AND typeof(payload_json) = 'text' AND length(payload_json) > 128
         LIMIT ?`,
        careerId,
        batchSize
      );
      if (rows.length === 0) break;
      await this.prisma.$transaction(
        async (tx) => {
          for (const row of rows) {
            const rawText = String(row.payload_json);
            const canonical = decodeArchivePayload(rawText);
            const encoded = encodeArchivePayload(canonical);
            if (verifyParity && decodeArchivePayload(encoded) !== canonical) {
              throw new CorruptedSnapshotError(
                `ArchiveMigrationParityError: player ${row.player_id} canonical mismatch`
              );
            }
            bytesBefore += Buffer.byteLength(rawText, 'utf8');
            bytesAfter += Buffer.isBuffer(encoded) ? encoded.length : Buffer.byteLength(encoded, 'utf8');
            await tx.$executeRawUnsafe(
              `UPDATE career_player_archives
               SET payload_json = ?, logical_bytes = ?
               WHERE career_id = ? AND player_id = ? AND record_type = ?`,
              encoded,
              Buffer.byteLength(canonical, 'utf8'),
              careerId,
              row.player_id,
              row.record_type
            );
            migratedPlayers++;
          }
        },
        { timeout: 30000 }
      );
    }

    return {
      migratedFixtures,
      migratedTransactions,
      migratedPlayers,
      bytesBefore,
      bytesAfter,
      verifiedCanonicalParity: verifyParity,
    };
  }

  /**
   * Deletes all archived history rows for a specific career (preserving all other careers).
   */
  public async deleteCareerArchives(careerId: string): Promise<void> {
    await this.ensureArchiveTables();
    await this.prisma.$executeRawUnsafe(
      `DELETE FROM career_fixture_archives WHERE career_id = ?`,
      careerId
    );
    await this.prisma.$executeRawUnsafe(
      `DELETE FROM career_manager_log_archives WHERE career_id = ?`,
      careerId
    );
    await this.prisma.$executeRawUnsafe(
      `DELETE FROM career_transaction_archives WHERE career_id = ?`,
      careerId
    );
    await this.prisma.$executeRawUnsafe(
      `DELETE FROM career_player_archives WHERE career_id = ?`,
      careerId
    );
    await this.prisma.$executeRawUnsafe(
      `DELETE FROM career_financial_idempotency WHERE career_id = ?`,
      careerId
    );
    await this.prisma.$executeRawUnsafe(
      `DELETE FROM save_generations WHERE career_id = ?`,
      careerId
    );
  }

  /**
   * Atomically deletes a career save and ALL career-owned records across all 12 tables,
   * preserving shared real-world tables and all other career saves.
   */
  public async deleteCareerSaveCompletely(careerId: string): Promise<{ deleted: boolean }> {
    await this.ensureSaveGameTable();
    await this.ensureMatchPreparationTable();
    await this.ensureMatchSimulationTable();
    await this.ensurePostMatchProcessingTable();
    await this.ensureMatchSessionTable();
    await this.ensureArchiveTables();

    const existing = await this.prisma.$queryRawUnsafe<Array<{ id: string }>>(
      `SELECT id FROM save_games WHERE id = ? LIMIT 1`,
      careerId
    );
    if (!existing || existing.length === 0) {
      throw new Error(`CareerNotFound: Career save with ID "${careerId}" not found.`);
    }

    const activeSessions = await this.prisma.$queryRawUnsafe<Array<{ fixture_id: string }>>(
      `SELECT fixture_id FROM match_sessions WHERE career_id = ? AND status = 'IN_PROGRESS' LIMIT 1`,
      careerId
    );
    if (activeSessions && activeSessions.length > 0) {
      throw new Error(`ActiveProcessingConflict: Cannot delete career while match session "${activeSessions[0].fixture_id}" is in progress.`);
    }

    const activePostMatch = await this.prisma.$queryRawUnsafe<Array<{ fixture_id: string }>>(
      `SELECT fixture_id FROM post_match_processing WHERE career_id = ? AND status = 'IN_PROGRESS' LIMIT 1`,
      careerId
    );
    if (activePostMatch && activePostMatch.length > 0) {
      throw new Error(`ActiveProcessingConflict: Cannot delete career while post-match processing is in progress.`);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`DELETE FROM match_session_requests WHERE career_id = ?`, careerId);
      await tx.$executeRawUnsafe(`DELETE FROM match_sessions WHERE career_id = ?`, careerId);
      await tx.$executeRawUnsafe(`DELETE FROM post_match_processing WHERE career_id = ?`, careerId);
      await tx.$executeRawUnsafe(`DELETE FROM match_simulations WHERE career_id = ?`, careerId);
      await tx.$executeRawUnsafe(`DELETE FROM match_preparations WHERE career_id = ?`, careerId);
      await tx.$executeRawUnsafe(`DELETE FROM career_fixture_archives WHERE career_id = ?`, careerId);
      await tx.$executeRawUnsafe(`DELETE FROM career_manager_log_archives WHERE career_id = ?`, careerId);
      await tx.$executeRawUnsafe(`DELETE FROM career_transaction_archives WHERE career_id = ?`, careerId);
      await tx.$executeRawUnsafe(`DELETE FROM career_player_archives WHERE career_id = ?`, careerId);
      await tx.$executeRawUnsafe(`DELETE FROM career_financial_idempotency WHERE career_id = ?`, careerId);
      await tx.$executeRawUnsafe(`DELETE FROM save_generations WHERE career_id = ?`, careerId);
      await tx.$executeRawUnsafe(`DELETE FROM save_games WHERE id = ?`, careerId);
    });

    return { deleted: true };
  }

  public async disconnect(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
