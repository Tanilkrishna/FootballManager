import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FAILURE_CLASS, STATUS } from '../constants.mjs';
import { runCommandCheck } from '../runner.mjs';
import { assertIsolatedDatabase } from '../safety.mjs';

export function parseTapSummary(text) {
  const getNum = (key) => {
    const m = text.match(new RegExp(`^# ${key} (\\d+)`, 'm'));
    return m ? Number(m[1]) : null;
  };
  return {
    tests: getNum('tests'),
    pass: getNum('pass'),
    fail: getNum('fail'),
    skipped: getNum('skipped'),
  };
}

function readLogOrTail(logFile, tailOutput) {
  if (logFile && fs.existsSync(logFile)) {
    return fs.readFileSync(logFile, 'utf8');
  }
  return tailOutput || '';
}

export function discoverOmittedEngineTests(repoRoot) {
  const pkgPath = path.join(repoRoot, 'packages/engine/package.json');
  const testDir = path.join(repoRoot, 'packages/engine/test');
  if (!fs.existsSync(pkgPath) || !fs.existsSync(testDir)) return { configured: [], omitted: [] };

  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const script = pkg?.scripts?.test || '';
  const configured = Array.from(script.matchAll(/test\/([A-Za-z0-9_.-]+\.test\.ts)/g)).map((m) => m[1]);
  const configuredSet = new Set(configured);

  const allTestFiles = fs
    .readdirSync(testDir)
    .filter((f) => f.endsWith('.test.ts'))
    .sort();
  const omitted = allTestFiles.filter((f) => !configuredSet.has(f));
  return { configured, omitted };
}

function readEnvTestDatabaseUrl(repoRoot) {
  const envTestPath = path.join(repoRoot, '.env.test');
  if (!fs.existsSync(envTestPath)) return null;
  const content = fs.readFileSync(envTestPath, 'utf8');
  const match = content.match(/^DATABASE_URL\s*=\s*"?([^"\r\n]+)"?/m);
  return match ? match[1].trim() : null;
}

export function createEngineTestsCheck() {
  return {
    id: 'engine-tests',
    name: 'Engine Configured Tests',
    category: 'test',
    workspace: '@fbm/engine',
    mandatory: true,
    timeoutMs: 300_000,
    async run(ctx) {
      const logFile = path.join(ctx.outDir, 'logs', 'engine-tests.log');
      const discovery = discoverOmittedEngineTests(ctx.repoRoot);
      const res = await runCommandCheck({
        command: 'pnpm',
        args: ['--filter', '@fbm/engine', 'run', 'test'],
        cwd: ctx.repoRoot,
        timeoutMs: 300_000,
        logFile,
        signal: ctx.signal,
      });

      const fullText = readLogOrTail(logFile, res.tailOutput);
      const counts = parseTapSummary(fullText);
      const ok = res.exitCode === 0 && !res.timedOut && !res.interrupted;
      const status = !ok
        ? STATUS.FAIL
        : discovery.omitted.length > 0
          ? STATUS.WARNING
          : STATUS.PASS;

      return {
        id: 'engine-tests',
        name: 'Engine Configured Tests',
        category: 'test',
        workspace: '@fbm/engine',
        mandatory: true,
        command: res.command,
        startedAt: res.startedAt,
        endedAt: res.endedAt,
        durationMs: res.durationMs,
        exitCode: res.exitCode,
        status,
        failureClassification: ok
          ? FAILURE_CLASS.NONE
          : res.timedOut
            ? FAILURE_CLASS.TIMEOUT
            : res.interrupted
              ? FAILURE_CLASS.INTERRUPTED
              : FAILURE_CLASS.TEST_FAILURE,
        summary: ok
          ? `Passed ${counts.pass ?? '?'}/${counts.tests ?? '?'}; ${discovery.omitted.length} omitted test files (${discovery.omitted.join(', ') || 'none'})`
          : res.timedOut
            ? `Timed out after 300s (exit ${res.exitCode})`
            : `Failed (${counts.fail ?? '?'} failures, exit ${res.exitCode})`,
        logFile,
        testCounts: counts,
        errors: ok ? [] : extractTapFailures(fullText),
        data: { omittedTestFiles: discovery.omitted },
      };
    },
  };
}

