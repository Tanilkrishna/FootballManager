import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildFindings, buildInventoryMarkdown, detectCircularDependencies } from '../inventory/analyzer.mjs';
import { mapApiRoutes, mapDatabaseInventory, mapFrontend, mapPythonPipeline, normalizeApiTemplateForMatch, resolveApiRouteTemplate } from '../inventory/domain-mappers.mjs';
import { classifyFile, scanProjectFiles } from '../inventory/scanner.mjs';
import { analyzeTypeScriptFile } from '../inventory/ts-analyzer.mjs';

test('1. TS analyzer discovers classes, constructors, methods, arrow functions, overloads, and exports', () => {
  const code = `
    export interface IFoo { a: number; }
    export type BarId = string;
    export enum Mode { A, B }
    export function overloaded(x: number): number;
    export function overloaded(x: string): string;
    export function overloaded(x: number | string): number | string { return x; }
    export const arrowFn = async (id: string): Promise<void> => {};
    export class MyService {
      constructor(private readonly db: unknown) {}
      public async getItem(id: string) { return id; }
      private helper() { return 1; }
      static create() { return new MyService({}); }
      get label() { return 'x'; }
    }
    export { a, b } from './other.js';
    export default function MainPage() { return null; }
  `;
  const ast = analyzeTypeScriptFile('apps/web/src/app/demo/page.tsx', code, new Set(['apps/web/src/app/demo/other.ts']));
  const names = ast.symbols.map((s) => `${s.kind}:${s.name}`);
  assert.ok(names.includes('enum:Mode'));
  assert.ok(names.includes('function:overloaded'));
  assert.ok(names.includes('arrow-function:arrowFn'));
  assert.ok(names.includes('class:MyService'));
  assert.ok(names.includes('constructor:constructor'));
  assert.ok(names.includes('method:getItem'));
  assert.ok(names.includes('static-method:create'));
  assert.ok(names.includes('getter:label'));
  assert.ok(names.includes('react-component:MainPage'));

  // Overloads + interface + type are declarationsOnly, not double-counted as implementation symbols
  assert.equal(ast.symbols.filter((s) => s.name === 'overloaded').length, 1);
  assert.equal(ast.declarationsOnly.filter((d) => d.kind === 'function-overload').length, 2);
  assert.equal(ast.declarationsOnly.filter((d) => d.kind === 'interface').length, 1);
  assert.equal(ast.declarationsOnly.filter((d) => d.kind === 'type-alias').length, 1);
  assert.equal(ast.reExports.length, 1);
});

