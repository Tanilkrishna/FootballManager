import path from 'node:path';
import { FAILURE_CLASS, STATUS } from '../constants.mjs';
import { runCommandCheck } from '../runner.mjs';

export function createLintCheck() {
  return {
    id: 'lint',
    name: 'Workspace Lint Check',
    category: 'static',
    workspace: 'root',
    mandatory: true,
    timeoutMs: 60_000,
    async run(ctx) {
      const logFile = path.join(ctx.outDir, 'logs', 'lint.log');
      const res = await runCommandCheck({
        command: 'pnpm',
        args: ['lint'],
        cwd: ctx.repoRoot,
        timeoutMs: 60_000,
        logFile,
        signal: ctx.signal,
      });

      const ok = res.exitCode === 0 && !res.timedOut && !res.interrupted;
      const isUnconfigured = /How would you like to configure ESLint/i.test(res.tailOutput);

      return {
        id: 'lint',
        name: 'Workspace Lint Check',
        category: 'static',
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
          : isUnconfigured
            ? FAILURE_CLASS.CONFIG_ERROR
            : FAILURE_CLASS.IMPLEMENTATION_FAILURE,
        summary: ok
          ? 'Lint passed'
          : isUnconfigured
            ? 'ESLint is not configured in @fbm/web (non-interactive failure)'
            : `Lint failed (exit ${res.exitCode})`,
        logFile,
        errors: ok
          ? []
          : isUnconfigured
            ? ['next lint prompted for interactive ESLint configuration (no .eslintrc* present).']
            : res.tailOutput.split(/\r?\n/).filter(Boolean).slice(-15),
      };
    },
  };
}
