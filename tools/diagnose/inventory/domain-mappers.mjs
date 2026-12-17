import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { discoverOmittedEngineTests } from '../checks/tests.mjs';

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

export function resolveApiRouteTemplate(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  const m = norm.match(/^apps\/web\/src\/app(\/api(?:\/.*)?)\/route\.[jt]sx?$/);
  return m ? m[1] : norm;
}

export function normalizeApiTemplateForMatch(url) {
  return url
    .split('?')[0]
    .replace(/\$\{[^}]+\}/g, '[param]')
    .replace(/\[[^\]]+\]/g, '[param]');
}

export function mapApiRoutes(repoRoot, tsFiles, frontendData, testRefs) {
  const routeFiles = tsFiles.filter((f) => /^apps\/web\/src\/app\/api\/.*\/route\.[jt]sx?$/.test(f.file));
  const routes = [];
  const handlers = [];

  for (const ast of routeFiles) {
    const abs = path.join(repoRoot, ast.file);
    const src = fs.readFileSync(abs, 'utf8');
    const template = resolveApiRouteTemplate(ast.file);
    const params = Array.from(template.matchAll(/\[([^\]]+)\]/g)).map((m) => m[1]);
    const methods = HTTP_METHODS.filter((m) =>
      ast.symbols.some((s) => s.exported && s.name === m)
    );
    const services = ast.imports
      .filter((i) => i.type === 'internal' && i.target.includes('/server/services/'))
      .map((i) => i.target);
    const directDb = ast.imports.some(
      (i) => i.type === 'internal' && (i.target.includes('/server/db/') || i.target.includes('packages/db/'))
    );
    const hasValidation = /\b(?:safeParse|parse|z\.)\b/.test(src);
    const statusCodes = Array.from(new Set(Array.from(src.matchAll(/status\s*:\s*(\d{3})/g)).map((m) => Number(m[1])))).sort();
    const hasWriteHint = /\.(?:create|update|delete|upsert|executeRaw|saveWorldSnapshot|\$transaction)\b/.test(src);

    const normTemplate = normalizeApiTemplateForMatch(template);
    const feConsumers = frontendData.fetchCalls
      .filter((c) => c.resolvedTemplate === normTemplate)
      .map((c) => ({ file: c.file, method: c.method }));
    const testConsumers = testRefs.apiRefs
      .filter((t) => t.template === normTemplate)
      .map((t) => t.file);

    routes.push({
      file: ast.file,
      template,
      params,
      methods,
      services,
      directDb,
      hasValidation,
      statusCodes,
      feConsumerCount: feConsumers.length,
      testConsumerCount: testConsumers.length,
    });

    for (const method of methods) {
      handlers.push({
        id: `${method} ${template}`,
        file: ast.file,
        template,
        method,
        isMutating: method !== 'GET' || hasWriteHint,
        getPerformsWrite: method === 'GET' && hasWriteHint,
        hasValidation,
        services,
        directDb,
        feConsumers: feConsumers.filter((c) => c.method === method || c.method === 'UNKNOWN'),
        testConsumers: Array.from(new Set(testConsumers)),
      });
    }
  }

  return { routes, handlers };
}

