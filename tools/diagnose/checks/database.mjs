import fs from 'node:fs';
import path from 'node:path';
import { FAILURE_CLASS, STATUS } from '../constants.mjs';
import { formatBytes } from '../resources.mjs';
import { measureExistingTestDbs, snapshotCoreDb } from '../safety.mjs';

export function createDatabaseCheck() {
  return {
    id: 'database',
    name: 'Core Database Integrity & Test DB Audit',
    category: 'database',
    workspace: '@fbm/db',
    mandatory: true,
    timeoutMs: 60_000,
    async run(ctx) {
      const startedAt = new Date().toISOString();
      const startMs = Date.now();
      const snap = snapshotCoreDb(ctx.repoRoot);
      const testDbs = measureExistingTestDbs(ctx.repoRoot);

      const logFile = path.join(ctx.outDir, 'logs', 'database.log');
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      fs.writeFileSync(logFile, JSON.stringify({ coreDb: snap, testDbs }, null, 2), 'utf8');

      const errors = [];
      if (!snap.exists) errors.push('Core database data/fbm_core.db is missing.');
      if (snap.exists && snap.integrityCheck !== 'ok') {
        errors.push(`PRAGMA integrity_check returned: ${snap.integrityCheck}`);
      }
      if (snap.exists && snap.foreignKeyViolations !== 0) {
        errors.push(`PRAGMA foreign_key_check found ${snap.foreignKeyViolations} violations.`);
      }

      const ok = errors.length === 0;
      const status = !ok ? STATUS.FAIL : testDbs.count > 0 ? STATUS.WARNING : STATUS.PASS;

      return {
        id: 'database',
        name: 'Core Database Integrity & Test DB Audit',
        category: 'database',
        workspace: '@fbm/db',
        mandatory: true,
        command: 'PRAGMA integrity_check / PRAGMA foreign_key_check (read-only)',
        startedAt,
        endedAt: new Date().toISOString(),
        durationMs: Date.now() - startMs,
        exitCode: ok ? 0 : 1,
        status,
        failureClassification: ok ? FAILURE_CLASS.NONE : FAILURE_CLASS.IMPLEMENTATION_FAILURE,
        summary: ok
          ? `Core DB ok (${snap.careerSaveCount} saves, ${formatBytes(snap.sizeBytes)}); ${testDbs.count} existing test DBs (${formatBytes(testDbs.totalSizeBytes)})`
          : errors.join('; '),
        logFile,
        errors,
        data: { coreDb: snap, testDbs },
      };
    },
  };
}
