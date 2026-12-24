import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { listPrismaMigrationFolders } from '../electron/projectFs';
import {
  captureDbSchemaSnapshot,
  computePendingDbMigration,
  generateDbMigrationPrompt,
} from '../src/shared/dbMigrations';
import { generateAllProjectFiles } from '../src/shared/generators';
import { diffProjectHistoryEvents } from '../src/shared/projectHistory';
import { generateBootstrapPrompt, generateFeatureSlicePrompt } from '../src/shared/prompts';
import { NEXTJS_PRISMA_PRESET, REACT_EXPRESS_PRISMA_PRESET } from '../src/shared/stackMode';
import type { VcmProject } from '../src/shared/types';

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'carbon-dbmig-'));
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

function makeDbProject(language: 'id' | 'en' = 'id'): VcmProject {
  return {
    version: 2,
    createdAt: '2026-12-21T00:00:00Z',
    updatedAt: '2026-12-21T00:00:00Z',
    prd: {
      projectName: 'TokoMigrasi',
      description: 'Database migration safety test',
      language,
      techStackPreset: NEXTJS_PRISMA_PRESET,
      techStackCustom: '',
      useDocker: false,
      visualTheme: { primaryColor: '#2563eb', style: 'Modern', mode: 'light', notes: '' },
      roles: [{ id: 'r1', name: 'Admin', description: '' }],
      databaseConfig: {
        engine: 'postgresql',
        host: 'localhost',
        port: '5432',
        databaseName: 'toko_db',
        username: 'secret_mig_user',
        password: 'SuperSecretMigPassword!9',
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
          name: 'Produk',
          slugCode: '100',
          description: 'Kelola produk',
          access: { visibility: 'private', allRoles: false, roleIds: ['r1'] },
          images: [],
        },
      },
      {
        id: 'ep1',
        type: 'endpoint',
        position: { x: 480, y: 80 },
        data: {
          kind: 'endpoint',
          name: 'Simpan Produk',
          boundedContextId: null,
          crud: ['create', 'read'],
          access: { visibility: 'private', allRoles: false, roleIds: ['r1'] },
          description: 'Simpan data produk',
          validationRules: '',
          expectedResult: 'Produk tersimpan',
        },
      },
      {
        id: 'db_produk',
        type: 'database',
        position: { x: 960, y: 80 },
        data: {
          kind: 'database',
          name: 'produk',
          description: 'Daftar produk',
          columns: [
            { id: 'c1', name: 'nama', type: 'text', required: true, notes: '' },
            { id: 'c2', name: 'catatan_lama', type: 'text', required: false, notes: '' },
          ],
        },
      },
    ],
    edges: [{ id: 's1', source: 'p1', target: 'ep1', kind: 'page_to_endpoint', status: 'todo' }],
  };
}

