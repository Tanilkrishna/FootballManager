import path from 'path';
import fs from 'fs';
import {
  PrismaClient,
  SqliteWorldRepository,
  assertDatabaseAccessAllowed,
  isTestEnvironment,
  resolveDatabaseFilePath,
  findRepoRoot,
  StaleFencingTokenError,
  ConcurrencyConflictError,
  ArchiveConflictError,
  CorruptedSnapshotError,
  type PostMatchProcessingRecord,
  type PostMatchLockAcquireResult,
  type MatchSimulationRecord,
  type SaveWorldSnapshotInTxParams,
} from '@fbm/db';

export {
  findRepoRoot,
  StaleFencingTokenError,
  ConcurrencyConflictError,
  ArchiveConflictError,
  CorruptedSnapshotError,
  type PostMatchProcessingRecord,
  type PostMatchLockAcquireResult,
  type MatchSimulationRecord,
  type SaveWorldSnapshotInTxParams,
};

// Ensure DATABASE_URL is set in non-test runtime environments
if (!process.env.DATABASE_URL) {
  if (isTestEnvironment()) {
    throw new Error(
      '[DatabaseSecurityGuard] Fail Closed: Missing DATABASE_URL in test environment. Automated tests must explicitly configure an isolated test database (e.g. data/fbm_test.db).'
    );
  }
  const candidates = [
    path.resolve(process.cwd(), 'data/fbm_core.db'),
    path.resolve(process.cwd(), '../../data/fbm_core.db'),
    'C:/Projects/FBM_GAME/data/fbm_core.db',
  ];
  const found = candidates.find(c => fs.existsSync(c)) || candidates[0];
  process.env.DATABASE_URL = `file:${found.replace(/\\/g, '/')}`;
} else {
  // If set, verify access is allowed (protects against tests pointing to fbm_core.db)
  assertDatabaseAccessAllowed(process.env.DATABASE_URL, 'apps/web/src/server/db/client.ts');
  const canonicalFile = resolveDatabaseFilePath(process.env.DATABASE_URL);
  if (canonicalFile) {
    process.env.DATABASE_URL = `file:${canonicalFile.replace(/\\/g, '/')}`;
  }
}

const globalForDb = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  worldRepository: SqliteWorldRepository | undefined;
};

export const prisma =
  globalForDb.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

export const worldRepository =
  globalForDb.worldRepository ?? new SqliteWorldRepository(prisma);

if (process.env.NODE_ENV !== 'production') {
  globalForDb.prisma = prisma;
  globalForDb.worldRepository = worldRepository;
}
