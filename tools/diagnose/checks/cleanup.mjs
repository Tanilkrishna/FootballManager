import fs from 'node:fs';
import path from 'node:path';
import { FAILURE_CLASS, STATUS } from '../constants.mjs';

const PROTECTED_NAMES = new Set([
  'fbm_core.db',
  'fbm_core.db-wal',
  'fbm_core.db-shm',
  'fbm_demo.db',
  'fbm_demo.db-wal',
  'fbm_demo.db-shm',
  'fbm_enriched_v1.db',
  'fbm_enriched_v1.db-wal',
  'fbm_enriched_v1.db-shm',
]);

export function discoverCleanupTargets(repoRoot) {
  const dataDir = path.resolve(repoRoot, 'data');
  const realDataDir = fs.existsSync(dataDir) ? fs.realpathSync(dataDir) : dataDir;
  const targets = [];

  // Collect protected active checkpoint paths from diagnostic reports
  const protectedRealPaths = new Set();
  const reportsDir = path.resolve(repoRoot, 'tools', 'diagnose', '.reports');
  if (fs.existsSync(reportsDir)) {
    for (const runDir of fs.readdirSync(reportsDir, { withFileTypes: true })) {
      if (!runDir.isDirectory()) continue;
      const ckptPath = path.join(reportsDir, runDir.name, 'checkpoint-manifest.json');
      if (fs.existsSync(ckptPath)) {
        try {
          const ckpt = JSON.parse(fs.readFileSync(ckptPath, 'utf8'));
          if (ckpt.dbPath && fs.existsSync(ckpt.dbPath)) {
            protectedRealPaths.add(fs.realpathSync(ckpt.dbPath));
          }
        } catch {
          // ignore malformed manifest
        }
      }
    }
  }

  if (fs.existsSync(realDataDir)) {
    for (const entry of fs.readdirSync(realDataDir, { withFileTypes: true })) {
      if (entry.isSymbolicLink() || entry.isDirectory()) continue;
      if (PROTECTED_NAMES.has(entry.name)) continue;
      if (/^fbm_test_.*\.(db|db-wal|db-shm|db-journal)$/i.test(entry.name)) {
        const full = path.resolve(realDataDir, entry.name);
        const lstat = fs.lstatSync(full);
        if (lstat.isSymbolicLink()) continue;
        const realFull = fs.realpathSync(full);
        if (protectedRealPaths.has(realFull)) continue;
        if (!realFull.startsWith(realDataDir + path.sep)) continue;
        const stat = fs.statSync(realFull);
        targets.push({
          path: realFull,
          relativePath: path.relative(repoRoot, realFull),
          category: 'test-sqlite-artifact',
          owner: 'fbm-test-runner',
          bytes: stat.size,
        });
      }
    }
  }
  return targets;
}

export function createCleanupCheck(options = {}) {
  const execute = Boolean(options.execute);
  return {
    id: 'cleanup',
    name: 'Safe Diagnostic & Test Artifact Cleanup',
    category: 'maintenance',
    workspace: 'root',
    mandatory: false,
    timeoutMs: 60_000,
    async run(ctx) {
      const startedAt = new Date().toISOString();
      const targets = discoverCleanupTargets(ctx.repoRoot);
      const totalBytes = targets.reduce((acc, t) => acc + t.bytes, 0);
      let deletedCount = 0;
      let deletedBytes = 0;
      const errors = [];

      if (execute) {
        for (const t of targets) {
          if (PROTECTED_NAMES.has(path.basename(t.path))) {
            errors.push(`Safety block: refused to delete protected file ${t.relativePath}`);
            continue;
          }
          try {
            fs.unlinkSync(t.path);
            deletedCount += 1;
            deletedBytes += t.bytes;
          } catch (err) {
            errors.push(`Failed to delete ${t.relativePath}: ${err.message}`);
          }
        }
      }

      const endedAt = new Date().toISOString();
      return {
        id: 'cleanup',
        name: 'Safe Diagnostic & Test Artifact Cleanup',
        category: 'maintenance',
        workspace: 'root',
        mandatory: false,
        command: execute ? 'diagnose cleanup --execute' : 'diagnose cleanup --dry-run',
        startedAt,
        endedAt,
        durationMs: new Date(endedAt).getTime() - new Date(startedAt).getTime(),
        exitCode: errors.length === 0 ? 0 : 1,
        status: errors.length === 0 ? STATUS.PASS : STATUS.WARNING,
        failureClassification: errors.length === 0 ? FAILURE_CLASS.NONE : FAILURE_CLASS.ENVIRONMENT_ERROR,
        summary: execute
          ? `Deleted ${deletedCount}/${targets.length} test DB artifacts (${(deletedBytes / (1024 * 1024)).toFixed(2)} MiB freed); protected DBs untouched`
          : `Dry-run: found ${targets.length} test DB artifacts (${(totalBytes / (1024 * 1024)).toFixed(2)} MiB). Pass --execute to delete.`,
        logFile: null,
        errors,
        data: {
          mode: execute ? 'execute' : 'dry-run',
          candidatesCount: targets.length,
          candidatesBytes: totalBytes,
          deletedCount,
          deletedBytes,
        },
      };
    },
  };
}