export function createEngineSupplementalTestsCheck() {
  return {
    id: 'engine-supplemental-tests',
    name: 'Engine Supplemental (Omitted) Tests',
    category: 'test',
    workspace: '@fbm/engine',
    mandatory: true,
    timeoutMs: 600_000,
    async run(ctx) {
      const startedAt = new Date().toISOString();
      const { omitted } = discoverOmittedEngineTests(ctx.repoRoot);
      if (omitted.length === 0) {
        return {
          id: 'engine-supplemental-tests',
          name: 'Engine Supplemental (Omitted) Tests',
          category: 'test',
          workspace: '@fbm/engine',
          mandatory: true,
          command: 'none',
          startedAt,
          endedAt: new Date().toISOString(),
          durationMs: 0,
          exitCode: 0,
          status: STATUS.NOT_APPLICABLE,
          failureClassification: FAILURE_CLASS.NONE,
          summary: 'No omitted engine test files found',
          logFile: null,
          errors: [],
        };
      }

      const engineDir = path.join(ctx.repoRoot, 'packages/engine');
      const logFile = path.join(ctx.outDir, 'logs', 'engine-supplemental-tests.log');
      const concurrencyArgs = ctx.testConcurrency ? [`--test-concurrency=${ctx.testConcurrency}`] : [];
      const testArgs = ['--test', '--experimental-strip-types', ...concurrencyArgs, ...omitted.map((f) => `test/${f}`)];

      const res = await runCommandCheck({
        command: 'node',
        args: testArgs,
        cwd: engineDir,
        timeoutMs: 600_000,
        logFile,
        signal: ctx.signal,
      });

      const fullText = readLogOrTail(logFile, res.tailOutput);
      const counts = parseTapSummary(fullText);
      const ok = res.exitCode === 0 && !res.timedOut && !res.interrupted;

      return {
        id: 'engine-supplemental-tests',
        name: 'Engine Supplemental (Omitted) Tests',
        category: 'test',
        workspace: '@fbm/engine',
        mandatory: true,
        command: res.command,
        startedAt: res.startedAt,
        endedAt: res.endedAt,
        durationMs: res.durationMs,
        exitCode: res.exitCode,
        status: ok ? STATUS.PASS : STATUS.FAIL,
        failureClassification: ok ? FAILURE_CLASS.NONE : FAILURE_CLASS.TEST_FAILURE,
        summary: ok
          ? `Passed ${counts.pass ?? '?'}/${counts.tests ?? '?'} across ${omitted.length} supplemental files (${omitted.join(', ')})`
          : `Failed ${counts.fail ?? '?'} of ${counts.tests ?? '?'} supplemental tests (exit ${res.exitCode})`,
        logFile,
        testCounts: counts,
        errors: ok ? [] : extractTapFailures(fullText),
        data: { supplementalFiles: omitted },
      };
    },
  };
}

export function createWebTestsCheck() {
  return {
    id: 'web-tests',
    name: 'Web Backend & Browser E2E Tests',
    category: 'test',
    workspace: '@fbm/web',
    mandatory: true,
    timeoutMs: 1_800_000,
    async run(ctx) {
      const startedAt = new Date().toISOString();
      const dbUrl = readEnvTestDatabaseUrl(ctx.repoRoot);
      try {
        assertIsolatedDatabase(dbUrl, ctx.repoRoot);
      } catch (err) {
        return {
          id: 'web-tests',
          name: 'Web Backend & Browser E2E Tests',
          category: 'test',
          workspace: '@fbm/web',
          mandatory: true,
          command: 'pnpm --filter @fbm/web run test',
          startedAt,
          endedAt: new Date().toISOString(),
          durationMs: 0,
          exitCode: null,
          status: STATUS.BLOCKED,
          failureClassification: FAILURE_CLASS.SAFETY_BLOCK,
          summary: `Blocked: ${err.message}`,
          logFile: null,
          errors: [err.message],
        };
      }

      const webDir = path.join(ctx.repoRoot, 'apps/web');
      const webTestDir = path.join(webDir, 'test');
      const testFiles = fs
        .readdirSync(webTestDir)
        .filter((f) => f.endsWith('.test.ts'))
        .sort();

      const logFile = path.join(ctx.outDir, 'logs', 'web-tests.log');
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      fs.writeFileSync(logFile, '', 'utf8');

      let totalTests = 0;
      let totalPass = 0;
      let totalFail = 0;
      let totalSkipped = 0;
      let timedOutCount = 0;
      const failedFiles = [];
      const errors = [];
      let totalDurationMs = 0;

      for (let i = 0; i < testFiles.length; i++) {
        const f = testFiles[i];
        const perFileLog = path.join(ctx.outDir, 'logs', `web-test-${f}.log`);
        const res = await runCommandCheck({
          command: 'node',
          args: ['--env-file=.env.test', '--test', '--experimental-strip-types', `test/${f}`],
          cwd: webDir,
          timeoutMs: 420_000,
          logFile: perFileLog,
          signal: ctx.signal,
        });

        totalDurationMs += res.durationMs;
        const text = readLogOrTail(perFileLog, res.tailOutput);
        fs.appendFileSync(logFile, `\n=== [${i + 1}/${testFiles.length}] test/${f} (exit=${res.exitCode}, ${res.durationMs}ms) ===\n${text}\n`, 'utf8');

        const c = parseTapSummary(text);
        totalTests += c.tests ?? 0;
        totalPass += c.pass ?? 0;
        totalFail += c.fail ?? 0;
        totalSkipped += c.skipped ?? 0;

        if (res.timedOut) {
          timedOutCount++;
          failedFiles.push(`${f} (TIMEOUT)`);
          errors.push(`test/${f}: Timed out after 420s`);
        } else if (res.exitCode !== 0 || res.interrupted) {
          failedFiles.push(f);
          const fileErrs = extractTapFailures(text);
          errors.push(...(fileErrs.length > 0 ? fileErrs.map((e) => `${f}: ${e}`) : [`test/${f}: exited with code ${res.exitCode}`]));
        }
      }

      const ok = failedFiles.length === 0;
      const endedAt = new Date().toISOString();

      return {
        id: 'web-tests',
        name: 'Web Backend & Browser E2E Tests',
        category: 'test',
        workspace: '@fbm/web',
        mandatory: true,
        command: `sequential node --test across ${testFiles.length} files`,
        startedAt,
        endedAt,
        durationMs: totalDurationMs,
        exitCode: ok ? 0 : 1,
        status: ok ? STATUS.PASS : STATUS.FAIL,
        failureClassification: ok
          ? FAILURE_CLASS.NONE
          : timedOutCount > 0
            ? FAILURE_CLASS.TIMEOUT
            : FAILURE_CLASS.TEST_FAILURE,
        summary: ok
          ? `Passed ${totalPass}/${totalTests} across ${testFiles.length} files`
          : `Failed ${failedFiles.length}/${testFiles.length} files (${failedFiles.join(', ')})`,
        logFile,
        testCounts: { tests: totalTests, pass: totalPass, fail: totalFail, skipped: totalSkipped },
        errors,
      };
    },
  };
}

