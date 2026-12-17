import path from 'node:path';
import { FAILURE_CLASS, STATUS } from '../constants.mjs';
import { runCommandCheck } from '../runner.mjs';

export function createTypecheckCheck() {
  return {
    id: 'typecheck',
    name: 'Workspace TypeScript Check',
    category: 'static',
    workspace: '@fbm/db, @fbm/engine, @fbm/web',
    mandatory: true,
    timeoutMs: 120_000,
    async run(ctx) {
      const startedAt = new Date().toISOString();
      const startMs = Date.now();
      const targets = ['@fbm/db', '@fbm/engine', '@fbm/web'];
      const errors = [];
      let lastExit = 0;

      for (const pkg of targets) {
        const logFile = path.join(ctx.outDir, 'logs', `typecheck-${pkg.replace(/[^a-z0-9]/gi, '_')}.log`);
        const res = await runCommandCheck({
          command: 'pnpm',
          args: ['--filter', pkg, 'exec', 'tsc', '--noEmit'],
          cwd: ctx.repoRoot,
          timeoutMs: 60_000,
          logFile,
          signal: ctx.signal,
        });
        if (res.exitCode !== 0 || res.timedOut || res.interrupted) {
          lastExit = res.exitCode || 1;
          errors.push(`${pkg}: tsc --noEmit failed (exit ${lastExit})`);
        }
      }

      const ok = errors.length === 0;
      return {
        id: 'typecheck',
        name: 'Workspace TypeScript Check',
        category: 'static',
        workspace: '@fbm/db, @fbm/engine, @fbm/web',
        mandatory: true,
        command: 'pnpm --filter <pkg> exec tsc --noEmit',
        startedAt,
        endedAt: new Date().toISOString(),
        durationMs: Date.now() - startMs,
        exitCode: lastExit,
        status: ok ? STATUS.PASS : STATUS.FAIL,
        failureClassification: ok ? FAILURE_CLASS.NONE : FAILURE_CLASS.IMPLEMENTATION_FAILURE,
        summary: ok ? 'All 3 TypeScript workspaces passed typecheck' : errors.join('; '),
        logFile: path.join(ctx.outDir, 'logs'),
        errors,
      };
    },
  };
}
