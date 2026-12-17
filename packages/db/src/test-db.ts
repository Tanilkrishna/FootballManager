import * as path from 'path';
import * as fs from 'fs';
import {
  resolveDatabaseFilePath,
  isCoreDatabase,
  isTestEnvironment,
  assertDatabaseAccessAllowed,
  findRepoRoot,
} from './security.js';

export {
  resolveDatabaseFilePath,
  isCoreDatabase,
  isTestEnvironment,
  assertDatabaseAccessAllowed,
  findRepoRoot,
};

function recordDiagnosticArtifact(targetPath: string): void {
  const manifestFile = process.env.FBM_DIAG_ARTIFACTS_FILE;
  if (!manifestFile || !targetPath) return;
  if (isCoreDatabase(targetPath)) return;
  try {
    fs.mkdirSync(path.dirname(manifestFile), { recursive: true });
    fs.appendFileSync(manifestFile, `${path.resolve(targetPath)}\n`, 'utf8');
  } catch {
    // Non-fatal: diagnostic manifest recording should never break tests
  }
}

function getDatabaseSyncConstructor(): any {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const sqliteModule = require('node:sqlite');
    return sqliteModule.DatabaseSync;
  } catch {
    return null;
  }
}

/**
 * Prepares an isolated test database with static football reference tables,
 * completely avoiding copying the 1.35 GB core database file.
 *
 * @param options.workerId Optional worker suffix for parallel test worker isolation.
 * @param options.forceRebuild If true, deletes and recreates the test database.
 * @returns The formatted database URL (e.g. file:C:/Projects/FBM_GAME/data/fbm_test.db).
 */
