import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { inspectSqliteSchema, reconcilePrismaModels } from '../checks/db-runtime.mjs';
import { createScenarioTracker, discoverApiHandlers, runApiScenarios } from '../runtime/api-scenarios.mjs';
import { TempArtifactTracker } from '../safety.mjs';

test('1. TempArtifactTracker manifest rejects path traversal and protected core DB', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fbm-rt-man-'));
  try {
    const manifest = path.join(tmp, 'owned.manifest');
    const safeDb = path.join(tmp, 'data', 'fbm_test_owned.db');
    fs.mkdirSync(path.dirname(safeDb), { recursive: true });
    fs.writeFileSync(safeDb, 'db');

    fs.writeFileSync(
      manifest,
      [
        safeDb,
        path.join(tmp, 'data', 'fbm_core.db'),
        'C:\\Windows\\System32\\evil.db',
      ].join('\n'),
      'utf8'
    );

    const tracker = new TempArtifactTracker('run-man', manifest);
    const res = tracker.loadFromManifest(tmp);
    assert.equal(res.loaded, 1);
    assert.equal(res.rejected.length, 2);

    const cleaned = tracker.cleanup({ preserveOnFailure: false, hasFailure: false });
    assert.equal(cleaned.removed.length, 1);
    assert.equal(fs.existsSync(safeDb), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('2. inspectSqliteSchema and reconcilePrismaModels detect runtime-only tables', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fbm-rt-sql-'));
  try {
    const dbPath = path.join(tmp, 'test.db');
    const db = new DatabaseSync(dbPath);
    db.exec('CREATE TABLE Club (id TEXT PRIMARY KEY, name TEXT); CREATE TABLE save_games (id TEXT PRIMARY KEY);');
    db.close();

    const info = inspectSqliteSchema(dbPath);
    assert.deepEqual(info.tables, ['Club', 'save_games']);
    assert.equal(info.integrity, 'ok');
    assert.equal(info.fkViolations, 0);

    const rec = reconcilePrismaModels(process.cwd(), info.tables);
    assert.ok(rec.prismaModels.includes('Club'));
    assert.ok(rec.runtimeOnlyTables.includes('save_games'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3. discoverApiHandlers finds all 72 handlers and createScenarioTracker initializes DISCOVERED state', () => {
  const handlers = discoverApiHandlers(process.cwd());
  assert.equal(handlers.length, 72);
  const tracker = createScenarioTracker(handlers);
  assert.equal(tracker.size, 72);
  assert.equal(tracker.get('GET /api/clubs')?.state, 'DISCOVERED');
});

test('4. runApiScenarios distinguishes expected negative 404/409 from confirmed 500 defects', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fbm-rt-api-'));
  try {
    const dbPath = path.join(tmp, 'mock.db');
    const db = new DatabaseSync(dbPath);
    db.exec('CREATE TABLE save_games (id TEXT PRIMARY KEY, version INTEGER, updated_at TEXT, payload_json TEXT); CREATE TABLE match_preparations (career_id TEXT); CREATE TABLE match_simulations (career_id TEXT);');
    db.close();

    const mockServer = {
      startupMs: 100,
      async request(method, url) {
        if (method === 'DELETE' && url.startsWith('/api/careers/')) {
          return { status: 405, durationMs: 4, sizeBytes: 0, json: null, rawText: '' };
        }
        if (method === 'GET' && url.startsWith('/api/clubs?')) {
          return { status: 200, durationMs: 5, sizeBytes: 50, json: { clubs: [{ id: 'c1' }, { id: 'c2' }] }, rawText: '' };
        }
        if (method === 'GET' && url === '/api/clubs/c1') {
          return { status: 200, durationMs: 5, sizeBytes: 20, json: { club: { id: 'c1' } }, rawText: '' };
        }
        if (method === 'GET' && url === '/api/clubs/nonexistent_club_999') {
          return { status: 404, durationMs: 5, sizeBytes: 10, json: { error: 'Not found' }, rawText: '' };
        }
        if (method === 'POST' && url === '/api/careers') {
          return { status: 500, durationMs: 12, sizeBytes: 30, json: { error: 'Boom' }, rawText: 'Boom' };
        }
        return { status: 200, durationMs: 5, sizeBytes: 2, json: { saves: [] }, rawText: '{}' };
      },
    };

    const handlers = discoverApiHandlers(process.cwd());
    const result = await runApiScenarios({ server: mockServer, dbPath, handlers, domain: 'career', seed: 1337 });
    assert.ok(result.findings.some((f) => f.classification === 'EXPECTED_VALIDATION_REJECTION'));
    assert.ok(result.findings.some((f) => f.classification === 'CONFIRMED_RUNTIME_DEFECT'));
    assert.ok(result.summary.validInputScenarios >= 2);
    assert.ok(result.summary.negativeInputScenarios >= 1);
    assert.equal(result.summary.discovered, 72);
    // Negative-only endpoints do not count as behaviorVerified
    assert.ok(result.summary.behaviorVerified <= result.summary.executed);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
