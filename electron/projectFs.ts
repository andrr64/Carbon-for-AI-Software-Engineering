import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import {
  normalizeBrowserSystemConfig,
  pruneBrowserSystemReferences,
} from '../src/shared/browserSystem';
import {
  VALID_COLUMN_TYPES,
  VALID_DATABASE_ID_TYPES,
  VALID_ON_DELETE_ACTIONS,
  getEffectiveColumnFlags,
  sanitizeMaxLength,
  sanitizePasswordHashConfig,
} from '../src/shared/dbTypes';
import { normalizeHexColor, normalizeUiDesignSystem } from '../src/shared/designSystem';
import { sanitizeEndpointPagination } from '../src/shared/endpointPagination';
import { normalizeApiPrefix } from '../src/shared/endpointRoutes';
import {
  DATABASE_ENGINE_LABELS,
  DEFAULT_DB_PORTS,
  buildEnvManagedBlock,
  ensureGitignoreEnvRules,
  mergeManagedEnvContent,
  normalizeDatabaseConfig,
  parseCredentialsFromEnv,
  stripDatabaseSecrets,
} from '../src/shared/envConfig';
import { generateAllProjectFiles } from '../src/shared/generators';
import { hasConflictMarkers } from '../src/shared/gitSafety';
import {
  MAX_NAV_ITEMS_PER_CONTEXT,
  VALID_PAGE_CTX_NAV_ITEM_KINDS,
  VALID_PAGE_CTX_NAV_TYPES,
  sanitizeNavTargetUrl,
} from '../src/shared/pageNavigation';
import { normalizePageRoutePath, normalizeRoutePrefix } from '../src/shared/pageRoutes';
import {
  diffProjectHistoryEvents,
  generateHistoryMarkdown,
  parseHistoryJsonl,
  serializeHistoryJsonl,
} from '../src/shared/projectHistory';
import { migrateProjectToLatest } from '../src/shared/projectMigration';
import {
  ALL_MANAGED_MARKDOWN_PATHS,
  CURRENT_PROJECT_SCHEMA_VERSION,
  LEGACY_ROOT_SPEC_FILES,
  PROJECT_PATHS,
  isCarbonManagedMarkdown,
} from '../src/shared/projectStructure';
import { NEXTJS_PRISMA_PRESET, isStaticStack, resolveTechStackProfile } from '../src/shared/stackMode';
import type {
  AccessControl,
  ColumnType,
  CrudOperation,
  DatabaseColumn,
  DatabaseEngine,
  DatabaseForeignKeyRef,
  DatabaseIdType,
  DatabasePingPayload,
  DatabasePingResult,
  DbCardinality,
  DbMigrationRecord,
  DbOnDeleteAction,
  DbSchemaSnapshot,
  EndpointNodeData,
  EndpointParam,
  EndpointParamLocation,
  EndpointParamType,
  NodeSyncStatus,
  OpenProjectResult,
  PageContentMode,
  PageContextNavItem,
  PageContextNavItemKind,
  PageContextNavType,
  PageContextNavigation,
  PageDesignImage,
  PageNodeData,
  PageSection,
  PageSectionGrid,
  PageSectionGridColumns,
  PageSectionGridItem,
  ProjectHistoryEntry,
  ProjectRole,
  RecentProject,
  RenameImagePair,
  SliceStatus,
  StackMigrationState,
  VcmEdge,
  VcmNode,
  VcmProject,
  ZoneWidths,
} from '../src/shared/types';
import { safeJsonParse } from './security';

const CARBON_DIR = '.carbon';
const LEGACY_VCM_DIR = '.vcm';
const PROJECT_FILE = 'project.json';
const HISTORY_FILE = 'history.jsonl';
const DESIGNS_DIR = path.join('docs', 'designs');
const MAX_RECENT_PROJECTS = 12;
const MAX_RECENT_JSON_BYTES = 1 * 1024 * 1024;
const MAX_HISTORY_FILE_BYTES = 1 * 1024 * 1024;
const MAX_DESIGN_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_PROJECT_JSON_BYTES = 10 * 1024 * 1024;
const MAX_NODES = 500;
const MAX_EDGES = 1500;
const MAX_ROLES = 50;
const MAX_SECTIONS_PER_PAGE = 60;
const MAX_GRID_ITEMS_PER_SECTION = 48;
const MAX_IMAGES_PER_PAGE = 30;
const MAX_MIGRATION_STEPS = 600;
const MAX_DB_MIGRATIONS = 200;
const MAX_COLUMNS_PER_TABLE = 120;
const MAX_PARAMS_PER_ENDPOINT = 40;
const VALID_PARAM_LOCATIONS = new Set<EndpointParamLocation>(['body', 'path', 'query']);
const VALID_PARAM_TYPES = new Set<EndpointParamType>(['string', 'number', 'boolean']);
const MAX_SHORT_TEXT = 200;
const MAX_LONG_TEXT = 10_000;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const lastKnownProjectHashes = new Map<string, string>();
const lastWrittenFileHashes = new Map<string, string>();
const lastOrphanScanImageSignatures = new Map<string, string>();

export class ExternalProjectChangeError extends Error {
  readonly code = 'EXTERNAL_CHANGE' as const;

  constructor(message: string) {
    super(message);
    this.name = 'ExternalProjectChangeError';
  }
}

