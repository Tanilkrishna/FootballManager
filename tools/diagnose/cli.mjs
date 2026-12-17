import path from 'node:path';
import { createApiRuntimeCheck } from './checks/api.mjs';
import { createBuildCheck } from './checks/build.mjs';
import { createCleanupCheck } from './checks/cleanup.mjs';
import { createEngineCoverageCheck } from './checks/coverage.mjs';
import { createDatabaseCheck } from './checks/database.mjs';
import { createDbRuntimeCheck } from './checks/db-runtime.mjs';
import { createEnvironmentCheck } from './checks/environment.mjs';
import { createInventoryCheck } from './checks/inventory.mjs';
import { createLintCheck } from './checks/lint.mjs';
import { createSeasonSimulationCheck } from './checks/season.mjs';
import { createS10GameplayCheck } from './checks/s10-gameplay.mjs';
import {
  createEngineSupplementalTestsCheck,
  createEngineTestsCheck,
  createPythonTestsCheck,
  createWebTestsCheck,
} from './checks/tests.mjs';
import { createTypecheckCheck } from './checks/typecheck.mjs';
import { DIAGNOSE_VERSION, EXIT_CODE } from './constants.mjs';
import { CheckRegistry } from './registry.mjs';
import { aggregateVerdict, printTerminalSummary, writeReports } from './reporting.mjs';
import {
  findRepoRoot,
  measureExistingTestDbs,
  snapshotCoreDb,
  TempArtifactTracker,
  verifyCoreDbUnchanged,
} from './safety.mjs';

function buildRegistry(opts = {}) {
  const reg = new CheckRegistry();
  reg.registerCheck(createEnvironmentCheck());
  reg.registerCheck(createDatabaseCheck());
  reg.registerCheck(createBuildCheck());
  reg.registerCheck(createTypecheckCheck());
  reg.registerCheck(createLintCheck());
  reg.registerCheck(createEngineTestsCheck());
  reg.registerCheck(createEngineSupplementalTestsCheck());
  reg.registerCheck(createPythonTestsCheck());
  reg.registerCheck(createWebTestsCheck());
  reg.registerCheck(createEngineCoverageCheck());
  reg.registerCheck(createInventoryCheck());
  reg.registerCheck(createDbRuntimeCheck());
  reg.registerCheck(createApiRuntimeCheck());
  reg.registerCheck(createSeasonSimulationCheck());
  reg.registerCheck(createS10GameplayCheck());
  reg.registerCheck(createCleanupCheck({ execute: Boolean(opts.executeCleanup) }));

  reg.registerMode('quick', {
    description: 'Environment, read-only DB check, build, typecheck, and lint',
    checkIds: ['environment', 'database', 'build', 'typecheck', 'lint'],
  });
  reg.registerMode('test', {
    description: 'Environment, read-only DB check, engine (configured + supplemental), python (safe), and web tests',
    checkIds: ['environment', 'database', 'engine-tests', 'engine-supplemental-tests', 'python-tests', 'web-tests'],
  });
  reg.registerMode('coverage', {
    description: 'Environment, read-only DB check, and native @fbm/engine test coverage',
    checkIds: ['environment', 'database', 'engine-coverage'],
  });
  reg.registerMode('db', {
    description: 'Read-only core DB integrity and existing test DB accumulation audit',
    checkIds: ['environment', 'database'],
  });
  reg.registerMode('s10', {
    description: 'Stage 10 gameplay depth module, route, and export verification',
    checkIds: ['environment', 'database', 's10-gameplay'],
  });
  reg.registerMode('inventory', {
    description: 'Automatic source inventory, dependency mapping, and traceability analysis',
    checkIds: ['environment', 'inventory'],
  });
  reg.registerMode('db-runtime', {
    description: 'Isolated runtime SQLite schema, Prisma reconciliation, and integrity verification',
    checkIds: ['environment', 'db-runtime'],
  });
  reg.registerMode('api', {
    description: 'Isolated Next.js server API & database runtime diagnostics (supports --domain, --seed)',
    checkIds: ['environment', 'api-runtime'],
  });
  reg.registerMode('season', {
    description: 'Multi-season engine simulator & football invariant diagnostics (supports --seasons, --mode, --seed, --verify-persistence, --verify-determinism)',
    checkIds: ['environment', 'season-simulation'],
  });
  reg.registerMode('baseline', {
    description: 'Full Step 2 sequential baseline diagnostics (static + tests + coverage + DB)',
    checkIds: [
      'environment',
      'database',
      'build',
      'typecheck',
      'lint',
      'engine-tests',
      'engine-supplemental-tests',
      'python-tests',
      'web-tests',
      'engine-coverage',
    ],
  });
  reg.registerMode('cleanup', {
    description: 'Safe test DB artifact cleanup (dry-run by default; pass --execute to delete)',
    checkIds: ['environment', 'cleanup'],
  });
  return reg;
}

