import fs from 'node:fs';
import path from 'node:path';
import { FAILURE_CLASS, STATUS } from '../constants.mjs';
import { runCommandCheck } from '../runner.mjs';
import { discoverOmittedEngineTests, parseTapSummary } from './tests.mjs';

export function createEngineCoverageCheck() {
  return {
    id: 'engine-coverage',
    name: 'Engine Native Test Coverage',
    category: 'coverage',
    workspace: '@fbm/engine',
    mandatory: true,
    timeoutMs: 180_000,
    async run(ctx) {
      const engineDir = path.join(ctx.repoRoot, 'packages/engine');
      const { configured } = discoverOmittedEngineTests(ctx.repoRoot);
      const testArgs = configured.map((f) => `test/${f}`);
      const logFile = path.join(ctx.outDir, 'logs', 'engine-coverage.log');

      const res = await runCommandCheck({
        command: 'node',
        args: ['--test', '--experimental-test-coverage', '--experimental-strip-types', ...testArgs],
        cwd: engineDir,
        timeoutMs: 180_000,
        logFile,
        signal: ctx.signal,
      });

      const fullLog = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8') : res.tailOutput;
      const counts = parseTapSummary(fullLog);
      const allMatch = fullLog.match(/^#\s+all files\s+\|\s+([\d.]+)\s+\|\s+([\d.]+)\s+\|\s+([\d.]+)/m);
      const coverage = allMatch
        ? {
            linePct: Number(allMatch[1]),
            branchPct: Number(allMatch[2]),
            funcPct: Number(allMatch[3]),
          }
        : null;

      const zeroFuncModules = Array.from(
        fullLog.matchAll(/^#\s+([a-zA-Z0-9_-]+\.js)\s+\|\s+[\d.]+\s+\|\s+[\d.]+\s+\|\s+0\.00\b/gm)
      ).map((m) => m[1]);

      const ok = res.exitCode === 0 && !res.timedOut && !res.interrupted;
      const status = !ok
        ? STATUS.FAIL
        : zeroFuncModules.length > 0
          ? STATUS.WARNING
          : STATUS.PASS;

      return {
        id: 'engine-coverage',
        name: 'Engine Native Test Coverage',
        category: 'coverage',
        workspace: '@fbm/engine',
        mandatory: true,
        command: res.command,
        startedAt: res.startedAt,
        endedAt: res.endedAt,
        durationMs: res.durationMs,
        exitCode: res.exitCode,
        status,
        failureClassification: !ok
          ? FAILURE_CLASS.TEST_FAILURE
          : zeroFuncModules.length > 0
            ? FAILURE_CLASS.COVERAGE_GAP
            : FAILURE_CLASS.NONE,
        summary: coverage
          ? `Lines ${coverage.linePct}%, Branches ${coverage.branchPct}%, Funcs ${coverage.funcPct}% (${zeroFuncModules.length} modules at 0% funcs)`
          : `Coverage run completed (exit ${res.exitCode})`,
        logFile,
        testCounts: counts,
        coverage,
        errors: [],
        data: { zeroFuncModules },
      };
    },
  };
}