test('2. API route template resolution and multi-method handler discovery', () => {
  assert.equal(resolveApiRouteTemplate('apps/web/src/app/api/careers/[saveId]/route.ts'), '/api/careers/[saveId]');
  assert.equal(normalizeApiTemplateForMatch('/api/careers/${saveId}/squad?x=1'), '/api/careers/[param]/squad');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fbm-inv-api-'));
  try {
    const routeRel = 'apps/web/src/app/api/careers/[saveId]/route.ts';
    fs.mkdirSync(path.join(tmp, path.dirname(routeRel)), { recursive: true });
    fs.writeFileSync(
      path.join(tmp, routeRel),
      `import { z } from 'zod';\nexport async function GET() { return Response.json({}, { status: 200 }); }\nexport async function DELETE() { return Response.json({}, { status: 204 }); }\n`
    );
    const ast = analyzeTypeScriptFile(routeRel, fs.readFileSync(path.join(tmp, routeRel), 'utf8'));
    const api = mapApiRoutes(tmp, [ast], { fetchCalls: [] }, { apiRefs: [] });
    assert.equal(api.routes.length, 1);
    assert.deepEqual(api.routes[0].methods, ['GET', 'DELETE']);
    assert.equal(api.handlers.length, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3. Frontend mapper captures static fetch calls and flags unresolved dynamic fetch', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fbm-inv-fe-'));
  try {
    const pageRel = 'apps/web/src/app/career/[saveId]/page.tsx';
    fs.mkdirSync(path.join(tmp, path.dirname(pageRel)), { recursive: true });
    const src = `
      export default function Page() {
        fetch(\`/api/careers/\${id}/squad\`, { method: 'POST' });
        fetch(dynamicEndpoint);
        return null;
      }
    `;
    fs.writeFileSync(path.join(tmp, pageRel), src);
    const ast = analyzeTypeScriptFile(pageRel, src);
    const fe = mapFrontend(tmp, [ast]);
    assert.equal(fe.pages.length, 1);
    assert.equal(fe.fetchCalls.length, 1);
    assert.equal(fe.fetchCalls[0].method, 'POST');
    assert.equal(fe.fetchCalls[0].resolvedTemplate, '/api/careers/[param]/squad');
    assert.equal(fe.unresolvedFetches.length, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('4. File scanner excludes node_modules, dist, .next, .reports, and classifies files', () => {
  assert.equal(classifyFile('packages/engine/src/world/football-world.ts'), 'production');
  assert.equal(classifyFile('packages/engine/test/simulation.test.ts'), 'test');
  assert.equal(classifyFile('tools/diagnose/cli.mjs'), 'diagnostic');
  assert.equal(classifyFile('apps/web/src/types/foo.d.ts'), 'generated');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fbm-inv-scan-'));
  try {
    fs.mkdirSync(path.join(tmp, 'packages/engine/src'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'packages/engine/src/dist'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'packages/engine/src/a.ts'), 'export const x = 1;');
    fs.writeFileSync(path.join(tmp, 'packages/engine/src/dist/a.js'), 'exports.x = 1;');
    const res = scanProjectFiles(tmp);
    assert.equal(res.files.length, 1);
    assert.equal(res.files[0].relPath, 'packages/engine/src/a.ts');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('5. Circular dependency detection and findings classification work on synthetic fixtures', () => {
  const astA = { file: 'a.ts', lineCount: 10, symbols: [], declarationsOnly: [], exports: [], reExports: [], imports: [{ type: 'internal', target: 'b.ts' }], dynamicImports: [], reactHooksUsed: [] };
  const astB = { file: 'b.ts', lineCount: 600, symbols: [], declarationsOnly: [], exports: [], reExports: [], imports: [{ type: 'internal', target: 'a.ts' }], dynamicImports: [], reactHooksUsed: [] };
  const cycles = detectCircularDependencies([astA, astB]);
  assert.equal(cycles.length, 1);

  const findings = buildFindings({
    tsAsts: [astA, astB],
    apiData: { handlers: [{ id: 'GET /api/x', file: 'r.ts', feConsumers: [], testConsumers: [], getPerformsWrite: true }] },
    feData: { components: [], unresolvedFetches: [{ file: 'p.tsx', expression: 'url' }] },
    services: [],
    dbData: { undocumentedRuntimeTables: ['save_games'] },
    testCov: { engineOmittedTests: ['omitted.test.ts'] },
  });

  assert.ok(findings.some((f) => f.severity === 'CONFIRMED' && f.classification === 'UNDOCUMENTED_TABLE'));
  assert.ok(findings.some((f) => f.severity === 'CONFIRMED' && f.classification === 'OMITTED_TEST'));
  assert.ok(findings.some((f) => f.severity === 'CANDIDATE' && f.classification === 'LARGE_MODULE'));
  assert.ok(findings.some((f) => f.severity === 'UNRESOLVED' && f.classification === 'DYNAMIC_FETCH'));
});

test('6. Prisma schema, Python AST, and Markdown summary work against repo fixtures', () => {
  const repoRoot = process.cwd();
  const dbInv = mapDatabaseInventory(repoRoot, []);
  assert.ok(dbInv.prismaModels.length >= 7);
  assert.ok(dbInv.sqliteTables.includes('save_games'));
  assert.ok(dbInv.undocumentedRuntimeTables.includes('save_games'));

  const pyInv = mapPythonPipeline(repoRoot);
  assert.ok(pyInv.moduleCount >= 10);
  assert.ok(pyInv.safetyBlockers.length >= 1);

  const md = buildInventoryMarkdown(
    { totals: { productionTsFiles: 1, implementationSymbols: 2, declarationOnlySymbols: 0, frontendPages: 1, frontendComponents: 1, apiRouteFiles: 1, apiHandlers: 1, backendServices: 1, engineDomains: 1, prismaModels: 7, sqliteTables: 10, pythonModules: 10, testFiles: 1 } },
    { circularDependencies: [], unresolvedImports: [] },
    []
  );
  assert.match(md, /FBM_GAME Automatic Implementation Inventory/);
});