function hashText(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

function normalizeFolderHashKey(folderPath: string): string {
  const resolved = path.resolve(folderPath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function clearWrittenFileHashesForFolder(folderPath: string): void {
  const prefix = `${normalizeFolderHashKey(folderPath)}${path.sep}`;
  for (const key of lastWrittenFileHashes.keys()) {
    if (key.startsWith(prefix)) {
      lastWrittenFileHashes.delete(key);
    }
  }
}

export function clearKnownProjectHash(folderPath: string): void {
  const hashKey = normalizeFolderHashKey(folderPath);
  lastKnownProjectHashes.delete(hashKey);
  lastOrphanScanImageSignatures.delete(hashKey);
  clearWrittenFileHashesForFolder(folderPath);
}

async function writeFileIfChanged(
  targetPath: string,
  content: string,
  mode?: number,
): Promise<boolean> {
  const cacheKey = normalizeFolderHashKey(targetPath);
  const nextHash = hashText(content);
  if (lastWrittenFileHashes.get(cacheKey) === nextHash) {
    return false;
  }
  await fs.writeFile(targetPath, content, {
    encoding: 'utf-8',
    ...(mode !== undefined ? { mode } : {}),
  });
  if (mode !== undefined) {
    await fs.chmod(targetPath, mode).catch(() => undefined);
  }
  lastWrittenFileHashes.set(cacheKey, nextHash);
  return true;
}

function collectReferencedImageSignature(project: VcmProject): string {
  const filenames: string[] = [];
  for (const node of project.nodes) {
    if (node.type === 'page') {
      const pageNode = node as VcmNode<PageNodeData>;
      for (const img of pageNode.data.images) {
        filenames.push(img.filename);
      }
    }
  }
  filenames.sort();
  return filenames.join('\n');
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asBoundedString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.replace(/\0/g, '').slice(0, maxLen);
}

export async function writeFileAtomic(targetPath: string, content: string, mode?: number): Promise<void> {
  const tmpPath = `${targetPath}.tmp-${randomUUID()}`;
  try {
    await fs.writeFile(tmpPath, content, {
      encoding: 'utf-8',
      ...(mode !== undefined ? { mode } : {}),
    });
    await fs.rename(tmpPath, targetPath);
  } catch (err) {
    await fs.unlink(tmpPath).catch(() => undefined);
    throw err;
  }
}

export function isWithinDirectory(rootAbs: string, targetAbs: string): boolean {
  const rel = path.relative(rootAbs, targetAbs);
  return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
}

export async function assertNoSymlinkEscape(rootDir: string, targetPath: string): Promise<void> {
  const rootAbs = path.resolve(rootDir);
  const targetAbs = path.resolve(targetPath);
  if (!isWithinDirectory(rootAbs, targetAbs)) {
    throw new Error('Path traversal outside project folder denied.');
  }

  const rootStat = await fs.lstat(rootAbs);
  if (rootStat.isSymbolicLink()) {
    throw new Error('Symlink project root access denied.');
  }
  const rootReal = await fs.realpath(rootAbs);

  const rel = path.relative(rootAbs, targetAbs);
  const segments = rel ? rel.split(path.sep).filter(Boolean) : [];
  let current = rootAbs;
  let deepestExistingReal = rootReal;

  for (const segment of segments) {
    current = path.join(current, segment);
    try {
      const stat = await fs.lstat(current);
      if (stat.isSymbolicLink()) {
        throw new Error('Symlink path access denied.');
      }
      deepestExistingReal = await fs.realpath(current);
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
        break;
      }
      throw err;
    }
  }

  if (!isWithinDirectory(rootReal, deepestExistingReal)) {
    throw new Error('Symlink path escape denied.');
  }
}

async function resolveExistingProjectJson(folderPath: string): Promise<string | null> {
  const carbonPath = path.join(folderPath, CARBON_DIR, PROJECT_FILE);
  if (await pathExists(carbonPath)) {
    await assertNoSymlinkEscape(folderPath, carbonPath);
    return carbonPath;
  }
  const legacyPath = path.join(folderPath, LEGACY_VCM_DIR, PROJECT_FILE);
  if (await pathExists(legacyPath)) {
    await assertNoSymlinkEscape(folderPath, legacyPath);
    return legacyPath;
  }
  return null;
}

async function resolveMetadataDir(folderPath: string): Promise<string> {
  const carbonPath = path.join(folderPath, CARBON_DIR, PROJECT_FILE);
  if (await pathExists(carbonPath)) return CARBON_DIR;
  const legacyPath = path.join(folderPath, LEGACY_VCM_DIR, PROJECT_FILE);
  if (await pathExists(legacyPath)) return LEGACY_VCM_DIR;
  return CARBON_DIR;
}

export function isSafeDesignFilename(filename: unknown): filename is string {
  return (
    typeof filename === 'string' &&
    filename.length > 0 &&
    !filename.includes('\0') &&
    !filename.includes('/') &&
    !filename.includes('\\') &&
    !filename.includes('..') &&
    filename.toLowerCase().endsWith('.png')
  );
}

function assertSafeFilename(filename: string): void {
  if (!isSafeDesignFilename(filename)) {
    throw new Error(`Invalid design image filename: ${String(filename)}`);
  }
}

function resolveDesignImagePath(folderPath: string, filename: string): string {
  assertSafeFilename(filename);
  const designsDir = path.resolve(folderPath, DESIGNS_DIR);
  const target = path.resolve(designsDir, filename);
  if (!isWithinDirectory(designsDir, target)) {
    throw new Error(`Invalid design image path: ${filename}`);
  }
  return target;
}

function sanitizeNodeSyncStatus(raw: unknown): NodeSyncStatus | undefined {
  return raw === 'pending' || raw === 'synced' ? raw : undefined;
}

function sanitizeAccessControl(raw: unknown): AccessControl {
  if (!isPlainObject(raw)) {
    return { visibility: 'public', allRoles: true, roleIds: [] };
  }
  return {
    visibility: raw.visibility === 'private' ? 'private' : 'public',
    allRoles: typeof raw.allRoles === 'boolean' ? raw.allRoles : true,
    roleIds: Array.isArray(raw.roleIds)
      ? raw.roleIds.filter((id): id is string => typeof id === 'string')
      : [],
  };
}

const VALID_CRUD_OPS = new Set<CrudOperation>(['create', 'read', 'update', 'delete']);
const VALID_SLICE_STATUS = new Set<SliceStatus>(['todo', 'in_progress', 'done']);
const VALID_CARDINALITY = new Set<DbCardinality>(['one_to_one', 'one_to_many', 'many_to_many']);
const VALID_GRID_COLUMNS = new Set<PageSectionGridColumns>([1, 2, 3, 4]);

function sanitizeForeignKey(raw: unknown): DatabaseForeignKeyRef | undefined {
  if (!isPlainObject(raw)) return undefined;
  const targetTableId = asBoundedString(raw.targetTableId, MAX_SHORT_TEXT).trim();
  if (!targetTableId) return undefined;
  const targetColumn = asBoundedString(raw.targetColumn, MAX_SHORT_TEXT).trim() || 'id';
  const cardinality: DbCardinality =
    typeof raw.cardinality === 'string' && VALID_CARDINALITY.has(raw.cardinality as DbCardinality)
      ? (raw.cardinality as DbCardinality)
      : 'one_to_many';
  const onDelete: DbOnDeleteAction =
    typeof raw.onDelete === 'string' && VALID_ON_DELETE_ACTIONS.has(raw.onDelete as DbOnDeleteAction)
      ? (raw.onDelete as DbOnDeleteAction)
      : 'restrict';
  return { targetTableId, targetColumn, cardinality, onDelete };
}

function sanitizeSectionGrid(raw: unknown): PageSectionGrid | undefined {
  if (!isPlainObject(raw)) return undefined;
  const columns: PageSectionGridColumns =
    typeof raw.columns === 'number' && VALID_GRID_COLUMNS.has(raw.columns as PageSectionGridColumns)
      ? (raw.columns as PageSectionGridColumns)
      : 2;
  const items: PageSectionGridItem[] = Array.isArray(raw.items)
    ? raw.items
        .filter(
          (item): item is Record<string, unknown> =>
            isPlainObject(item) && typeof item.id === 'string' && item.id.length > 0,
        )
        .slice(0, MAX_GRID_ITEMS_PER_SECTION)
        .map((item) => ({
          id: asBoundedString(item.id, MAX_SHORT_TEXT),
          title: asBoundedString(item.title, MAX_SHORT_TEXT),
          content: asBoundedString(item.content, MAX_LONG_TEXT),
        }))
    : [];
  return { columns, items };
}

function sanitizeNavigation(raw: unknown): PageContextNavigation | undefined {
  if (!isPlainObject(raw)) return undefined;
  const navType: PageContextNavType =
    typeof raw.type === 'string' &&
    VALID_PAGE_CTX_NAV_TYPES.has(raw.type as PageContextNavType)
      ? (raw.type as PageContextNavType)
      : 'none';
  const navDesc = asBoundedString(raw.description, MAX_LONG_TEXT);
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: PageContextNavItem[] = rawItems
    .filter(
      (item): item is Record<string, unknown> =>
        isPlainObject(item) && typeof item.id === 'string' && item.id.length > 0,
    )
    .slice(0, MAX_NAV_ITEMS_PER_CONTEXT)
    .map((item) => {
      const kind: PageContextNavItemKind =
        typeof item.kind === 'string' &&
        VALID_PAGE_CTX_NAV_ITEM_KINDS.has(item.kind as PageContextNavItemKind)
          ? (item.kind as PageContextNavItemKind)
          : 'page';
      const targetPageId =
        typeof item.targetPageId === 'string'
          ? asBoundedString(item.targetPageId, MAX_SHORT_TEXT).trim()
          : '';
      const rawUrl =
        typeof item.targetUrl === 'string'
          ? asBoundedString(item.targetUrl, MAX_SHORT_TEXT)
          : '';
      const targetUrl = sanitizeNavTargetUrl(rawUrl);
      const itemDesc =
        typeof item.description === 'string'
          ? asBoundedString(item.description, MAX_LONG_TEXT).trim()
          : '';
      return {
        id: asBoundedString(item.id, MAX_SHORT_TEXT),
        label: asBoundedString(item.label, MAX_SHORT_TEXT),
        kind,
        ...(targetPageId ? { targetPageId } : {}),
        ...(targetUrl ? { targetUrl } : {}),
        ...(itemDesc ? { description: itemDesc } : {}),
      };
    });
  if (navType !== 'none' || navDesc.trim() || items.length > 0) {
    return {
      type: navType,
      description: navDesc,
      items,
    };
  }
  return undefined;
}

export function sanitizeLoadedProject(raw: unknown): VcmProject | null {
  if (!isPlainObject(raw)) return null;
  if ((raw.version !== 1 && raw.version !== 2) || !isPlainObject(raw.prd) || !Array.isArray(raw.nodes)) {
    return null;
  }
  if (raw.edges !== undefined && !Array.isArray(raw.edges)) {
    return null;
  }

  const rawPrd = raw.prd;
  const rawVisual = isPlainObject(rawPrd.visualTheme) ? rawPrd.visualTheme : {};
  const roles: ProjectRole[] = Array.isArray(rawPrd.roles)
    ? rawPrd.roles
        .filter(
          (r): r is Record<string, unknown> =>
            isPlainObject(r) && typeof r.id === 'string' && r.id.length > 0 && typeof r.name === 'string',
        )
        .slice(0, MAX_ROLES)
        .map((r) => ({
          id: asBoundedString(r.id, MAX_SHORT_TEXT),
          name: asBoundedString(r.name, MAX_SHORT_TEXT),
          description: asBoundedString(r.description, MAX_LONG_TEXT),
        }))
    : [];

  const nodes: VcmNode[] = [];
  for (const rawNode of raw.nodes.slice(0, MAX_NODES)) {
    if (!isPlainObject(rawNode) || typeof rawNode.id !== 'string' || !rawNode.id) continue;
    const nodeId = asBoundedString(rawNode.id, MAX_SHORT_TEXT);
    if (!nodeId) continue;
    if (!isPlainObject(rawNode.position)) continue;
    const x = rawNode.position.x;
    const y = rawNode.position.y;
    if (typeof x !== 'number' || !Number.isFinite(x) || typeof y !== 'number' || !Number.isFinite(y)) {
      continue;
    }
    if (!isPlainObject(rawNode.data)) continue;
    const d = rawNode.data;

    const size =
      isPlainObject(rawNode.size) &&
      typeof rawNode.size.width === 'number' &&
      Number.isFinite(rawNode.size.width) &&
      typeof rawNode.size.height === 'number' &&
      Number.isFinite(rawNode.size.height)
        ? { width: rawNode.size.width, height: rawNode.size.height }
        : undefined;

    const manualSize =
      isPlainObject(rawNode.manualSize) &&
      typeof rawNode.manualSize.width === 'number' &&
      Number.isFinite(rawNode.manualSize.width) &&
      typeof rawNode.manualSize.height === 'number' &&
      Number.isFinite(rawNode.manualSize.height)
        ? { width: rawNode.manualSize.width, height: rawNode.manualSize.height }
        : undefined;

    if (rawNode.type === 'page') {
      const images: PageDesignImage[] = Array.isArray(d.images)
        ? d.images
            .filter(
              (img): img is Record<string, unknown> =>
                isPlainObject(img) &&
                typeof img.id === 'string' &&
                isSafeDesignFilename(img.filename) &&
                typeof img.order === 'number' &&
                Number.isFinite(img.order),
            )
            .slice(0, MAX_IMAGES_PER_PAGE)
            .map((img) => ({
              id: asBoundedString(img.id, MAX_SHORT_TEXT),
              filename: asBoundedString(img.filename, MAX_SHORT_TEXT),
              order: img.order as number,
            }))
        : [];

      const sections: PageSection[] | undefined = Array.isArray(d.sections)
        ? d.sections
            .filter(
              (sec): sec is Record<string, unknown> =>
                isPlainObject(sec) && typeof sec.id === 'string' && sec.id.length > 0,
            )
            .slice(0, MAX_SECTIONS_PER_PAGE)
            .map((sec) => {
              const grid = sanitizeSectionGrid(sec.grid);
              return {
                id: asBoundedString(sec.id, MAX_SHORT_TEXT),
                title: asBoundedString(sec.title, MAX_SHORT_TEXT),
                content: asBoundedString(sec.content, MAX_LONG_TEXT),
                ...(grid ? { grid } : {}),
              };
            })
        : undefined;

      const pageContextId =
        typeof d.pageContextId === 'string' && d.pageContextId.length > 0
          ? asBoundedString(d.pageContextId, MAX_SHORT_TEXT)
          : null;
      const parentPageId =
        typeof d.parentPageId === 'string' && d.parentPageId.trim().length > 0
          ? asBoundedString(d.parentPageId, MAX_SHORT_TEXT).trim()
          : undefined;
      const rawRoutePath =
        typeof d.routePath === 'string' ? asBoundedString(d.routePath, MAX_SHORT_TEXT) : '';
      const routePath = rawRoutePath.trim() ? normalizePageRoutePath(rawRoutePath) : '';
      const contentMode: PageContentMode | undefined =
        d.contentMode === 'description' || d.contentMode === 'sections'
          ? d.contentMode
          : undefined;
      const navigation = sanitizeNavigation(d.navigation);
      const syncStatus = sanitizeNodeSyncStatus(d.syncStatus);

      nodes.push({
        id: nodeId,
        type: 'page',
        position: { x, y },
        ...(size ? { size } : {}),
        ...(manualSize ? { manualSize } : {}),
        data: {
          kind: 'page',
          name: asBoundedString(d.name, MAX_SHORT_TEXT, 'Halaman'),
          slugCode: asBoundedString(d.slugCode, 32, '100'),
          ...(pageContextId ? { pageContextId } : {}),
          ...(parentPageId ? { parentPageId } : {}),
          ...(routePath ? { routePath } : {}),
          ...(contentMode ? { contentMode } : {}),
          description: asBoundedString(d.description, MAX_LONG_TEXT),
          ...(sections !== undefined ? { sections } : {}),
          ...(navigation ? { navigation } : {}),
          access: sanitizeAccessControl(d.access),
          images,
          ...(syncStatus ? { syncStatus } : {}),
        },
      });
    } else if (rawNode.type === 'page_context') {
      const rawPrefix =
        typeof d.routePrefix === 'string' ? asBoundedString(d.routePrefix, MAX_SHORT_TEXT) : '';
      const routePrefix = rawPrefix.trim() ? normalizeRoutePrefix(rawPrefix) : '';
      const defaultAccess = isPlainObject(d.defaultAccess)
        ? sanitizeAccessControl(d.defaultAccess)
        : undefined;
      const navigation = sanitizeNavigation(d.navigation);
      const syncStatus = sanitizeNodeSyncStatus(d.syncStatus);
      nodes.push({
        id: nodeId,
        type: 'page_context',
        position: { x, y },
        ...(size ? { size } : {}),
        ...(manualSize ? { manualSize } : {}),
        data: {
          kind: 'page_context',
          name: asBoundedString(d.name, MAX_SHORT_TEXT, 'Area Halaman'),
          ...(routePrefix ? { routePrefix } : {}),
          description: asBoundedString(d.description, MAX_LONG_TEXT),
          color: normalizeHexColor(asBoundedString(d.color, 32, '#0369a1'), '#0369a1'),
          ...(defaultAccess ? { defaultAccess } : {}),
          ...(navigation ? { navigation } : {}),
          ...(syncStatus ? { syncStatus } : {}),
        },
      });
    } else if (rawNode.type === 'bounded_context') {
      const rawPrefix =
        typeof d.routePrefix === 'string' ? asBoundedString(d.routePrefix, MAX_SHORT_TEXT) : '';
      const routePrefix = rawPrefix.trim() ? normalizeApiPrefix(rawPrefix) : '';
      const defaultAccess = isPlainObject(d.defaultAccess)
        ? sanitizeAccessControl(d.defaultAccess)
        : undefined;
      const syncStatus = sanitizeNodeSyncStatus(d.syncStatus);
      nodes.push({
        id: nodeId,
        type: 'bounded_context',
        position: { x, y },
        ...(size ? { size } : {}),
        ...(manualSize ? { manualSize } : {}),
        data: {
          kind: 'bounded_context',
          name: asBoundedString(d.name, MAX_SHORT_TEXT, 'Bounded Context'),
          ...(routePrefix ? { routePrefix } : {}),
          description: asBoundedString(d.description, MAX_LONG_TEXT),
          color: normalizeHexColor(asBoundedString(d.color, 32, '#6366f1'), '#6366f1'),
          ...(defaultAccess ? { defaultAccess } : {}),
          ...(syncStatus ? { syncStatus } : {}),
        },
      });
    } else if (rawNode.type === 'endpoint') {
      const crud = Array.isArray(d.crud)
        ? d.crud.filter((op): op is CrudOperation => typeof op === 'string' && VALID_CRUD_OPS.has(op as CrudOperation))
        : [];
      const params: EndpointParam[] = Array.isArray(d.params)
        ? d.params
            .filter(
              (item): item is Record<string, unknown> =>
                isPlainObject(item) && typeof item.id === 'string' && typeof item.name === 'string',
            )
            .slice(0, MAX_PARAMS_PER_ENDPOINT)
            .map((item) => {
              const location: EndpointParamLocation =
                typeof item.in === 'string' &&
                VALID_PARAM_LOCATIONS.has(item.in as EndpointParamLocation)
                  ? (item.in as EndpointParamLocation)
                  : 'query';
              const paramType: EndpointParamType =
                typeof item.type === 'string' &&
                VALID_PARAM_TYPES.has(item.type as EndpointParamType)
                  ? (item.type as EndpointParamType)
                  : 'string';
              return {
                id: asBoundedString(item.id, MAX_SHORT_TEXT),
                name: asBoundedString(item.name, MAX_SHORT_TEXT),
                in: location,
                type: paramType,
                required: location === 'path' ? true : Boolean(item.required),
                example: asBoundedString(item.example, MAX_SHORT_TEXT),
              };
            })
            .filter((item) => item.id.length > 0 && item.name.length > 0)
        : [];
      const rawEpRoutePath =
        typeof d.routePath === 'string' ? asBoundedString(d.routePath, MAX_SHORT_TEXT) : '';
      const epRoutePath = rawEpRoutePath.trim() ? normalizePageRoutePath(rawEpRoutePath) : '';
      const parentEndpointId =
        typeof d.parentEndpointId === 'string' && d.parentEndpointId.trim().length > 0
          ? asBoundedString(d.parentEndpointId, MAX_SHORT_TEXT).trim()
          : undefined;
      const syncStatus = sanitizeNodeSyncStatus(d.syncStatus);
      const pagination = crud.includes('read')
        ? sanitizeEndpointPagination(d.pagination)
        : undefined;
      const epData: EndpointNodeData = {
        kind: 'endpoint',
        name: asBoundedString(d.name, MAX_SHORT_TEXT, 'Endpoint'),
        boundedContextId:
          typeof d.boundedContextId === 'string' && d.boundedContextId.length > 0
            ? asBoundedString(d.boundedContextId, MAX_SHORT_TEXT)
            : null,
        ...(parentEndpointId ? { parentEndpointId } : {}),
        ...(epRoutePath ? { routePath: epRoutePath } : {}),
        crud,
        access: sanitizeAccessControl(d.access),
        description: asBoundedString(d.description, MAX_LONG_TEXT),
        validationRules: asBoundedString(d.validationRules, MAX_LONG_TEXT),
        expectedResult: asBoundedString(d.expectedResult, MAX_LONG_TEXT),
        ...(params.length > 0 ? { params } : {}),
        ...(pagination ? { pagination } : {}),
        ...(syncStatus ? { syncStatus } : {}),
      };
      nodes.push({
        id: nodeId,
        type: 'endpoint',
        position: { x, y },
        ...(size ? { size } : {}),
        ...(manualSize ? { manualSize } : {}),
        data: epData,
      });
    } else if (rawNode.type === 'database') {
      const idType: DatabaseIdType | undefined =
        typeof d.idType === 'string' && VALID_DATABASE_ID_TYPES.has(d.idType as DatabaseIdType)
          ? (d.idType as DatabaseIdType)
          : undefined;
      const columns: DatabaseColumn[] = Array.isArray(d.columns)
        ? d.columns
            .filter(
              (col): col is Record<string, unknown> =>
                isPlainObject(col) && typeof col.id === 'string' && typeof col.name === 'string',
            )
            .slice(0, MAX_COLUMNS_PER_TABLE)
            .map((col) => {
              const flags = getEffectiveColumnFlags({
                required: Boolean(col.required),
                isPrimaryKey: Boolean(col.isPrimaryKey),
                isUnique: Boolean(col.isUnique),
                isIndexed: Boolean(col.isIndexed),
              });
              const colType: ColumnType =
                typeof col.type === 'string' && VALID_COLUMN_TYPES.has(col.type as ColumnType)
                  ? (col.type as ColumnType)
                  : 'text';
              const maxLength = colType === 'text' ? sanitizeMaxLength(col.maxLength) : undefined;
              const passwordHash =
                colType === 'password_hash'
                  ? sanitizePasswordHashConfig(col.passwordHash)
                  : undefined;
              const defaultValue =
                typeof col.defaultValue === 'string'
                  ? asBoundedString(col.defaultValue, MAX_SHORT_TEXT).trim()
                  : '';
              const foreignKey = sanitizeForeignKey(col.foreignKey);
              return {
                id: asBoundedString(col.id, MAX_SHORT_TEXT),
                name: asBoundedString(col.name, MAX_SHORT_TEXT),
                type: colType,
                ...(maxLength !== undefined ? { maxLength } : {}),
                ...(passwordHash ? { passwordHash } : {}),
                required: flags.required,
                ...(flags.isPrimaryKey ? { isPrimaryKey: true } : {}),
                ...(flags.isUnique ? { isUnique: true } : {}),
                ...(flags.isIndexed ? { isIndexed: true } : {}),
                ...(defaultValue ? { defaultValue } : {}),
                ...(foreignKey ? { foreignKey } : {}),
                notes: asBoundedString(col.notes, MAX_LONG_TEXT),
              };
            })
        : [];
      nodes.push({
        id: nodeId,
        type: 'database',
        position: { x, y },
        ...(size ? { size } : {}),
        ...(manualSize ? { manualSize } : {}),
        data: {
          kind: 'database',
          name: asBoundedString(d.name, MAX_SHORT_TEXT, 'table'),
          description: asBoundedString(d.description, MAX_LONG_TEXT),
          ...(idType ? { idType } : {}),
          columns,
        },
      });
    }
  }

  const edges: VcmEdge[] = [];
  if (Array.isArray(raw.edges)) {
    for (const rawEdge of raw.edges.slice(0, MAX_EDGES)) {
      if (
        !isPlainObject(rawEdge) ||
        typeof rawEdge.id !== 'string' ||
        typeof rawEdge.source !== 'string' ||
        typeof rawEdge.target !== 'string'
      ) {
        continue;
      }
      const edgeId = asBoundedString(rawEdge.id, MAX_SHORT_TEXT);
      const source = asBoundedString(rawEdge.source, MAX_SHORT_TEXT);
      const target = asBoundedString(rawEdge.target, MAX_SHORT_TEXT);
      if (!edgeId || !source || !target) continue;

      if (rawEdge.kind === 'page_to_page') {
        edges.push({
          id: edgeId,
          source,
          target,
          kind: 'page_to_page',
          ...(typeof rawEdge.label === 'string'
            ? { label: asBoundedString(rawEdge.label, MAX_SHORT_TEXT) }
            : {}),
          ...(rawEdge.isChildRoute === true ? { isChildRoute: true } : {}),
        });
      } else if (rawEdge.kind === 'page_to_page_context') {
        edges.push({
          id: edgeId,
          source,
          target,
          kind: 'page_to_page_context',
          ...(typeof rawEdge.label === 'string'
            ? { label: asBoundedString(rawEdge.label, MAX_SHORT_TEXT) }
            : {}),
        });
      } else if (rawEdge.kind === 'endpoint_to_endpoint') {
        edges.push({
          id: edgeId,
          source,
          target,
          kind: 'endpoint_to_endpoint',
          ...(typeof rawEdge.label === 'string'
            ? { label: asBoundedString(rawEdge.label, MAX_SHORT_TEXT) }
            : {}),
        });
      } else if (rawEdge.kind === 'page_to_endpoint' || rawEdge.kind === 'page_to_context') {
        const status: SliceStatus =
          typeof rawEdge.status === 'string' && VALID_SLICE_STATUS.has(rawEdge.status as SliceStatus)
            ? (rawEdge.status as SliceStatus)
            : 'todo';
        edges.push({
          id: edgeId,
          source,
          target,
          kind: rawEdge.kind,
          status,
        });
      } else if (rawEdge.kind === 'database_relation') {
        const cardinality: DbCardinality =
          typeof rawEdge.cardinality === 'string' &&
          VALID_CARDINALITY.has(rawEdge.cardinality as DbCardinality)
            ? (rawEdge.cardinality as DbCardinality)
            : 'one_to_many';
        const sourceColumn =
          typeof rawEdge.sourceColumn === 'string'
            ? asBoundedString(rawEdge.sourceColumn, MAX_SHORT_TEXT).trim()
            : '';
        const targetColumn =
          typeof rawEdge.targetColumn === 'string'
            ? asBoundedString(rawEdge.targetColumn, MAX_SHORT_TEXT).trim()
            : '';
        const onDelete: DbOnDeleteAction | undefined =
          typeof rawEdge.onDelete === 'string' &&
          VALID_ON_DELETE_ACTIONS.has(rawEdge.onDelete as DbOnDeleteAction)
            ? (rawEdge.onDelete as DbOnDeleteAction)
            : undefined;
        const originColumnId =
          typeof rawEdge.originColumnId === 'string'
            ? asBoundedString(rawEdge.originColumnId, MAX_SHORT_TEXT).trim()
            : '';
        edges.push({
          id: edgeId,
          source,
          target,
          kind: 'database_relation',
          cardinality,
          ...(typeof rawEdge.label === 'string'
            ? { label: asBoundedString(rawEdge.label, MAX_SHORT_TEXT) }
            : {}),
          ...(sourceColumn ? { sourceColumn } : {}),
          ...(targetColumn ? { targetColumn } : {}),
          ...(onDelete ? { onDelete } : {}),
          ...(originColumnId ? { originColumnId } : {}),
        });
      }
    }
  }

  let layout: VcmProject['layout'];
  if (isPlainObject(raw.layout) && isPlainObject(raw.layout.zoneWidths)) {
    const zw = raw.layout.zoneWidths;
    if (
      typeof zw.browser === 'number' &&
      Number.isFinite(zw.browser) &&
      typeof zw.server === 'number' &&
      Number.isFinite(zw.server) &&
      typeof zw.database === 'number' &&
      Number.isFinite(zw.database)
    ) {
      let manualZoneWidths: Partial<ZoneWidths> | undefined;
      if (isPlainObject(raw.layout.manualZoneWidths)) {
        const mw = raw.layout.manualZoneWidths;
        const nextManual: Partial<ZoneWidths> = {};
        if (typeof mw.browser === 'number' && Number.isFinite(mw.browser)) {
          nextManual.browser = mw.browser;
        }
        if (typeof mw.server === 'number' && Number.isFinite(mw.server)) {
          nextManual.server = mw.server;
        }
        if (typeof mw.database === 'number' && Number.isFinite(mw.database)) {
          nextManual.database = mw.database;
        }
        if (Object.keys(nextManual).length > 0) {
          manualZoneWidths = nextManual;
        }
      }
      layout = {
        zoneWidths: {
          browser: zw.browser,
          server: zw.server,
          database: zw.database,
        },
        ...(manualZoneWidths ? { manualZoneWidths } : {}),
      };
    }
  }

  let stackMigration: StackMigrationState | undefined;
  if (isPlainObject(raw.stackMigration)) {
    const fromStack = asBoundedString(raw.stackMigration.fromStack, MAX_SHORT_TEXT);
    const toStack = asBoundedString(raw.stackMigration.toStack, MAX_SHORT_TEXT);
    if (fromStack.length > 0 && toStack.length > 0 && fromStack !== toStack) {
      const completedStepIds = Array.isArray(raw.stackMigration.completedStepIds)
        ? raw.stackMigration.completedStepIds
            .filter((id): id is string => typeof id === 'string' && id.length > 0)
            .slice(0, MAX_MIGRATION_STEPS)
            .map((id) => asBoundedString(id, MAX_SHORT_TEXT))
            .filter(Boolean)
        : [];
      stackMigration = {
        fromStack,
        toStack,
        startedAt: asBoundedString(
          raw.stackMigration.startedAt,
          64,
          new Date().toISOString(),
        ),
        completedStepIds,
      };
    }
  }

  let dbMigrations: DbMigrationRecord[] | undefined;
  if (Array.isArray(raw.dbMigrations)) {
    const cleaned: DbMigrationRecord[] = [];
    for (const item of raw.dbMigrations.slice(0, MAX_DB_MIGRATIONS)) {
      if (!isPlainObject(item) || !isPlainObject(item.snapshot)) continue;
      const id = asBoundedString(item.id, 32);
      const name = asBoundedString(item.name, MAX_SHORT_TEXT);
      if (!id || !name) continue;
      const rawSnap = item.snapshot;
      const tables = Array.isArray(rawSnap.tables)
        ? rawSnap.tables
            .filter(
              (t): t is Record<string, unknown> =>
                isPlainObject(t) && typeof t.id === 'string' && typeof t.name === 'string',
            )
            .slice(0, MAX_NODES)
            .map((t) => {
              const idType: DatabaseIdType | undefined =
                typeof t.idType === 'string' &&
                VALID_DATABASE_ID_TYPES.has(t.idType as DatabaseIdType)
                  ? (t.idType as DatabaseIdType)
                  : undefined;
              return {
                id: asBoundedString(t.id, MAX_SHORT_TEXT),
                name: asBoundedString(t.name, MAX_SHORT_TEXT),
                ...(idType ? { idType } : {}),
                columns: Array.isArray(t.columns)
                  ? t.columns
                      .filter(
                        (c): c is Record<string, unknown> =>
                          isPlainObject(c) && typeof c.name === 'string',
                      )
                      .slice(0, MAX_COLUMNS_PER_TABLE)
                      .map((c) => {
                        const flags = getEffectiveColumnFlags({
                          required: Boolean(c.required),
                          isPrimaryKey: Boolean(c.isPrimaryKey),
                          isUnique: Boolean(c.isUnique),
                          isIndexed: Boolean(c.isIndexed),
                        });
                        const defaultValue =
                          typeof c.defaultValue === 'string'
                            ? asBoundedString(c.defaultValue, MAX_SHORT_TEXT).trim()
                            : '';
                        const foreignKeyTarget =
                          typeof c.foreignKeyTarget === 'string'
                            ? asBoundedString(c.foreignKeyTarget, MAX_SHORT_TEXT).trim()
                            : '';
                        const onDelete: DbOnDeleteAction | undefined =
                          typeof c.onDelete === 'string' &&
                          VALID_ON_DELETE_ACTIONS.has(c.onDelete as DbOnDeleteAction)
                            ? (c.onDelete as DbOnDeleteAction)
                            : undefined;
                        const colType: ColumnType =
                          typeof c.type === 'string' &&
                          VALID_COLUMN_TYPES.has(c.type as ColumnType)
                            ? (c.type as ColumnType)
                            : 'text';
                        const maxLength =
                          colType === 'text' ? sanitizeMaxLength(c.maxLength) : undefined;
                        const passwordHash =
                          colType === 'password_hash'
                            ? sanitizePasswordHashConfig(c.passwordHash)
                            : undefined;
                        return {
                          name: asBoundedString(c.name, MAX_SHORT_TEXT),
                          type: colType,
                          ...(maxLength !== undefined ? { maxLength } : {}),
                          ...(passwordHash ? { passwordHash } : {}),
                          required: flags.required,
                          ...(flags.isPrimaryKey ? { isPrimaryKey: true } : {}),
                          ...(flags.isUnique ? { isUnique: true } : {}),
                          ...(flags.isIndexed ? { isIndexed: true } : {}),
                          ...(defaultValue ? { defaultValue } : {}),
                          ...(foreignKeyTarget ? { foreignKeyTarget } : {}),
                          ...(onDelete ? { onDelete } : {}),
                        };
                      })
                      .filter((c) => c.name.length > 0)
                  : [],
              };
            })
        : [];
      const relations = Array.isArray(rawSnap.relations)
        ? rawSnap.relations
            .filter(
              (r): r is Record<string, unknown> =>
                isPlainObject(r) &&
                typeof r.sourceTable === 'string' &&
                typeof r.targetTable === 'string',
            )
            .slice(0, MAX_EDGES)
            .map((r) => {
              const sourceColumn =
                typeof r.sourceColumn === 'string'
                  ? asBoundedString(r.sourceColumn, MAX_SHORT_TEXT).trim()
                  : '';
              const targetColumn =
                typeof r.targetColumn === 'string'
                  ? asBoundedString(r.targetColumn, MAX_SHORT_TEXT).trim()
                  : '';
              const onDelete: DbOnDeleteAction | undefined =
                typeof r.onDelete === 'string' &&
                VALID_ON_DELETE_ACTIONS.has(r.onDelete as DbOnDeleteAction)
                  ? (r.onDelete as DbOnDeleteAction)
                  : undefined;
              return {
                sourceTable: asBoundedString(r.sourceTable, MAX_SHORT_TEXT),
                targetTable: asBoundedString(r.targetTable, MAX_SHORT_TEXT),
                cardinality:
                  typeof r.cardinality === 'string' &&
                  VALID_CARDINALITY.has(r.cardinality as DbCardinality)
                    ? (r.cardinality as DbCardinality)
                    : 'one_to_many',
                ...(sourceColumn ? { sourceColumn } : {}),
                ...(targetColumn ? { targetColumn } : {}),
                ...(onDelete ? { onDelete } : {}),
              };
            })
        : [];
      const snapshot: DbSchemaSnapshot = { tables, relations };
      const prismaFolder =
        typeof item.prismaFolder === 'string' && item.prismaFolder.trim()
          ? asBoundedString(item.prismaFolder.trim(), MAX_SHORT_TEXT)
          : undefined;
      cleaned.push({
        id,
        name,
        status: 'applied',
        appliedAt: asBoundedString(item.appliedAt, 64, new Date().toISOString()),
        summary: asBoundedString(item.summary, MAX_SHORT_TEXT),
        ...(prismaFolder ? { prismaFolder } : {}),
        snapshot,
      });
    }
    if (cleaned.length > 0) {
      dbMigrations = cleaned;
    }
  }

  const rawBrowserSystem = isPlainObject(raw.browserSystem)
    ? (raw.browserSystem as {
        notifier?: Record<string, unknown>;
        authGate?: Record<string, unknown>;
      })
    : undefined;
  const normalizedBrowserSystem = normalizeBrowserSystemConfig(
    rawBrowserSystem as unknown as Parameters<typeof normalizeBrowserSystemConfig>[0],
  );
  const validPageIds = new Set(nodes.filter((n) => n.type === 'page').map((n) => n.id));
  const validEndpointIds = new Set(nodes.filter((n) => n.type === 'endpoint').map((n) => n.id));
  const validRoleIds = new Set(roles.map((r) => r.id));
  const browserSystem = pruneBrowserSystemReferences(
    normalizedBrowserSystem,
    validPageIds,
    validRoleIds,
    validEndpointIds,
  );

  return migrateProjectToLatest({
    version: raw.version as 1 | 2,
    createdAt: asBoundedString(raw.createdAt, 64, new Date().toISOString()),
    updatedAt: asBoundedString(raw.updatedAt, 64, new Date().toISOString()),
    ...(layout ? { layout } : {}),
    ...(stackMigration ? { stackMigration } : {}),
    ...(dbMigrations ? { dbMigrations } : {}),
    browserSystem,
    prd: {
      projectName: asBoundedString(rawPrd.projectName, MAX_SHORT_TEXT),
      description: asBoundedString(rawPrd.description, MAX_LONG_TEXT),
      language: rawPrd.language === 'en' ? 'en' : 'id',
      techStackPreset: resolveTechStackProfile(
        asBoundedString(rawPrd.techStackPreset, MAX_SHORT_TEXT),
      ).presetValue,
      techStackCustom: '',
      useDocker: typeof rawPrd.useDocker === 'boolean' ? rawPrd.useDocker : false,
      visualTheme: {
        primaryColor: normalizeHexColor(
          asBoundedString(rawVisual.primaryColor, 32, '#2563eb'),
          '#2563eb',
        ),
        style: asBoundedString(rawVisual.style, MAX_SHORT_TEXT, 'Modern Minimalist'),
        ...(rawVisual.mode === 'light' || rawVisual.mode === 'dark' || rawVisual.mode === 'both'
          ? { mode: rawVisual.mode }
          : {}),
        notes: asBoundedString(rawVisual.notes, MAX_LONG_TEXT),
      },
      ...(isPlainObject(rawPrd.uiDesignSystem)
        ? { uiDesignSystem: rawPrd.uiDesignSystem as unknown as VcmProject['prd']['uiDesignSystem'] }
        : {}),
      roles,
      ...(isPlainObject(rawPrd.databaseConfig)
        ? { databaseConfig: rawPrd.databaseConfig as unknown as VcmProject['prd']['databaseConfig'] }
        : {}),
    },
    nodes,
    edges,
  });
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
    version: CURRENT_PROJECT_SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
    browserSystem: normalizeBrowserSystemConfig(),
    prd: {
      projectName: folderName,
      description: '',
      language: 'id',
      techStackPreset: NEXTJS_PRISMA_PRESET,
      techStackCustom: '',
      useDocker: false,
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
    const stat = await fs.stat(recentStorePath);
    if (stat.size > MAX_RECENT_JSON_BYTES) return [];
    const raw = await fs.readFile(recentStorePath, 'utf-8');
    const parsed = safeJsonParse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: RecentProject[] = [];
    for (const item of parsed) {
      if (!isPlainObject(item)) continue;
      if (
        typeof item.folderPath !== 'string' ||
        item.folderPath.length === 0 ||
        item.folderPath.length > 4096 ||
        item.folderPath.includes('\0') ||
        !path.isAbsolute(item.folderPath)
      ) {
        continue;
      }
      if (typeof item.projectName !== 'string') continue;
      valid.push({
        folderPath: item.folderPath,
        projectName: asBoundedString(item.projectName, MAX_SHORT_TEXT),
        lastOpenedAt: asBoundedString(item.lastOpenedAt, 64),
      });
      if (valid.length >= MAX_RECENT_PROJECTS) break;
    }
    return valid;
  } catch {
    return [];
  }
}

async function saveRecentProjects(
  recentStorePath: string,
  items: RecentProject[],
): Promise<RecentProject[]> {
  await fs.mkdir(path.dirname(recentStorePath), { recursive: true });
  await writeFileAtomic(recentStorePath, JSON.stringify(items, null, 2));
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

export async function readProjectHistory(folderPath: string): Promise<ProjectHistoryEntry[]> {
  try {
    const metaDirName = await resolveMetadataDir(folderPath);
    const historyFile = path.join(folderPath, metaDirName, HISTORY_FILE);
    await assertNoSymlinkEscape(folderPath, historyFile);
    const stat = await fs.stat(historyFile).catch(() => null);
    if (!stat || stat.isSymbolicLink() || !stat.isFile() || stat.size > MAX_HISTORY_FILE_BYTES) {
      return [];
    }
    const raw = await fs.readFile(historyFile, 'utf-8');
    return parseHistoryJsonl(raw);
  } catch {
    return [];
  }
}

export async function syncProjectFiles(
  folderPath: string,
  project: VcmProject,
  recentStorePath?: string,
  options?: { cleanOrphanImages?: boolean; forceOverwrite?: boolean },
): Promise<void> {
  const cleanOrphanImages = options?.cleanOrphanImages ?? true;
  const forceOverwrite = options?.forceOverwrite ?? false;
  const hashKey = normalizeFolderHashKey(folderPath);
  const metaDirName = await resolveMetadataDir(folderPath);
  const metaDir = path.join(folderPath, metaDirName);
  const designsDir = path.join(folderPath, DESIGNS_DIR);
  const projectJsonFile = path.join(metaDir, PROJECT_FILE);
  const historyJsonlFile = path.join(metaDir, HISTORY_FILE);
  await assertNoSymlinkEscape(folderPath, metaDir);
  await assertNoSymlinkEscape(folderPath, designsDir);
  await fs.mkdir(metaDir, { recursive: true });
  await fs.mkdir(designsDir, { recursive: true });
  await assertNoSymlinkEscape(folderPath, projectJsonFile);
  await assertNoSymlinkEscape(folderPath, historyJsonlFile);

  // Read previous project.json snapshot (if any) for external-change protection and history diff
  let prevProjectForDiff: VcmProject | null = null;
  try {
    const prevStat = await fs.stat(projectJsonFile);
    if (prevStat.isFile() && prevStat.size <= MAX_PROJECT_JSON_BYTES) {
      const prevRaw = await fs.readFile(projectJsonFile, 'utf-8');
      if (!forceOverwrite && hasConflictMarkers(prevRaw)) {
        throw new ExternalProjectChangeError(
          'File .carbon/project.json sedang mengalami merge conflict. Selesaikan konflik di panel Git terlebih dahulu.',
        );
      }
      const expectedHash = lastKnownProjectHashes.get(hashKey);
      if (!forceOverwrite && expectedHash && hashText(prevRaw) !== expectedHash) {
        throw new ExternalProjectChangeError(
          'File .carbon/project.json berubah dari luar (mis. git pull, checkout, atau AI agent). Muat ulang dari disk agar perubahan luar tidak tertimpa.',
        );
      }
      const prevParsedUnknown = safeJsonParse(prevRaw);
      const prevSanitized = sanitizeLoadedProject(prevParsedUnknown);
      if (prevSanitized) {
        const rawVersion =
          isPlainObject(prevParsedUnknown) &&
          (prevParsedUnknown.version === 1 || prevParsedUnknown.version === 2)
            ? (prevParsedUnknown.version as 1 | 2)
            : prevSanitized.version;
        prevProjectForDiff = { ...prevSanitized, version: rawVersion };
      }
    }
  } catch (err) {
    if (err instanceof ExternalProjectChangeError) {
      throw err;
    }
    // New project or unreadable previous snapshot
  }

  const migrated = migrateProjectToLatest(project);
  const dbConfig = migrated.prd.databaseConfig ?? normalizeDatabaseConfig(undefined, migrated.prd.projectName);
  const normalizedProject: VcmProject = {
    ...migrated,
    updatedAt: new Date().toISOString(),
  };

  // Persist project.json WITHOUT real database username/password secrets (atomically)
  const sanitizedForDisk = stripDatabaseSecrets(normalizedProject);
  const serializedProjectJson = JSON.stringify(sanitizedForDisk, null, 2);
  await writeFileAtomic(projectJsonFile, serializedProjectJson);
  lastKnownProjectHashes.set(hashKey, hashText(serializedProjectJson));

  // Append architectural history events to .carbon/history.jsonl (secret-free & bounded)
  const historyExists = await pathExists(historyJsonlFile);
  const existingHistory = historyExists ? await readProjectHistory(folderPath) : [];
  const newHistoryEvents = diffProjectHistoryEvents(
    prevProjectForDiff,
    normalizedProject,
    normalizedProject.updatedAt,
  );
  const mergedHistory =
    newHistoryEvents.length > 0 ? [...existingHistory, ...newHistoryEvents] : existingHistory;
  if (newHistoryEvents.length > 0 || !historyExists) {
    await writeFileAtomic(historyJsonlFile, serializeHistoryJsonl(mergedHistory));
  }

  const docs = generateAllProjectFiles(normalizedProject);
  docs[PROJECT_PATHS.history] = generateHistoryMarkdown(mergedHistory, normalizedProject);
  const staticMode = isStaticStack(normalizedProject.prd);

  if (forceOverwrite) {
    clearWrittenFileHashesForFolder(folderPath);
    lastOrphanScanImageSignatures.delete(hashKey);
  }

  for (const filename of Object.keys(docs)) {
    const targetPath = path.join(folderPath, filename);
    await assertNoSymlinkEscape(folderPath, targetPath);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
  }

  if (staticMode) {
    await Promise.all(
      Object.entries(docs).map(([filename, content]) =>
        writeFileIfChanged(path.join(folderPath, filename), content),
      ),
    );
  } else {
    const envPath = path.join(folderPath, '.env');
    const envExamplePath = path.join(folderPath, '.env.example');
    const gitignorePath = path.join(folderPath, '.gitignore');

    await Promise.all([
      assertNoSymlinkEscape(folderPath, envPath),
      assertNoSymlinkEscape(folderPath, envExamplePath),
      assertNoSymlinkEscape(folderPath, gitignorePath),
    ]);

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
        writeFileIfChanged(path.join(folderPath, filename), content),
      ),
      writeFileIfChanged(envPath, nextEnvContent, 0o600),
      writeFileIfChanged(envExamplePath, nextEnvExampleContent),
      writeFileIfChanged(gitignorePath, nextGitignoreContent),
    ]);
  }

  // Safely clean up stale Carbon-managed specs (e.g., SCHEMA.md in static mode or legacy root specs)
  const staleCandidates = [
    ...ALL_MANAGED_MARKDOWN_PATHS.filter((relPath) => !(relPath in docs)),
    ...LEGACY_ROOT_SPEC_FILES,
  ];
  await Promise.all(
    staleCandidates.map(async (relPath) => {
      const candidatePath = path.join(folderPath, relPath);
      try {
        await assertNoSymlinkEscape(folderPath, candidatePath);
        const stat = await fs.lstat(candidatePath);
        if (stat.isSymbolicLink() || !stat.isFile()) return;
        const content = await fs.readFile(candidatePath, 'utf-8');
        if (isCarbonManagedMarkdown(content)) {
          await fs.unlink(candidatePath);
        }
      } catch {
        // Missing or unreadable candidate — skip safely
      }
    }),
  );

  // Clean up orphan PNGs in docs/designs/ not referenced by any PageNode (only on active sync)
  if (cleanOrphanImages) {
    const currentImageSignature = collectReferencedImageSignature(normalizedProject);
    const shouldScanOrphans =
      forceOverwrite || lastOrphanScanImageSignatures.get(hashKey) !== currentImageSignature;
    if (shouldScanOrphans) {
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
            .map(async (orphan) => {
              const orphanPath = path.join(designsDir, orphan);
              const stat = await fs.lstat(orphanPath).catch(() => null);
              if (!stat || stat.isSymbolicLink() || !stat.isFile()) return;
              await fs.unlink(orphanPath).catch(() => undefined);
            }),
        );
        lastOrphanScanImageSignatures.set(hashKey, currentImageSignature);
      } catch {
        // Ignore if designs directory cannot be listed
      }
    }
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
    const stat = await fs.lstat(resolved).catch(() => null);
    if (!stat || stat.isSymbolicLink() || !stat.isDirectory()) {
      return {
        ok: false,
        code: 'IO_ERROR',
        message: 'Folder yang dipilih tidak ditemukan atau bukan direktori yang valid.',
      };
    }

    const projectJsonPath = await resolveExistingProjectJson(resolved);
    if (projectJsonPath) {
      try {
        const jsonStat = await fs.stat(projectJsonPath);
        if (jsonStat.size > MAX_PROJECT_JSON_BYTES) {
          return {
            ok: false,
            code: 'INVALID_PROJECT',
            message: 'Ukuran file project.json melebihi batas aman (10 MB).',
          };
        }
        const raw = await fs.readFile(projectJsonPath, 'utf-8');
        if (hasConflictMarkers(raw)) {
          return {
            ok: false,
            code: 'INVALID_PROJECT',
            message:
              'File .carbon/project.json sedang mengalami merge conflict. Buka panel Git untuk memilih Kanvas Saya atau Kanvas Remote.',
          };
        }
        const parsed = sanitizeLoadedProject(safeJsonParse(raw));
        if (!parsed) {
          return {
            ok: false,
            code: 'INVALID_PROJECT',
            message: 'File project.json proyek Carbon rusak atau formatnya tidak dikenali.',
          };
        }
        const envFilePath = path.join(resolved, '.env');
        await assertNoSymlinkEscape(resolved, envFilePath);
        const existingEnv = await readTextIfExists(envFilePath);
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

        lastKnownProjectHashes.set(normalizeFolderHashKey(resolved), hashText(raw));
        clearWrittenFileHashesForFolder(resolved);
        lastOrphanScanImageSignatures.delete(normalizeFolderHashKey(resolved));
        await syncProjectFiles(resolved, hydratedProject, recentStorePath, {
          cleanOrphanImages: false,
          forceOverwrite: true,
        });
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
  await assertNoSymlinkEscape(folderPath, target);
  await fs.mkdir(path.dirname(target), { recursive: true });
  const stripped = pngBase64.replace(/^data:image\/\w+;base64,/, '');
  const buffer = Buffer.from(stripped, 'base64');
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_DESIGN_IMAGE_BYTES) {
    throw new Error(`Invalid design image size: ${buffer.byteLength} bytes`);
  }
  if (buffer.byteLength < PNG_SIGNATURE.byteLength || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Invalid PNG image header.');
  }
  await fs.writeFile(target, buffer);
  lastOrphanScanImageSignatures.delete(normalizeFolderHashKey(folderPath));
}

