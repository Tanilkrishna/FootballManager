import fs from 'node:fs';
import path from 'node:path';
import { FAILURE_CLASS, STATUS } from '../constants.mjs';
import { formatBytes } from '../resources.mjs';
import { runMultiSeasonSimulation } from '../simulation/world-runner.mjs';

export function createSeasonSimulationCheck() {
  return {
    id: 'season-simulation',
    name: 'Multi-Season Engine Simulator & Football Invariants',
    category: 'simulation',
    workspace: '@fbm/engine',
    mandatory: true,
    timeoutMs: 1_200_000,
    async run(ctx) {
      const startedAt = new Date().toISOString();
      const startMs = Date.now();
      const seasons = ctx.seasons ?? 1;
      const simMode = ctx.simMode || 'world';
      const profile = ctx.simProfile || 'autonomous';
      const seed = ctx.seed ?? 1337;

      const simResult = await runMultiSeasonSimulation({
        repoRoot: ctx.repoRoot,
        tracker: ctx.tracker,
        seasons,
        mode: simMode,
        profile,
        seed,
        clubId: ctx.clubId || null,
        maxDays: ctx.maxDays || null,
        timeoutMs: ctx.simTimeoutMs ?? 900_000,
        resumeDb: ctx.resumeDb || null,
        resumeCareer: ctx.resumeCareer || null,
        keepCheckpoint: Boolean(ctx.keepCheckpoint),
        verifyPersistence: Boolean(ctx.verifyPersistence),
        verifyDeterminism: Boolean(ctx.verifyDeterminism),
        failFast: Boolean(ctx.failFast),
        signal: ctx.signal,
      });

      fs.mkdirSync(ctx.outDir, { recursive: true });
      fs.writeFileSync(path.join(ctx.outDir, 'simulation-results.json'), JSON.stringify({
        config: simResult.config,
        dbPath: simResult.dbPath,
        careerId: simResult.careerId,
        initializationSummary: simResult.initializationSummary,
        fallbackStats: simResult.fallbackStats,
        simulatedDays: simResult.simulatedDays,
        completedSeasons: simResult.completedSeasons,
        totalMatchesSimulated: simResult.totalMatchesSimulated,
        marketTotals: simResult.marketTotals,
        timedOut: simResult.timedOut,
        interrupted: simResult.interrupted,
        runtimeException: simResult.runtimeException,
        persistenceResult: simResult.persistenceResult,
        determinismResult: simResult.determinismResult,
      }, null, 2), 'utf8');
      fs.writeFileSync(path.join(ctx.outDir, 'season-summaries.json'), JSON.stringify(simResult.seasonSummaries, null, 2), 'utf8');
      fs.writeFileSync(path.join(ctx.outDir, 'invariant-results.json'), JSON.stringify(simResult.invariantSummary, null, 2), 'utf8');
      fs.writeFileSync(path.join(ctx.outDir, 'simulation-findings.json'), JSON.stringify(simResult.findings, null, 2), 'utf8');
      fs.writeFileSync(path.join(ctx.outDir, 'performance.json'), JSON.stringify(simResult.performance, null, 2), 'utf8');
      fs.writeFileSync(path.join(ctx.outDir, 'population-metrics.json'), JSON.stringify(simResult.metricsHistory, null, 2), 'utf8');

      const logFile = path.join(ctx.outDir, 'logs', 'season-simulation.log');
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      fs.writeFileSync(logFile, JSON.stringify({
        config: simResult.config,
        simulatedDays: simResult.simulatedDays,
        completedSeasons: simResult.completedSeasons,
        invariantSummary: simResult.invariantSummary,
        findings: simResult.findings,
        runtimeException: simResult.runtimeException,
      }, null, 2), 'utf8');

      const criticalViolations = simResult.findings.filter(
        (f) => f.severity === 'CONFIRMED_INVARIANT_VIOLATION' || f.severity === 'RUNTIME_EXCEPTION'
      );
      const ok = !simResult.runtimeException && !simResult.timedOut && !simResult.interrupted && criticalViolations.length === 0 && (ctx.maxDays || simResult.completedSeasons >= seasons);
      const balanceObs = simResult.findings.filter((f) => f.severity === 'GAME_BALANCE_OBSERVATION').length;
      const status = !ok ? STATUS.FAIL : balanceObs > 0 ? STATUS.WARNING : STATUS.PASS;

      const finalSnap = simResult.metricsHistory.at(-1)?.snapshotBytes;
      return {
        id: 'season-simulation',
        name: 'Multi-Season Engine Simulator & Football Invariants',
        category: 'simulation',
        workspace: '@fbm/engine',
        mandatory: true,
        command: `pnpm diagnose:season --seasons ${seasons} --mode ${simMode} --seed ${seed}`,
        startedAt,
        endedAt: new Date().toISOString(),
        durationMs: Date.now() - startMs,
        exitCode: ok ? 0 : 1,
        status,
        failureClassification: simResult.timedOut
          ? FAILURE_CLASS.TIMEOUT
          : simResult.interrupted
            ? FAILURE_CLASS.INTERRUPTED
            : ok
              ? FAILURE_CLASS.NONE
              : FAILURE_CLASS.IMPLEMENTATION_FAILURE,
        summary: `Mode=${simMode}, ${simResult.completedSeasons}/${seasons} seasons (${simResult.simulatedDays} days, ${simResult.totalMatchesSimulated} matches), ${criticalViolations.length} violations, ${balanceObs} balance obs, snap ${formatBytes(finalSnap)}`,
        logFile,
        errors: criticalViolations.slice(0, 15).map((v) => `${v.ruleId} [${v.season} ${v.date}]: ${v.actual}`),
        data: {
          simulatedDays: simResult.simulatedDays,
          completedSeasons: simResult.completedSeasons,
          totalMatchesSimulated: simResult.totalMatchesSimulated,
          marketTotals: simResult.marketTotals,
          fallbackStats: simResult.fallbackStats,
          persistenceResult: simResult.persistenceResult,
          determinismResult: simResult.determinismResult,
        },
      };
    },
  };
}
