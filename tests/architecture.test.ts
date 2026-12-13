import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = path.resolve(__dirname, '..');
const IGNORED_DIRS = new Set(['.agent', '.git', 'dist', 'dist-electron', 'docs', 'node_modules', 'release']);
const SOURCE_EXTENSIONS = new Set(['.mjs', '.ts', '.tsx']);

interface ParsedImport {
  line: number;
  specifier: string;
  isSideEffect: boolean;
  namedBlock: string | null;
}

interface RankTuple {
  group: number;
  subgroup: number;
  specifier: string;
}

function asciiCompare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function toPosix(p: string): string {
  return p.split(path.sep).join('/');
}

async function collectFiles(relDir: string): Promise<string[]> {
  const absDir = path.join(ROOT_DIR, relDir);
  const entries = await fs.readdir(absDir, { withFileTypes: true });
  const collected: string[] = [];

  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const relPath = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) {
      collected.push(...(await collectFiles(relPath)));
    } else if (SOURCE_EXTENSIONS.has(path.posix.extname(entry.name))) {
      collected.push(relPath);
    }
  }
  return collected;
}

async function getAllProjectSourceFiles(): Promise<string[]> {
  const dirs = ['electron', 'scripts', 'src', 'tests'];
  const groups = await Promise.all(dirs.map((d) => collectFiles(d)));
  return ['vite.config.ts', ...groups.flat()].sort(asciiCompare);
}

function parseImports(content: string): ParsedImport[] {
  const lines = content.split(/\r?\n/);
  const imports: ParsedImport[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!/^\s*import\b/.test(line)) continue;

    const startLine = i + 1;
    let statement = line;
    while (!statement.includes(';') && i + 1 < lines.length) {
      i++;
      statement += `\n${lines[i]}`;
    }

    const trimmed = statement.trim();
    const sideEffectMatch = trimmed.match(/^import\s+['"]([^'"]+)['"]\s*;?$/);
    if (sideEffectMatch) {
      imports.push({
        line: startLine,
        specifier: sideEffectMatch[1],
        isSideEffect: true,
        namedBlock: null,
      });
      continue;
    }

    const fromMatch = trimmed.match(/from\s+['"]([^'"]+)['"]\s*;?$/);
    if (!fromMatch) continue;

    const namedMatch = trimmed.match(/\{([\s\S]*?)\}/);
    imports.push({
      line: startLine,
      specifier: fromMatch[1],
      isSideEffect: false,
      namedBlock: namedMatch ? namedMatch[1] : null,
    });
  }

  return imports;
}

function getImportRank(specifier: string, isSideEffect: boolean): RankTuple {
  if (isSideEffect) {
    const isLocal = specifier.startsWith('./') || specifier.startsWith('../');
    return { group: 6, subgroup: isLocal ? 1 : 0, specifier };
  }
  if (specifier.startsWith('node:')) {
    return { group: 1, subgroup: 0, specifier };
  }
  if (!specifier.startsWith('.') && !specifier.startsWith('@/')) {
    const isReact =
      specifier === 'react' ||
      specifier.startsWith('react/') ||
      specifier === 'react-dom' ||
      specifier.startsWith('react-dom/');
    return { group: 2, subgroup: isReact ? 0 : 1, specifier };
  }
  if (specifier.startsWith('@/')) {
    if (specifier.startsWith('@/shared/')) return { group: 3, subgroup: 0, specifier };
    if (specifier.startsWith('@/lib/')) return { group: 3, subgroup: 1, specifier };
    if (specifier.startsWith('@/store/')) return { group: 3, subgroup: 2, specifier };
    if (specifier.startsWith('@/components/ui/')) return { group: 3, subgroup: 3, specifier };
    return { group: 3, subgroup: 4, specifier };
  }
  if (specifier.startsWith('../')) {
    return { group: 4, subgroup: 0, specifier };
  }
  return { group: 5, subgroup: 0, specifier };
}

function compareRank(a: RankTuple, b: RankTuple): number {
  if (a.group !== b.group) return a.group - b.group;
  if (a.subgroup !== b.subgroup) return a.subgroup - b.subgroup;
  return asciiCompare(a.specifier, b.specifier);
}

