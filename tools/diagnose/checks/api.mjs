import fs from 'node:fs';
import path from 'node:path';
import { FAILURE_CLASS, STATUS } from '../constants.mjs';
import { discoverApiHandlers, runApiScenarios } from '../runtime/api-scenarios.mjs';
import { prepareIsolatedRuntimeDb, startIsolatedNextServer } from '../runtime/server.mjs';
import { inspectSqliteSchema, reconcilePrismaModels } from './db-runtime.mjs';

export function createApiRuntimeCheck() {
  return {
    id: 'api-runtime',
    name: 'Isolated API & Database Runtime Diagnostics',
    category: 'api',
    workspace: '@fbm/web',
    mandatory: true,
    timeoutMs: 300_000,
    async run(ctx) {
      const startedAt = new Date().toISOString();
      const startMs = Date.now();
      const domain = ctx.apiDomain || 'all';
      const seed = ctx.seed ?? 1337;
      const workerId = `diag_api_${Date.now()}`;

      const handlers = discoverApiHandlers(ctx.repoRoot);
      const { dbUrl, dbPath } = await prepareIsolatedRuntimeDb(ctx.repoRoot, workerId, ctx.tracker);
      const serverLog = path.join(ctx.outDir, 'logs', 'next-server.log');

      let server = null;
      try {
        server = await startIsolatedNextServer({ repoRoot: ctx.repoRoot, dbUrl, logFile: serverLog });
        const result = await runApiScenarios({ server, dbPath, handlers, domain, seed });
        const dbSchema = inspectSqliteSchema(dbPath);
        const reconciliation = reconcilePrismaModels(ctx.repoRoot, dbSchema.tables);

        fs.mkdirSync(ctx.outDir, { recursive: true });
        fs.writeFileSync(path.join(ctx.outDir, 'api-results.json'), JSON.stringify({ endpoints: result.endpoints, unsupportedMethodProbes: result.unsupportedMethodProbes }, null, 2), 'utf8');
        fs.writeFileSync(path.join(ctx.outDir, 'api-coverage.json'), JSON.stringify(result.summary, null, 2), 'utf8');
        fs.writeFileSync(path.join(ctx.outDir, 'runtime-findings.json'), JSON.stringify(result.findings, null, 2), 'utf8');
        fs.writeFileSync(path.join(ctx.outDir, 'performance.json'), JSON.stringify({ startupMs: server.startupMs, requests: result.perfRecords }, null, 2), 'utf8');
        fs.writeFileSync(path.join(ctx.outDir, 'database-results.json'), JSON.stringify({ dbPath, dbSchema, reconciliation, getSideEffects: result.getSideEffects }, null, 2), 'utf8');

        const logFile = path.join(ctx.outDir, 'logs', 'api-runtime.log');
        fs.writeFileSync(logFile, JSON.stringify({ summary: result.summary, getSideEffects: result.getSideEffects, findingsCount: result.findings.length }, null, 2), 'utf8');

        const defects = result.findings.filter((f) => f.classification === 'CONFIRMED_RUNTIME_DEFECT' || f.classification === 'RESPONSE_CONTRACT_MISMATCH' || f.classification === 'PERSISTENCE_FAILURE');
        const ok = defects.length === 0 && dbSchema.integrity === 'ok' && dbSchema.fkViolations === 0;

        return {
          id: 'api-runtime',
          name: 'Isolated API & Database Runtime Diagnostics',
          category: 'api',
          workspace: '@fbm/web',
          mandatory: true,
          command: `pnpm diagnose:api --domain ${domain} --seed ${seed}`,
          startedAt,
          endedAt: new Date().toISOString(),
          durationMs: Date.now() - startMs,
          exitCode: ok ? 0 : 1,
          status: ok ? STATUS.PASS : STATUS.FAIL,
          failureClassification: ok ? FAILURE_CLASS.NONE : FAILURE_CLASS.IMPLEMENTATION_FAILURE,
          summary: `Executed ${result.summary.executed}/${result.summary.discovered} handlers (${result.summary.behaviorVerified} behavior-verified, ${result.summary.persistenceVerified} persistence-verified, ${result.summary.blocked} blocked, ${defects.length} defects, startup ${server.startupMs}ms)`,
          logFile,
          errors: defects.slice(0, 15).map((d) => `${d.endpointId}: ${d.actualBehavior}`),
          data: { summary: result.summary, getSideEffects: result.getSideEffects, startupMs: server.startupMs },
        };
      } finally {
        if (server) await server.stop();
      }
    },
  };
}
