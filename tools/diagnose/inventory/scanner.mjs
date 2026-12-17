import fs from 'node:fs';
import path from 'node:path';

export const SCAN_EXCLUSIONS = [
  'node_modules',
  'dist',
  '.next',
  '__pycache__',
  '.pytest_cache',
  '.reports',
  '.git',
  'build',
];

export const SCAN_ROOTS = [
  'apps/web/src',
  'packages/engine/src',
  'packages/db/src',
  'packages/db/prisma',
  'apps/pipeline',
  'tools',
  'apps/web/test',
  'packages/engine/test',
];

export function classifyFile(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  if (norm.startsWith('tools/diagnose/test/') || /(?:^|\/)(?:test|tests)\//.test(norm) || /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(norm)) {
    return 'test';
  }
  if (norm.startsWith('tools/diagnose/')) return 'diagnostic';
  if (norm.startsWith('tools/')) return 'utility';
  if (norm.endsWith('.md')) return 'doc';
  if (/\.d\.ts$/.test(norm) || norm.includes('/generated/')) return 'generated';
  if (/(?:tsconfig|package\.json|next\.config|tailwind\.config|postcss\.config|\.env)/.test(norm)) return 'config';
  if (/\.(?:ts|tsx|js|jsx|mjs|cjs|py|prisma)$/.test(norm)) return 'production';
  return 'asset';
}

export function scanProjectFiles(repoRoot) {
  const discovered = [];
  const exclusionSet = new Set(SCAN_EXCLUSIONS);

  function walk(absDir) {
    if (!fs.existsSync(absDir)) return;
    const entries = fs.readdirSync(absDir, { withFileTypes: true });
    for (const entry of entries) {
      if (exclusionSet.has(entry.name)) continue;
      const absPath = path.join(absDir, entry.name);
      const relPath = path.relative(repoRoot, absPath).replace(/\\/g, '/');
      if (entry.isDirectory()) {
        walk(absPath);
      } else if (entry.isFile()) {
        if (/\.(?:db|db-wal|db-shm|db-journal|pyc)$/i.test(entry.name)) continue;
        discovered.push({
          relPath,
          absPath,
          ext: path.extname(entry.name).toLowerCase(),
          classification: classifyFile(relPath),
          sizeBytes: fs.statSync(absPath).size,
        });
      }
    }
  }

  for (const relRoot of SCAN_ROOTS) {
    walk(path.join(repoRoot, relRoot));
  }

  discovered.sort((a, b) => a.relPath.localeCompare(b.relPath));
  return {
    roots: SCAN_ROOTS,
    exclusions: SCAN_EXCLUSIONS,
    files: discovered,
  };
}