function resolveInternalTarget(fromFile: string, specifier: string): string | null {
  if (specifier.startsWith('@/')) {
    return `src/${specifier.slice(2)}`;
  }
  if (specifier.startsWith('.')) {
    return toPosix(path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), specifier)));
  }
  return null;
}

function assertLayerAllowed(fromFile: string, imp: ParsedImport, violations: string[]): void {
  const spec = imp.specifier;
  const resolved = resolveInternalTarget(fromFile, spec);
  const loc = `${fromFile}:${imp.line} (${spec})`;

  if (fromFile.startsWith('src/') && spec.startsWith('../')) {
    violations.push(`Parent relative import forbidden in src/: ${loc}`);
  }

  const isNodeBuiltin = spec.startsWith('node:');
  const isElectron = spec === 'electron';
  const isReact =
    spec === 'react' ||
    spec.startsWith('react/') ||
    spec === 'react-dom' ||
    spec.startsWith('react-dom/');
  const isExternal = !isNodeBuiltin && !spec.startsWith('.') && !spec.startsWith('@/');
  const isSameDirSibling = spec.startsWith('./') && !spec.slice(2).includes('/');

  if (fromFile.startsWith('src/shared/')) {
    if (!isSameDirSibling || !resolved?.startsWith('src/shared/')) {
      violations.push(`src/shared may only import sibling ./ files inside src/shared: ${loc}`);
    }
    return;
  }

  if (fromFile.startsWith('src/lib/')) {
    if (!isExternal || (spec !== 'clsx' && spec !== 'tailwind-merge')) {
      violations.push(`src/lib may only import clsx or tailwind-merge: ${loc}`);
    }
    return;
  }

  if (fromFile.startsWith('src/store/')) {
    const ok =
      spec === 'zustand' ||
      spec.startsWith('@/shared/') ||
      (isSameDirSibling && resolved?.startsWith('src/store/'));
    if (!ok) {
      violations.push(`src/store layer violation: ${loc}`);
    }
    return;
  }

  if (fromFile.startsWith('src/components/ui/')) {
    const ok =
      isReact ||
      spec === 'class-variance-authority' ||
      spec.startsWith('@/lib/') ||
      (isSameDirSibling && resolved?.startsWith('src/components/ui/'));
    if (!ok) {
      violations.push(`src/components/ui layer violation: ${loc}`);
    }
    return;
  }

  if (fromFile.startsWith('src/components/edges/')) {
    const ok =
      isReact ||
      (isExternal && !isElectron) ||
      spec.startsWith('@/shared/') ||
      spec.startsWith('@/lib/') ||
      (isSameDirSibling && resolved?.startsWith('src/components/edges/'));
    if (!ok) {
      violations.push(`src/components/edges layer violation: ${loc}`);
    }
    return;
  }

  if (fromFile.startsWith('src/components/nodes/')) {
    const ok =
      isReact ||
      (isExternal && !isElectron) ||
      spec.startsWith('@/shared/') ||
      spec.startsWith('@/lib/') ||
      spec.startsWith('@/store/') ||
      (isSameDirSibling && resolved?.startsWith('src/components/nodes/'));
    if (!ok) {
      violations.push(`src/components/nodes layer violation: ${loc}`);
    }
    return;
  }

  if (fromFile.startsWith('src/components/inspector/')) {
    const ok =
      isReact ||
      (isExternal && !isElectron) ||
      spec.startsWith('@/shared/') ||
      spec.startsWith('@/lib/') ||
      spec.startsWith('@/store/') ||
      spec.startsWith('@/components/ui/') ||
      (isSameDirSibling && resolved?.startsWith('src/components/inspector/'));
    if (!ok) {
      violations.push(`src/components/inspector layer violation: ${loc}`);
    }
    return;
  }

  if (fromFile.startsWith('src/components/')) {
    const ok =
      isReact ||
      (isExternal && !isElectron) ||
      spec.startsWith('@/shared/') ||
      spec.startsWith('@/lib/') ||
      spec.startsWith('@/store/') ||
      spec.startsWith('@/components/') ||
      spec.startsWith('./');
    if (!ok || resolved === 'src/App') {
      violations.push(`src/components layer violation: ${loc}`);
    }
    return;
  }

  if (fromFile === 'src/App.tsx' || fromFile === 'src/main.tsx' || fromFile === 'src/env.d.ts') {
    const ok =
      isReact ||
      (isExternal && !isElectron) ||
      spec.startsWith('@/shared/') ||
      spec.startsWith('@/store/') ||
      spec.startsWith('@/components/') ||
      spec.startsWith('./');
    if (!ok) {
      violations.push(`src entry layer violation: ${loc}`);
    }
    return;
  }

  if (fromFile.startsWith('electron/')) {
    const ok =
      isNodeBuiltin ||
      isElectron ||
      spec.startsWith('../src/shared/') ||
      (isSameDirSibling && resolved?.startsWith('electron/'));
    if (!ok) {
      violations.push(`electron layer violation: ${loc}`);
    }
    return;
  }

  if (fromFile.startsWith('scripts/') || fromFile === 'vite.config.ts') {
    const ok = isNodeBuiltin || (isExternal && !isElectron && !isReact);
    if (!ok) {
      violations.push(`build/script layer violation: ${loc}`);
    }
  }
}

