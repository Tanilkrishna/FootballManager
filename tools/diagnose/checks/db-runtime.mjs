import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { FAILURE_CLASS, STATUS } from '../constants.mjs';
import { prepareIsolatedRuntimeDb } from '../runtime/server.mjs';

export function inspectSqliteSchema(dbPath) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all()
      .map((r) => r.name);
    const details = {};
    for (const tbl of tables) {
      const cols = db.prepare(`PRAGMA table_info("${tbl}")`).all();
      const idx = db.prepare(`PRAGMA index_list("${tbl}")`).all();
      const fks = db.prepare(`PRAGMA foreign_key_list("${tbl}")`).all();
      details[tbl] = {
        columns: cols.map((c) => ({ name: c.name, type: c.type, notnull: Boolean(c.notnull), pk: Boolean(c.pk) })),
        indexes: idx.map((i) => ({ name: i.name, unique: Boolean(i.unique) })),
        foreignKeys: fks.map((f) => ({ table: f.table, from: f.from, to: f.to })),
      };
    }
    const integrity = db.prepare('PRAGMA integrity_check').all()?.[0]?.integrity_check ?? 'unknown';
    const fkViolations = db.prepare('PRAGMA foreign_key_check').all().length;
    return { tables, details, integrity, fkViolations };
  } finally {
    db.close();
  }
}

export function reconcilePrismaModels(repoRoot, runtimeTables) {
  const schemaPath = path.join(repoRoot, 'packages/db/prisma/schema.prisma');
  const content = fs.existsSync(schemaPath) ? fs.readFileSync(schemaPath, 'utf8') : '';
  const prismaModels = Array.from(content.matchAll(/model\s+([A-Za-z0-9_]+)\s*\{/g)).map((m) => m[1]);
  const prismaSet = new Set(prismaModels);
  const runtimeOnlyTables = runtimeTables.filter((t) => !prismaSet.has(t));
  return { prismaModels, runtimeTables, runtimeOnlyTables };
}

export function createDbRuntimeCheck() {
  return {
    id: 'db-runtime',
    name: 'Isolated Runtime Database Schema & Integrity Check',
    category: 'database',
    workspace: '@fbm/db',
    mandatory: true,
    timeoutMs: 90_000,
    async run(ctx) {
      const startedAt = new Date().toISOString();
      const startMs = Date.now();
      const workerId = `diag_dbrt_${Date.now()}`;
      const { dbPath } = await prepareIsolatedRuntimeDb(ctx.repoRoot, workerId, ctx.tracker);
      const schemaInfo = inspectSqliteSchema(dbPath);
      const reconciliation = reconcilePrismaModels(ctx.repoRoot, schemaInfo.tables);

      const outPath = path.join(ctx.outDir, 'database-results.json');
      fs.mkdirSync(ctx.outDir, { recursive: true });
      const payload = { dbPath, schemaInfo, reconciliation };
      fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');

      const logFile = path.join(ctx.outDir, 'logs', 'db-runtime.log');
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      fs.writeFileSync(logFile, JSON.stringify({ integrity: schemaInfo.integrity, fkViolations: schemaInfo.fkViolations, reconciliation }, null, 2), 'utf8');

      const ok = schemaInfo.integrity === 'ok' && schemaInfo.fkViolations === 0;
      return {
        id: 'db-runtime',
        name: 'Isolated Runtime Database Schema & Integrity Check',
        category: 'database',
        workspace: '@fbm/db',
        mandatory: true,
        command: 'prepareTestDatabase + PRAGMA schema/integrity/fk inspection',
        startedAt,
        endedAt: new Date().toISOString(),
        durationMs: Date.now() - startMs,
        exitCode: ok ? 0 : 1,
        status: ok ? STATUS.PASS : STATUS.FAIL,
        failureClassification: ok ? FAILURE_CLASS.NONE : FAILURE_CLASS.IMPLEMENTATION_FAILURE,
        summary: `Runtime DB ok (${schemaInfo.tables.length} tables, ${reconciliation.prismaModels.length} Prisma models, ${reconciliation.runtimeOnlyTables.length} runtime-only tables)`,
        logFile,
        errors: ok ? [] : [`integrity=${schemaInfo.integrity}, fkViolations=${schemaInfo.fkViolations}`],
        data: { outPath, reconciliation },
      };
    },
  };
}
