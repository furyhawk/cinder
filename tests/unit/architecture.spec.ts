import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SRC_ROOT = resolve(process.cwd(), 'src');

function listSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...listSourceFiles(full));
    } else if (entry.endsWith('.ts')) {
      files.push(full);
    }
  }
  return files;
}

function runtimeImports(filePath: string): string[] {
  const source = ts.createSourceFile(
    filePath,
    readFileSync(filePath, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const imports: string[] = [];
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) {
      continue;
    }
    const clause = statement.importClause;
    if (clause?.isTypeOnly) continue;
    const named = clause?.namedBindings;
    const onlyTypeNamed =
      named !== undefined &&
      ts.isNamedImports(named) &&
      named.elements.length > 0 &&
      named.elements.every((element) => element.isTypeOnly) &&
      clause?.name === undefined;
    if (onlyTypeNamed) continue;
    const specifier = statement.moduleSpecifier.text;
    if (!specifier.startsWith('.')) continue;
    const base = resolve(dirname(filePath), specifier);
    for (const candidate of [`${base}.ts`, join(base, 'index.ts')]) {
      try {
        if (statSync(candidate).isFile()) {
          imports.push(candidate);
          break;
        }
      } catch {
        // Not a TypeScript module (for example a CSS import).
      }
    }
  }
  return imports;
}

function findCycles(graph: Map<string, string[]>): string[][] {
  const cycles: string[][] = [];
  const visit = (start: string, node: string, stack: string[], seen: Set<string>): void => {
    for (const next of graph.get(node) ?? []) {
      if (next === start) {
        cycles.push([...stack, next]);
        continue;
      }
      if (seen.has(next)) continue;
      seen.add(next);
      visit(start, next, [...stack, next], seen);
    }
  };
  for (const node of graph.keys()) {
    visit(node, node, [node], new Set([node]));
  }
  return cycles;
}

describe('architecture guardrails', () => {
  it('keeps the runtime import graph acyclic', () => {
    const files = listSourceFiles(SRC_ROOT);
    const graph = new Map<string, string[]>(
      files.map((file) => [file, runtimeImports(file)]),
    );
    const cycles = findCycles(graph).map((cycle) =>
      cycle.map((file) => relative(SRC_ROOT, file)).join(' -> '),
    );
    expect(cycles).toEqual([]);
  });

  it('keeps simulation modules free of presentation and application imports', () => {
    const forbidden = ['render', 'audio', 'ui', 'telemetry', 'app', 'profile'];
    const simFiles = listSourceFiles(join(SRC_ROOT, 'sim'));
    const violations: string[] = [];
    for (const file of simFiles) {
      for (const imported of runtimeImports(file)) {
        const relativePath = relative(join(SRC_ROOT, 'sim'), imported);
        if (forbidden.some((directory) => relativePath.startsWith(`..${directory}`))) {
          violations.push(`${relative(SRC_ROOT, file)} -> ${relative(SRC_ROOT, imported)}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
