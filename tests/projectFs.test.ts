import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ExternalProjectChangeError,
  clearKnownProjectHash,
  deleteDesignImage,
  loadRecentProjects,
  openOrInitProject,
  pingDatabaseConnection,
  readDesignImageDataUrl,
  removeRecentProject,
  renameDesignImages,
  sanitizeLoadedProject,
  saveDesignImage,
  syncProjectFiles,
} from '../electron/projectFs';
import type { VcmProject } from '../src/shared/types';

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function makeMockPngBase64(body: string): string {
  return Buffer.concat([PNG_HEADER, Buffer.from(body, 'utf-8')]).toString('base64');
}

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vcm-test-'));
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

describe('projectFs strict local sync & image lifecycle', () => {
  it('rejects non-empty folders that are not VCM projects', async () => {
    const root = await makeTempDir();
    const projectDir = path.join(root, 'non-empty');
    await fs.mkdir(projectDir);
    await fs.writeFile(path.join(projectDir, 'existing.txt'), 'hello', 'utf-8');

    const recentPath = path.join(root, 'recent.json');
    const result = await openOrInitProject(projectDir, recentPath);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('FOLDER_NOT_EMPTY');
    }
  });

  it('initializes empty folder with .carbon/project.json and all required files, reloads existing Carbon & legacy .vcm projects, and manages recent projects', async () => {
    const root = await makeTempDir();
    const projectDir = path.join(root, 'my-new-app');
    await fs.mkdir(projectDir);
    const recentPath = path.join(root, 'recent.json');

    const initRes = await openOrInitProject(projectDir, recentPath);
    expect(initRes.ok).toBe(true);
    if (!initRes.ok) return;
    expect(initRes.isNew).toBe(true);

    const files = await fs.readdir(projectDir);
    expect(files).toEqual(
      expect.arrayContaining([
        '.carbon',
        '.env',
        '.env.example',
        '.gitignore',
        'AGENTS.md',
        'GEMINI.md',
        'docs',
      ]),
    );
    const specFiles = await fs.readdir(path.join(projectDir, 'docs', 'specs'));
    expect(specFiles.sort()).toEqual([
      'ARCHITECTURE.md',
      'DESIGN_SYSTEM.md',
      'HISTORY.md',
      'PRD.md',
      'SCHEMA.md',
    ]);
    expect(initRes.project.version).toBe(2);

    const gitignoreContent = await fs.readFile(path.join(projectDir, '.gitignore'), 'utf-8');
    expect(gitignoreContent).toContain('.env');
    expect(gitignoreContent).toContain('!.env.example');

    // Reopen existing Carbon project
    const reopenRes = await openOrInitProject(projectDir, recentPath);
    expect(reopenRes.ok).toBe(true);
    if (reopenRes.ok) {
      expect(reopenRes.isNew).toBe(false);
    }

    // Backwards-compatibility: reopen legacy .vcm/project.json folder cleanly
    const legacyDir = path.join(root, 'legacy-vcm-app');
    await fs.mkdir(path.join(legacyDir, '.vcm'), { recursive: true });
    await fs.writeFile(
      path.join(legacyDir, '.vcm', 'project.json'),
      JSON.stringify(initRes.project, null, 2),
      'utf-8',
    );
    const legacyRes = await openOrInitProject(legacyDir);
    expect(legacyRes.ok).toBe(true);
    if (legacyRes.ok) {
      expect(legacyRes.isNew).toBe(false);
    }

    const recents = await loadRecentProjects(recentPath);
    expect(recents).toHaveLength(1);
    expect(recents[0].folderPath).toBe(path.resolve(projectDir));

    const afterRemove = await removeRecentProject(recentPath, projectDir);
    expect(afterRemove).toHaveLength(0);
  });

  it('saves, safely swaps/renames in two phases, deletes, and cleans up orphan PNGs on sync', async () => {
    const root = await makeTempDir();
    const projectDir = path.join(root, 'app-images');
    await fs.mkdir(projectDir);
    const initRes = await openOrInitProject(projectDir);
    if (!initRes.ok) throw new Error('Failed init');

    const samplePng1 = makeMockPngBase64('png-one');
    const samplePng2 = makeMockPngBase64('png-two');

    await saveDesignImage(projectDir, 'kasir-482-01.png', samplePng1);
    await saveDesignImage(projectDir, 'kasir-482-02.png', samplePng2);

    // Swap 01 <-> 02 without clobbering
    await renameDesignImages(projectDir, [
      { from: 'kasir-482-01.png', to: 'kasir-482-02.png' },
      { from: 'kasir-482-02.png', to: 'kasir-482-01.png' },
    ]);

    const swappedFirst = await readDesignImageDataUrl(projectDir, 'kasir-482-01.png');
    expect(swappedFirst).toBe(`data:image/png;base64,${samplePng2}`);

    // Save an orphan PNG that is NOT referenced in project.json -> syncProjectFiles removes it
    await saveDesignImage(projectDir, 'orphan-999-01.png', samplePng1);

    const updatedProject: VcmProject = {
      ...initRes.project,
      nodes: [
        {
          id: 'p1',
          type: 'page',
          position: { x: 40, y: 80 },
          data: {
            kind: 'page',
            name: 'Kasir',
            slugCode: '482',
            description: '',
            access: { visibility: 'public', allRoles: true, roleIds: [] },
            images: [{ id: 'img1', filename: 'kasir-482-01.png', order: 1 }],
          },
        },
      ],
    };

    await syncProjectFiles(projectDir, updatedProject);

    const designFiles = await fs.readdir(path.join(projectDir, 'docs', 'designs'));
    expect(designFiles).toEqual(['kasir-482-01.png']);

    await deleteDesignImage(projectDir, 'kasir-482-01.png');
    expect(await readDesignImageDataUrl(projectDir, 'kasir-482-01.png')).toBeNull();
  });

  it('writes real DB credentials only to .env, excludes them from project.json and .env.example, preserves custom .env/.gitignore lines, and hydrates on reopen', async () => {
    const root = await makeTempDir();
    const projectDir = path.join(root, 'secure-db-app');
    await fs.mkdir(projectDir);
    const initRes = await openOrInitProject(projectDir);
    if (!initRes.ok) throw new Error('Failed init');

    await fs.writeFile(path.join(projectDir, '.env'), 'CUSTOM_API_KEY="abc123"\n', 'utf-8');
    await fs.writeFile(path.join(projectDir, '.gitignore'), 'coverage/\n', 'utf-8');

    const withSecretDb: VcmProject = {
      ...initRes.project,
      prd: {
        ...initRes.project.prd,
        databaseConfig: {
          engine: 'postgresql',
          host: '10.0.0.5',
          port: '5432',
          databaseName: 'kasir_prod',
          username: 'rahasia_user',
          password: 'SuperSecretPassword!99',
          ssl: true,
          sqlitePath: './dev.db',
        },
      },
    };

    await syncProjectFiles(projectDir, withSecretDb);

    const envText = await fs.readFile(path.join(projectDir, '.env'), 'utf-8');
    const envExampleText = await fs.readFile(path.join(projectDir, '.env.example'), 'utf-8');
    const projectJsonText = await fs.readFile(
      path.join(projectDir, '.carbon', 'project.json'),
      'utf-8',
    );
    const gitignoreText = await fs.readFile(path.join(projectDir, '.gitignore'), 'utf-8');

    expect(envText).toContain('CUSTOM_API_KEY="abc123"');
    expect(envText).toContain('DB_USER="rahasia_user"');
    expect(envText).toContain('DB_PASSWORD="SuperSecretPassword!99"');
    expect(envText).toContain('sslmode=require');

    expect(envExampleText).toContain('DB_USER="your_db_username"');
    expect(envExampleText).toContain('DB_PASSWORD="your_db_password"');
    expect(envExampleText).not.toContain('rahasia_user');
    expect(envExampleText).not.toContain('SuperSecretPassword!99');

    expect(projectJsonText).not.toContain('rahasia_user');
    expect(projectJsonText).not.toContain('SuperSecretPassword!99');
    expect(projectJsonText).toContain('kasir_prod');

    expect(gitignoreText).toContain('coverage/');
    expect(gitignoreText).toContain('.env');
    expect(gitignoreText).toContain('!.env.example');

    const reopened = await openOrInitProject(projectDir);
    expect(reopened.ok).toBe(true);
    if (reopened.ok) {
      expect(reopened.project.prd.databaseConfig?.username).toBe('rahasia_user');
      expect(reopened.project.prd.databaseConfig?.password).toBe('SuperSecretPassword!99');
      expect(reopened.project.prd.databaseConfig?.databaseName).toBe('kasir_prod');
    }
  });

  it('rejects unsafe design image filenames, path traversals, empty payloads, and >25 MB payloads', async () => {
    const root = await makeTempDir();
    const projectDir = path.join(root, 'image-security');
    await fs.mkdir(projectDir);
    const validPayload = makeMockPngBase64('png-valid');

    await expect(saveDesignImage(projectDir, 'bad\0name.png', validPayload)).rejects.toThrow();
    await expect(saveDesignImage(projectDir, '../evil.png', validPayload)).rejects.toThrow();
    await expect(saveDesignImage(projectDir, '..\\evil.png', validPayload)).rejects.toThrow();
    await expect(saveDesignImage(projectDir, 'script.svg', validPayload)).rejects.toThrow();
    await expect(saveDesignImage(projectDir, 'valid.png', '')).rejects.toThrow();

    const fakePng = Buffer.from('<script>alert(1)</script>', 'utf-8').toString('base64');
    await expect(saveDesignImage(projectDir, 'fake.png', fakePng)).rejects.toThrow(
      'Invalid PNG image header.',
    );

    const oversized = Buffer.concat([PNG_HEADER, Buffer.alloc(25 * 1024 * 1024, 1)]).toString(
      'base64',
    );
    await expect(saveDesignImage(projectDir, 'too-big.png', oversized)).rejects.toThrow();
  });

  it('sanitizes malicious .carbon/project.json payloads and rejects symlink escapes', async () => {
    const root = await makeTempDir();
    const projectDir = path.join(root, 'malicious-carbon-project');
    await fs.mkdir(path.join(projectDir, '.carbon'), { recursive: true });

    const craftedJson = JSON.stringify({
      version: 1,
      __proto__: { polluted: true },
      prd: {
        projectName: 'CraftedApp',
        description: '',
        language: 'en',
        techStackPreset: '',
        techStackCustom: '',
        visualTheme: { primaryColor: 'not-a-color;alert(1)', style: 'Modern', notes: '' },
        roles: [{ id: 'r1', name: 'Admin', description: '' }],
      },
      nodes: [
        {
          id: 'p1',
          type: 'page',
          position: { x: 10, y: 20 },
          data: {
            kind: 'page',
            name: 'Home',
            slugCode: '100',
            description: '',
            access: { visibility: 'public', allRoles: true, roleIds: [] },
            images: [
              { id: 'bad1', filename: '../../outside.png', order: 1 },
              { id: 'good1', filename: 'home-100-01.png', order: 2 },
            ],
            sections: [
              {
                id: 'sec1',
                title: 'Hero',
                content: 'Safe',
                grid: {
                  columns: 99,
                  items: [
                    { id: 'gi1', title: 'Left', content: 'Video' },
                    { id: '', title: 'Bad', content: 'Drop' },
                  ],
                },
              },
            ],
          },
        },
        {
          id: 'bc1',
          type: 'bounded_context',
          position: { x: 300, y: 20 },
          data: {
            kind: 'bounded_context',
            name: 'Domain',
            description: '',
            color: 'red; background-image: url(https://evil.test)',
          },
        },
        {
          id: 'bad_node',
          type: 'page',
          position: { x: 'NaN', y: 0 },
          data: { kind: 'page', name: 'Broken' },
        },
      ],
      edges: [],
    });

    await fs.writeFile(path.join(projectDir, '.carbon', 'project.json'), craftedJson, 'utf-8');
    const opened = await openOrInitProject(projectDir);
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;

    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(opened.project.prd.visualTheme.primaryColor).toBe('#2563eb');
    expect(opened.project.nodes).toHaveLength(2);
    const page = opened.project.nodes.find((n) => n.id === 'p1');
    expect(page?.type).toBe('page');
    if (page?.type === 'page') {
      expect(page.data.images.map((img) => img.filename)).toEqual(['home-100-01.png']);
      expect(page.data.sections).toEqual([
        {
          id: 'sec1',
          title: 'Hero',
          content: 'Safe',
          grid: {
            columns: 2,
            items: [{ id: 'gi1', title: 'Left', content: 'Video' }],
          },
        },
      ]);
    }
    const ctx = opened.project.nodes.find((n) => n.id === 'bc1');
    expect(ctx?.type).toBe('bounded_context');
    if (ctx?.type === 'bounded_context') {
      expect(ctx.data.color).toBe('#6366f1');
    }

    // Verify symlink escapes in docs/designs are rejected (when OS allows symlinks)
    const outsideFile = path.join(root, 'secret-outside.png');
    await fs.writeFile(outsideFile, Buffer.concat([PNG_HEADER, Buffer.from('secret')]));
    const linkTarget = path.join(projectDir, 'docs', 'designs', 'linked-100-01.png');
    let symlinkCreated = false;
    try {
      await fs.symlink(outsideFile, linkTarget);
      symlinkCreated = true;
    } catch {
      // Windows without Developer Mode may return EPERM for symlink creation
    }
    if (symlinkCreated) {
      await expect(readDesignImageDataUrl(projectDir, 'linked-100-01.png')).rejects.toThrow(
        /Symlink/,
      );
    }
  });

  it('enforces entity/string bounds, writes project.json atomically, and preserves unreferenced PNGs on openOrInitProject', async () => {
    const oversizedRaw = {
      version: 1,
      prd: {
        projectName: `App\0${'X'.repeat(500)}`,
        description: `Desc\0${'Y'.repeat(12_000)}`,
        language: 'id',
        techStackPreset: 'Next.js',
        techStackCustom: '',
        visualTheme: { primaryColor: '#2563eb', style: 'Modern', notes: '' },
        roles: Array.from({ length: 80 }, (_, idx) => ({
          id: `r_${idx}`,
          name: `Role ${idx}`,
          description: '',
        })),
      },
      nodes: Array.from({ length: 600 }, (_, idx) => ({
        id: `n_${idx}`,
        type: 'database',
        position: { x: idx * 10, y: 0 },
        data: {
          kind: 'database',
          name: `tbl_${idx}`,
          description: '',
          columns:
            idx === 0
              ? Array.from({ length: 150 }, (__, cIdx) => ({
                  id: `c_${cIdx}`,
                  name: `col_${cIdx}`,
                  type: 'text',
                  required: true,
                  notes: 'Z'.repeat(12_000),
                }))
              : [],
        },
      })),
      edges: Array.from({ length: 1700 }, (_, idx) => ({
        id: `e_${idx}`,
        source: 'n_0',
        target: 'n_1',
        kind: 'database_relation',
        cardinality: 'one_to_many',
      })),
    };

    const sanitized = sanitizeLoadedProject(oversizedRaw);
    expect(sanitized).not.toBeNull();
    if (!sanitized) return;

    expect(sanitized.prd.projectName).toHaveLength(200);
    expect(sanitized.prd.projectName).not.toContain('\0');
    expect(sanitized.prd.description).toHaveLength(10_000);
    expect(sanitized.prd.description).not.toContain('\0');
    expect(sanitized.prd.roles).toHaveLength(50);
    expect(sanitized.nodes).toHaveLength(500);
    expect(sanitized.edges).toHaveLength(1500);
    const firstDb = sanitized.nodes[0];
    expect(firstDb.type).toBe('database');
    if (firstDb.type === 'database') {
      expect(firstDb.data.columns).toHaveLength(120);
      expect(firstDb.data.columns[0].notes).toHaveLength(10_000);
    }

    const root = await makeTempDir();
    const projectDir = path.join(root, 'non-destructive-open');
    await fs.mkdir(projectDir);
    const initRes = await openOrInitProject(projectDir);
    expect(initRes.ok).toBe(true);
    if (!initRes.ok) return;

    const samplePng = makeMockPngBase64('keep-on-open');
    await saveDesignImage(projectDir, 'unindexed-100-01.png', samplePng);

    // Reopening an existing project must NOT destructively remove unreferenced PNGs
    const reopened = await openOrInitProject(projectDir);
    expect(reopened.ok).toBe(true);
    const afterOpenFiles = await fs.readdir(path.join(projectDir, 'docs', 'designs'));
    expect(afterOpenFiles).toContain('unindexed-100-01.png');

    // No atomic temp files left behind in .carbon/
    const carbonEntries = await fs.readdir(path.join(projectDir, '.carbon'));
    expect(carbonEntries.sort()).toEqual(['history.jsonl', 'project.json']);

    // Explicit syncProjectFiles (from active UI save) cleans up orphan PNGs
    await syncProjectFiles(projectDir, initRes.project);
    const afterSyncFiles = await fs.readdir(path.join(projectDir, 'docs', 'designs'));
    expect(afterSyncFiles).toEqual([]);
  });

  it('migrates v1 projects to schema v2 and cleans up legacy Carbon-managed root specs while preserving manual user files', async () => {
    const root = await makeTempDir();
    const legacyDir = path.join(root, 'v1-migration');
    await fs.mkdir(path.join(legacyDir, '.carbon'), { recursive: true });

    const v1Json = {
      version: 1,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      prd: {
        projectName: 'LegacyApp',
        description: 'Migrated app',
        language: 'id',
        techStackPreset: 'Next.js',
        techStackCustom: '',
        visualTheme: {
          primaryColor: '#059669',
          style: 'Modern Minimalist',
          mode: 'dark',
          notes: 'Emerald dark UI',
        },
        roles: [],
      },
      nodes: [],
      edges: [],
    };
    await fs.writeFile(
      path.join(legacyDir, '.carbon', 'project.json'),
      JSON.stringify(v1Json, null, 2),
      'utf-8',
    );
    // Legacy Carbon-managed root spec -> should be cleaned up
    await fs.writeFile(
      path.join(legacyDir, 'PRD.md'),
      '# PRD: LegacyApp\n\n> File ini digenerate otomatis oleh **Carbon** (Sinkronisasi 1 Arah).\n',
      'utf-8',
    );
    // Manually authored root ARCHITECTURE.md (no Carbon marker) -> MUST NOT be deleted
    await fs.writeFile(
      path.join(legacyDir, 'ARCHITECTURE.md'),
      '# Custom Architecture Notes\nHand-written by developer.\n',
      'utf-8',
    );

    const opened = await openOrInitProject(legacyDir);
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;

    expect(opened.project.version).toBe(2);
    expect(opened.project.prd.uiDesignSystem?.primaryColor).toBe('#059669');
    expect(opened.project.prd.uiDesignSystem?.mode).toBe('dark');
    expect(opened.project.prd.visualTheme.primaryColor).toBe('#059669');

    const rootFiles = await fs.readdir(legacyDir);
    expect(rootFiles).not.toContain('PRD.md');
    expect(rootFiles).toContain('ARCHITECTURE.md');
    expect(rootFiles).toContain('AGENTS.md');
    expect(rootFiles).toContain('GEMINI.md');

    const specs = await fs.readdir(path.join(legacyDir, 'docs', 'specs'));
    expect(specs.sort()).toEqual([
      'ARCHITECTURE.md',
      'DESIGN_SYSTEM.md',
      'HISTORY.md',
      'PRD.md',
      'SCHEMA.md',
    ]);
  });

  it('hardens OWASP 2025 edge cases: pre-validates renameDesignImages, filters invalid recent-projects paths, and only matches Carbon marker in file header', async () => {
    const root = await makeTempDir();
    const projectDir = path.join(root, 'owasp-2025');
    await fs.mkdir(projectDir);
    const initRes = await openOrInitProject(projectDir);
    expect(initRes.ok).toBe(true);
    if (!initRes.ok) return;

    // 1. Pre-validation prevents partial renames / stranded __vcm_tmp_*.png files
    const png1 = makeMockPngBase64('img-alpha');
    const png2 = makeMockPngBase64('img-beta');
    await saveDesignImage(projectDir, 'alpha-100-01.png', png1);
    await saveDesignImage(projectDir, 'beta-100-01.png', png2);

    await expect(
      renameDesignImages(projectDir, [
        { from: 'alpha-100-01.png', to: 'beta-100-01.png' },
        { from: 'beta-100-01.png', to: '../escape.png' },
      ]),
    ).rejects.toThrow();

    const designFiles = await fs.readdir(path.join(projectDir, 'docs', 'designs'));
    expect(designFiles.sort()).toEqual(['alpha-100-01.png', 'beta-100-01.png']);
    expect(await readDesignImageDataUrl(projectDir, 'alpha-100-01.png')).toBe(
      `data:image/png;base64,${png1}`,
    );

    // 2. loadRecentProjects rejects relative and null-byte paths
    const recentPath = path.join(root, 'recent-crafted.json');
    const validAbs = path.resolve(projectDir);
    await fs.writeFile(
      recentPath,
      JSON.stringify([
        { folderPath: 'relative/path', projectName: 'BadRel', lastOpenedAt: '' },
        { folderPath: `${validAbs}\0evil`, projectName: 'BadNull', lastOpenedAt: '' },
        { folderPath: validAbs, projectName: 'ValidApp', lastOpenedAt: '2026-12-20T00:00:00Z' },
      ]),
      'utf-8',
    );
    const recents = await loadRecentProjects(recentPath);
    expect(recents).toHaveLength(1);
    expect(recents[0].folderPath).toBe(validAbs);

    // 3. Manual PRD.md quoting Carbon phrase past header (400+ chars) is preserved
    const manualBody = `# My Custom Product Spec\n\n${'Background notes. '.repeat(30)}\nQuote: Auto-generated by **Carbon** was mentioned here.\n`;
    await fs.writeFile(path.join(projectDir, 'PRD.md'), manualBody, 'utf-8');
    await syncProjectFiles(projectDir, initRes.project);
    const rootAfterSync = await fs.readdir(projectDir);
    expect(rootAfterSync).toContain('PRD.md');
  });

  it('sanitizes stackMigration state and rejects invalid or same-stack migrations', () => {
    const valid = sanitizeLoadedProject({
      version: 2,
      stackMigration: {
        fromStack: 'Static (HTML + CSS + JS)',
        toStack: 'Next.js + TypeScript + Tailwind + PostgreSQL (Prisma)',
        startedAt: '2026-12-21T00:00:00Z',
        completedStepIds: ['teardown', '', 123, ...Array.from({ length: 700 }, (_, i) => `step_${i}`)],
      },
      prd: {
        projectName: 'MigrateApp',
        description: '',
        language: 'id',
        techStackPreset: 'Next.js + TypeScript + Tailwind + PostgreSQL (Prisma)',
        techStackCustom: '',
        visualTheme: { primaryColor: '#2563eb', style: 'Modern', notes: '' },
        roles: [],
      },
      nodes: [],
      edges: [],
    });
    expect(valid?.stackMigration?.fromStack).toBe('Static (HTML + CSS + JS)');
    expect(valid?.stackMigration?.completedStepIds).toHaveLength(600);

    const sameStack = sanitizeLoadedProject({
      version: 2,
      stackMigration: {
        fromStack: 'Next.js',
        toStack: 'Next.js',
        startedAt: '2026-12-21T00:00:00Z',
        completedStepIds: ['teardown'],
      },
      prd: {
        projectName: 'SameStack',
        description: '',
        language: 'id',
        techStackPreset: 'Next.js',
        techStackCustom: '',
        visualTheme: { primaryColor: '#2563eb', style: 'Modern', notes: '' },
        roles: [],
      },
      nodes: [],
      edges: [],
    });
    expect(sameStack?.stackMigration).toBeUndefined();
  });

  it('pings reachable TCP database ports, reports closed ports, and validates SQLite paths safely', async () => {
    const projectDir = await makeTempDir();

    // 1. Reachable ephemeral TCP server
    const server = net.createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const openPort = typeof addr === 'object' && addr ? addr.port : 0;

    try {
      const okRes = await pingDatabaseConnection(projectDir, {
        engine: 'postgresql',
        host: '127.0.0.1',
        port: String(openPort),
        sqlitePath: './dev.db',
      });
      expect(okRes.ok).toBe(true);
      expect(okRes.latencyMs).toBeGreaterThanOrEqual(1);
      expect(okRes.message).toContain(`127.0.0.1:${openPort}`);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    // 2. Closed port returns ok: false with clear reason
    const closedRes = await pingDatabaseConnection(
      projectDir,
      {
        engine: 'postgresql',
        host: '127.0.0.1',
        port: String(openPort),
        sqlitePath: './dev.db',
      },
      1000,
    );
    expect(closedRes.ok).toBe(false);
    expect(closedRes.message).toContain(`127.0.0.1:${openPort}`);

    // 3. SQLite inside project folder succeeds; traversal outside project is blocked
    const sqliteOk = await pingDatabaseConnection(projectDir, {
      engine: 'sqlite',
      host: 'localhost',
      port: '',
      sqlitePath: './dev.db',
    });
    expect(sqliteOk.ok).toBe(true);

    const sqliteTraversal = await pingDatabaseConnection(projectDir, {
      engine: 'sqlite',
      host: 'localhost',
      port: '',
      sqlitePath: '../../outside.db',
    });
    expect(sqliteTraversal.ok).toBe(false);
  });

  it('guards against external project.json edits and detects merge conflict markers', async () => {
    const root = await makeTempDir();
    const projectDir = path.join(root, 'external-change-guard');
    await fs.mkdir(projectDir);

    const init = await openOrInitProject(projectDir);
    expect(init.ok).toBe(true);
    if (!init.ok) return;

    const jsonPath = path.join(projectDir, '.carbon', 'project.json');
    const diskRaw = await fs.readFile(jsonPath, 'utf-8');
    // Simulate an external git pull / AI agent edit
    const modifiedExternally = diskRaw.replace('"external-change-guard"', '"Updated Externally"');
    await fs.writeFile(jsonPath, modifiedExternally, 'utf-8');

    // Auto-save without forceOverwrite must refuse to overwrite external change
    await expect(syncProjectFiles(projectDir, init.project)).rejects.toBeInstanceOf(
      ExternalProjectChangeError,
    );

    // Explicit forceOverwrite succeeds and updates known hash
    await expect(
      syncProjectFiles(projectDir, init.project, undefined, { forceOverwrite: true }),
    ).resolves.toBeUndefined();

    // Conflict markers in project.json return a friendly INVALID_PROJECT error on open
    await fs.writeFile(
      jsonPath,
      '{\n<<<<<<< HEAD\n  "version": 2\n=======\n  "version": 2\n>>>>>>> origin/main\n}\n',
      'utf-8',
    );
    const conflictOpen = await openOrInitProject(projectDir);
    expect(conflictOpen.ok).toBe(false);
    if (!conflictOpen.ok) {
      expect(conflictOpen.code).toBe('INVALID_PROJECT');
      expect(conflictOpen.message.toLowerCase()).toContain('conflict');
    }
  });

  it('persists page/context navigation, contentMode, defaultAccess, parent hierarchy, and manualZoneWidths across simulated app restart', async () => {
    const root = await makeTempDir();
    const projectDir = path.join(root, 'restart-persistence');
    await fs.mkdir(projectDir);

    const init = await openOrInitProject(projectDir);
    expect(init.ok).toBe(true);
    if (!init.ok) return;

    const project: VcmProject = {
      ...init.project,
      layout: {
        zoneWidths: { browser: 520, server: 800, database: 540 },
        manualZoneWidths: { browser: 520, server: 800 },
      },
      prd: {
        ...init.project.prd,
        roles: [{ id: 'role_owner', name: 'Owner', description: 'Pemilik bisnis' }],
      },
      nodes: [
        {
          id: 'pctx_owner',
          type: 'page_context',
          position: { x: 40, y: 80 },
          size: { width: 420, height: 360 },
          data: {
            kind: 'page_context',
            name: 'Owner',
            description: 'Area pemilik',
            color: '#0ea5e9',
            routePrefix: '/owner',
            syncStatus: 'synced',
            defaultAccess: {
              visibility: 'private',
              allRoles: false,
              roleIds: ['role_owner'],
            },
            navigation: {
              type: 'sidebar',
              description: 'Menu samping owner',
              items: [
                {
                  id: 'nav_ctx_page',
                  label: 'Unit Rumah',
                  kind: 'page',
                  targetPageId: 'page_unit',
                  description: 'Ke daftar unit',
                },
                {
                  id: 'nav_ctx_modal',
                  label: 'Filter Cepat',
                  kind: 'modal',
                  description: 'Buka modal filter',
                },
                {
                  id: 'nav_ctx_link',
                  label: 'Dokumentasi',
                  kind: 'link',
                  targetUrl: 'https://example.com/docs',
                },
                {
                  id: 'nav_ctx_action',
                  label: 'Keluar',
                  kind: 'action',
                  description: 'Akhiri sesi',
                },
              ],
            },
          },
        },
        {
          id: 'page_unit',
          type: 'page',
          position: { x: 70, y: 150 },
          data: {
            kind: 'page',
            name: 'Unit Rumah',
            slugCode: '101',
            pageContextId: 'pctx_owner',
            routePath: 'unit-rumah',
            contentMode: 'description',
            syncStatus: 'synced',
            description: 'Ringkasan daftar unit rumah.',
            access: {
              visibility: 'private',
              allRoles: false,
              roleIds: ['role_owner'],
            },
            images: [],
            navigation: {
              type: 'navbar',
              description: 'Navigasi atas khusus halaman unit',
              items: [
                {
                  id: 'nav_page_1',
                  label: 'Tambah Unit',
                  kind: 'page',
                  targetPageId: 'page_tambah',
                },
              ],
            },
          },
        },
        {
          id: 'page_tambah',
          type: 'page',
          position: { x: 70, y: 310 },
          data: {
            kind: 'page',
            name: 'Tambah Unit',
            slugCode: '102',
            parentPageId: 'page_unit',
            routePath: 'tambah',
            contentMode: 'sections',
            syncStatus: 'pending',
            description: 'Form tambah unit.',
            access: {
              visibility: 'private',
              allRoles: false,
              roleIds: ['role_owner'],
            },
            images: [],
            sections: [{ id: 'sec_form', title: 'Form Unit', content: 'Input nama dan harga.' }],
          },
        },
        {
          id: 'bctx_unit',
          type: 'bounded_context',
          position: { x: 560, y: 80 },
          size: { width: 420, height: 320 },
          data: {
            kind: 'bounded_context',
            name: 'Unit API',
            description: 'Kelompok endpoint unit',
            color: '#6366f1',
            routePrefix: '/api/units',
            syncStatus: 'synced',
            defaultAccess: {
              visibility: 'private',
              allRoles: false,
              roleIds: ['role_owner'],
            },
          },
        },
        {
          id: 'ep_list',
          type: 'endpoint',
          position: { x: 590, y: 150 },
          data: {
            kind: 'endpoint',
            name: 'List Units',
            boundedContextId: 'bctx_unit',
            routePath: '',
            crud: ['read'],
            description: 'Ambil daftar unit',
            validationRules: '',
            expectedResult: 'Daftar unit JSON',
            access: {
              visibility: 'private',
              allRoles: false,
              roleIds: ['role_owner'],
            },
          },
        },
        {
          id: 'ep_detail',
          type: 'endpoint',
          position: { x: 590, y: 270 },
          data: {
            kind: 'endpoint',
            name: 'Unit Detail',
            boundedContextId: 'bctx_unit',
            parentEndpointId: 'ep_list',
            routePath: ':id',
            syncStatus: 'synced',
            crud: ['read'],
            description: 'Detail satu unit',
            validationRules: '',
            expectedResult: 'Objek unit JSON',
            access: {
              visibility: 'private',
              allRoles: false,
              roleIds: ['role_owner'],
            },
          },
        },
      ],
      edges: [
        {
          id: 'e_p_ctx',
          source: 'page_unit',
          target: 'pctx_owner',
          kind: 'page_to_page_context',
        },
        {
          id: 'e_p_child',
          source: 'page_unit',
          target: 'page_tambah',
          kind: 'page_to_page',
          isChildRoute: true,
        },
        {
          id: 'e_ep_child',
          source: 'ep_list',
          target: 'ep_detail',
          kind: 'endpoint_to_endpoint',
        },
      ],
    };

    await syncProjectFiles(projectDir, project);
    clearKnownProjectHash(projectDir);

    const reopened = await openOrInitProject(projectDir);
    expect(reopened.ok).toBe(true);
    if (!reopened.ok) return;

    const loaded = reopened.project;
    expect(loaded.layout).toEqual({
      zoneWidths: { browser: 520, server: 800, database: 540 },
      manualZoneWidths: { browser: 520, server: 800 },
    });

    const pctx = loaded.nodes.find((n) => n.id === 'pctx_owner');
    expect(pctx?.type).toBe('page_context');
    if (pctx?.type === 'page_context') {
      expect(pctx.data.routePrefix).toBe('owner');
      expect(pctx.data.syncStatus).toBe('synced');
      expect(pctx.data.defaultAccess).toEqual({
        visibility: 'private',
        allRoles: false,
        roleIds: ['role_owner'],
      });
      expect(pctx.data.navigation?.type).toBe('sidebar');
      expect(pctx.data.navigation?.description).toBe('Menu samping owner');
      expect(pctx.data.navigation?.items.map((item) => item.kind)).toEqual([
        'page',
        'modal',
        'link',
        'action',
      ]);
      expect(pctx.data.navigation?.items[0].targetPageId).toBe('page_unit');
      expect(pctx.data.navigation?.items[2].targetUrl).toBe('https://example.com/docs');
    }

    const pageUnit = loaded.nodes.find((n) => n.id === 'page_unit');
    expect(pageUnit?.type).toBe('page');
    if (pageUnit?.type === 'page') {
      expect(pageUnit.data.pageContextId).toBe('pctx_owner');
      expect(pageUnit.data.syncStatus).toBe('synced');
      expect(pageUnit.data.contentMode).toBe('description');
      expect(pageUnit.data.routePath).toBe('unit-rumah');
      expect(pageUnit.data.navigation).toEqual({
        type: 'navbar',
        description: 'Navigasi atas khusus halaman unit',
        items: [
          {
            id: 'nav_page_1',
            label: 'Tambah Unit',
            kind: 'page',
            targetPageId: 'page_tambah',
          },
        ],
      });
    }

    const pageTambah = loaded.nodes.find((n) => n.id === 'page_tambah');
    expect(pageTambah?.type).toBe('page');
    if (pageTambah?.type === 'page') {
      expect(pageTambah.data.contentMode).toBe('sections');
      expect(pageTambah.data.syncStatus).toBe('pending');
      expect(pageTambah.data.parentPageId).toBe('page_unit');
      expect(pageTambah.data.routePath).toBe('tambah');
    }

    const bctx = loaded.nodes.find((n) => n.id === 'bctx_unit');
    expect(bctx?.type).toBe('bounded_context');
    if (bctx?.type === 'bounded_context') {
      expect(bctx.data.routePrefix).toBe('units');
      expect(bctx.data.syncStatus).toBe('synced');
      expect(bctx.data.defaultAccess).toEqual({
        visibility: 'private',
        allRoles: false,
        roleIds: ['role_owner'],
      });
    }

    const epDetail = loaded.nodes.find((n) => n.id === 'ep_detail');
    expect(epDetail?.type).toBe('endpoint');
    if (epDetail?.type === 'endpoint') {
      expect(epDetail.data.boundedContextId).toBe('bctx_unit');
      expect(epDetail.data.syncStatus).toBe('synced');
      expect(epDetail.data.parentEndpointId).toBe('ep_list');
      expect(epDetail.data.routePath).toBe(':id');
    }

    expect(loaded.edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'e_p_ctx', kind: 'page_to_page_context' }),
        expect.objectContaining({ id: 'e_p_child', kind: 'page_to_page', isChildRoute: true }),
        expect.objectContaining({ id: 'e_ep_child', kind: 'endpoint_to_endpoint' }),
      ]),
    );
  });

  it('skips rewriting unchanged managed files on repeated syncs and writes when content changes', async () => {
    const root = await makeTempDir();
    const projectDir = path.join(root, 'write-if-changed-app');
    await fs.mkdir(projectDir);

    const initRes = await openOrInitProject(projectDir);
    expect(initRes.ok).toBe(true);
    if (!initRes.ok) return;

    const prdPath = path.join(projectDir, 'docs', 'specs', 'PRD.md');
    const agentsPath = path.join(projectDir, 'AGENTS.md');
    const beforePrd = await fs.stat(prdPath);
    const beforeAgents = await fs.stat(agentsPath);

    await new Promise((r) => setTimeout(r, 30));
    await syncProjectFiles(projectDir, initRes.project);

    const afterSamePrd = await fs.stat(prdPath);
    const afterSameAgents = await fs.stat(agentsPath);
    expect(afterSamePrd.mtimeMs).toBe(beforePrd.mtimeMs);
    expect(afterSameAgents.mtimeMs).toBe(beforeAgents.mtimeMs);

    const updated: VcmProject = {
      ...initRes.project,
      prd: {
        ...initRes.project.prd,
        description: 'Deskripsi baru untuk menguji penulisan ulang file.',
      },
    };
    await syncProjectFiles(projectDir, updated);

    const nextPrdContent = await fs.readFile(prdPath, 'utf-8');
    expect(nextPrdContent).toContain('Deskripsi baru untuk menguji penulisan ulang file.');
  });

  it('persists body JSON params and browserSystem notifier + authGate config across save/reload', async () => {
    const root = await makeTempDir();
    const projectDir = path.join(root, 'browser-system-app');
    await fs.mkdir(projectDir);

    const initRes = await openOrInitProject(projectDir);
    expect(initRes.ok).toBe(true);
    if (!initRes.ok) return;

    const projectWithSystem: VcmProject = {
      ...initRes.project,
      prd: {
        ...initRes.project.prd,
        roles: [{ id: 'role_admin', name: 'Admin', description: 'Administrator' }],
      },
      browserSystem: {
        notifier: {
          enabled: true,
          position: 'bottom-right',
          loadingStyle: 'top_bar',
          showSuccessToast: true,
          showErrorToast: true,
          showProgressBarForMutations: true,
          preventDoubleSubmit: true,
          autoDismissMs: 5000,
          customDesignNotes: 'Clean minimal glass bar',
        },
        authGate: {
          enabled: true,
          loginPageId: 'p_login',
          defaultAfterLoginPageId: 'p_admin',
          unauthorizedPageId: 'p_login',
          roleRedirects: [{ roleId: 'role_admin', targetPageId: 'p_admin' }],
          redirectAuthenticatedFromGate: true,
          preserveReturnUrl: false,
          sessionEndpointId: 'ep_login',
          sessionStrategy: 'http_only_cookie',
          customNotes: 'Redirect ke login saat 401.',
        },
      },
      nodes: [
        {
          id: 'p_login',
          type: 'page',
          position: { x: 40, y: 100 },
          data: {
            kind: 'page',
            name: 'Login',
            slugCode: 'login',
            description: '',
            access: { visibility: 'public', allRoles: false, roleIds: [] },
            images: [],
          },
        },
        {
          id: 'p_admin',
          type: 'page',
          position: { x: 320, y: 100 },
          data: {
            kind: 'page',
            name: 'Admin',
            slugCode: 'admin',
            description: '',
            access: { visibility: 'private', allRoles: false, roleIds: ['role_admin'] },
            images: [],
          },
        },
        {
          id: 'ep_login',
          type: 'endpoint',
          position: { x: 640, y: 100 },
          data: {
            kind: 'endpoint',
            name: 'Login',
            boundedContextId: null,
            crud: ['create'],
            access: { visibility: 'public', allRoles: false, roleIds: [] },
            description: 'Verifikasi {nik}',
            validationRules: '',
            expectedResult: 'OK',
            params: [
              { id: 'pr_1', name: 'nik', in: 'body', type: 'string', required: true, example: '3201' },
            ],
          },
        },
      ],
    };

    await syncProjectFiles(projectDir, projectWithSystem);
    clearKnownProjectHash(projectDir);
    const reloaded = await openOrInitProject(projectDir);
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;

    const ep = reloaded.project.nodes.find((n) => n.id === 'ep_login');
    expect(ep?.type).toBe('endpoint');
    if (ep?.type === 'endpoint') {
      expect(ep.data.params?.[0]).toMatchObject({ name: 'nik', in: 'body' });
    }
    expect(reloaded.project.browserSystem?.notifier).toMatchObject({
      position: 'bottom-right',
      loadingStyle: 'top_bar',
      autoDismissMs: 5000,
      customDesignNotes: 'Clean minimal glass bar',
    });
    expect(reloaded.project.browserSystem?.authGate).toMatchObject({
      loginPageId: 'p_login',
      defaultAfterLoginPageId: 'p_admin',
      preserveReturnUrl: false,
      sessionEndpointId: 'ep_login',
      roleRedirects: [{ roleId: 'role_admin', targetPageId: 'p_admin' }],
    });

    const archMd = await fs.readFile(path.join(projectDir, 'docs', 'specs', 'ARCHITECTURE.md'), 'utf-8');
    expect(archMd).toContain('`{nik}` (body JSON');
    expect(archMd).toContain('Notifier API Otomatis');
    expect(archMd).toContain('Auth Gate & Auto Redirect Role');
  });
});