describe('architecture & import-order zero-tolerance enforcement', () => {
  it('enforces layer boundaries, zero ../ in src/, strict import group order, and sorted named specifiers', async () => {
    const files = await getAllProjectSourceFiles();
    const violations: string[] = [];

    for (const file of files) {
      const content = await fs.readFile(path.join(ROOT_DIR, file), 'utf-8');
      const imports = parseImports(content);

      let prevRank: RankTuple | null = null;
      for (const imp of imports) {
        assertLayerAllowed(file, imp, violations);

        const rank = getImportRank(imp.specifier, imp.isSideEffect);
        if (prevRank && compareRank(prevRank, rank) > 0) {
          violations.push(
            `Out-of-order import at ${file}:${imp.line} -> '${imp.specifier}' must precede '${prevRank.specifier}'`,
          );
        }
        prevRank = rank;

        if (imp.namedBlock) {
          const items = imp.namedBlock
            .split(',')
            .map((part) => part.trim())
            .filter(Boolean)
            .map((part) => {
              const isType = part.startsWith('type ');
              const clean = isType ? part.slice(5).trim() : part;
              const name = clean.split(/\s+as\s+/)[0].trim();
              return { isType, name };
            });

          for (let i = 1; i < items.length; i++) {
            const prev = items[i - 1];
            const curr = items[i];
            if (prev.isType && !curr.isType) {
              violations.push(
                `Inline type specifier must come after value specifiers at ${file}:${imp.line} (${imp.specifier}): type ${prev.name} before ${curr.name}`,
              );
            } else if (prev.isType === curr.isType && asciiCompare(prev.name, curr.name) > 0) {
              violations.push(
                `Unsorted named import specifier at ${file}:${imp.line} (${imp.specifier}): '${prev.name}' should come after '${curr.name}'`,
              );
            }
          }
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('has zero circular dependencies across internal modules', async () => {
    const files = await getAllProjectSourceFiles();
    const fileSet = new Set(files);
    const adj = new Map<string, string[]>();

    for (const file of files) {
      const content = await fs.readFile(path.join(ROOT_DIR, file), 'utf-8');
      const imports = parseImports(content);
      const targets: string[] = [];

      for (const imp of imports) {
        const resolved = resolveInternalTarget(file, imp.specifier);
        if (!resolved) continue;
        for (const ext of ['', '.ts', '.tsx', '.mjs']) {
          const candidate = `${resolved}${ext}`;
          if (fileSet.has(candidate)) {
            targets.push(candidate);
            break;
          }
        }
      }

      adj.set(file, targets);
    }

    const visited = new Set<string>();
    const active = new Set<string>();
    const cycles: string[] = [];

    function dfs(node: string, trail: string[]): void {
      visited.add(node);
      active.add(node);
      for (const next of adj.get(node) ?? []) {
        if (active.has(next)) {
          cycles.push([...trail, next].join(' -> '));
        } else if (!visited.has(next)) {
          dfs(next, [...trail, next]);
        }
      }
      active.delete(node);
    }

    for (const file of files) {
      if (!visited.has(file)) {
        dfs(file, [file]);
      }
    }

    expect(cycles).toEqual([]);
  });
});