export async function renameDesignImages(
  folderPath: string,
  pairs: RenameImagePair[],
): Promise<void> {
  const designsDir = path.resolve(folderPath, DESIGNS_DIR);
  await assertNoSymlinkEscape(folderPath, designsDir);
  await fs.mkdir(designsDir, { recursive: true });

  // Pre-validate all pairs before performing any filesystem mutations
  const validated: Array<{ fromPath: string; finalPath: string }> = [];
  for (const pair of pairs) {
    if (pair.from === pair.to) continue;
    const fromPath = resolveDesignImagePath(folderPath, pair.from);
    const finalPath = resolveDesignImagePath(folderPath, pair.to);
    await assertNoSymlinkEscape(folderPath, fromPath);
    await assertNoSymlinkEscape(folderPath, finalPath);
    validated.push({ fromPath, finalPath });
  }

  const staged: Array<{ fromPath: string; tmpPath: string; finalPath: string }> = [];
  const committed: Array<{ fromPath: string; tmpPath: string; finalPath: string }> = [];

  try {
    for (const entry of validated) {
      if (await pathExists(entry.fromPath)) {
        const tmpPath = path.join(designsDir, `__vcm_tmp_${randomUUID()}.png`);
        await fs.rename(entry.fromPath, tmpPath);
        staged.push({ fromPath: entry.fromPath, tmpPath, finalPath: entry.finalPath });
      }
    }

    for (const item of staged) {
      await fs.rename(item.tmpPath, item.finalPath);
      committed.push(item);
    }
  } catch (err) {
    // Best-effort rollback in reverse order so no images are stranded as __vcm_tmp_*.png
    for (const item of [...committed].reverse()) {
      await fs.rename(item.finalPath, item.tmpPath).catch(() => undefined);
    }
    for (const item of [...staged].reverse()) {
      await fs.rename(item.tmpPath, item.fromPath).catch(() => undefined);
    }
    throw err;
  }
}

