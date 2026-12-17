import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

function hasExportModifier(node) {
  return Boolean(ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
}

function hasDefaultModifier(node) {
  return Boolean(ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword));
}

function hasAsyncModifier(node) {
  return Boolean(ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword));
}

function hasAbstractModifier(node) {
  return Boolean(ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.AbstractKeyword));
}

function getVisibility(node) {
  if (!ts.canHaveModifiers(node)) return 'public';
  const mods = ts.getModifiers(node) || [];
  if (mods.some((m) => m.kind === ts.SyntaxKind.PrivateKeyword)) return 'private';
  if (mods.some((m) => m.kind === ts.SyntaxKind.ProtectedKeyword)) return 'protected';
  return 'public';
}

function isStatic(node) {
  return Boolean(ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.StaticKeyword));
}

function getLineSpan(sf, node) {
  const start = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
  const end = sf.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
  return { startLine: start, endLine: end };
}

function formatParams(params, sf) {
  if (!params) return [];
  return params.map((p) => ({
    name: p.name.getText(sf),
    type: p.type ? p.type.getText(sf) : null,
    optional: Boolean(p.questionToken || p.initializer),
  }));
}

function resolveRelativeImport(fromRelPath, specifier, existingSet) {
  let rawJoined = null;
  if (specifier.startsWith('@/')) {
    rawJoined = path.posix.normalize(`apps/web/src/${specifier.slice(2)}`);
  } else if (specifier === '@fbm/engine') {
    rawJoined = 'packages/engine/src/index.ts';
  } else if (specifier === '@fbm/db') {
    rawJoined = 'packages/db/src/index.ts';
  } else if (specifier === '@fbm/db/testing') {
    rawJoined = 'packages/db/src/testing.ts';
  } else if (specifier.startsWith('.')) {
    const baseDir = path.posix.dirname(fromRelPath);
    rawJoined = path.posix.normalize(path.posix.join(baseDir, specifier));
  } else {
    return { type: 'external', target: specifier };
  }

  const candidates = [
    rawJoined,
    rawJoined.replace(/\.js$/, '.ts'),
    rawJoined.replace(/\.js$/, '.tsx'),
    rawJoined.replace(/\.mjs$/, '.mts'),
    `${rawJoined}.ts`,
    `${rawJoined}.tsx`,
    `${rawJoined}.js`,
    `${rawJoined}.mjs`,
    `${rawJoined}/index.ts`,
    `${rawJoined}/index.tsx`,
    `${rawJoined}/index.js`,
  ];
  for (const c of candidates) {
    if (existingSet.has(c)) return { type: 'internal', target: c };
  }
  return { type: 'unresolved', target: specifier };
}

