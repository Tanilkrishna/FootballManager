import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function findRepoRoot(startDir = process.cwd()) {
  let current = path.resolve(startDir);
  for (let i = 0; i < 8; i++) {
    if (
      fs.existsSync(path.join(current, 'pnpm-workspace.yaml')) &&
      fs.existsSync(path.join(current, 'package.json'))
    ) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return path.resolve(startDir);
}

export function normalizeDbPath(dbUrlOrPath, repoRoot = findRepoRoot()) {
  if (!dbUrlOrPath || typeof dbUrlOrPath !== 'string') return null;
  let raw = dbUrlOrPath.trim();
  if (!raw) return null;

  if (raw.startsWith('file:')) {
    raw = raw.slice(5);
  }
  raw = raw.split('?')[0];

  if (raw.startsWith('///')) {
    raw = raw.slice(3);
  } else if (raw.startsWith('//')) {
    raw = raw.slice(2);
  }

  if (/^\/[A-Za-z]:/.test(raw)) {
    raw = raw.slice(1);
  }

  if (!path.isAbsolute(raw)) {
    const cleanRel = raw.replace(/^(\.\.[\/\\])+/, '').replace(/^\.[\/\\]/, '');
    const fromRoot = path.resolve(repoRoot, cleanRel);
    const fromCwd = path.resolve(process.cwd(), raw);
    return fs.existsSync(fromCwd) ? fromCwd : fromRoot;
  }

  return path.resolve(raw);
}

export function isProtectedCoreDb(dbUrlOrPath, repoRoot = findRepoRoot()) {
  const resolved = normalizeDbPath(dbUrlOrPath, repoRoot);
  if (!resolved) return false;

  const base = path.basename(resolved).toLowerCase();
  if (base === 'fbm_core.db' || base === 'fbm_core.sqlite' || base === 'fbm_core') {
    return true;
  }

  const corePath = path.resolve(repoRoot, 'data/fbm_core.db').toLowerCase();
  return resolved.toLowerCase() === corePath;
}

export function assertIsolatedDatabase(dbUrlOrPath, repoRoot = findRepoRoot()) {
  if (!dbUrlOrPath) {
    throw new Error('Missing DATABASE_URL: cannot verify database isolation.');
  }
  if (isProtectedCoreDb(dbUrlOrPath, repoRoot)) {
    throw new Error(`Safety violation: "${dbUrlOrPath}" resolves to protected core database.`);
  }
  return normalizeDbPath(dbUrlOrPath, repoRoot);
}

export function computeSha256(filePath) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  try {
    let bytesRead = 0;
    while ((bytesRead = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) {
      hash.update(buffer.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex').toUpperCase();
}

export function snapshotCoreDb(repoRoot = findRepoRoot()) {
  const corePath = path.resolve(repoRoot, 'data/fbm_core.db');
  if (!fs.existsSync(corePath)) {
    return {
      path: corePath,
      exists: false,
      sha256: null,
      sizeBytes: null,
      integrityCheck: 'missing',
      foreignKeyViolations: null,
      careerSaveCount: null,
    };
  }

  const stat = fs.statSync(corePath);
  const sha256 = computeSha256(corePath);
  const db = new DatabaseSync(corePath, { readOnly: true });
  try {
    const integrityRows = db.prepare('PRAGMA integrity_check').all();
    const fkRows = db.prepare('PRAGMA foreign_key_check').all();
    const hasSaveGames = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='save_games'")
      .get();
    const careerSaveCount = hasSaveGames
      ? db.prepare('SELECT count(*) as c FROM save_games').get()?.c ?? null
      : null;

    return {
      path: corePath,
      exists: true,
      sha256,
      sizeBytes: stat.size,
      integrityCheck: integrityRows?.[0]?.integrity_check ?? 'unknown',
      foreignKeyViolations: fkRows.length,
      careerSaveCount,
    };
  } finally {
    db.close();
  }
}

export function verifyCoreDbUnchanged(before, after) {
  const violations = [];
  if (!before || !after) {
    violations.push('Missing core database snapshot for comparison.');
    return { ok: false, violations };
  }
  if (before.exists !== after.exists) {
    violations.push(`Core DB existence changed (${before.exists} -> ${after.exists}).`);
  }
  if (before.sha256 !== after.sha256) {
    violations.push(`Core DB SHA-256 changed (${before.sha256} -> ${after.sha256}).`);
  }
  if (before.sizeBytes !== after.sizeBytes) {
    violations.push(`Core DB size changed (${before.sizeBytes} -> ${after.sizeBytes}).`);
  }
  if (before.careerSaveCount !== after.careerSaveCount) {
    violations.push(
      `Career save count changed (${before.careerSaveCount} -> ${after.careerSaveCount}).`
    );
  }
  if (after.exists && after.integrityCheck !== 'ok') {
    violations.push(`Core DB integrity_check failed: ${after.integrityCheck}`);
  }
  if (after.exists && after.foreignKeyViolations !== 0) {
    violations.push(`Core DB foreign_key_check found ${after.foreignKeyViolations} violations.`);
  }
  return { ok: violations.length === 0, violations };
}

export function measureExistingTestDbs(repoRoot = findRepoRoot()) {
  const dataDir = path.resolve(repoRoot, 'data');
  if (!fs.existsSync(dataDir)) {
    return { count: 0, totalSizeBytes: 0 };
  }
  let count = 0;
  let totalSizeBytes = 0;
  for (const entry of fs.readdirSync(dataDir, { withFileTypes: true })) {
    if (entry.isFile() && /^fbm_test.*\.db$/i.test(entry.name)) {
      count++;
      totalSizeBytes += fs.statSync(path.join(dataDir, entry.name)).size;
    }
  }
  return { count, totalSizeBytes };
}

export class TempArtifactTracker {
  constructor(runId, manifestFile = null) {
    this.runId = runId;
    this.manifestFile = manifestFile ? path.resolve(manifestFile) : null;
    this.ownedPaths = new Set();
  }

  track(targetPath) {
    const resolved = path.resolve(targetPath);
    if (isProtectedCoreDb(resolved)) {
      throw new Error(`Refusing to track protected core database: ${resolved}`);
    }
    this.ownedPaths.add(resolved);
    if (resolved.endsWith('.db') || resolved.endsWith('.sqlite')) {
      for (const suffix of ['-wal', '-shm', '-journal']) {
        this.ownedPaths.add(`${resolved}${suffix}`);
      }
    }
    return resolved;
  }

  loadFromManifest(repoRoot = findRepoRoot()) {
    if (!this.manifestFile || !fs.existsSync(this.manifestFile)) {
      return { loaded: 0, rejected: [] };
    }
    const normalizedRoot = path.resolve(repoRoot).toLowerCase();
    const lines = fs.readFileSync(this.manifestFile, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let loaded = 0;
    const rejected = [];
    for (const raw of lines) {
      const resolved = path.resolve(raw);
      if (!resolved.toLowerCase().startsWith(normalizedRoot) || isProtectedCoreDb(resolved, repoRoot)) {
        rejected.push(raw);
        continue;
      }
      this.track(resolved);
      loaded++;
    }
    return { loaded, rejected };
  }

  list() {
    return Array.from(this.ownedPaths);
  }

  cleanup({ preserveOnFailure = false, hasFailure = false } = {}) {
    const removed = [];
    const preserved = [];
    const errors = [];

    if (preserveOnFailure && hasFailure) {
      for (const p of this.ownedPaths) {
        if (fs.existsSync(p)) preserved.push(p);
      }
      return { removed, preserved, errors };
    }

    for (const p of this.ownedPaths) {
      if (!fs.existsSync(p)) continue;
      try {
        const stat = fs.statSync(p);
        if (stat.isDirectory()) {
          fs.rmSync(p, { recursive: true, force: true });
        } else {
          fs.unlinkSync(p);
        }
        removed.push(p);
      } catch (err) {
        errors.push({ path: p, error: err instanceof Error ? err.message : String(err) });
      }
    }

    return { removed, preserved, errors };
  }
}