export async function deleteDesignImage(folderPath: string, filename: string): Promise<void> {
  const target = resolveDesignImagePath(folderPath, filename);
  await assertNoSymlinkEscape(folderPath, target);
  try {
    await fs.unlink(target);
    lastOrphanScanImageSignatures.delete(normalizeFolderHashKey(folderPath));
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
  await assertNoSymlinkEscape(folderPath, target);
  try {
    const buffer = await fs.readFile(target);
    return `data:image/png;base64,${buffer.toString('base64')}`;
  } catch {
    return null;
  }
}

const VALID_PING_ENGINES = new Set<DatabaseEngine>([
  'postgresql',
  'mysql',
  'sqlite',
  'mariadb',
  'mongodb',
]);

export async function pingDatabaseConnection(
  folderPath: string,
  payload: DatabasePingPayload,
  timeoutMs = 3000,
): Promise<DatabasePingResult> {
  const startedAt = Date.now();
  const elapsed = () => Math.max(1, Date.now() - startedAt);

  const engine: DatabaseEngine = VALID_PING_ENGINES.has(payload?.engine)
    ? payload.engine
    : 'postgresql';
  const engineLabel = DATABASE_ENGINE_LABELS[engine];

  if (engine === 'sqlite') {
    const rawRel =
      typeof payload?.sqlitePath === 'string' && payload.sqlitePath.trim()
        ? payload.sqlitePath.trim()
        : './dev.db';
    if (rawRel.includes('\0') || rawRel.length > 512) {
      return {
        ok: false,
        latencyMs: elapsed(),
        message: 'Lokasi file SQLite tidak valid.',
      };
    }

    const rootResolved = path.resolve(folderPath);
    const targetResolved = path.resolve(rootResolved, rawRel);
    const relFromRoot = path.relative(rootResolved, targetResolved);
    if (relFromRoot.startsWith('..') || path.isAbsolute(relFromRoot)) {
      return {
        ok: false,
        latencyMs: elapsed(),
        message: 'Lokasi file SQLite harus berada di dalam folder proyek.',
      };
    }

    try {
      await assertNoSymlinkEscape(rootResolved, targetResolved);
      const stat = await fs.stat(targetResolved).catch(() => null);
      if (stat) {
        if (!stat.isFile()) {
          return {
            ok: false,
            latencyMs: elapsed(),
            message: `Path "${rawRel}" bukan file SQLite.`,
          };
        }
        await fs.access(targetResolved, fs.constants.R_OK | fs.constants.W_OK);
        return {
          ok: true,
          latencyMs: elapsed(),
          message: `File SQLite siap dipakai (${rawRel}).`,
        };
      }

      const parentDir = path.dirname(targetResolved);
      await fs.access(parentDir, fs.constants.W_OK);
      return {
        ok: true,
        latencyMs: elapsed(),
        message: `Folder siap membuat file SQLite (${rawRel}).`,
      };
    } catch {
      return {
        ok: false,
        latencyMs: elapsed(),
        message: `Folder atau file SQLite "${rawRel}" tidak dapat diakses.`,
      };
    }
  }

  const host = typeof payload?.host === 'string' ? payload.host.trim() : '';
  if (!host || host.length > 255 || /[\s\0]/.test(host)) {
    return {
      ok: false,
      latencyMs: elapsed(),
      message: 'Alamat host database tidak valid.',
    };
  }

  const rawPort =
    typeof payload?.port === 'string' && payload.port.trim()
      ? payload.port.trim()
      : DEFAULT_DB_PORTS[engine];
  const portNum = Number(rawPort);
  if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
    return {
      ok: false,
      latencyMs: elapsed(),
      message: `Port "${rawPort}" tidak valid (harus 1-65535).`,
    };
  }

  return new Promise<DatabasePingResult>((resolve) => {
    let settled = false;
    const finish = (result: DatabasePingResult) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(result);
    };

    const socket = net.createConnection({ host, port: portNum });
    socket.setTimeout(timeoutMs);

    socket.once('connect', () => {
      const ms = elapsed();
      finish({
        ok: true,
        latencyMs: ms,
        message: `Server ${engineLabel} merespons di ${host}:${portNum} (${ms} ms).`,
      });
    });

    socket.once('timeout', () => {
      const ms = elapsed();
      finish({
        ok: false,
        latencyMs: ms,
        message: `Koneksi timeout ke ${host}:${portNum} (${Math.round(timeoutMs / 1000)} detik). Pastikan server ${engineLabel} sudah berjalan.`,
      });
    });

    socket.once('error', (err: NodeJS.ErrnoException) => {
      const ms = elapsed();
      let message = `Gagal terhubung ke ${host}:${portNum}.`;
      if (err.code === 'ECONNREFUSED') {
        message = `Koneksi ditolak di ${host}:${portNum}. Pastikan server ${engineLabel} sedang berjalan.`;
      } else if (err.code === 'ENOTFOUND') {
        message = `Host "${host}" tidak ditemukan. Periksa alamat server database.`;
      } else if (err.code === 'EHOSTUNREACH' || err.code === 'ENETUNREACH') {
        message = `Server ${host}:${portNum} tidak dapat dijangkau dari jaringan ini.`;
      } else if (err.message) {
        message = `Gagal terhubung ke ${host}:${portNum} (${err.code ?? err.message}).`;
      }
      finish({ ok: false, latencyMs: ms, message });
    });
  });
}

export async function listPrismaMigrationFolders(folderPath: string): Promise<string[]> {
  const rootResolved = path.resolve(folderPath);
  const candidates = [
    path.join(rootResolved, 'prisma', 'migrations'),
    path.join(rootResolved, 'server', 'prisma', 'migrations'),
  ];
  const found: string[] = [];

  for (const dir of candidates) {
    try {
      await assertNoSymlinkEscape(rootResolved, dir);
      const stat = await fs.stat(dir).catch(() => null);
      if (!stat || stat.isSymbolicLink() || !stat.isDirectory()) continue;
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isDirectory() && !entry.name.startsWith('.')) {
          found.push(entry.name);
        }
      }
      if (found.length > 0) break;
    } catch {
      // ignore missing/unreadable candidate directory
    }
  }

  return found.sort((a, b) => a.localeCompare(b));
}
