import fs from 'node:fs';
import path from 'node:path';
import { FAILURE_CLASS, STATUS } from '../constants.mjs';
import { runCommandCheck } from '../runner.mjs';

export function createEnvironmentCheck() {
  return {
    id: 'environment',
    name: 'Environment & Git Baseline',
    category: 'environment',
    workspace: 'root',
    mandatory: true,
    timeoutMs: 30_000,
    async run(ctx) {
      const startedAt = new Date().toISOString();
      const startMs = Date.now();
      const logDir = path.join(ctx.outDir, 'logs');

      const [pnpmRes, tscRes, headRes, branchRes, statusRes] = await Promise.all([
        runCommandCheck({ command: 'pnpm', args: ['--version'], cwd: ctx.repoRoot, timeoutMs: 10_000, signal: ctx.signal }),
        runCommandCheck({ command: 'pnpm', args: ['exec', 'tsc', '--version'], cwd: ctx.repoRoot, timeoutMs: 10_000, signal: ctx.signal }),
        runCommandCheck({ command: 'git', args: ['rev-parse', 'HEAD'], cwd: ctx.repoRoot, timeoutMs: 10_000, signal: ctx.signal }),
        runCommandCheck({ command: 'git', args: ['branch', '--show-current'], cwd: ctx.repoRoot, timeoutMs: 10_000, signal: ctx.signal }),
        runCommandCheck({ command: 'git', args: ['status', '--porcelain'], cwd: ctx.repoRoot, timeoutMs: 10_000, signal: ctx.signal }),
      ]);

      const gitLines = statusRes.tailOutput
        .split(/\r?\n/)
        .map((l) => l.trimEnd())
        .filter(Boolean);

      const envInfo = {
        nodeVersion: process.version,
        pnpmVersion: pnpmRes.tailOutput.trim(),
        tscVersion: tscRes.tailOutput.trim(),
        gitHead: headRes.tailOutput.trim(),
        gitBranch: branchRes.tailOutput.trim(),
        gitStatusCount: gitLines.length,
        gitPorcelain: gitLines,
      };
      ctx.envInfo = envInfo;

      const logFile = path.join(logDir, 'environment.log');
      fs.mkdirSync(logDir, { recursive: true });
      fs.writeFileSync(logFile, JSON.stringify(envInfo, null, 2), 'utf8');

      return {
        id: 'environment',
        name: 'Environment & Git Baseline',
        category: 'environment',
        workspace: 'root',
        mandatory: true,
        command: 'node -v / pnpm -v / tsc -v / git status --porcelain',
        startedAt,
        endedAt: new Date().toISOString(),
        durationMs: Date.now() - startMs,
        exitCode: 0,
        status: STATUS.PASS,
        failureClassification: FAILURE_CLASS.NONE,
        summary: `Node ${envInfo.nodeVersion}, pnpm ${envInfo.pnpmVersion}, ${envInfo.gitBranch}@${envInfo.gitHead.slice(0, 7)} (${envInfo.gitStatusCount} dirty entries)`,
        logFile,
        errors: [],
        data: envInfo,
      };
    },
  };
}
