import path from 'node:path';
import { FAILURE_CLASS, STATUS } from '../constants.mjs';
import { runCommandCheck } from '../runner.mjs';

export function createBuildCheck() {
  return {
    id: 'build',
    name: 'Monorepo Production Build',
    category: 'build',
    workspace: 'root',
    mandatory: true,
    timeoutMs: 180_000,
    async run(ctx) {
      const logFile = path.join(ctx.outDir, 'logs', 'build.log');
      const res = await runCommandCheck({
        command: 'pnpm',
        args: ['build'],
        cwd: ctx.repoRoot,
        timeoutMs: 180_000,
        logFile,
        signal: ctx.signal,
      });

      const ok = res.exitCode === 0 && !res.timedOut && !res.interrupted;
      return {
        id: 'build',
        name: 'Monorepo Production Build',
        category: 'build',
        workspace: 'root',
        mandatory: true,
        command: res.command,
        startedAt: res.startedAt,
        endedAt: res.endedAt,
        durationMs: res.durationMs,
        exitCode: res.exitCode,
        status: ok ? STATUS.PASS : STATUS.FAIL,
        failureClassification: ok
          ? FAILURE_CLASS.NONE
          : res.timedOut
            ? FAILURE_CLASS.TIMEOUT
            : FAILURE_CLASS.IMPLEMENTATION_FAILURE,
        summary: ok ? 'All workspace builds succeeded' : `Build failed (exit ${res.exitCode})`,
        logFile,
        errors: ok ? [] : extractErrorLines(res.tailOutput),
      };
    },
  };
}

function extractErrorLines(text) {
  return text
    .split(/\r?\n/)
    .filter((l) => /error|failed|ERR!/i.test(l))
    .slice(-15);
}
