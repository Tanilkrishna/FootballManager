import fs from 'node:fs';
import path from 'node:path';
import { FAILURE_CLASS, STATUS } from '../constants.mjs';
import { buildInventoryMarkdown, runInventoryAnalysis } from '../inventory/analyzer.mjs';

export function createInventoryCheck() {
  return {
    id: 'inventory',
    name: 'Automatic Implementation Inventory & Traceability',
    category: 'inventory',
    workspace: 'root',
    mandatory: true,
    timeoutMs: 60_000,
    async run(ctx) {
      const startedAt = new Date().toISOString();
      const startMs = Date.now();
      const { inventory, relationships, findings } = runInventoryAnalysis(ctx.repoRoot);

      fs.mkdirSync(ctx.outDir, { recursive: true });
      const invJsonPath = path.join(ctx.outDir, 'inventory.json');
      const invMdPath = path.join(ctx.outDir, 'inventory.md');
      const relJsonPath = path.join(ctx.outDir, 'relationships.json');
      const findJsonPath = path.join(ctx.outDir, 'findings.json');

      fs.writeFileSync(invJsonPath, JSON.stringify(inventory, null, 2), 'utf8');
      fs.writeFileSync(invMdPath, buildInventoryMarkdown(inventory, relationships, findings), 'utf8');
      fs.writeFileSync(relJsonPath, JSON.stringify(relationships, null, 2), 'utf8');
      fs.writeFileSync(findJsonPath, JSON.stringify(findings, null, 2), 'utf8');

      const logFile = path.join(ctx.outDir, 'logs', 'inventory.log');
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      fs.writeFileSync(logFile, JSON.stringify(inventory.totals, null, 2), 'utf8');

      const t = inventory.totals;
      return {
        id: 'inventory',
        name: 'Automatic Implementation Inventory & Traceability',
        category: 'inventory',
        workspace: 'root',
        mandatory: true,
        command: 'AST static inventory (TS + Prisma + Python + SQLite read-only)',
        startedAt,
        endedAt: new Date().toISOString(),
        durationMs: Date.now() - startMs,
        exitCode: 0,
        status: STATUS.PASS,
        failureClassification: FAILURE_CLASS.NONE,
        summary: `${t.productionTsFiles} prod files, ${t.implementationSymbols} symbols, ${t.apiHandlers} API handlers (${t.apiRouteFiles} files), ${t.frontendPages} pages, ${t.backendServices} services, ${findings.length} findings`,
        logFile,
        errors: [],
        data: {
          totals: t,
          artifacts: { invJsonPath, invMdPath, relJsonPath, findJsonPath },
          findingCounts: {
            confirmed: findings.filter((f) => f.severity === 'CONFIRMED').length,
            candidate: findings.filter((f) => f.severity === 'CANDIDATE').length,
            unresolved: findings.filter((f) => f.severity === 'UNRESOLVED').length,
          },
        },
      };
    },
  };
}