export function prepareTestDatabase(options: { workerId?: string; forceRebuild?: boolean } = {}): string {
  const repoRoot = findRepoRoot();
  const dataDir = path.join(repoRoot, 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const effectiveWorkerId =
    options.workerId ||
    process.env.TEST_WORKER_ID ||
    (process.env.NODE_TEST_CONTEXT ? `p${process.pid}` : undefined);
  const workerSuffix = effectiveWorkerId ? `_${effectiveWorkerId.replace(/[^a-zA-Z0-9_-]/g, '_')}` : '';
  const testDbFileName = `fbm_test${workerSuffix}.db`;
  const testDbPath = path.join(dataDir, testDbFileName);
  const coreDbPath = path.join(dataDir, 'fbm_core.db');

  const testUrl = `file:${testDbPath.replace(/\\/g, '/')}`;

  // Set environment variables for test execution
  process.env.DATABASE_URL = testUrl;
  process.env.NODE_ENV = 'test';
  process.env.FBM_TEST_MODE = '1';
  recordDiagnosticArtifact(testDbPath);

  const DatabaseSync = getDatabaseSyncConstructor();

  // Check if test DB already exists and is intact
  if (!options.forceRebuild && fs.existsSync(testDbPath)) {
    try {
      if (DatabaseSync) {
        const existingDb = new DatabaseSync(testDbPath);
        const check = existingDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='Club'").get();
        existingDb.close();
        if (check) {
          // Test database exists and is valid
          return testUrl;
        }
      } else {
        return testUrl;
      }
    } catch {
      // Rebuild if corrupt
    }
  }

  if (!fs.existsSync(coreDbPath)) {
    throw new Error(`[prepareTestDatabase] Core database not found at "${coreDbPath}". Cannot seed test reference tables.`);
  }

  if (fs.existsSync(testDbPath)) {
    try {
      fs.unlinkSync(testDbPath);
    } catch {
      // File may be locked
    }
  }

  if (!DatabaseSync) {
    return testUrl;
  }

  const coreDb = new DatabaseSync(coreDbPath, { readOnly: true });
  const testDb = new DatabaseSync(testDbPath);

  try {
    // 1. Recreate tables
    const tables = coreDb
      .prepare("SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND type='table' AND name NOT LIKE 'sqlite_%'")
      .all();
    for (const t of tables) {
      testDb.exec(t.sql);
    }

    // 2. Recreate indexes
    const indexes = coreDb
      .prepare("SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND type='index' AND name NOT LIKE 'sqlite_%'")
      .all();
    for (const idx of indexes) {
      testDb.exec(idx.sql);
    }

    // Ensure post_match_processing table exists on test databases
    testDb.exec(`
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
      CREATE UNIQUE INDEX IF NOT EXISTS idx_post_match_career_fixture
      ON post_match_processing(career_id, fixture_id);
      CREATE INDEX IF NOT EXISTS idx_post_match_lease
      ON post_match_processing(status, lease_expires_at);
    `);

    // 3. Copy reference tables ONLY (excludes save_games, match_preparations, match_simulations)
    const refTables = ['Competition', 'Stadium', 'Club', 'Player', 'PlayerPosition', 'PlayerAttributes', 'Fixture'];
    for (const tbl of refTables) {
      const rows = coreDb.prepare(`SELECT * FROM "${tbl}"`).all();
      if (!rows || rows.length === 0) continue;

      const cols = Object.keys(rows[0]);
      const placeholders = cols.map(() => '?').join(', ');
      const stmt = testDb.prepare(`INSERT INTO "${tbl}" (${cols.map((c: string) => `"${c}"`).join(', ')}) VALUES (${placeholders})`);

      testDb.exec('BEGIN TRANSACTION');
      for (const r of rows) {
        stmt.run(...cols.map((c: string) => r[c]));
      }
      testDb.exec('COMMIT');
    }

    // 4. Verify SQLite integrity
    const integrity = testDb.prepare('PRAGMA integrity_check').all();
    if (integrity.length === 0 || integrity[0].integrity_check !== 'ok') {
      throw new Error(`[prepareTestDatabase] Integrity check failed on test DB: ${JSON.stringify(integrity)}`);
    }

    const fkCheck = testDb.prepare('PRAGMA foreign_key_check').all();
    if (fkCheck.length > 0) {
      throw new Error(`[prepareTestDatabase] Foreign key violations on test DB: ${JSON.stringify(fkCheck)}`);
    }
  } finally {
    coreDb.close();
    testDb.close();
  }

  return testUrl;
}

/**
 * Cleans up test-created transient records from the test database.
 */
export function resetTestDatabaseState(testDbUrlOrPath?: string): void {
  const resolved = resolveDatabaseFilePath(testDbUrlOrPath || process.env.DATABASE_URL);
  if (!resolved || !fs.existsSync(resolved)) return;

  if (isCoreDatabase(resolved)) {
    throw new Error(`[DatabaseSecurityGuard] REFUSING TO CLEAN UP CORE DATABASE: ${resolved}`);
  }

  const DatabaseSync = getDatabaseSyncConstructor();
  if (!DatabaseSync) return;

  const db = new DatabaseSync(resolved);
  try {
    db.exec("DELETE FROM save_games WHERE id LIKE 'test_%' OR name LIKE '%Test%'");
    db.exec('DELETE FROM match_preparations');
    db.exec('DELETE FROM match_simulations');
    try {
      db.exec('DELETE FROM post_match_processing');
    } catch {
      // Table may not exist in legacy instances
    }
  } finally {
    db.close();
  }
}

/**
 * Removes a worker-specific isolated test database file.
 * Guaranteed never to delete the shared test database or core database.
 */
export function cleanupTestDatabase(workerId?: string): void {
  const effectiveWorkerId = workerId || process.env.TEST_WORKER_ID;
  if (!effectiveWorkerId) return; // Prevent accidental deletion of shared test database

  const safeId = effectiveWorkerId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const repoRoot = findRepoRoot();
  const workerDbPath = path.join(repoRoot, 'data', `fbm_test_${safeId}.db`);

  if (isCoreDatabase(workerDbPath)) {
    throw new Error(`[DatabaseSecurityGuard] REFUSING TO CLEAN UP CORE DATABASE: ${workerDbPath}`);
  }

  if (fs.existsSync(workerDbPath)) {
    try {
      fs.unlinkSync(workerDbPath);
    } catch {
      // Active connection may prevent immediate unlink on Windows
    }
  }
}