export function mapFrontend(repoRoot, tsFiles) {
  const feFiles = tsFiles.filter((f) => f.file.startsWith('apps/web/src/') && !f.file.startsWith('apps/web/src/app/api/') && !f.file.startsWith('apps/web/src/server/'));
  const pages = [];
  const layouts = [];
  const components = [];
  const fetchCalls = [];
  const unresolvedFetches = [];
  const linkTargets = [];

  for (const ast of feFiles) {
    const src = fs.readFileSync(path.join(repoRoot, ast.file), 'utf8');
    if (/\/page\.tsx$/.test(ast.file)) {
      const route = ast.file.replace(/^apps\/web\/src\/app/, '').replace(/\/page\.tsx$/, '') || '/';
      pages.push({ file: ast.file, route, hooks: ast.reactHooksUsed, lineCount: ast.lineCount });
    } else if (/\/layout\.tsx$/.test(ast.file)) {
      layouts.push({ file: ast.file, hooks: ast.reactHooksUsed });
    } else if (ast.file.startsWith('apps/web/src/components/')) {
      const hasHandlers = /\bon(?:Click|Change|Submit)\s*=/.test(src);
      const hasForm = /<form\b/i.test(src);
      components.push({
        file: ast.file,
        exportedSymbols: ast.exports.map((e) => e.name),
        hooks: ast.reactHooksUsed,
        hasHandlers,
        hasForm,
        lineCount: ast.lineCount,
      });
    }

    for (const m of src.matchAll(/fetch\(\s*([`'"])(\/api\/[^`'"]*)\1(?:\s*,\s*\{([^}]{0,200})\})?/g)) {
      const url = m[2];
      const opts = m[3] || '';
      const methodMatch = opts.match(/method\s*:\s*['"]([A-Z]+)['"]/i);
      fetchCalls.push({
        file: ast.file,
        rawUrl: url,
        resolvedTemplate: normalizeApiTemplateForMatch(url),
        method: methodMatch ? methodMatch[1].toUpperCase() : 'GET',
      });
    }

    for (const m of src.matchAll(/fetch\(\s*([^`'"\s][^,)]*)/g)) {
      unresolvedFetches.push({ file: ast.file, expression: m[1].trim().slice(0, 80) });
    }

    for (const m of src.matchAll(/(?:href|router\.push)\s*(?:=|\()\s*[`'"]([^`'"]+)[`'"]/g)) {
      if (m[1].startsWith('/')) linkTargets.push({ file: ast.file, target: m[1] });
    }
  }

  return { pages, layouts, components, fetchCalls, unresolvedFetches, linkTargets };
}

export function mapBackendServices(repoRoot, tsFiles, apiData, testFiles) {
  const serviceAsts = tsFiles.filter((f) => f.file.startsWith('apps/web/src/server/services/'));
  const services = [];

  for (const ast of serviceAsts) {
    const src = fs.readFileSync(path.join(repoRoot, ast.file), 'utf8');
    const methods = ast.symbols.filter((s) => s.kind === 'method' || s.kind === 'static-method');
    const apiConsumers = apiData.routes.filter((r) => r.services.includes(ast.file)).map((r) => r.template);
    const engineDeps = ast.imports.filter((i) => i.target.startsWith('packages/engine/')).map((i) => i.target);
    const dbDeps = ast.imports.filter((i) => i.target.startsWith('packages/db/') || i.target.includes('/server/db/')).map((i) => i.target);
    const hasTransaction = /\$transaction\b/.test(src);
    const testConsumers = testFiles.filter((t) => t.imports.some((i) => i.target === ast.file)).map((t) => t.file);

    services.push({
      file: ast.file,
      lineCount: ast.lineCount,
      classes: ast.symbols.filter((s) => s.kind === 'class').map((s) => s.name),
      publicMethods: methods.filter((m) => m.visibility === 'public').map((m) => `${m.container}.${m.name}`),
      internalMethods: methods.filter((m) => m.visibility !== 'public').map((m) => `${m.container}.${m.name}`),
      apiConsumers,
      engineDeps,
      dbDeps,
      hasTransaction,
      testConsumers,
    });
  }

  return services;
}

export function mapEngineDomains(tsFiles, testFiles) {
  const engineAsts = tsFiles.filter((f) => f.file.startsWith('packages/engine/src/'));
  const domains = new Map();

  for (const ast of engineAsts) {
    const parts = ast.file.replace('packages/engine/src/', '').split('/');
    const domain = parts.length > 1 ? parts[0] : 'root';
    if (!domains.has(domain)) {
      domains.set(domain, { domain, files: [], classes: 0, functions: 0, methods: 0, exports: 0, testFiles: new Set() });
    }
    const d = domains.get(domain);
    d.files.push(ast.file);
    d.classes += ast.symbols.filter((s) => s.kind === 'class' || s.kind === 'abstract-class').length;
    d.functions += ast.symbols.filter((s) => s.kind === 'function' || s.kind === 'arrow-function').length;
    d.methods += ast.symbols.filter((s) => s.kind === 'method' || s.kind === 'static-method').length;
    d.exports += ast.exports.length;

    for (const tf of testFiles) {
      if (tf.imports.some((i) => i.target === ast.file)) {
        d.testFiles.add(tf.file);
      }
    }
  }

  return Array.from(domains.values()).map((d) => ({
    ...d,
    testFiles: Array.from(d.testFiles),
  }));
}

export function mapDatabaseInventory(repoRoot, tsFiles) {
  const schemaPath = path.join(repoRoot, 'packages/db/prisma/schema.prisma');
  const models = [];
  if (fs.existsSync(schemaPath)) {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    for (const m of schema.matchAll(/model\s+([A-Za-z0-9_]+)\s*\{([\s\S]*?)\n\}/g)) {
      const body = m[2];
      const fields = body
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('//') && !l.startsWith('@@'));
      models.push({ name: m[1], fieldCount: fields.length });
    }
  }

  const dbAsts = tsFiles.filter((f) => f.file.startsWith('packages/db/src/'));
  const repoMethods = dbAsts.flatMap((a) =>
    a.symbols.filter((s) => s.kind === 'method' || s.kind === 'function').map((s) => `${a.file}:${s.container ? s.container + '.' : ''}${s.name}`)
  );

  let sqliteTables = [];
  const corePath = path.join(repoRoot, 'data/fbm_core.db');
  if (fs.existsSync(corePath)) {
    const db = new DatabaseSync(corePath, { readOnly: true });
    try {
      sqliteTables = db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
        .all()
        .map((r) => r.name);
    } finally {
      db.close();
    }
  }

  const prismaModelNames = new Set(models.map((m) => m.name));
  const undocumentedRuntimeTables = sqliteTables.filter((t) => !prismaModelNames.has(t));

  return {
    prismaModels: models,
    sqliteTables,
    undocumentedRuntimeTables,
    repositoryFunctionsAndMethods: repoMethods,
  };
}

export function mapPythonPipeline(repoRoot) {
  const pyScript = `
import ast, json, pathlib
root = pathlib.Path("apps/pipeline")
modules = []
for p in sorted(root.rglob("*.py")):
    if "__pycache__" in p.parts:
        continue
    src = p.read_text(encoding="utf-8")
    tree = ast.parse(src, filename=str(p))
    classes = [n.name for n in ast.walk(tree) if isinstance(n, ast.ClassDef)]
    funcs = [n.name for n in tree.body if isinstance(n, ast.FunctionDef)]
    methods = [n.name for c in ast.walk(tree) if isinstance(c, ast.ClassDef) for n in c.body if isinstance(n, ast.FunctionDef)]
    imports = []
    for n in ast.walk(tree):
        if isinstance(n, ast.Import):
            imports.extend(a.name for a in n.names)
        elif isinstance(n, ast.ImportFrom) and n.module:
            imports.append(n.module)
    modules.append({
        "file": p.as_posix(),
        "classes": classes,
        "functions": funcs,
        "methods": methods,
        "imports": sorted(set(imports))
    })
print(json.dumps(modules))
`;
  const raw = execFileSync('python', ['-c', pyScript], { cwd: repoRoot, encoding: 'utf8' });
  const modules = JSON.parse(raw);
  return {
    moduleCount: modules.length,
    modules,
    safetyBlockers: ['apps/pipeline/tests/test_pipeline.py::test_datapack_import_export (writes to SQLITE_DB_PATH)'],
  };
}

export function mapTestAndCoverage(repoRoot, tsFiles) {
  const testAsts = tsFiles.filter((f) => f.file.startsWith('apps/web/test/') || f.file.startsWith('packages/engine/test/') || f.file.startsWith('tools/diagnose/test/'));
  const { configured, omitted } = discoverOmittedEngineTests(repoRoot);

  const apiRefs = [];
  for (const t of testAsts) {
    const src = fs.readFileSync(path.join(repoRoot, t.file), 'utf8');
    for (const m of src.matchAll(/[`'"](\/api\/[^`'"]+)[`'"]/g)) {
      apiRefs.push({ file: t.file, template: normalizeApiTemplateForMatch(m[1]) });
    }
  }

  let latestCoverage = null;
  const reportsRoot = path.join(repoRoot, 'tools/diagnose/.reports');
  if (fs.existsSync(reportsRoot)) {
    const dirs = fs.readdirSync(reportsRoot).sort().reverse();
    for (const d of dirs) {
      const rPath = path.join(reportsRoot, d, 'report.json');
      if (!fs.existsSync(rPath)) continue;
      const rep = JSON.parse(fs.readFileSync(rPath, 'utf8'));
      const covCheck = rep.results?.find((r) => r.id === 'engine-coverage' && r.coverage);
      if (covCheck) {
        latestCoverage = {
          runId: rep.runId,
          command: covCheck.command,
          coverage: covCheck.coverage,
          zeroFuncModules: covCheck.data?.zeroFuncModules || [],
          scope: 'Configured @fbm/engine suite (18 files; excludes 3 supplemental files and @fbm/web)',
        };
        break;
      }
    }
  }

  return {
    testAsts,
    apiRefs,
    engineConfiguredTests: configured,
    engineOmittedTests: omitted,
    latestCoverage,
  };
}
