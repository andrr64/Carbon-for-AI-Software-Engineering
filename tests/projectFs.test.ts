import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  deleteDesignImage,
  loadRecentProjects,
  openOrInitProject,
  readDesignImageDataUrl,
  removeRecentProject,
  renameDesignImages,
  saveDesignImage,
  syncProjectFiles,
} from '../electron/projectFs';
import type { VcmProject } from '../src/shared/types';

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
        'PRD.md',
        'GEMINI.md',
        'AGENTS.md',
        'ARCHITECTURE.md',
        'SCHEMA.md',
        'docs',
      ]),
    );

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

    const samplePng1 = Buffer.from('png-one').toString('base64');
    const samplePng2 = Buffer.from('png-two').toString('base64');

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
});
