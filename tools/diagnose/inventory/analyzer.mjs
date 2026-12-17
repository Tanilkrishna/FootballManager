import fs from 'node:fs';
import {
  mapApiRoutes,
  mapBackendServices,
  mapDatabaseInventory,
  mapEngineDomains,
  mapFrontend,
  mapPythonPipeline,
  mapTestAndCoverage,
} from './domain-mappers.mjs';
import { scanProjectFiles } from './scanner.mjs';
import { analyzeTypeScriptFiles } from './ts-analyzer.mjs';

export function detectCircularDependencies(tsAsts) {
  const adj = new Map();
  for (const a of tsAsts) {
    adj.set(
      a.file,
      a.imports.filter((i) => i.type === 'internal').map((i) => i.target)
    );
  }
  const visited = new Set();
  const stack = new Set();
  const cycles = [];

  function dfs(node, pathArr) {
    if (stack.has(node)) {
      const idx = pathArr.indexOf(node);
      if (idx !== -1 && cycles.length < 25) {
        cycles.push(pathArr.slice(idx).concat(node));
      }
      return;
    }
    if (visited.has(node)) return;
    visited.add(node);
    stack.add(node);
    for (const next of adj.get(node) || []) {
      dfs(next, pathArr.concat(next));
    }
    stack.delete(node);
  }

  for (const node of adj.keys()) {
    dfs(node, [node]);
  }
  return cycles;
}

export function buildFindings({ tsAsts, apiData, feData, services, dbData, testCov }) {
  const findings = [];
  const add = (severity, classification, category, target, message, evidence) => {
    findings.push({ severity, classification, category, target, message, evidence });
  };

  // 1. Unconsumed API handlers (no static FE consumer)
  for (const h of apiData.handlers) {
    if (h.feConsumers.length === 0) {
      add('CANDIDATE', 'UNCONSUMED_API', 'api', h.id, `API handler "${h.id}" has no statically discovered frontend fetch consumer.`, {
        file: h.file,
        testConsumers: h.testConsumers,
      });
    }
    if (h.testConsumers.length === 0) {
      add('CANDIDATE', 'UNTESTED_API', 'api', h.id, `API handler "${h.id}" has no statically discovered test reference.`, {
        file: h.file,
      });
    }
    if (h.getPerformsWrite) {
      add('CANDIDATE', 'GET_WITH_WRITE', 'api', h.id, `GET handler "${h.id}" contains write/transaction call patterns.`, {
        file: h.file,
      });
    }
  }

  // 2. Unreferenced components
  const allFeImports = new Set(tsAsts.flatMap((a) => a.imports.filter((i) => i.type === 'internal').map((i) => i.target)));
  for (const c of feData.components) {
    if (!allFeImports.has(c.file)) {
      add('CANDIDATE', 'UNREFERENCED_COMPONENT', 'frontend', c.file, `Component "${c.file}" has no statically discovered internal importer.`, {});
    }
  }

  // 3. Undocumented runtime SQLite tables
  for (const tbl of dbData.undocumentedRuntimeTables) {
    add('CONFIRMED', 'UNDOCUMENTED_TABLE', 'database', tbl, `Runtime SQLite table "${tbl}" is not declared as a Prisma model in schema.prisma.`, {});
  }

  // 4. Omitted engine tests
  for (const omitted of testCov.engineOmittedTests) {
    add('CONFIRMED', 'OMITTED_TEST', 'test', omitted, `Engine test file "${omitted}" is omitted from packages/engine/package.json test script.`, {});
  }

  // 5. Large production modules (>500 lines)
  for (const a of tsAsts) {
    if (!a.file.includes('/test/') && a.lineCount > 500) {
      add('CANDIDATE', 'LARGE_MODULE', 'maintainability', a.file, `Module "${a.file}" has ${a.lineCount} lines.`, { lineCount: a.lineCount });
    }
  }

  // 6. Unresolved dynamic fetches
  for (const uf of feData.unresolvedFetches) {
    add('UNRESOLVED', 'DYNAMIC_FETCH', 'frontend', uf.file, `Unresolved dynamic fetch expression: ${uf.expression}`, {});
  }

  // 7. Services without API consumers
  for (const s of services) {
    if (s.apiConsumers.length === 0) {
      add('CANDIDATE', 'DISCONNECTED_SERVICE', 'backend', s.file, `Service "${s.file}" has no statically discovered API route importer.`, {});
    }
  }

  return findings;
}

