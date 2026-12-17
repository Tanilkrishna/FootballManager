import test from 'node:test';
import assert from 'node:assert';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
import {
  SqliteWorldRepository,
  resolveDatabaseFilePath,
  isCoreDatabase,
  assertDatabaseAccessAllowed,
  findRepoRoot,
} from '@fbm/db';
import {
  prepareTestDatabase,
  resetTestDatabaseState,
  cleanupTestDatabase,
} from '@fbm/db/testing';

const EXPECTED_CORE_HASH = '23117384fd8f688d12a3e5b4ec25cdf7c9f7e2144df30aa6e4ab6bdedcbee73b';
const EXPECTED_CORE_SAVES = 219;

function getCoreDbHashAndCount(): { hash: string; saveCount: number } {
  const corePath = path.resolve(findRepoRoot(), 'data/fbm_core.db');
  const buf = fs.readFileSync(corePath);
  const hash = crypto.createHash('sha256').update(buf).digest('hex');

  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(corePath, { readOnly: true });
  const row = db.prepare('SELECT COUNT(*) as c FROM save_games').get();
  db.close();

  return { hash, saveCount: Number(row.c) };
}

test('Stage 1 — Test Database Isolation & Core Database Protection Suite', async (t) => {
  // Pre-test baseline assertion
  const preCheck = getCoreDbHashAndCount();
  assert.strictEqual(preCheck.hash, EXPECTED_CORE_HASH, 'Core DB SHA-256 must match baseline before tests');
  assert.strictEqual(preCheck.saveCount, EXPECTED_CORE_SAVES, 'Core DB save count must be 219 before tests');

  await t.test('1. Fail Closed: Rejects missing DATABASE_URL in test environment', () => {
    assert.throws(
      () => {
        assertDatabaseAccessAllowed(undefined, 'unit-test-missing-url');
      },
      (err: any) => {
        return err.message.includes('[DatabaseSecurityGuard] Fail Closed');
      },
      'Must throw Fail Closed error when DATABASE_URL is undefined'
    );

    assert.throws(
      () => {
        assertDatabaseAccessAllowed('', 'unit-test-empty-url');
      },
      (err: any) => {
        return err.message.includes('[DatabaseSecurityGuard] Fail Closed');
      },
      'Must throw Fail Closed error when DATABASE_URL is empty string'
    );
  });

  await t.test('2. Core DB Protection: Rejects all variations of fbm_core.db', () => {
    const dangerousUrls = [
      'file:C:/Projects/FBM_GAME/data/fbm_core.db',
      'file:data/fbm_core.db',
      'file:./data/fbm_core.db',
      'file:../data/fbm_core.db',
      'file:../../data/fbm_core.db',
      'file:///C:/Projects/FBM_GAME/data/fbm_core.db',
      'file://C:/Projects/FBM_GAME/data/fbm_core.db',
      'file:C:\\Projects\\FBM_GAME\\data\\fbm_core.db',
      'file:data\\fbm_core.db',
      'file:data/FBM_CORE.DB',
      'data/fbm_core.db?connection_limit=1',
      'file:data/fbm_core.db?connection_limit=1',
      'data/fbm_core.db',
      'C:/Projects/FBM_GAME/data/fbm_core.db',
      'C:\\Projects\\FBM_GAME\\data\\fbm_core.db',
    ];

    for (const url of dangerousUrls) {
      assert.strictEqual(isCoreDatabase(url), true, `Must detect core DB: ${url}`);
      assert.throws(
        () => {
          assertDatabaseAccessAllowed(url, 'unit-test-blocked-url');
        },
        (err: any) => {
          return err.message.includes('[DatabaseSecurityGuard] Core Database Protected');
        },
        `Must throw Core Database Protected error for: ${url}`
      );
    }
  });

  await t.test('3. Test DB Allowed: Allows connection to isolated test database paths', () => {
    const validTestUrls = [
      'file:C:/Projects/FBM_GAME/data/fbm_test.db',
      'file:data/fbm_test.db',
      'file:data/fbm_test_worker_1.db',
      'file:data/fbm_test_suite_a.db',
    ];

    for (const url of validTestUrls) {
      assert.strictEqual(isCoreDatabase(url), false, `Should NOT flag as core: ${url}`);
      assert.doesNotThrow(() => {
        assertDatabaseAccessAllowed(url, 'unit-test-valid-url');
      }, `Must allow test URL: ${url}`);
    }
  });

  await t.test('4. Fast Test DB Preparation: Builds clean reference DB (< 10 MB, no 1.35 GB copy)', () => {
    const testUrl = prepareTestDatabase({ forceRebuild: true });
    assert.ok(/fbm_test.*\.db/.test(testUrl), `Expected URL to contain fbm_test*.db pattern, got: ${testUrl}`);

    const resolved = resolveDatabaseFilePath(testUrl)!;
    assert.ok(fs.existsSync(resolved), 'Test DB file must exist');

    const stat = fs.statSync(resolved);
    const sizeMb = stat.size / (1024 * 1024);
    assert.ok(sizeMb < 10, `Test DB must be < 10 MB (got ${sizeMb.toFixed(2)} MB), avoiding 1.35 GB file copy`);

    // Verify record counts in test DB
    const { DatabaseSync } = require('node:sqlite');
    const testDb = new DatabaseSync(resolved, { readOnly: true });

    const comps = testDb.prepare('SELECT COUNT(*) as c FROM Competition').get();
    const clubs = testDb.prepare('SELECT COUNT(*) as c FROM Club').get();
    const players = testDb.prepare('SELECT COUNT(*) as c FROM Player').get();
    const fixtures = testDb.prepare('SELECT COUNT(*) as c FROM Fixture').get();
    const saves = testDb.prepare('SELECT COUNT(*) as c FROM save_games').get();
    const preps = testDb.prepare('SELECT COUNT(*) as c FROM match_preparations').get();
    const sims = testDb.prepare('SELECT COUNT(*) as c FROM match_simulations').get();

    testDb.close();

    assert.strictEqual(Number(comps.c), 7, 'Must have 7 competitions');
    assert.strictEqual(Number(clubs.c), 119, 'Must have 119 clubs');
    assert.strictEqual(Number(players.c), 5067, 'Must have 5067 players');
    assert.strictEqual(Number(fixtures.c), 1354, 'Must have 1354 fixtures');
    assert.strictEqual(Number(saves.c), 0, 'Test DB must start with 0 save games');
    assert.strictEqual(Number(preps.c), 0, 'Test DB must start with 0 match preparations');
    assert.strictEqual(Number(sims.c), 0, 'Test DB must start with 0 match simulations');
  });

  await t.test('5. Concurrent Worker Isolation: Distinct databases, no state sharing, and selective cleanup', async () => {
    // 5.1 Initialize two distinct workers
    const urlAlpha = prepareTestDatabase({ workerId: 'worker_alpha', forceRebuild: true });
    const urlBeta = prepareTestDatabase({ workerId: 'worker_beta', forceRebuild: true });

    assert.notStrictEqual(urlAlpha, urlBeta, 'Worker Alpha and Worker Beta must receive different database URLs');
    assert.ok(urlAlpha.includes('fbm_test_worker_alpha.db'));
    assert.ok(urlBeta.includes('fbm_test_worker_beta.db'));

    const pathAlpha = resolveDatabaseFilePath(urlAlpha)!;
    const pathBeta = resolveDatabaseFilePath(urlBeta)!;
    assert.ok(fs.existsSync(pathAlpha), 'Worker Alpha database must exist');
    assert.ok(fs.existsSync(pathBeta), 'Worker Beta database must exist');

    // 5.2 Worker Alpha writes to its isolated DB
    const { DatabaseSync } = require('node:sqlite');
    const dbAlpha = new DatabaseSync(pathAlpha);
    dbAlpha.exec("INSERT INTO save_games (id, name, season, current_date, payload_json, version) VALUES ('alpha_save_1', 'Alpha Career', '2024/2025', '2024-08-17', '{}', 1)");
    dbAlpha.close();

    // 5.3 Worker Beta writes to its isolated DB
    const dbBeta = new DatabaseSync(pathBeta);
    dbBeta.exec("INSERT INTO save_games (id, name, season, current_date, payload_json, version) VALUES ('beta_save_1', 'Beta Career', '2024/2025', '2024-08-17', '{}', 1)");
    dbBeta.close();

    // 5.4 Verify Alpha CANNOT see Beta's record
    const verifyAlpha = new DatabaseSync(pathAlpha, { readOnly: true });
    const alphaRecords = verifyAlpha.prepare('SELECT id FROM save_games').all();
    verifyAlpha.close();
    assert.strictEqual(alphaRecords.length, 1);
    assert.strictEqual(alphaRecords[0].id, 'alpha_save_1');

    // 5.5 Verify Beta CANNOT see Alpha's record
    const verifyBeta = new DatabaseSync(pathBeta, { readOnly: true });
    const betaRecords = verifyBeta.prepare('SELECT id FROM save_games').all();
    verifyBeta.close();
    assert.strictEqual(betaRecords.length, 1);
    assert.strictEqual(betaRecords[0].id, 'beta_save_1');

    // 5.6 Selective Cleanup: Cleaning Worker Alpha does NOT delete Worker Beta
    cleanupTestDatabase('worker_alpha');
    assert.strictEqual(fs.existsSync(pathAlpha), false, 'Worker Alpha DB must be deleted');
    assert.strictEqual(fs.existsSync(pathBeta), true, 'Worker Beta DB must remain intact');

    // Cleanup Worker Beta
    cleanupTestDatabase('worker_beta');
    assert.strictEqual(fs.existsSync(pathBeta), false, 'Worker Beta DB must be deleted');

    // 5.7 Path Traversal Sanitization: Malicious worker IDs cannot escape directory
    const traversalUrl = prepareTestDatabase({ workerId: '../../etc/passwd', forceRebuild: true });
    assert.ok(!traversalUrl.includes('..'), 'Path traversal characters must be sanitized');
    assert.ok(traversalUrl.includes('fbm_test_______etc_passwd.db'));
    cleanupTestDatabase('../../etc/passwd');
  });

  await t.test('6. Schema & Migration Verification on Test DB: Integrity and FK checks pass', () => {
    const testUrl = prepareTestDatabase();
    const resolved = resolveDatabaseFilePath(testUrl)!;

    const { DatabaseSync } = require('node:sqlite');
    const testDb = new DatabaseSync(resolved);

    const integrity = testDb.prepare('PRAGMA integrity_check').all();
    assert.strictEqual(integrity[0].integrity_check, 'ok', 'PRAGMA integrity_check must be ok');

    const fks = testDb.prepare('PRAGMA foreign_key_check').all();
    assert.strictEqual(fks.length, 0, 'PRAGMA foreign_key_check must have 0 violations');

    testDb.close();
  });

  await t.test('7. Isolation Invariance: Test writes persist in test DB and leave core DB unchanged', async () => {
    prepareTestDatabase();
    const repo = new SqliteWorldRepository();

    const testSaveId = `test_stage1_isolation_${Date.now()}`;
    await repo.insertNewCareerWorld({
      id: testSaveId,
      name: 'Stage 1 Isolation Save',
      season: '2024/2025',
      currentDate: '2024-08-17',
      payloadJson: '{"test":true}',
    });

    // Verify it exists in test DB
    const loaded = await repo.loadWorldSnapshot(testSaveId);
    assert.ok(loaded, 'Must be retrievable from test DB');
    assert.strictEqual(loaded, '{"test":true}');

    // Verify core DB still has exactly 219 saves and identical hash
    const postCheck = getCoreDbHashAndCount();
    assert.strictEqual(postCheck.saveCount, EXPECTED_CORE_SAVES, 'Core DB must still have exactly 219 saves');
    assert.strictEqual(postCheck.hash, EXPECTED_CORE_HASH, 'Core DB hash must remain strictly identical');

    // Clean up test DB record
    await repo.deleteSaveGame(testSaveId);
    await repo.disconnect();
  });

  await t.test('8. Final Verification: Core DB hash and census invariance', () => {
    const finalCheck = getCoreDbHashAndCount();
    assert.strictEqual(finalCheck.hash, EXPECTED_CORE_HASH, 'Final Core DB SHA-256 must match pre-test baseline');
    assert.strictEqual(finalCheck.saveCount, EXPECTED_CORE_SAVES, 'Final Core DB save count must be 219');
  });
});