describe('hybrid database migration ledger & prompts', () => {
  it('auto-diffs pending M001, locks M001 when applied, detects destructive M002 changes, and logs to history', () => {
    const base = makeDbProject('id');

    // Initial pending migration M001
    const pending1 = computePendingDbMigration(base);
    expect(pending1.hasChanges).toBe(true);
    expect(pending1.hasDestructiveChanges).toBe(false);
    expect(pending1.suggestedMigrationId).toBe('M001');
    expect(pending1.suggestedSlug).toBe('init_schema');

    // Lock M001 as applied
    const afterM001: VcmProject = {
      ...base,
      dbMigrations: [
        {
          id: 'M001',
          name: 'init_schema',
          status: 'applied',
          appliedAt: '2026-12-21T01:00:00Z',
          summary: pending1.summary,
          prismaFolder: '20261221010000_m001_init_schema',
          snapshot: captureDbSchemaSnapshot(base),
        },
      ],
    };

    expect(computePendingDbMigration(afterM001).hasChanges).toBe(false);

    // History records db_migration.applied
    const historyEvents = diffProjectHistoryEvents(base, afterM001, '2026-12-21T01:00:00Z');
    expect(historyEvents.some((e) => e.type === 'db_migration.applied')).toBe(true);

    // Mutate canvas: add new table kupon, add required column stok, drop catatan_lama
    const withPendingM002: VcmProject = {
      ...afterM001,
      nodes: [
        ...afterM001.nodes.filter((n) => n.id !== 'db_produk'),
        {
          id: 'db_produk',
          type: 'database',
          position: { x: 960, y: 80 },
          data: {
            kind: 'database',
            name: 'produk',
            description: 'Daftar produk',
            columns: [
              { id: 'c1', name: 'nama', type: 'text', required: true, notes: '' },
              { id: 'c3', name: 'stok', type: 'number', required: true, notes: '' },
            ],
          },
        },
        {
          id: 'db_kupon',
          type: 'database',
          position: { x: 960, y: 300 },
          data: {
            kind: 'database',
            name: 'kupon',
            description: 'Kupon diskon',
            columns: [{ id: 'c4', name: 'kode', type: 'text', required: true, notes: '' }],
          },
        },
      ],
    };

    const pending2 = computePendingDbMigration(withPendingM002);
    expect(pending2.hasChanges).toBe(true);
    expect(pending2.hasDestructiveChanges).toBe(true);
    expect(pending2.suggestedMigrationId).toBe('M002');
    expect(pending2.changes.some((c) => c.kind === 'table_added')).toBe(true);
    expect(pending2.changes.some((c) => c.kind === 'column_removed' && c.risk === 'destructive')).toBe(
      true,
    );

    const migPrompt = generateDbMigrationPrompt(withPendingM002, ['20261221010000_m001_init_schema']);
    const agents = generateAllProjectFiles(withPendingM002)['AGENTS.md'];
    const boot = generateBootstrapPrompt(withPendingM002);
    const slice = generateFeatureSlicePrompt(withPendingM002, 's1');

    for (const text of [migPrompt, agents, boot, slice]) {
      expect(text).toContain('M001 (20261221010000_m001_init_schema)');
      expect(text).toContain('NEVER');
      expect(text).toContain('prisma migrate reset');
      expect(text).toContain('M002');
      expect(text).toContain('Expand-Contract');
      expect(text).not.toContain('SuperSecretMigPassword!9');
    }
    expect(migPrompt).toContain('<TASK type="database_migration" id="M002"');
    expect(migPrompt).toContain('<PRISMA_VERSION_GUARD>');
    expect(migPrompt).toContain('<DESTRUCTIVE_CHANGE_PLAYBOOK>');
    expect(migPrompt).toContain('<FORBIDDEN_COMMANDS>');
    expect(migPrompt).toContain('<ERROR_RECOVERY_RULES>');
    expect(migPrompt).toContain('npx prisma migrate dev --create-only --name m002_');
    expect(migPrompt).toContain('npx prisma migrate diff --from-schema-datasource');
    expect(migPrompt).toContain('npx prisma migrate deploy');
    expect(migPrompt).toContain('<FINAL_REPORT_FORMAT>');

    const expressProj: VcmProject = {
      ...withPendingM002,
      prd: { ...withPendingM002.prd, techStackPreset: REACT_EXPRESS_PRISMA_PRESET },
    };
    const expressMig = generateDbMigrationPrompt(expressProj);
    expect(expressMig).toContain('--schema=server/prisma/schema.prisma');
  });

  it('lists detected prisma/migrations folders safely on disk', async () => {
    const dir = await makeTempDir();
    await fs.mkdir(path.join(dir, 'prisma', 'migrations', '20261221_m001_init'), {
      recursive: true,
    });
    await fs.mkdir(path.join(dir, 'prisma', 'migrations', '20261221_m002_add_kupon'), {
      recursive: true,
    });
    await fs.writeFile(path.join(dir, 'prisma', 'migrations', 'migration_lock.toml'), 'provider = "postgresql"');

    const folders = await listPrismaMigrationFolders(dir);
    expect(folders).toEqual(['20261221_m001_init', '20261221_m002_add_kupon']);
  });
});
