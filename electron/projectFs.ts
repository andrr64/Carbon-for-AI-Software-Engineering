import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { normalizeUiDesignSystem } from '../src/shared/designSystem';
import {
  buildEnvManagedBlock,
  ensureGitignoreEnvRules,
  mergeManagedEnvContent,
  normalizeDatabaseConfig,
  parseCredentialsFromEnv,
  stripDatabaseSecrets,
} from '../src/shared/envConfig';
import { generateAllProjectFiles } from '../src/shared/generators';
import { isStaticStack } from '../src/shared/stackMode';
import type {
  OpenProjectResult,
  PageNodeData,
  RecentProject,
  RenameImagePair,
  VcmNode,
  VcmProject,
} from '../src/shared/types';

const CARBON_DIR = '.carbon';
const LEGACY_VCM_DIR = '.vcm';
const PROJECT_FILE = 'project.json';
const DESIGNS_DIR = path.join('docs', 'designs');
const MAX_RECENT_PROJECTS = 12;
const MAX_DESIGN_IMAGE_BYTES = 25 * 1024 * 1024;

async function resolveExistingProjectJson(folderPath: string): Promise<string | null> {
  const carbonPath = path.join(folderPath, CARBON_DIR, PROJECT_FILE);
  if (await pathExists(carbonPath)) return carbonPath;
  const legacyPath = path.join(folderPath, LEGACY_VCM_DIR, PROJECT_FILE);
  if (await pathExists(legacyPath)) return legacyPath;
  return null;
}

async function resolveMetadataDir(folderPath: string): Promise<string> {
  const carbonPath = path.join(folderPath, CARBON_DIR, PROJECT_FILE);
  if (await pathExists(carbonPath)) return CARBON_DIR;
  const legacyPath = path.join(folderPath, LEGACY_VCM_DIR, PROJECT_FILE);
  if (await pathExists(legacyPath)) return LEGACY_VCM_DIR;
  return CARBON_DIR;
}

function assertSafeFilename(filename: string): void {
  if (
    typeof filename !== 'string' ||
    !filename ||
    filename.includes('\0') ||
    filename.includes('/') ||
    filename.includes('\\') ||
    filename.includes('..') ||
    !filename.toLowerCase().endsWith('.png')
  ) {
    throw new Error(`Invalid design image filename: ${String(filename)}`);
  }
}