function parseArgs(argv) {
  const opts = {
    mode: 'quick',
    help: false,
    version: false,
    list: false,
    outDir: null,
    preserveOnFailure: true,
    unknownArgs: [],
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--version' || arg === '-v') opts.version = true;
    else if (arg === '--list') opts.list = true;
    else if (arg === '--no-preserve-on-failure') opts.preserveOnFailure = false;
    else if (arg === '--out' && argv[i + 1]) opts.outDir = argv[++i];
    else if (arg === '--test-concurrency' && argv[i + 1]) opts.testConcurrency = Number(argv[++i]);
    else if (arg === '--domain' && argv[i + 1]) opts.apiDomain = argv[++i];
    else if (arg === '--seed' && argv[i + 1]) opts.seed = Number(argv[++i]);
    else if (arg === '--seasons' && argv[i + 1]) opts.seasons = Number(argv[++i]);
    else if (arg === '--club' && argv[i + 1]) opts.clubId = argv[++i];
    else if (arg === '--profile' && argv[i + 1]) opts.simProfile = argv[++i];
    else if (arg === '--max-days' && argv[i + 1]) opts.maxDays = Number(argv[++i]);
    else if (arg === '--timeout-ms' && argv[i + 1]) opts.simTimeoutMs = Number(argv[++i]);
    else if (arg === '--resume-db' && argv[i + 1]) opts.resumeDb = argv[++i];
    else if (arg === '--resume-career' && argv[i + 1]) opts.resumeCareer = argv[++i];
    else if (arg === '--keep-checkpoint') opts.keepCheckpoint = true;
    else if (arg === '--verify-persistence') opts.verifyPersistence = true;
    else if (arg === '--verify-determinism') opts.verifyDeterminism = true;
    else if (arg === '--fail-fast') opts.failFast = true;
    else if (arg === '--execute') opts.executeCleanup = true;
    else if (arg === '--mode' && argv[i + 1]) {
      const val = argv[++i];
      if (['world', 'career', 'randomized'].includes(val)) opts.simMode = val;
      else opts.mode = val;
    }
    else if (!arg.startsWith('-') && i === 0) opts.mode = arg;
    else opts.unknownArgs.push(arg);
  }
  return opts;
}

