import * as path from 'path';
import * as fs from 'fs';

/**
 * Locates the repository root directory.
 */
export function findRepoRoot(): string {
  const candidates = [
    process.cwd(),
    path.resolve(process.cwd(), '../..'),
    path.resolve(process.cwd(), '..'),
    'C:/Projects/FBM_GAME',
  ];

  for (const c of candidates) {
    if (fs.existsSync(path.join(c, 'data/fbm_core.db')) || fs.existsSync(path.join(c, 'package.json'))) {
      if (fs.existsSync(path.join(c, 'data'))) {
        return c;
      }
    }
  }

  return process.cwd();
}

/**
 * Normalizes and resolves a database URL or file path to its canonical filesystem path.
 */
export function resolveDatabaseFilePath(dbUrlOrPath?: string | null): string | null {
  if (!dbUrlOrPath || typeof dbUrlOrPath !== 'string') return null;
  let raw = dbUrlOrPath.trim();
  if (raw.startsWith('file:')) {
    raw = raw.slice(5);
  }
  // Strip query parameters
  raw = raw.split('?')[0];

  // Strip file URI slashes: file:///C:/... or file://C:/...
  if (raw.startsWith('///')) {
    raw = raw.slice(3);
  } else if (raw.startsWith('//')) {
    raw = raw.slice(2);
  }

  // On Windows, if leading slash before drive letter like /C:/
  if (/^\/[A-Za-z]:/.test(raw)) {
    raw = raw.slice(1);
  }

  // Handle relative paths portably across any execution directory (repo root, apps/web, CI)
  if (!path.isAbsolute(raw)) {
    const root = findRepoRoot();
    const cleanRelative = raw.replace(/^(\.\.[\/\\])+/, '').replace(/^\.[\/\\]/, '');
    const fromRoot = path.resolve(root, cleanRelative);
    const fromCwd = path.resolve(process.cwd(), raw);
    if (fs.existsSync(fromCwd)) {
      return fromCwd;
    }
    return fromRoot;
  }

  return path.resolve(raw);
}

/**
 * Checks whether a given database URL or path resolves to the protected core database (fbm_core.db).
 */
export function isCoreDatabase(dbUrlOrPath?: string | null): boolean {
  const resolved = resolveDatabaseFilePath(dbUrlOrPath);
  if (!resolved) return false;

  const basename = path.basename(resolved).toLowerCase();
  if (basename === 'fbm_core.db' || basename === 'fbm_core.sqlite' || basename === 'fbm_core') {
    return true;
  }

  // Check against known project root paths
  const possibleRoots = [
    process.cwd(),
    path.resolve(process.cwd(), '../..'),
    path.resolve(process.cwd(), '..'),
    'C:/Projects/FBM_GAME',
  ];

  for (const root of possibleRoots) {
    const coreCandidate = path.resolve(root, 'data/fbm_core.db').toLowerCase();
    if (resolved.toLowerCase() === coreCandidate) {
      return true;
    }
  }

  return false;
}

/**
 * Determines whether the current process is running in an automated test context.
 */
export function isTestEnvironment(): boolean {
  return (
    process.env.NODE_ENV === 'test' ||
    process.env.FBM_TEST_MODE === '1' ||
    process.env.FBM_TEST_RUNNER === '1' ||
    process.env.VITEST !== undefined ||
    process.env.JEST_WORKER_ID !== undefined ||
    (Array.isArray(process.execArgv) && process.execArgv.some(arg => arg.includes('--test'))) ||
    (Array.isArray(process.argv) &&
      process.argv.some(
        arg =>
          /[\/\\\.](test|spec)\.[a-z]+$/i.test(arg) ||
          arg === 'test' ||
          arg.includes('--test') ||
          arg.endsWith('.test.ts') ||
          arg.endsWith('.test.js')
      ))
  );
}

/**
 * Security Guard: Verifies that database access is strictly permitted.
 * In automated test environments:
 * 1. Fail Closed: If DATABASE_URL is missing, throws an error immediately.
 * 2. Core Protection: If DATABASE_URL points to fbm_core.db, throws an error immediately.
 */
export function assertDatabaseAccessAllowed(dbUrlOrPath?: string | null, context: string = 'unknown'): void {
  if (isTestEnvironment()) {
    if (!dbUrlOrPath) {
      throw new Error(
        `[DatabaseSecurityGuard] Fail Closed: Missing DATABASE_URL in test environment. Automated tests must explicitly configure an isolated test database (e.g. data/fbm_test.db). Calling context: ${context}`
      );
    }

    if (isCoreDatabase(dbUrlOrPath)) {
      const resolved = resolveDatabaseFilePath(dbUrlOrPath);
      throw new Error(
        `[DatabaseSecurityGuard] Core Database Protected: Automated tests attempted to connect to protected core database "${dbUrlOrPath}" (${resolved}). Tests must run strictly against an isolated test database. Calling context: ${context}`
      );
    }
  }
}