function resolveDesignImagePath(folderPath: string, filename: string): string {
  assertSafeFilename(filename);
  const designsDir = path.resolve(folderPath, DESIGNS_DIR);
  const target = path.resolve(designsDir, filename);
  if (!target.startsWith(`${designsDir}${path.sep}`)) {
    throw new Error(`Invalid design image path: ${filename}`);
  }
  return target;
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function readTextIfExists(targetPath: string): Promise<string | null> {
  try {
    return await fs.readFile(targetPath, 'utf-8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return null;
    }
    throw err;
  }
}

export function createInitialProject(folderPath: string): VcmProject {
  const now = new Date().toISOString();
  const folderName = path.basename(path.resolve(folderPath)) || 'Proyek Baru';
  const defaultVisualTheme = {
    primaryColor: '#2563eb',
    style: 'Modern Minimalist',
    mode: 'light' as const,
    notes: '',
  };
  return {
    version: 1,
    createdAt: now,
    updatedAt: now,
    prd: {
      projectName: folderName,
      description: '',
      language: 'id',
      techStackPreset: 'Next.js + TypeScript + Tailwind + PostgreSQL (Prisma)',
      techStackCustom: '',
      visualTheme: defaultVisualTheme,
      uiDesignSystem: normalizeUiDesignSystem(undefined, defaultVisualTheme),
      roles: [],
      databaseConfig: normalizeDatabaseConfig(undefined, folderName),
    },
    nodes: [],
    edges: [],
  };
}

export async function loadRecentProjects(recentStorePath: string): Promise<RecentProject[]> {
  try {
    const raw = await fs.readFile(recentStorePath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentProject =>
        Boolean(item && typeof item.folderPath === 'string' && typeof item.projectName === 'string'),
    );
  } catch {
    return [];
  }
}

async function saveRecentProjects(
  recentStorePath: string,
  items: RecentProject[],
): Promise<RecentProject[]> {
  await fs.mkdir(path.dirname(recentStorePath), { recursive: true });
  await fs.writeFile(recentStorePath, JSON.stringify(items, null, 2), 'utf-8');
  return items;
}

export async function upsertRecentProject(
  recentStorePath: string,
  folderPath: string,
  projectName: string,
): Promise<RecentProject[]> {
  const resolved = path.resolve(folderPath);
  const existing = await loadRecentProjects(recentStorePath);
  const filtered = existing.filter((item) => path.resolve(item.folderPath) !== resolved);
  const updated: RecentProject[] = [
    {
      folderPath: resolved,
      projectName: projectName || path.basename(resolved),
      lastOpenedAt: new Date().toISOString(),
    },
    ...filtered,
  ].slice(0, MAX_RECENT_PROJECTS);
  return saveRecentProjects(recentStorePath, updated);
}

export async function removeRecentProject(
  recentStorePath: string,
  folderPath: string,
): Promise<RecentProject[]> {
  const resolved = path.resolve(folderPath);
  const existing = await loadRecentProjects(recentStorePath);
  const filtered = existing.filter((item) => path.resolve(item.folderPath) !== resolved);
  return saveRecentProjects(recentStorePath, filtered);
}

export async function syncProjectFiles(
  folderPath: string,
  project: VcmProject,
  recentStorePath?: string,
): Promise<void> {
  const metaDirName = await resolveMetadataDir(folderPath);
  const metaDir = path.join(folderPath, metaDirName);
  const designsDir = path.join(folderPath, DESIGNS_DIR);
  await fs.mkdir(metaDir, { recursive: true });
  await fs.mkdir(designsDir, { recursive: true });

  const dbConfig = normalizeDatabaseConfig(
    project.prd.databaseConfig,
    project.prd.projectName,
  );
  const uiDesignSystem = normalizeUiDesignSystem(
    project.prd.uiDesignSystem,
    project.prd.visualTheme,
  );
  const normalizedProject: VcmProject = {
    ...project,
    prd: {
      ...project.prd,
      uiDesignSystem,
      databaseConfig: dbConfig,
    },
    updatedAt: new Date().toISOString(),
  };

  // Persist project.json WITHOUT real database username/password secrets
  const sanitizedForDisk = stripDatabaseSecrets(normalizedProject);
  await fs.writeFile(
    path.join(metaDir, PROJECT_FILE),
    JSON.stringify(sanitizedForDisk, null, 2),
    'utf-8',
  );

  const docs = generateAllProjectFiles(normalizedProject);
  const staticMode = isStaticStack(normalizedProject.prd);

  if (staticMode) {
    await Promise.all(
      Object.entries(docs).map(([filename, content]) =>
        fs.writeFile(path.join(folderPath, filename), content, 'utf-8'),
      ),
    );
  } else {
    const envPath = path.join(folderPath, '.env');
    const envExamplePath = path.join(folderPath, '.env.example');
    const gitignorePath = path.join(folderPath, '.gitignore');

    const [existingEnv, existingEnvExample, existingGitignore] = await Promise.all([
      readTextIfExists(envPath),
      readTextIfExists(envExamplePath),
      readTextIfExists(gitignorePath),
    ]);

    const nextEnvContent = mergeManagedEnvContent(
      existingEnv,
      buildEnvManagedBlock(dbConfig, 'real'),
    );
    const nextEnvExampleContent = mergeManagedEnvContent(
      existingEnvExample,
      buildEnvManagedBlock(dbConfig, 'example'),
    );
    const nextGitignoreContent = ensureGitignoreEnvRules(existingGitignore);

    await Promise.all([
      ...Object.entries(docs).map(([filename, content]) =>
        fs.writeFile(path.join(folderPath, filename), content, 'utf-8'),
      ),
      fs.writeFile(envPath, nextEnvContent, 'utf-8'),
      fs.writeFile(envExamplePath, nextEnvExampleContent, 'utf-8'),
      fs.writeFile(gitignorePath, nextGitignoreContent, 'utf-8'),
    ]);
  }

  // Clean up orphan PNGs in docs/designs/ not referenced by any PageNode
  const referenced = new Set<string>();
  for (const node of normalizedProject.nodes) {
    if (node.type === 'page') {
      const pageNode = node as VcmNode<PageNodeData>;
      for (const img of pageNode.data.images) {
        referenced.add(img.filename);
      }
    }
  }

  try {
    const existingFiles = await fs.readdir(designsDir);
    await Promise.all(
      existingFiles
        .filter((file) => file.toLowerCase().endsWith('.png') && !referenced.has(file))
        .map((orphan) => fs.unlink(path.join(designsDir, orphan)).catch(() => undefined)),
    );
  } catch {
    // Ignore if designs directory cannot be listed
  }

  if (recentStorePath) {
    await upsertRecentProject(recentStorePath, folderPath, normalizedProject.prd.projectName);
  }
}

export async function openOrInitProject(
  folderPath: string,
  recentStorePath?: string,
): Promise<OpenProjectResult> {
  try {
    const resolved = path.resolve(folderPath);
    const stat = await fs.stat(resolved).catch(() => null);
    if (!stat || !stat.isDirectory()) {
      return {
        ok: false,
        code: 'IO_ERROR',
        message: 'Folder yang dipilih tidak ditemukan atau bukan direktori yang valid.',
      };
    }

    const projectJsonPath = await resolveExistingProjectJson(resolved);
    if (projectJsonPath) {
      try {
        const raw = await fs.readFile(projectJsonPath, 'utf-8');
        const parsed = JSON.parse(raw) as VcmProject;
        if (!parsed || parsed.version !== 1 || !parsed.prd || !Array.isArray(parsed.nodes)) {
          return {
            ok: false,
            code: 'INVALID_PROJECT',
            message: 'File project.json proyek Carbon rusak atau formatnya tidak dikenali.',
          };
        }
        const existingEnv = await readTextIfExists(path.join(resolved, '.env'));
        const creds = existingEnv ? parseCredentialsFromEnv(existingEnv) : {};
        const hydratedDbConfig = normalizeDatabaseConfig(
          {
            ...parsed.prd.databaseConfig,
            ...(creds.username !== undefined ? { username: creds.username } : {}),
            ...(creds.password !== undefined ? { password: creds.password } : {}),
          },
          parsed.prd.projectName,
        );
        const hydratedProject: VcmProject = {
          ...parsed,
          prd: {
            ...parsed.prd,
            uiDesignSystem: normalizeUiDesignSystem(
              parsed.prd.uiDesignSystem,
              parsed.prd.visualTheme,
            ),
            databaseConfig: hydratedDbConfig,
          },
        };

        await syncProjectFiles(resolved, hydratedProject, recentStorePath);
        return {
          ok: true,
          folderPath: resolved,
          project: hydratedProject,
          isNew: false,
        };
      } catch (err) {
        return {
          ok: false,
          code: 'INVALID_PROJECT',
          message: `Gagal membaca project.json: ${err instanceof Error ? err.message : String(err)}`,
        };
      }
    }

    const entries = await fs.readdir(resolved);
    if (entries.length > 0) {
      return {
        ok: false,
        code: 'FOLDER_NOT_EMPTY',
        message:
          'Folder target tidak kosong dan bukan proyek Carbon (.carbon/project.json tidak ditemukan). Pilih folder yang benar-benar kosong untuk proyek baru.',
      };
    }

    const initialProject = createInitialProject(resolved);
    await syncProjectFiles(resolved, initialProject, recentStorePath);
    return {
      ok: true,
      folderPath: resolved,
      project: initialProject,
      isNew: true,
    };
  } catch (err) {
    return {
      ok: false,
      code: 'IO_ERROR',
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function saveDesignImage(
  folderPath: string,
  filename: string,
  pngBase64: string,
): Promise<void> {
  if (typeof pngBase64 !== 'string') {
    throw new Error('Invalid image payload.');
  }
  const target = resolveDesignImagePath(folderPath, filename);
  await fs.mkdir(path.dirname(target), { recursive: true });
  const stripped = pngBase64.replace(/^data:image\/\w+;base64,/, '');
  const buffer = Buffer.from(stripped, 'base64');
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_DESIGN_IMAGE_BYTES) {
    throw new Error(`Invalid design image size: ${buffer.byteLength} bytes`);
  }
  await fs.writeFile(target, buffer);
}

export async function renameDesignImages(
  folderPath: string,
  pairs: RenameImagePair[],
): Promise<void> {
  const designsDir = path.resolve(folderPath, DESIGNS_DIR);
  await fs.mkdir(designsDir, { recursive: true });

  const staged: Array<{ tmpPath: string; finalPath: string }> = [];

  for (const pair of pairs) {
    if (pair.from === pair.to) continue;
    const fromPath = resolveDesignImagePath(folderPath, pair.from);
    const finalPath = resolveDesignImagePath(folderPath, pair.to);
    if (await pathExists(fromPath)) {
      const tmpPath = path.join(designsDir, `__vcm_tmp_${randomUUID()}.png`);
      await fs.rename(fromPath, tmpPath);
      staged.push({ tmpPath, finalPath });
    }
  }

  for (const item of staged) {
    await fs.rename(item.tmpPath, item.finalPath);
  }
}

export async function deleteDesignImage(folderPath: string, filename: string): Promise<void> {
  const target = resolveDesignImagePath(folderPath, filename);
  try {
    await fs.unlink(target);
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
      throw err;
    }
  }
}

export async function readDesignImageDataUrl(
  folderPath: string,
  filename: string,
): Promise<string | null> {
  const target = resolveDesignImagePath(folderPath, filename);
  try {
    const buffer = await fs.readFile(target);
    return `data:image/png;base64,${buffer.toString('base64')}`;
  } catch {
    return null;
  }
}