function printHelp(reg) {
  console.log(`FBM Diagnostic CLI v${DIAGNOSE_VERSION}`);
  console.log('');
  console.log('Usage: pnpm diagnose [mode] [options]');
  console.log('');
  console.log('Modes:');
  for (const m of reg.listModes()) {
    console.log(`  ${m.name.padEnd(12)} ${m.description}`);
  }
  console.log('');
  console.log('Options:');
  console.log('  --mode <name>               Select diagnostic mode');
  console.log('  --out <dir>                 Custom output directory for reports & logs');
  console.log('  --list                      List registered modes and checks');
  console.log('  --no-preserve-on-failure    Clean up diagnostic temp artifacts even on failure');
  console.log('  -v, --version               Show CLI version');
  console.log('  -h, --help                  Show this help');
  console.log('');
  console.log('Exit Codes:');
  console.log('  0  All selected mandatory checks passed');
  console.log('  1  One or more mandatory checks failed or were blocked');
  console.log('  2  Invalid CLI arguments or diagnostic infrastructure failure');
  console.log('  3  Protected core database or critical safety violation');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const reg = buildRegistry(opts);

  if (opts.help) {
    printHelp(reg);
    process.exit(EXIT_CODE.OK);
  }
  if (opts.version) {
    console.log(`fbm-diagnose ${DIAGNOSE_VERSION}`);
    process.exit(EXIT_CODE.OK);
  }
  if (opts.list) {
    console.log(JSON.stringify({ modes: reg.listModes(), checks: reg.listChecks() }, null, 2));
    process.exit(EXIT_CODE.OK);
  }
  if (opts.unknownArgs.length > 0) {
    console.error(`Unknown argument(s): ${opts.unknownArgs.join(', ')}`);
    process.exit(EXIT_CODE.CLI_ERROR);
  }

  const modeSpec = reg.getMode(opts.mode);
  if (!modeSpec) {
    console.error(`Unknown mode "${opts.mode}". Run --help to see available modes.`);
    process.exit(EXIT_CODE.CLI_ERROR);
  }

  const repoRoot = findRepoRoot();
  const runId = `diag-${new Date().toISOString().replace(/[:.]/g, '-')}`;
  const outDir = path.resolve(opts.outDir || path.join(repoRoot, 'tools/diagnose/.reports', runId));
  const manifestFile = path.join(outDir, 'owned-artifacts.manifest');
  process.env.FBM_DIAG_ARTIFACTS_FILE = manifestFile;
  const tracker = new TempArtifactTracker(runId, manifestFile);

  const ac = new AbortController();
  const onSigInt = () => {
    console.error('\n[diagnose] Interrupted by signal, terminating active child processes...');
    ac.abort();
  };
  process.on('SIGINT', onSigInt);
  process.on('SIGTERM', onSigInt);

  const runStartMs = Date.now();
  const preDb = snapshotCoreDb(repoRoot);
  const results = [];
  const ctx = {
    repoRoot,
    runId,
    outDir,
    tracker,
    signal: ac.signal,
    envInfo: {},
    testConcurrency: Number.isFinite(opts.testConcurrency) && opts.testConcurrency > 0 ? opts.testConcurrency : null,
    apiDomain: opts.apiDomain || 'all',
    seed: Number.isFinite(opts.seed) ? opts.seed : 1337,
    seasons: Number.isFinite(opts.seasons) && opts.seasons > 0 ? opts.seasons : 1,
    simMode: opts.simMode || 'world',
    simProfile: opts.simProfile || 'autonomous',
    clubId: opts.clubId || null,
    maxDays: Number.isFinite(opts.maxDays) && opts.maxDays > 0 ? opts.maxDays : null,
    simTimeoutMs: Number.isFinite(opts.simTimeoutMs) && opts.simTimeoutMs > 0 ? opts.simTimeoutMs : null,
    resumeDb: opts.resumeDb || null,
    resumeCareer: opts.resumeCareer || null,
    keepCheckpoint: Boolean(opts.keepCheckpoint),
    verifyPersistence: Boolean(opts.verifyPersistence),
    verifyDeterminism: Boolean(opts.verifyDeterminism),
    failFast: Boolean(opts.failFast),
  };

  for (const checkId of modeSpec.checkIds) {
    if (ac.signal.aborted) break;
    const check = reg.getCheck(checkId);
    console.log(`[diagnose] Running ${check.id}...`);
    try {
      const result = await check.run(ctx);
      results.push(result);
    } catch (err) {
      results.push({
        id: check.id,
        name: check.name,
        category: check.category,
        workspace: check.workspace,
        mandatory: check.mandatory !== false,
        command: '',
        startedAt: new Date().toISOString(),
        endedAt: new Date().toISOString(),
        durationMs: 0,
        exitCode: 1,
        status: 'FAIL',
        failureClassification: 'ENVIRONMENT_ERROR',
        summary: `Diagnostic runner exception: ${err instanceof Error ? err.message : String(err)}`,
        logFile: null,
        errors: [err instanceof Error ? err.stack || err.message : String(err)],
      });
    }
  }

  process.removeListener('SIGINT', onSigInt);
  process.removeListener('SIGTERM', onSigInt);

  const postDb = snapshotCoreDb(repoRoot);
  const safetyComparison = verifyCoreDbUnchanged(preDb, postDb);
  const verdict = aggregateVerdict(results, safetyComparison);
  tracker.loadFromManifest(repoRoot);
  const cleanupResult = tracker.cleanup({
    preserveOnFailure: opts.preserveOnFailure || Boolean(opts.keepCheckpoint),
    hasFailure: verdict.status !== 'PASS' || Boolean(opts.keepCheckpoint),
  });
  const testDbStats = measureExistingTestDbs(repoRoot);

  const payload = {
    runId,
    mode: opts.mode,
    startedAt: new Date(runStartMs).toISOString(),
    endedAt: new Date().toISOString(),
    totalDurationMs: Date.now() - runStartMs,
    verdict,
    env: ctx.envInfo,
    preDb,
    postDb,
    safetyComparison,
    testDbStats,
    cleanupResult,
    results,
  };

  const reportPaths = writeReports(outDir, payload);
  printTerminalSummary(payload, reportPaths);

  if (verdict.safetyViolation) process.exit(EXIT_CODE.SAFETY_VIOLATION);
  if (verdict.status === 'FAIL') process.exit(EXIT_CODE.CHECK_FAILED);
  process.exit(EXIT_CODE.OK);
}

main().catch((err) => {
  console.error('[diagnose] Fatal CLI error:', err);
  process.exit(EXIT_CODE.CLI_ERROR);
});
