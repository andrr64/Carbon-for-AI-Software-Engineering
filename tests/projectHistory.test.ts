import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openOrInitProject, readProjectHistory, syncProjectFiles } from '../electron/projectFs';
import {
  MAX_HISTORY_ENTRIES,
  diffProjectHistoryEvents,
  generateHistoryMarkdown,
  parseHistoryJsonl,
  serializeHistoryJsonl,
} from '../src/shared/projectHistory';
import { CARBON_MANAGED_MARKER } from '../src/shared/projectStructure';
import type { ProjectHistoryEntry, VcmProject } from '../src/shared/types';

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'carbon-history-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
});

function makeBaseProject(): VcmProject {
  return {
    version: 2,
    createdAt: '2026-12-21T00:00:00Z',
    updatedAt: '2026-12-21T00:00:00Z',
    prd: {
      projectName: 'AuditApp',
      description: 'Test app',
      language: 'id',
      techStackPreset: 'Static (HTML + CSS + JS)',
      techStackCustom: '',
      visualTheme: {
        primaryColor: '#2563eb',
        style: 'Modern Minimalist',
        mode: 'light',
        notes: '',
      },
      roles: [],
      databaseConfig: {
        engine: 'postgresql',
        host: 'localhost',
        port: '5432',
        databaseName: 'audit_db',
        username: 'secret_user_history',
        password: 'SuperSecretHistoryPassword!1',
        ssl: false,
        sqlitePath: './dev.db',
      },
    },
    nodes: [
      {
        id: 'p1',
        type: 'page',
        position: { x: 40, y: 80 },
        data: {
          kind: 'page',
          name: 'Home',
          slugCode: '100',
          description: '',
          access: { visibility: 'public', allRoles: true, roleIds: [] },
          images: [],
        },
      },
    ],
    edges: [],
  };
}

describe('project history & consistency logging', () => {
  it('captures meaningful architectural changes while ignoring pure position drag noise', () => {
    const base = makeBaseProject();

    const created = diffProjectHistoryEvents(null, base, '2026-12-21T00:00:00Z');
    expect(created).toHaveLength(1);
    expect(created[0].type).toBe('project.created');
    expect(created[0].category).toBe('lifecycle');

    // Pure drag move emits zero events
    const moved: VcmProject = {
      ...base,
      nodes: [{ ...base.nodes[0], position: { x: 200, y: 300 } }],
    };
    expect(diffProjectHistoryEvents(base, moved, '2026-12-21T00:01:00Z')).toEqual([]);

    // Meaningful structural, stack, access, and design changes emit events
    const changed: VcmProject = {
      ...base,
      prd: {
        ...base.prd,
        techStackPreset: 'Next.js + TypeScript + Tailwind + PostgreSQL (Prisma)',
        useDocker: true,
        roles: [{ id: 'r1', name: 'Admin', description: '' }],
        visualTheme: { ...base.prd.visualTheme, mode: 'dark' },
      },
      nodes: [
        {
          id: 'p1',
          type: 'page',
          position: { x: 40, y: 80 },
          data: {
            kind: 'page',
            name: 'Home',
            slugCode: '100',
            description: '',
            access: { visibility: 'private', allRoles: false, roleIds: ['r1'] },
            images: [],
          },
        },
        {
          id: 'db1',
          type: 'database',
          position: { x: 600, y: 80 },
          data: { kind: 'database', name: 'users', description: '', columns: [] },
        },
      ],
    };

    const events = diffProjectHistoryEvents(base, changed, '2026-12-21T00:02:00Z');
    const types = events.map((e) => e.type);
    expect(types).toContain('stack.changed');
    expect(types).toContain('stack.docker_changed');
    expect(types).toContain('design.updated');
    expect(types).toContain('role.added');
    expect(types).toContain('access.changed');
    expect(types).toContain('node.added');

    const dockerOffEvents = diffProjectHistoryEvents(
      changed,
      { ...changed, prd: { ...changed.prd, useDocker: false } },
      '2026-12-21T00:03:00Z',
    );
    expect(dockerOffEvents.some((e) => e.type === 'stack.docker_changed')).toBe(true);
    expect(dockerOffEvents.find((e) => e.type === 'stack.docker_changed')?.summary).toContain(
      'dinonaktifkan',
    );

    const md = generateHistoryMarkdown(events, changed);
    expect(md.startsWith(CARBON_MANAGED_MARKER)).toBe(true);
    expect(md).not.toContain('secret_user_history');
    expect(md).not.toContain('SuperSecretHistoryPassword!1');
  });

  it('rotates JSONL entries safely and persists .carbon/history.jsonl + docs/specs/HISTORY.md without leaking DB secrets', async () => {
    const manyEntries: ProjectHistoryEntry[] = Array.from(
      { length: MAX_HISTORY_ENTRIES + 50 },
      (_, i) => ({
        id: `evt_${i}`,
        ts: '2026-12-21T00:00:00Z',
        category: 'structure',
        type: 'node.added',
        summary: `Event ${i}`,
      }),
    );
    const serialized = serializeHistoryJsonl(manyEntries);
    const parsed = parseHistoryJsonl(`${serialized}\n{broken json line}\n`);
    expect(parsed).toHaveLength(MAX_HISTORY_ENTRIES);
    expect(parsed[0].id).toBe('evt_50');

    const root = await makeTempDir();
    const projectDir = path.join(root, 'logged-app');
    await fs.mkdir(projectDir);
    const initRes = await openOrInitProject(projectDir);
    expect(initRes.ok).toBe(true);
    if (!initRes.ok) return;

    const updated = makeBaseProject();
    await syncProjectFiles(projectDir, updated);

    const history = await readProjectHistory(projectDir);
    expect(history.some((e) => e.type === 'project.created')).toBe(true);
    expect(history.some((e) => e.type === 'node.added')).toBe(true);

    const rawJsonl = await fs.readFile(path.join(projectDir, '.carbon', 'history.jsonl'), 'utf-8');
    const rawMd = await fs.readFile(path.join(projectDir, 'docs', 'specs', 'HISTORY.md'), 'utf-8');
    expect(rawJsonl).not.toContain('secret_user_history');
    expect(rawJsonl).not.toContain('SuperSecretHistoryPassword!1');
    expect(rawMd).not.toContain('secret_user_history');
    expect(rawMd).not.toContain('SuperSecretHistoryPassword!1');
    expect(rawMd.startsWith(CARBON_MANAGED_MARKER)).toBe(true);
  });
});