export function runInventoryAnalysis(repoRoot) {
  const scan = scanProjectFiles(repoRoot);
  const tsAsts = analyzeTypeScriptFiles(repoRoot, scan.files);
  const testCov = mapTestAndCoverage(repoRoot, tsAsts);
  const feData = mapFrontend(repoRoot, tsAsts);
  const apiData = mapApiRoutes(repoRoot, tsAsts, feData, testCov);
  const services = mapBackendServices(repoRoot, tsAsts, apiData, testCov.testAsts);
  const engineDomains = mapEngineDomains(tsAsts, testCov.testAsts);
  const dbData = mapDatabaseInventory(repoRoot, tsAsts);
  const pythonData = mapPythonPipeline(repoRoot);
  const cycles = detectCircularDependencies(tsAsts);
  const findings = buildFindings({ tsAsts, apiData, feData, services, dbData, testCov });

  const prodAsts = tsAsts.filter((a) => !a.file.includes('/test/') && !a.file.startsWith('tools/'));
  const totalImplSymbols = prodAsts.reduce((sum, a) => sum + a.symbols.length, 0);
  const totalDeclOnly = prodAsts.reduce((sum, a) => sum + a.declarationsOnly.length, 0);
  const unresolvedImports = tsAsts.flatMap((a) =>
    a.imports.filter((i) => i.type === 'unresolved').map((i) => ({ file: a.file, specifier: i.target }))
  );

  const inventory = {
    scanScope: { roots: scan.roots, exclusions: scan.exclusions, totalFiles: scan.files.length },
    totals: {
      productionTsFiles: prodAsts.length,
      implementationSymbols: totalImplSymbols,
      declarationOnlySymbols: totalDeclOnly,
      frontendPages: feData.pages.length,
      frontendComponents: feData.components.length,
      apiRouteFiles: apiData.routes.length,
      apiHandlers: apiData.handlers.length,
      backendServices: services.length,
      engineDomains: engineDomains.length,
      prismaModels: dbData.prismaModels.length,
      sqliteTables: dbData.sqliteTables.length,
      pythonModules: pythonData.moduleCount,
      testFiles: testCov.testAsts.length,
    },
    frontend: feData,
    api: apiData,
    backendServices: services,
    engineDomains,
    database: dbData,
    pythonPipeline: pythonData,
    tests: {
      count: testCov.testAsts.length,
      engineConfiguredTests: testCov.engineConfiguredTests,
      engineOmittedTests: testCov.engineOmittedTests,
    },
    coverageCorrelation: testCov.latestCoverage,
    tsFiles: tsAsts.map((a) => ({
      file: a.file,
      lineCount: a.lineCount,
      symbolCount: a.symbols.length,
      declarationOnlyCount: a.declarationsOnly.length,
      exportCount: a.exports.length,
      reExportCount: a.reExports.length,
    })),
  };

  const relationships = {
    apiToService: apiData.routes.flatMap((r) =>
      r.services.map((s) => ({ from: r.template, to: s, type: 'api-calls-service', confidence: 'HIGH' }))
    ),
    frontendToApi: feData.fetchCalls.map((f) => ({
      from: f.file,
      to: `${f.method} ${f.resolvedTemplate}`,
      type: 'frontend-fetches-api',
      confidence: 'MEDIUM',
    })),
    serviceToEngine: services.flatMap((s) =>
      s.engineDeps.map((e) => ({ from: s.file, to: e, type: 'service-imports-engine', confidence: 'HIGH' }))
    ),
    serviceToDb: services.flatMap((s) =>
      s.dbDeps.map((d) => ({ from: s.file, to: d, type: 'service-imports-db', confidence: 'HIGH' }))
    ),
    circularDependencies: cycles,
    unresolvedImports,
  };

  return { inventory, relationships, findings };
}

export function buildInventoryMarkdown(inventory, relationships, findings) {
  const t = inventory.totals;
  const lines = [
    '# FBM_GAME Automatic Implementation Inventory',
    '',
    '## Totals',
    `- **Production TS/TSX files:** ${t.productionTsFiles}`,
    `- **Implementation symbols:** ${t.implementationSymbols} (declarations/overloads: ${t.declarationOnlySymbols})`,
    `- **Frontend pages / components:** ${t.frontendPages} pages / ${t.frontendComponents} components`,
    `- **API route files / handlers:** ${t.apiRouteFiles} files / ${t.apiHandlers} HTTP handlers`,
    `- **Backend services:** ${t.backendServices}`,
    `- **Engine domains:** ${t.engineDomains}`,
    `- **Prisma models / SQLite tables:** ${t.prismaModels} models / ${t.sqliteTables} tables`,
    `- **Python pipeline modules:** ${t.pythonModules}`,
    `- **Test files (TS/JS):** ${t.testFiles}`,
    '',
    '## Findings Summary',
    `- **CONFIRMED:** ${findings.filter((f) => f.severity === 'CONFIRMED').length}`,
    `- **CANDIDATE:** ${findings.filter((f) => f.severity === 'CANDIDATE').length}`,
    `- **UNRESOLVED:** ${findings.filter((f) => f.severity === 'UNRESOLVED').length}`,
    `- **Circular dependencies detected:** ${relationships.circularDependencies.length}`,
    `- **Unresolved internal imports:** ${relationships.unresolvedImports.length}`,
  ];
  return lines.join('\n');
}