export function createPythonTestsCheck() {
  return {
    id: 'python-tests',
    name: 'Python Pipeline Isolated Tests',
    category: 'test',
    workspace: 'apps/pipeline',
    mandatory: true,
    timeoutMs: 60_000,
    async run(ctx) {
      const logFile = path.join(ctx.outDir, 'logs', 'python-tests.log');
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fbm-py-test-'));
      const isolatedDbPath = path.join(tmpDir, 'fbm_pipeline_test.db');
      const coreDbPath = path.join(ctx.repoRoot, 'data', 'fbm_core.db');
      if (fs.existsSync(coreDbPath)) {
        fs.copyFileSync(coreDbPath, isolatedDbPath);
      }

      let res;
      try {
        res = await runCommandCheck({
          command: 'python',
          args: ['-m', 'pytest', 'apps/pipeline/tests/test_pipeline.py', '-v'],
          cwd: ctx.repoRoot,
          env: { SQLITE_DB_PATH: isolatedDbPath },
          timeoutMs: 60_000,
          logFile,
          signal: ctx.signal,
        });
      } finally {
        try {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        } catch {
          // best-effort temp cleanup
        }
      }

      const fullText = readLogOrTail(logFile, res.tailOutput);
      const passedMatch = fullText.match(/(\d+)\s+passed/);
      const deselectedMatch = fullText.match(/(\d+)\s+deselected/);
      const passed = passedMatch ? Number(passedMatch[1]) : null;
      const deselected = deselectedMatch ? Number(deselectedMatch[1]) : 0;

      const execOk = res.exitCode === 0 && !res.timedOut && !res.interrupted;
      const status = !execOk ? STATUS.FAIL : STATUS.PASS;

      return {
        id: 'python-tests',
        name: 'Python Pipeline Isolated Tests',
        category: 'test',
        workspace: 'apps/pipeline',
        mandatory: true,
        command: res.command,
        startedAt: res.startedAt,
        endedAt: res.endedAt,
        durationMs: res.durationMs,
        exitCode: res.exitCode,
        status,
        failureClassification: !execOk ? FAILURE_CLASS.TEST_FAILURE : FAILURE_CLASS.NONE,
        summary: execOk
          ? `All ${passed ?? '?'} Python pipeline tests passed in isolated temp DB (0 deselected)`
          : `Python tests failed (exit ${res.exitCode})`,
        logFile,
        testCounts: { tests: (passed ?? 0) + deselected, pass: passed, fail: execOk ? 0 : 1, skipped: deselected },
        errors: [],
      };
    },
  };
}

function extractTapFailures(text) {
  return text
    .split(/\r?\n/)
    .filter((l) => /^\s*not ok \d+/.test(l) || /error:|SessionVersionConflict|Transaction already closed|location:/i.test(l))
    .slice(0, 20);
}