export function analyzeTypeScriptFile(relPath, content, existingSet = new Set()) {
  const scriptKind = relPath.endsWith('.tsx') || relPath.endsWith('.jsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(relPath, content, ts.ScriptTarget.Latest, true, scriptKind);

  const symbols = [];
  const declarationsOnly = [];
  const exports = [];
  const reExports = [];
  const imports = [];
  const dynamicImports = [];
  const reactHooksUsed = new Set();

  const addSymbol = (sym) => {
    symbols.push({
      id: `${relPath}#${sym.container ? sym.container + '.' : ''}${sym.name}:${sym.startLine}`,
      file: relPath,
      ...sym,
    });
  };

  function visit(node, container = null) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec = node.moduleSpecifier.text;
      const resolved = resolveRelativeImport(relPath, spec, existingSet);
      const named = [];
      let defaultImport = null;
      let namespaceImport = null;
      if (node.importClause) {
        if (node.importClause.name) defaultImport = node.importClause.name.text;
        if (node.importClause.namedBindings) {
          if (ts.isNamedImports(node.importClause.namedBindings)) {
            for (const el of node.importClause.namedBindings.elements) {
              named.push(el.propertyName ? `${el.propertyName.text} as ${el.name.text}` : el.name.text);
            }
          } else if (ts.isNamespaceImport(node.importClause.namedBindings)) {
            namespaceImport = node.importClause.namedBindings.name.text;
          }
        }
      }
      imports.push({ specifier: spec, ...resolved, defaultImport, namespaceImport, named });
    } else if (ts.isExportDeclaration(node)) {
      const spec = node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) ? node.moduleSpecifier.text : null;
      if (spec) {
        const resolved = resolveRelativeImport(relPath, spec, existingSet);
        const names =
          node.exportClause && ts.isNamedExports(node.exportClause)
            ? node.exportClause.elements.map((e) => e.name.text)
            : ['*'];
        reExports.push({ specifier: spec, ...resolved, names });
      } else if (node.exportClause && ts.isNamedExports(node.exportClause)) {
        for (const el of node.exportClause.elements) {
          exports.push({ name: el.name.text, kind: 'named-export' });
        }
      }
    } else if (ts.isExportAssignment(node)) {
      exports.push({ name: 'default', kind: 'default-export', expression: node.expression.getText(sf).slice(0, 80) });
    } else if (ts.isClassDeclaration(node) && node.name) {
      const span = getLineSpan(sf, node);
      const clsName = node.name.text;
      const exported = hasExportModifier(node);
      const isDef = hasDefaultModifier(node);
      addSymbol({
        name: clsName,
        kind: hasAbstractModifier(node) ? 'abstract-class' : 'class',
        container,
        ...span,
        exported,
        defaultExport: isDef,
        visibility: 'public',
        async: false,
        params: [],
        returnType: null,
      });
      if (exported) exports.push({ name: isDef ? 'default' : clsName, kind: 'class' });
      for (const member of node.members) {
        visitClassMember(member, clsName);
      }
      return;
    } else if (ts.isInterfaceDeclaration(node)) {
      const span = getLineSpan(sf, node);
      const exported = hasExportModifier(node);
      declarationsOnly.push({
        id: `${relPath}#interface:${node.name.text}:${span.startLine}`,
        file: relPath,
        name: node.name.text,
        kind: 'interface',
        ...span,
        exported,
      });
      if (exported) exports.push({ name: node.name.text, kind: 'interface' });
    } else if (ts.isTypeAliasDeclaration(node)) {
      const span = getLineSpan(sf, node);
      const exported = hasExportModifier(node);
      declarationsOnly.push({
        id: `${relPath}#type:${node.name.text}:${span.startLine}`,
        file: relPath,
        name: node.name.text,
        kind: 'type-alias',
        ...span,
        exported,
      });
      if (exported) exports.push({ name: node.name.text, kind: 'type-alias' });
    } else if (ts.isEnumDeclaration(node)) {
      const span = getLineSpan(sf, node);
      const exported = hasExportModifier(node);
      addSymbol({
        name: node.name.text,
        kind: 'enum',
        container,
        ...span,
        exported,
        defaultExport: false,
        visibility: 'public',
        async: false,
        params: [],
        returnType: null,
      });
      if (exported) exports.push({ name: node.name.text, kind: 'enum' });
    } else if (ts.isFunctionDeclaration(node)) {
      const span = getLineSpan(sf, node);
      const fnName = node.name ? node.name.text : 'default';
      if (!node.body) {
        declarationsOnly.push({
          id: `${relPath}#overload:${fnName}:${span.startLine}`,
          file: relPath,
          name: fnName,
          kind: 'function-overload',
          ...span,
          exported: hasExportModifier(node),
        });
      } else {
        const exported = hasExportModifier(node);
        const isDef = hasDefaultModifier(node);
        const isComp = relPath.endsWith('.tsx') && /^[A-Z]/.test(fnName);
        const isHook = /^use[A-Z]/.test(fnName);
        addSymbol({
          name: fnName,
          kind: isComp ? 'react-component' : isHook ? 'react-hook' : 'function',
          container,
          ...span,
          exported,
          defaultExport: isDef,
          visibility: 'public',
          async: hasAsyncModifier(node),
          params: formatParams(node.parameters, sf),
          returnType: node.type ? node.type.getText(sf) : null,
        });
        if (exported) exports.push({ name: isDef ? 'default' : fnName, kind: 'function' });
      }
    } else if (ts.isVariableStatement(node)) {
      const exported = hasExportModifier(node);
      for (const decl of node.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name)) continue;
        const vName = decl.name.text;
        const span = getLineSpan(sf, decl);
        if (decl.initializer && (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer))) {
          const fn = decl.initializer;
          const isComp = relPath.endsWith('.tsx') && /^[A-Z]/.test(vName);
          const isHook = /^use[A-Z]/.test(vName);
          addSymbol({
            name: vName,
            kind: isComp ? 'react-component' : isHook ? 'react-hook' : 'arrow-function',
            container,
            ...span,
            exported,
            defaultExport: false,
            visibility: 'public',
            async: hasAsyncModifier(fn),
            params: formatParams(fn.parameters, sf),
            returnType: fn.type ? fn.type.getText(sf) : null,
          });
          if (exported) exports.push({ name: vName, kind: 'function' });
        } else if (exported) {
          addSymbol({
            name: vName,
            kind: 'exported-const',
            container,
            ...span,
            exported: true,
            defaultExport: false,
            visibility: 'public',
            async: false,
            params: [],
            returnType: decl.type ? decl.type.getText(sf) : null,
          });
          exports.push({ name: vName, kind: 'const' });
        }
      }
    } else if (ts.isCallExpression(node)) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments.length > 0) {
        const arg = node.arguments[0];
        if (ts.isStringLiteral(arg)) {
          dynamicImports.push({ specifier: arg.text, ...resolveRelativeImport(relPath, arg.text, existingSet) });
        } else {
          dynamicImports.push({ specifier: arg.getText(sf).slice(0, 60), type: 'unresolved', target: null });
        }
      } else if (ts.isIdentifier(node.expression) && /^use[A-Z]/.test(node.expression.text)) {
        reactHooksUsed.add(node.expression.text);
      }
    }

    ts.forEachChild(node, (child) => visit(child, container));
  }

  function visitClassMember(member, clsName) {
    const span = getLineSpan(sf, member);
    if (ts.isConstructorDeclaration(member)) {
      if (!member.body) return;
      addSymbol({
        name: 'constructor',
        kind: 'constructor',
        container: clsName,
        ...span,
        exported: false,
        defaultExport: false,
        visibility: getVisibility(member),
        async: false,
        params: formatParams(member.parameters, sf),
        returnType: null,
      });
    } else if (ts.isMethodDeclaration(member)) {
      const mName = member.name.getText(sf);
      if (!member.body) {
        declarationsOnly.push({
          id: `${relPath}#overload:${clsName}.${mName}:${span.startLine}`,
          file: relPath,
          name: `${clsName}.${mName}`,
          kind: 'method-overload',
          ...span,
          exported: false,
        });
        return;
      }
      addSymbol({
        name: mName,
        kind: isStatic(member) ? 'static-method' : 'method',
        container: clsName,
        ...span,
        exported: false,
        defaultExport: false,
        visibility: getVisibility(member),
        async: hasAsyncModifier(member),
        params: formatParams(member.parameters, sf),
        returnType: member.type ? member.type.getText(sf) : null,
      });
    } else if (ts.isGetAccessorDeclaration(member) || ts.isSetAccessorDeclaration(member)) {
      const aName = member.name.getText(sf);
      addSymbol({
        name: aName,
        kind: ts.isGetAccessorDeclaration(member) ? 'getter' : 'setter',
        container: clsName,
        ...span,
        exported: false,
        defaultExport: false,
        visibility: getVisibility(member),
        async: false,
        params: formatParams(member.parameters, sf),
        returnType: member.type ? member.type.getText(sf) : null,
      });
    }
  }

  visit(sf, null);

  return {
    file: relPath,
    lineCount: sf.getLineAndCharacterOfPosition(sf.getEnd()).line + 1,
    symbols,
    declarationsOnly,
    exports,
    reExports,
    imports,
    dynamicImports,
    reactHooksUsed: Array.from(reactHooksUsed),
  };
}

export function analyzeTypeScriptFiles(repoRoot, files) {
  const existingSet = new Set(files.map((f) => f.relPath));
  const results = [];
  for (const f of files) {
    if (!/\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(f.relPath)) continue;
    const content = fs.readFileSync(f.absPath, 'utf8');
    results.push(analyzeTypeScriptFile(f.relPath, content, existingSet));
  }
  return results;
}
