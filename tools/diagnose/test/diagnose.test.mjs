import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { EXIT_CODE, STATUS } from '../constants.mjs';
import { CheckRegistry } from '../registry.mjs';
import { aggregateVerdict, writeReports } from '../reporting.mjs';
import { redactSecrets, runCommandCheck } from '../runner.mjs';
import {
  assertIsolatedDatabase,
  isProtectedCoreDb,
  TempArtifactTracker,
  verifyCoreDbUnchanged,
} from '../safety.mjs';

test('1. Runner executes successful command and captures output to logFile', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fbm-diag-test-'));
  try {
    const logFile = path.join(tmpDir, 'ok.log');
    const res = await runCommandCheck({
      command: 'node',
      args: ['-e', 'console.log("hello-diagnose")'],
      logFile,
      timeoutMs: 10_000,
    });
    assert.equal(res.exitCode, 0);
    assert.equal(res.timedOut, false);
    assert.match(res.tailOutput, /hello-diagnose/);
    assert.match(fs.readFileSync(logFile, 'utf8'), /hello-diagnose/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('2. Runner captures failed command exit code without throwing', async () => {
  const res = await runCommandCheck({
    command: 'node',
    args: ['-e', 'console.error("boom"); process.exit(42)'],
    timeoutMs: 10_000,
  });
  assert.equal(res.exitCode, 42);
  assert.equal(res.timedOut, false);
  assert.match(res.tailOutput, /boom/);
});

test('3. Runner enforces timeout and terminates child process', async () => {
  const res = await runCommandCheck({
    command: 'node',
    args: ['-e', 'setTimeout(() => {}, 10000)'],
    timeoutMs: 250,
  });
  assert.equal(res.timedOut, true);
});

test('4. Runner handles interrupted run via AbortSignal', async () => {
  const ac = new AbortController();
  setTimeout(() => ac.abort(), 150);
  const res = await runCommandCheck({
    command: 'node',
    args: ['-e', 'setTimeout(() => {}, 10000)'],
    timeoutMs: 10_000,
    signal: ac.signal,
  });
  assert.equal(res.interrupted, true);
});

test('5. Secret redaction masks tokens and passwords', () => {
  const raw = 'Authorization: Bearer secret-jwt-123\nAPI_KEY=my-secret-key\npostgres://user:superpass@localhost:5432/db';
  const clean = redactSecrets(raw);
  assert.doesNotMatch(clean, /secret-jwt-123/);
  assert.doesNotMatch(clean, /my-secret-key/);
  assert.doesNotMatch(clean, /superpass/);
  assert.match(clean, /\[REDACTED\]/);
});

test('6. Database path protection blocks fbm_core.db across URL and Windows path formats', () => {
  const root = 'C:\\Projects\\FBM_GAME';
  assert.equal(isProtectedCoreDb('data/fbm_core.db', root), true);
  assert.equal(isProtectedCoreDb('file:./data/fbm_core.db', root), true);
  assert.equal(isProtectedCoreDb('file:///C:/Projects/FBM_GAME/data/fbm_core.db', root), true);
  assert.equal(isProtectedCoreDb('C:\\Projects\\FBM_GAME\\data\\fbm_core.db', root), true);
  assert.equal(isProtectedCoreDb('file:./data/fbm_test.db', root), false);

  assert.throws(() => assertIsolatedDatabase('file:./data/fbm_core.db', root), /Safety violation/);
  assert.throws(() => assertIsolatedDatabase('', root), /Missing DATABASE_URL/);
  assert.ok(assertIsolatedDatabase('file:./data/fbm_test_123.db', root).endsWith('fbm_test_123.db'));
});

test('7. TempArtifactTracker only removes tracked files and preserves on failure when configured', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fbm-diag-track-'));
  try {
    const tracked = path.join(tmpDir, 'owned.db');
    const untracked = path.join(tmpDir, 'existing_user.db');
    fs.writeFileSync(tracked, 'owned');
    fs.writeFileSync(untracked, 'keep');

    const tracker = new TempArtifactTracker('run-1');
    tracker.track(tracked);

    const preserved = tracker.cleanup({ preserveOnFailure: true, hasFailure: true });
    assert.equal(preserved.removed.length, 0);
    assert.equal(fs.existsSync(tracked), true);
    assert.equal(fs.existsSync(untracked), true);

    const cleaned = tracker.cleanup({ preserveOnFailure: true, hasFailure: false });
    assert.equal(cleaned.removed.length, 1);
    assert.equal(fs.existsSync(tracked), false);
    assert.equal(fs.existsSync(untracked), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('8. verifyCoreDbUnchanged detects hash or career save count changes', () => {
  const base = { exists: true, sha256: 'AAA', sizeBytes: 100, careerSaveCount: 219, integrityCheck: 'ok', foreignKeyViolations: 0 };
  assert.equal(verifyCoreDbUnchanged(base, { ...base }).ok, true);
  const tampered = verifyCoreDbUnchanged(base, { ...base, sha256: 'BBB', careerSaveCount: 220 });
  assert.equal(tampered.ok, false);
  assert.equal(tampered.violations.length, 2);
});

test('9. Verdict aggregation & report generation handle PASS, FAIL, BLOCKED, WARNING, and safetyViolation', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fbm-diag-rep-'));
  try {
    assert.equal(aggregateVerdict([{ status: STATUS.PASS }], { ok: true }).status, STATUS.PASS);
    assert.equal(aggregateVerdict([{ status: STATUS.WARNING }], { ok: true }).status, STATUS.WARNING);
    assert.equal(aggregateVerdict([{ status: STATUS.BLOCKED, mandatory: true }], { ok: true }).status, STATUS.FAIL);
    assert.equal(aggregateVerdict([{ status: STATUS.PASS }], { ok: false, violations: ['hash'] }).safetyViolation, true);

    const payload = {
      runId: 'diag-test',
      mode: 'quick',
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      totalDurationMs: 120,
      verdict: { status: STATUS.FAIL, safetyViolation: false },
      env: { nodeVersion: process.version, pnpmVersion: '12.18.0', tscVersion: '5.9.3', gitBranch: 'master', gitHead: 'abc', gitStatusCount: 1 },
      preDb: { sha256: 'AAA', careerSaveCount: 219 },
      postDb: { sha256: 'AAA', careerSaveCount: 219, integrityCheck: 'ok', foreignKeyViolations: 0 },
      safetyComparison: { ok: true, violations: [] },
      testDbStats: { count: 1, totalSizeBytes: 1024 },
      cleanupResult: { removed: [], preserved: [], errors: [] },
      results: [{ id: 'lint', name: 'Lint', status: STATUS.FAIL, failureClassification: 'CONFIG_ERROR', durationMs: 10, exitCode: 1, summary: 'No config', errors: ['Missing eslint'] }],
    };
    const paths = writeReports(tmpDir, payload);
    assert.equal(fs.existsSync(paths.jsonPath), true);
    assert.equal(fs.existsSync(paths.mdPath), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('10. CLI handles --help, --version, and invalid arguments with proper exit codes', async () => {
  const helpRes = await runCommandCheck({ command: 'node', args: ['tools/diagnose/cli.mjs', '--help'], timeoutMs: 10_000 });
  assert.equal(helpRes.exitCode, EXIT_CODE.OK);
  assert.match(helpRes.tailOutput, /FBM Diagnostic CLI/);

  const badRes = await runCommandCheck({ command: 'node', args: ['tools/diagnose/cli.mjs', '--bogus'], timeoutMs: 10_000 });
  assert.equal(badRes.exitCode, EXIT_CODE.CLI_ERROR);
});

test('11. Registry supports registering new checks and modes cleanly', () => {
  const reg = new CheckRegistry();
  reg.registerCheck({ id: 'custom', name: 'Custom', category: 'api', workspace: '@fbm/web', run: async () => ({}) });
  reg.registerMode('api', { description: 'API mode', checkIds: ['custom'] });
  assert.equal(reg.listChecks().length, 1);
  assert.deepEqual(reg.getMode('api').checkIds, ['custom']);
});

test('12. TempArtifactTracker cleans up SQLite WAL/SHM/journal sidecars when tracking a .db file', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fbm-diag-wal-'));
  try {
    const dbPath = path.join(tmpDir, 'owned.db');
    fs.writeFileSync(dbPath, 'db');
    fs.writeFileSync(`${dbPath}-wal`, 'wal');
    fs.writeFileSync(`${dbPath}-shm`, 'shm');
    fs.writeFileSync(`${dbPath}-journal`, 'jnl');

    const tracker = new TempArtifactTracker('run-wal');
    tracker.track(dbPath);
    const cleaned = tracker.cleanup({ preserveOnFailure: false, hasFailure: false });
    assert.equal(cleaned.removed.length, 4);
    assert.equal(fs.existsSync(dbPath), false);
    assert.equal(fs.existsSync(`${dbPath}-wal`), false);
    assert.equal(fs.existsSync(`${dbPath}-shm`), false);
    assert.equal(fs.existsSync(`${dbPath}-journal`), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('13. CLI --list exposes baseline mode with all expected checks', async () => {
  const res = await runCommandCheck({ command: 'node', args: ['tools/diagnose/cli.mjs', '--list'], timeoutMs: 10_000 });
  assert.equal(res.exitCode, EXIT_CODE.OK);
  const jsonStart = res.tailOutput.indexOf('{');
  assert.notEqual(jsonStart, -1);
  const parsed = JSON.parse(res.tailOutput.slice(jsonStart));
  const baseline = parsed.modes.find((m) => m.name === 'baseline');
  assert.ok(baseline);
  assert.ok(baseline.checkIds.includes('engine-supplemental-tests'));
  assert.ok(baseline.checkIds.includes('engine-coverage'));
});
