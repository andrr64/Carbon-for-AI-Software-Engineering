import { create } from 'zustand';
import {
  areAccessControlsEqual,
  cloneAccessControl,
  collectEndpointDescendantIds,
  collectPageDescendantIds,
} from '@/shared/accessCascade';
import {
  normalizeBrowserSystemConfig,
  pruneBrowserSystemReferences,
} from '@/shared/browserSystem';
import {
  CTX_PAD_BOTTOM,
  CTX_PAD_X,
  ENDPOINT_HEIGHT,
  ENDPOINT_WIDTH,
  MIN_CONTEXT_HEIGHT,
  MIN_CONTEXT_WIDTH,
  NODE_DEFAULT_WIDTH,
  PAGE_SLOT_HEIGHT,
  PAGE_WIDTH,
  clampContextResizeAgainstSiblings,
  estimatePageCardHeight,
  findNextFreeContextSlot,
  findNextFreePageContextSlot,
  findNonOverlappingNewContextPosition,
  fitAllBoundedContextsToChildren,
  getContextSlotPosition,
  getPageContextSlotPosition,
  isContextOverlappingOther,
  snapToCanvasGrid,
} from '@/shared/canvasGrid';
import { captureDbSchemaSnapshot, computePendingDbMigration } from '@/shared/dbMigrations';
import { normalizeDatabaseColumn } from '@/shared/dbTypes';
import { sanitizeEndpointPagination } from '@/shared/endpointPagination';
import { wouldCreateEndpointCycle } from '@/shared/endpointRoutes';
import { wouldCreatePageCycle } from '@/shared/pageRoutes';
import { getRawPageSections } from '@/shared/pageSections';
import { isStaticStack, resolveTechStackProfile } from '@/shared/stackMode';
import type {
  BoundedContextNodeData,
  BrowserAuthGateConfig,
  BrowserNotifierConfig,
  DatabaseNodeData,
  DatabaseRelationEdge,
  DbCardinality,
  DbOnDeleteAction,
  EndpointNodeData,
  NodeSyncStatus,
  PageContextNodeData,
  PageDesignImage,
  PageNodeData,
  PageSection,
  PageSectionGridColumns,
  PageSectionGridItem,
  ProjectPrd,
  RecentProject,
  RenameImagePair,
  SliceStatus,
  SyncProjectErrorCode,
  VcmEdge,
  VcmNode,
  VcmNodeType,
  VcmProject,
  ZoneWidths,
} from '@/shared/types';
import {
  cloneProjectSnapshot,
  createEmptyHistoryState,
  popRedo,
  popUndo,
  pushHistorySnapshot,
  type UndoHistoryState,
} from '@/shared/undoHistory';
import {
  buildDesignFilename,
  createDefaultAccess,
  generateUniqueSlugCode,
  isValidCanvasConnection,
} from '@/shared/validation';

export type ZoneKey = keyof ZoneWidths;

export const DEFAULT_ZONE_WIDTHS: ZoneWidths = {
  browser: 460,
  server: 740,
  database: 500,
};

export const MIN_ZONE_WIDTHS: ZoneWidths = {
  browser: 420,
  server: 600,
  database: 440,
};

export const ZONE_GAP = 60;

export interface ZoneMetric {
  minX: number;
  maxX: number;
  width: number;
  defaultX: number;
  labelId: string;
  labelEn: string;
}

export function computeZoneMetrics(widths?: ZoneWidths): Record<ZoneKey, ZoneMetric> {
  const browserW = Math.max(MIN_ZONE_WIDTHS.browser, Math.round(widths?.browser ?? DEFAULT_ZONE_WIDTHS.browser));
  const serverW = Math.max(MIN_ZONE_WIDTHS.server, Math.round(widths?.server ?? DEFAULT_ZONE_WIDTHS.server));
  const databaseW = Math.max(MIN_ZONE_WIDTHS.database, Math.round(widths?.database ?? DEFAULT_ZONE_WIDTHS.database));

  const browserMinX = 20;
  const serverMinX = browserMinX + browserW + ZONE_GAP;
  const databaseMinX = serverMinX + serverW + ZONE_GAP;

  return {
    browser: {
      minX: browserMinX,
      maxX: browserMinX - 10 + browserW,
      width: browserW,
      defaultX: browserMinX + 70,
      labelId: 'Browser',
      labelEn: 'Browser',
    },
    server: {
      minX: serverMinX,
      maxX: serverMinX - 10 + serverW,
      width: serverW,
      defaultX: serverMinX + 60,
      labelId: 'Server',
      labelEn: 'Server',
    },
    database: {
      minX: databaseMinX,
      maxX: databaseMinX - 10 + databaseW,
      width: databaseW,
      defaultX: databaseMinX + 60,
      labelId: 'Database',
      labelEn: 'Database',
    },
  };
}

export function getZoneForNodeType(type: VcmNodeType): ZoneKey {
  if (type === 'page' || type === 'page_context') return 'browser';
  if (type === 'bounded_context' || type === 'endpoint') return 'server';
  return 'database';
}

function getNodeWidth(node: VcmNode): number {
  return node.type === 'bounded_context' || node.type === 'page_context'
    ? (node.size?.width ?? MIN_CONTEXT_WIDTH)
    : NODE_DEFAULT_WIDTH;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function clampPositionToLayer(
  type: VcmNodeType,
  pos: { x: number; y: number },
  zones: Record<ZoneKey, ZoneMetric> = computeZoneMetrics(),
): { x: number; y: number } {
  const zoneKey = getZoneForNodeType(type);
  return {
    x: Math.max(zones[zoneKey].minX, Math.round(pos.x)),
    y: Math.max(60, Math.round(pos.y)),
  };
}

function applyZoneResize(
  prev: VcmProject,
  zone: ZoneKey,
  requestedWidth: number,
  isManual = false,
): VcmProject {
  const prevWidths: ZoneWidths = {
    browser: Math.max(MIN_ZONE_WIDTHS.browser, prev.layout?.zoneWidths.browser ?? DEFAULT_ZONE_WIDTHS.browser),
    server: Math.max(MIN_ZONE_WIDTHS.server, prev.layout?.zoneWidths.server ?? DEFAULT_ZONE_WIDTHS.server),
    database: Math.max(MIN_ZONE_WIDTHS.database, prev.layout?.zoneWidths.database ?? DEFAULT_ZONE_WIDTHS.database),
  };
  const metrics = computeZoneMetrics(prevWidths);
  const zoneLeft = metrics[zone].minX - 10;

  let rightmostOffset = 0;
  for (const node of prev.nodes) {
    if (getZoneForNodeType(node.type) !== zone) continue;
    const offset = node.position.x + getNodeWidth(node) - zoneLeft;
    if (offset > rightmostOffset) rightmostOffset = offset;
  }

  const minSafeWidth = Math.max(MIN_ZONE_WIDTHS[zone], Math.ceil(rightmostOffset + 24));
  const nextWidth = Math.max(minSafeWidth, Math.round(requestedWidth));
  const deltaX = nextWidth - prevWidths[zone];

  const prevManual = prev.layout?.manualZoneWidths;
  const nextManual = isManual
    ? { ...prevManual, [zone]: nextWidth }
    : prevManual;

  if (
    deltaX === 0 &&
    prev.layout?.zoneWidths[zone] === nextWidth &&
    (!isManual || prevManual?.[zone] === nextWidth)
  ) {
    return prev;
  }

  const nextWidths: ZoneWidths = {
    ...prevWidths,
    [zone]: nextWidth,
  };

  const shiftedNodes =
    deltaX === 0
      ? prev.nodes
      : prev.nodes.map((node) => {
          const nodeZone = getZoneForNodeType(node.type);
          const shouldShift =
            (zone === 'browser' && (nodeZone === 'server' || nodeZone === 'database')) ||
            (zone === 'server' && nodeZone === 'database');
          if (!shouldShift) return node;
          return {
            ...node,
            position: {
              x: node.position.x + deltaX,
              y: node.position.y,
            },
          };
        });

  return {
    ...prev,
    layout: {
      zoneWidths: nextWidths,
      ...(nextManual ? { manualZoneWidths: nextManual } : {}),
    },
    nodes: shiftedNodes,
  };
}

function fitZoneToNodes(prev: VcmProject, zone: ZoneKey): VcmProject {
  const metrics = computeZoneMetrics(prev.layout?.zoneWidths);
  const zoneLeft = metrics[zone].minX - 10;

  let rightmostOffset = 0;
  for (const node of prev.nodes) {
    if (getZoneForNodeType(node.type) !== zone) continue;
    const offset = node.position.x + getNodeWidth(node) - zoneLeft;
    if (offset > rightmostOffset) rightmostOffset = offset;
  }

  const baseWidth = Math.max(
    MIN_ZONE_WIDTHS[zone],
    prev.layout?.manualZoneWidths?.[zone] ?? DEFAULT_ZONE_WIDTHS[zone],
  );
  const targetWidth = Math.max(baseWidth, Math.ceil(rightmostOffset + 24));
  return applyZoneResize(prev, zone, targetWidth, false);
}

function findContainingBoundedContext(
  endpointPos: { x: number; y: number },
  nodes: VcmNode[],
): string | null {
  const cx = endpointPos.x + ENDPOINT_WIDTH / 2;
  const cy = endpointPos.y + ENDPOINT_HEIGHT / 2;

  for (const node of nodes) {
    if (node.type !== 'bounded_context') continue;
    const width = node.size?.width ?? MIN_CONTEXT_WIDTH;
    const height = node.size?.height ?? MIN_CONTEXT_HEIGHT;
    if (
      cx >= node.position.x &&
      cx <= node.position.x + width &&
      cy >= node.position.y &&
      cy <= node.position.y + height
    ) {
      return node.id;
    }
  }
  return null;
}

function findContainingPageContext(
  pagePos: { x: number; y: number },
  nodes: VcmNode[],
): string | null {
  const cx = pagePos.x + PAGE_WIDTH / 2;
  const cy = pagePos.y + PAGE_SLOT_HEIGHT / 2;

  for (const node of nodes) {
    if (node.type !== 'page_context') continue;
    const width = node.size?.width ?? MIN_CONTEXT_WIDTH;
    const height = node.size?.height ?? MIN_CONTEXT_HEIGHT;
    if (
      cx >= node.position.x &&
      cx <= node.position.x + width &&
      cy >= node.position.y &&
      cy <= node.position.y + height
    ) {
      return node.id;
    }
  }
  return null;
}

let syncTimer: ReturnType<typeof setTimeout> | null = null;
let syncInFlight = false;
let syncQueued = false;
let activeSyncPromise: Promise<boolean> | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let dragStartSnapshot: VcmProject | null = null;

export interface PendingDeleteRequest {
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
}

interface CommitHistoryOptions {
  skipHistory?: boolean;
  coalesceKey?: string;
}

function isSyncTrackableNode(
  node: VcmNode,
): node is
  | VcmNode<PageNodeData>
  | VcmNode<PageContextNodeData>
  | VcmNode<BoundedContextNodeData>
  | VcmNode<EndpointNodeData> {
  return (
    node.type === 'page' ||
    node.type === 'page_context' ||
    node.type === 'bounded_context' ||
    node.type === 'endpoint'
  );
}

function withNodeSyncStatus(node: VcmNode, syncStatus: NodeSyncStatus): VcmNode {
  if (!isSyncTrackableNode(node)) return node;
  if (node.data.syncStatus === syncStatus) return node;
  return {
    ...node,
    data: {
      ...node.data,
      syncStatus,
    },
  } as VcmNode;
}

function pruneSelectionForProject(
  project: VcmProject,
  selectedNodeId: string | null,
  selectedNodeIds: string[],
  selectedEdgeId: string | null,
): {
  selectedNodeId: string | null;
  selectedNodeIds: string[];
  selectedEdgeId: string | null;
} {
  const validNodeIds = new Set(project.nodes.map((n) => n.id));
  const nextSelectedNodeIds = selectedNodeIds.filter((id) => validNodeIds.has(id));
  const nextSelectedNodeId =
    nextSelectedNodeIds.length === 1
      ? nextSelectedNodeIds[0]
      : nextSelectedNodeIds.length === 0 && selectedNodeId && validNodeIds.has(selectedNodeId)
        ? selectedNodeId
        : null;
  const finalNodeIds =
    nextSelectedNodeIds.length > 0
      ? nextSelectedNodeIds
      : nextSelectedNodeId
        ? [nextSelectedNodeId]
        : [];
  const nextSelectedEdgeId =
    selectedEdgeId && project.edges.some((e) => e.id === selectedEdgeId)
      ? selectedEdgeId
      : null;
  return {
    selectedNodeId: nextSelectedNodeId,
    selectedNodeIds: finalNodeIds,
    selectedEdgeId: nextSelectedEdgeId,
  };
}

interface ProjectStoreState {
  folderPath: string | null;
  project: VcmProject | null;
  recentProjects: RecentProject[];
  activeTab: 'prd' | 'canvas';
  selectedNodeId: string | null;
  selectedNodeIds: string[];
  selectedEdgeId: string | null;
  selectedSystemComponent: 'auth_gate' | null;
  undoHistory: UndoHistoryState<VcmProject>;
  canUndo: boolean;
  canRedo: boolean;
  pendingDelete: PendingDeleteRequest | null;
  syncStatus: 'idle' | 'saving' | 'saved' | 'error';
  syncError: string | null;
  syncErrorCode: SyncProjectErrorCode | null;
  openError: string | null;
  toastMessage: string | null;
  migrationModalOpen: boolean;

  loadRecentProjects: () => Promise<void>;
  pickAndOpenProject: () => Promise<void>;
  openProject: (folderPath: string) => Promise<void>;
  flushPendingSync: (options?: { forceOverwrite?: boolean }) => Promise<boolean>;
  flushIfPending: () => Promise<boolean>;
  cancelPendingSync: () => void;
  reloadCurrentProjectFromDisk: () => Promise<boolean>;
  removeRecent: (folderPath: string) => Promise<void>;
  closeProject: () => void;
  clearOpenError: () => void;
  setActiveTab: (tab: 'prd' | 'canvas') => void;
  setSelection: (nodeId: string | null, edgeId: string | null) => void;
  setSelectedSystemComponent: (component: 'auth_gate' | null) => void;
  toggleNodeSelection: (nodeId: string) => void;
  setMultiNodeSelection: (nodeIds: string[]) => void;
  beginDragHistoryCapture: () => void;
  clearDragHistoryCapture: () => void;
  undo: () => void;
  redo: () => void;
  requestDelete: (req: PendingDeleteRequest) => void;
  cancelDelete: () => void;
  confirmDelete: () => Promise<void>;
  setNodesSyncStatus: (nodeIds: string[], status: NodeSyncStatus) => void;
  showToast: (message: string) => void;
  setMigrationModalOpen: (open: boolean) => void;
  startStackMigration: (fromStack: string) => void;
  toggleMigrationStep: (stepId: string) => void;
  clearStackMigration: () => void;
  markDbMigrationApplied: (options?: { name?: string; prismaFolder?: string }) => void;

  updatePrd: (partial: Partial<ProjectPrd>) => void;
  updateBrowserNotifier: (partial: Partial<BrowserNotifierConfig>) => void;
  updateBrowserAuthGate: (partial: Partial<BrowserAuthGateConfig>) => void;
  addRole: (name: string, description?: string) => void;
  updateRole: (roleId: string, name: string, description: string) => void;
  getRoleAffectedCount: (roleId: string) => number;
  deleteRole: (roleId: string) => void;

  addNode: (type: VcmNodeType) => void;
  addPageToContext: (contextId: string) => void;
  addEndpointToContext: (contextId: string) => void;
  resizeZone: (zone: ZoneKey, nextWidth: number) => void;
  updateNodePosition: (
    id: string,
    position: { x: number; y: number },
    options?: { dragging?: boolean },
  ) => void;
  commitNodeDrop: (
    id: string,
    snapPosition: { x: number; y: number },
    targetContextId?: string | null,
  ) => void;
  updateNodeSize: (id: string, size: { width: number; height: number }) => void;
  updatePageData: (id: string, partial: Partial<PageNodeData>) => Promise<void>;
  updatePageContextData: (id: string, partial: Partial<PageContextNodeData>) => void;
  applyPageContextAccessToChildren: (contextId: string) => void;
  updateBoundedContextData: (id: string, partial: Partial<BoundedContextNodeData>) => void;
  applyBoundedContextAccessToChildren: (contextId: string) => void;
  updateEndpointData: (id: string, partial: Partial<EndpointNodeData>) => void;
  updateDatabaseData: (id: string, partial: Partial<DatabaseNodeData>) => void;
  deleteNode: (id: string) => Promise<void>;
  deleteNodes: (ids: string[]) => Promise<void>;

  connectNodes: (sourceId: string, targetId: string) => { ok: boolean; reason?: string };
  updatePageLink: (edgeId: string, label: string) => void;
  setPageLinkChildRoute: (edgeId: string, isChildRoute: boolean) => void;
  updateEndpointLink: (edgeId: string, label: string) => void;
  updateSliceStatus: (edgeId: string, status: SliceStatus) => void;
  updateDbRelation: (
    edgeId: string,
    partial: {
      cardinality?: DbCardinality;
      label?: string;
      swapDirection?: boolean;
      sourceColumn?: string;
      targetColumn?: string;
      onDelete?: DbOnDeleteAction;
    },
  ) => void;
  deleteEdge: (edgeId: string) => void;

  addPageImage: (pageId: string, pngBase64: string) => Promise<void>;
  reorderPageImage: (pageId: string, fromIndex: number, toIndex: number) => Promise<void>;
  removePageImage: (pageId: string, imageId: string) => Promise<void>;

  addPageSection: (
    pageId: string,
    options?: { title?: string; content?: string; insertAt?: number; selectPage?: boolean },
  ) => string | null;
  updatePageSection: (
    pageId: string,
    sectionId: string,
    partial: Partial<Pick<PageSection, 'title' | 'content'>>,
  ) => void;
  reorderPageSection: (pageId: string, fromIndex: number, toIndex: number) => void;
  removePageSection: (pageId: string, sectionId: string) => void;

  setPageSectionGrid: (
    pageId: string,
    sectionId: string,
    columns: PageSectionGridColumns,
  ) => void;
  removePageSectionGrid: (pageId: string, sectionId: string) => void;
  addPageSectionGridItem: (pageId: string, sectionId: string) => string | null;
  updatePageSectionGridItem: (
    pageId: string,
    sectionId: string,
    itemId: string,
    partial: Partial<Pick<PageSectionGridItem, 'title' | 'content'>>,
  ) => void;
  reorderPageSectionGridItem: (
    pageId: string,
    sectionId: string,
    fromIndex: number,
    toIndex: number,
  ) => void;
  removePageSectionGridItem: (pageId: string, sectionId: string, itemId: string) => void;
}

export const useProjectStore = create<ProjectStoreState>((set, get) => {
  const runSync = async (
    immediate = false,
    options?: { forceOverwrite?: boolean },
  ): Promise<boolean> => {
    const forceOverwrite = Boolean(options?.forceOverwrite);
    if (!forceOverwrite && !immediate && get().syncErrorCode === 'EXTERNAL_CHANGE') {
      return false;
    }
    if (syncInFlight) {
      if (forceOverwrite && activeSyncPromise) {
        await activeSyncPromise;
      } else {
        syncQueued = true;
        return true;
      }
    }

    const execute = async (): Promise<boolean> => {
      const { folderPath, project } = get();
      if (!folderPath || !project || !window.vcmApi) return true;
      if (!forceOverwrite && !immediate && get().syncErrorCode === 'EXTERNAL_CHANGE') {
        return false;
      }
      const syncFolder = folderPath;
      set({ syncStatus: 'saving', syncError: null });
      const res = await window.vcmApi.syncProject(syncFolder, project, options);
      if (get().folderPath !== syncFolder) {
        return res.ok;
      }
      if (res.ok) {
        set({ syncStatus: 'saved', syncError: null, syncErrorCode: null });
        return true;
      }
      set({
        syncStatus: 'error',
        syncError: res.error ?? 'Failed to sync files.',
        syncErrorCode: res.code ?? 'IO_ERROR',
      });
      return false;
    };

    syncInFlight = true;
    let lastOk = true;
    const promise = (async () => {
      try {
        lastOk = await execute();
        while (syncQueued) {
          syncQueued = false;
          if (get().syncErrorCode === 'EXTERNAL_CHANGE') break;
          lastOk = await execute();
        }
        return lastOk;
      } finally {
        syncInFlight = false;
        activeSyncPromise = null;
      }
    })();
    activeSyncPromise = promise;
    return promise;
  };

  const scheduleSync = (immediate = false) => {
    if (!immediate && get().syncErrorCode === 'EXTERNAL_CHANGE') {
      return;
    }
    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }

    if (immediate) {
      void runSync(true);
    } else {
      set({ syncStatus: 'saving' });
      syncTimer = setTimeout(() => {
        syncTimer = null;
        void runSync(false);
      }, 800);
    }
  };

  const commitProject = (
    updater: (prev: VcmProject) => VcmProject,
    immediate = false,
    skipSync = false,
    historyOptions?: CommitHistoryOptions,
  ) => {
    const current = get().project;
    if (!current) return;
    const updated = updater(current);
    if (updated === current) {
      return;
    }
    if (skipSync) {
      set({ project: updated });
      return;
    }
    const nextHistory = historyOptions?.skipHistory
      ? get().undoHistory
      : pushHistorySnapshot(get().undoHistory, () => cloneProjectSnapshot(current), {
          coalesceKey: historyOptions?.coalesceKey,
        });
    const next = {
      ...updated,
      updatedAt: new Date().toISOString(),
    };
    set({
      project: next,
      undoHistory: nextHistory,
      canUndo: nextHistory.past.length > 0,
      canRedo: nextHistory.future.length > 0,
    });
    scheduleSync(immediate);
  };

  return {
    folderPath: null,
    project: null,
    recentProjects: [],
    activeTab: 'canvas',
    selectedNodeId: null,
    selectedNodeIds: [],
    selectedEdgeId: null,
    selectedSystemComponent: null,
    undoHistory: createEmptyHistoryState<VcmProject>(),
    canUndo: false,
    canRedo: false,
    pendingDelete: null,
    syncStatus: 'idle',
    syncError: null,
    syncErrorCode: null,
    openError: null,
    toastMessage: null,
    migrationModalOpen: false,

    loadRecentProjects: async () => {
      if (!window.vcmApi) return;
      const list = await window.vcmApi.listRecentProjects();
      set({ recentProjects: list });
    },

    pickAndOpenProject: async () => {
      if (!window.vcmApi) return;
      const picked = await window.vcmApi.pickDirectory();
      if (!picked) return;
      await get().openProject(picked);
    },

    openProject: async (folderPath: string) => {
      if (!window.vcmApi) return;
      const prevFolder = get().folderPath;
      if (prevFolder && prevFolder !== folderPath && window.vcmApi.devStop) {
        void window.vcmApi.devStop(prevFolder);
      }
      set({ openError: null });
      const res = await window.vcmApi.openOrInitProject(folderPath);
      if (!res.ok) {
        set({ openError: res.message });
        return;
      }
      const recent = await window.vcmApi.listRecentProjects();
      if (syncTimer) {
        clearTimeout(syncTimer);
        syncTimer = null;
      }
      syncQueued = false;
      dragStartSnapshot = null;
      const emptyHistory = createEmptyHistoryState<VcmProject>();
      set({
        folderPath: res.folderPath,
        project: res.project,
        recentProjects: recent,
        activeTab: res.isNew ? 'prd' : 'canvas',
        selectedNodeId: null,
        selectedNodeIds: [],
        selectedEdgeId: null,
        selectedSystemComponent: null,
        undoHistory: emptyHistory,
        canUndo: false,
        canRedo: false,
        pendingDelete: null,
        syncStatus: 'saved',
        syncError: null,
        syncErrorCode: null,
        openError: null,
        migrationModalOpen: false,
      });
    },

    flushPendingSync: async (options) => {
      if (syncTimer) {
        clearTimeout(syncTimer);
        syncTimer = null;
      }
      const { folderPath, project } = get();
      if (!folderPath || !project || !window.vcmApi) return true;
      if (!options?.forceOverwrite && get().syncErrorCode === 'EXTERNAL_CHANGE') {
        return false;
      }
      return runSync(true, options);
    },

    flushIfPending: async () => {
      if (syncTimer === null && !syncInFlight && !syncQueued) return true;
      return get().flushPendingSync();
    },

    cancelPendingSync: () => {
      if (syncTimer) {
        clearTimeout(syncTimer);
        syncTimer = null;
      }
      syncQueued = false;
    },

    reloadCurrentProjectFromDisk: async () => {
      if (syncTimer) {
        clearTimeout(syncTimer);
        syncTimer = null;
      }
      syncQueued = false;
      const { folderPath, selectedNodeId, selectedNodeIds, selectedEdgeId } = get();
      if (!folderPath || !window.vcmApi) return false;
      const res = await window.vcmApi.openOrInitProject(folderPath);
      if (!res.ok) {
        set({ syncStatus: 'error', syncError: res.message, syncErrorCode: 'INVALID_PROJECT' });
        return false;
      }
      dragStartSnapshot = null;
      const emptyHistory = createEmptyHistoryState<VcmProject>();
      const pruned = pruneSelectionForProject(
        res.project,
        selectedNodeId,
        selectedNodeIds,
        selectedEdgeId,
      );
      set({
        project: res.project,
        ...pruned,
        undoHistory: emptyHistory,
        canUndo: false,
        canRedo: false,
        pendingDelete: null,
        syncStatus: 'saved',
        syncError: null,
        syncErrorCode: null,
      });
      return true;
    },

    removeRecent: async (folderPath: string) => {
      if (!window.vcmApi) return;
      const updated = await window.vcmApi.removeRecentProject(folderPath);
      set({ recentProjects: updated });
    },

    closeProject: () => {
      const activeFolder = get().folderPath;
      if (activeFolder && window.vcmApi?.devStop) {
        void window.vcmApi.devStop(activeFolder);
      }
      if (syncTimer !== null) {
        clearTimeout(syncTimer);
        syncTimer = null;
        const { folderPath, project, syncErrorCode } = get();
        if (folderPath && project && window.vcmApi && syncErrorCode !== 'EXTERNAL_CHANGE') {
          void window.vcmApi.syncProject(folderPath, project);
        }
      }
      syncQueued = false;
      dragStartSnapshot = null;
      const emptyHistory = createEmptyHistoryState<VcmProject>();
      set({
        folderPath: null,
        project: null,
        selectedNodeId: null,
        selectedNodeIds: [],
        selectedEdgeId: null,
        selectedSystemComponent: null,
        undoHistory: emptyHistory,
        canUndo: false,
        canRedo: false,
        pendingDelete: null,
        syncStatus: 'idle',
        syncError: null,
        syncErrorCode: null,
        openError: null,
        migrationModalOpen: false,
      });
    },

    clearOpenError: () => set({ openError: null }),

    setActiveTab: (activeTab) => set({ activeTab }),

    setSelection: (selectedNodeId, selectedEdgeId) =>
      set({
        selectedNodeId,
        selectedNodeIds: selectedNodeId ? [selectedNodeId] : [],
        selectedEdgeId,
        selectedSystemComponent: null,
      }),

    setSelectedSystemComponent: (selectedSystemComponent) =>
      set(
        selectedSystemComponent
          ? {
              selectedNodeId: null,
              selectedNodeIds: [],
              selectedEdgeId: null,
              selectedSystemComponent,
            }
          : { selectedSystemComponent: null },
      ),

    toggleNodeSelection: (nodeId) => {
      const { project, selectedNodeIds } = get();
      if (!project || !project.nodes.some((n) => n.id === nodeId)) return;
      const exists = selectedNodeIds.includes(nodeId);
      const nextIds = exists
        ? selectedNodeIds.filter((id) => id !== nodeId)
        : [...selectedNodeIds, nodeId];
      set({
        selectedNodeIds: nextIds,
        selectedNodeId: nextIds.length === 1 ? nextIds[0] : null,
        selectedEdgeId: null,
        selectedSystemComponent: null,
      });
    },

    setMultiNodeSelection: (nodeIds) => {
      const { project } = get();
      if (!project) return;
      const validIds = new Set(project.nodes.map((n) => n.id));
      const unique: string[] = [];
      for (const id of nodeIds) {
        if (validIds.has(id) && !unique.includes(id)) {
          unique.push(id);
        }
      }
      set({
        selectedNodeIds: unique,
        selectedNodeId: unique.length === 1 ? unique[0] : null,
        selectedEdgeId: null,
        selectedSystemComponent: null,
      });
    },

    beginDragHistoryCapture: () => {
      const proj = get().project;
      dragStartSnapshot = proj ? cloneProjectSnapshot(proj) : null;
    },

    clearDragHistoryCapture: () => {
      dragStartSnapshot = null;
    },

    undo: () => {
      const { project, undoHistory, selectedNodeId, selectedNodeIds, selectedEdgeId } = get();
      if (!project) return;
      const { nextState, restored } = popUndo(undoHistory, cloneProjectSnapshot(project));
      if (!restored) return;
      const nextProject: VcmProject = {
        ...restored,
        updatedAt: new Date().toISOString(),
      };
      const pruned = pruneSelectionForProject(
        nextProject,
        selectedNodeId,
        selectedNodeIds,
        selectedEdgeId,
      );
      dragStartSnapshot = null;
      set({
        project: nextProject,
        undoHistory: nextState,
        canUndo: nextState.past.length > 0,
        canRedo: nextState.future.length > 0,
        ...pruned,
      });
      scheduleSync(false);
      get().showToast('Perubahan dibatalkan (Undo)');
    },

    redo: () => {
      const { project, undoHistory, selectedNodeId, selectedNodeIds, selectedEdgeId } = get();
      if (!project) return;
      const { nextState, restored } = popRedo(undoHistory, cloneProjectSnapshot(project));
      if (!restored) return;
      const nextProject: VcmProject = {
        ...restored,
        updatedAt: new Date().toISOString(),
      };
      const pruned = pruneSelectionForProject(
        nextProject,
        selectedNodeId,
        selectedNodeIds,
        selectedEdgeId,
      );
      dragStartSnapshot = null;
      set({
        project: nextProject,
        undoHistory: nextState,
        canUndo: nextState.past.length > 0,
        canRedo: nextState.future.length > 0,
        ...pruned,
      });
      scheduleSync(false);
      get().showToast('Perubahan dikembalikan (Redo)');
    },

    requestDelete: (pendingDelete) => set({ pendingDelete }),

    cancelDelete: () => set({ pendingDelete: null }),

    confirmDelete: async () => {
      const req = get().pendingDelete;
      if (!req) return;
      set({ pendingDelete: null });
      await req.onConfirm();
    },

    setNodesSyncStatus: (nodeIds, status) => {
      const targetSet = new Set(nodeIds);
      if (targetSet.size === 0) return;
      commitProject((prev) => {
        if (status === 'synced') {
          const pageCtxIds = new Set(
            prev.nodes
              .filter((n) => targetSet.has(n.id) && n.type === 'page_context')
              .map((n) => n.id),
          );
          const boundedCtxIds = new Set(
            prev.nodes
              .filter((n) => targetSet.has(n.id) && n.type === 'bounded_context')
              .map((n) => n.id),
          );
          for (const node of prev.nodes) {
            if (
              node.type === 'page' &&
              node.data.pageContextId &&
              pageCtxIds.has(node.data.pageContextId)
            ) {
              targetSet.add(node.id);
            } else if (
              node.type === 'endpoint' &&
              node.data.boundedContextId &&
              boundedCtxIds.has(node.data.boundedContextId)
            ) {
              targetSet.add(node.id);
            }
          }
        }
        let changed = false;
        const nextNodes = prev.nodes.map((node) => {
          if (!targetSet.has(node.id) || !isSyncTrackableNode(node)) return node;
          if (node.data.syncStatus === status) return node;
          changed = true;
          return withNodeSyncStatus(node, status);
        });
        return changed ? { ...prev, nodes: nextNodes } : prev;
      });
    },

    showToast: (message) => {
      if (toastTimer) clearTimeout(toastTimer);
      set({ toastMessage: message });
      toastTimer = setTimeout(() => {
        set({ toastMessage: null });
      }, 2400);
    },

    setMigrationModalOpen: (migrationModalOpen) => set({ migrationModalOpen }),

    startStackMigration: (fromStack) => {
      const current = get().project;
      if (!current) return;
      const cleanFrom = fromStack.trim();
      const cleanTo = current.prd.techStackPreset.trim();
      if (!cleanFrom || !cleanTo || cleanFrom === cleanTo) {
        set({ migrationModalOpen: true });
        return;
      }
      commitProject((prev) => ({
        ...prev,
        stackMigration: {
          fromStack: cleanFrom,
          toStack: cleanTo,
          startedAt: new Date().toISOString(),
          completedStepIds: [],
        },
      }));
      set({ migrationModalOpen: true });
    },

    toggleMigrationStep: (stepId) => {
      commitProject((prev) => {
        if (!prev.stackMigration) return prev;
        const exists = prev.stackMigration.completedStepIds.includes(stepId);
        const completedStepIds = exists
          ? prev.stackMigration.completedStepIds.filter((id) => id !== stepId)
          : [...prev.stackMigration.completedStepIds, stepId];
        return {
          ...prev,
          stackMigration: {
            ...prev.stackMigration,
            completedStepIds,
          },
        };
      });
    },

    clearStackMigration: () => {
      commitProject((prev) => {
        const next = { ...prev };
        delete next.stackMigration;
        return next;
      });
      set({ migrationModalOpen: false });
    },

    markDbMigrationApplied: (options) => {
      commitProject((prev) => {
        const pending = computePendingDbMigration(prev);
        const snapshot = captureDbSchemaSnapshot(prev);
        const existing = prev.dbMigrations ?? [];
        const record = {
          id: pending.suggestedMigrationId,
          name: options?.name?.trim() || pending.suggestedSlug,
          status: 'applied' as const,
          appliedAt: new Date().toISOString(),
          summary: pending.summary,
          ...(options?.prismaFolder?.trim()
            ? { prismaFolder: options.prismaFolder.trim() }
            : {}),
          snapshot,
        };
        return {
          ...prev,
          dbMigrations: [...existing, record],
        };
      });
    },

    updatePrd: (partial) => {
      commitProject((prev) => {
        const normalizedPartial: Partial<ProjectPrd> =
          partial.techStackPreset !== undefined
            ? {
                ...partial,
                techStackPreset: resolveTechStackProfile(partial.techStackPreset).presetValue,
                techStackCustom: '',
              }
            : partial;

        let nextMigration = prev.stackMigration;
        if (
          normalizedPartial.techStackPreset !== undefined &&
          normalizedPartial.techStackPreset !== prev.prd.techStackPreset
        ) {
          const nextPreset = normalizedPartial.techStackPreset;
          const hasPages = prev.nodes.some((n) => n.type === 'page');
          if (prev.stackMigration) {
            if (nextPreset === prev.stackMigration.fromStack) {
              nextMigration = undefined;
            } else {
              nextMigration = {
                fromStack: prev.stackMigration.fromStack,
                toStack: nextPreset,
                startedAt: new Date().toISOString(),
                completedStepIds: [],
              };
            }
          } else if (hasPages) {
            nextMigration = {
              fromStack: prev.prd.techStackPreset,
              toStack: nextPreset,
              startedAt: new Date().toISOString(),
              completedStepIds: [],
            };
          }
        }

        const base = {
          ...prev,
          prd: {
            ...prev.prd,
            ...normalizedPartial,
            visualTheme: normalizedPartial.visualTheme
              ? { ...prev.prd.visualTheme, ...normalizedPartial.visualTheme }
              : prev.prd.visualTheme,
            uiDesignSystem: normalizedPartial.uiDesignSystem
              ? {
                  ...(prev.prd.uiDesignSystem ?? {
                    templateId: 'minimal-saas',
                    primaryColor: prev.prd.visualTheme.primaryColor || '#2563eb',
                    mode: prev.prd.visualTheme.mode ?? 'light',
                    iconLibrary: 'none',
                    iconStyle: 'outline',
                    notes: prev.prd.visualTheme.notes ?? '',
                  }),
                  ...partial.uiDesignSystem,
                }
              : prev.prd.uiDesignSystem,
          },
        };

        if (nextMigration) {
          return { ...base, stackMigration: nextMigration };
        }
        const cleaned = { ...base };
        delete cleaned.stackMigration;
        return cleaned;
      }, false, false, { coalesceKey: 'prd' });
    },

    addRole: (name, description = '') => {
      const trimmed = name.trim();
      if (!trimmed) return;
      commitProject((prev) => ({
        ...prev,
        prd: {
          ...prev.prd,
          roles: [
            ...prev.prd.roles,
            { id: makeId('role'), name: trimmed, description: description.trim() },
          ],
        },
      }));
    },

    updateRole: (roleId, name, description) => {
      commitProject((prev) => ({
        ...prev,
        prd: {
          ...prev.prd,
          roles: prev.prd.roles.map((r) =>
            r.id === roleId ? { ...r, name: name.trim() || r.name, description } : r,
          ),
        },
      }));
    },

    getRoleAffectedCount: (roleId) => {
      const proj = get().project;
      if (!proj) return 0;
      let count = 0;
      for (const node of proj.nodes) {
        if (node.type === 'page' || node.type === 'endpoint') {
          if (
            node.data.access.visibility === 'private' &&
            !node.data.access.allRoles &&
            node.data.access.roleIds.includes(roleId)
          ) {
            count++;
          }
        } else if (
          (node.type === 'page_context' || node.type === 'bounded_context') &&
          node.data.defaultAccess &&
          node.data.defaultAccess.visibility === 'private' &&
          !node.data.defaultAccess.allRoles &&
          node.data.defaultAccess.roleIds.includes(roleId)
        ) {
          count++;
        }
      }
      return count;
    },

    updateBrowserNotifier: (partial) => {
      commitProject(
        (prev) => {
          const current = normalizeBrowserSystemConfig(prev.browserSystem);
          const next = normalizeBrowserSystemConfig({
            notifier: { ...current.notifier, ...partial },
            authGate: current.authGate,
          });
          return { ...prev, browserSystem: next };
        },
        false,
        false,
        { coalesceKey: 'browser:notifier' },
      );
    },

    updateBrowserAuthGate: (partial) => {
      commitProject(
        (prev) => {
          const current = normalizeBrowserSystemConfig(prev.browserSystem);
          const next = normalizeBrowserSystemConfig({
            notifier: current.notifier,
            authGate: { ...current.authGate, ...partial },
          });
          return { ...prev, browserSystem: next };
        },
        false,
        false,
        { coalesceKey: 'browser:auth_gate' },
      );
    },

    deleteRole: (roleId) => {
      commitProject((prev) => {
        const nextRoles = prev.prd.roles.filter((r) => r.id !== roleId);
        const validPageIds = new Set(prev.nodes.filter((n) => n.type === 'page').map((n) => n.id));
        const validEndpointIds = new Set(
          prev.nodes.filter((n) => n.type === 'endpoint').map((n) => n.id),
        );
        const validRoleIds = new Set(nextRoles.map((r) => r.id));
        const nextBrowserSystem = prev.browserSystem
          ? pruneBrowserSystemReferences(
              prev.browserSystem,
              validPageIds,
              validRoleIds,
              validEndpointIds,
            )
          : undefined;
        return {
          ...prev,
          ...(nextBrowserSystem ? { browserSystem: nextBrowserSystem } : {}),
          prd: {
            ...prev.prd,
            roles: nextRoles,
          },
          nodes: prev.nodes.map((node) => {
            if (node.type === 'page' || node.type === 'endpoint') {
              return {
                ...node,
                data: {
                  ...node.data,
                  access: {
                    ...node.data.access,
                    roleIds: node.data.access.roleIds.filter((id) => id !== roleId),
                  },
                },
              } as VcmNode;
            }
            if (
              (node.type === 'page_context' || node.type === 'bounded_context') &&
              node.data.defaultAccess
            ) {
              return {
                ...node,
                data: {
                  ...node.data,
                  defaultAccess: {
                    ...node.data.defaultAccess,
                    roleIds: node.data.defaultAccess.roleIds.filter((id) => id !== roleId),
                  },
                },
              } as VcmNode;
            }
            return node;
          }),
        };
      });
    },

    addNode: (type) => {
      const { project: proj, selectedNodeId } = get();
      if (!proj) return;
      if (type === 'page' && selectedNodeId) {
        const selected = proj.nodes.find((n) => n.id === selectedNodeId);
        if (selected?.type === 'page_context') {
          get().addPageToContext(selected.id);
          return;
        }
      }
      if (type === 'endpoint' && selectedNodeId) {
        const selected = proj.nodes.find((n) => n.id === selectedNodeId);
        if (selected?.type === 'bounded_context') {
          get().addEndpointToContext(selected.id);
          return;
        }
      }
      const zones = computeZoneMetrics(proj.layout?.zoneWidths);
      const countInType = proj.nodes.filter((n) => n.type === type).length;
      const id = makeId(type);

      let newNode: VcmNode;

      if (type === 'page') {
        const existingCodes = proj.nodes
          .filter((n): n is VcmNode<PageNodeData> => n.type === 'page')
          .map((n) => n.data.slugCode);
        const slugCode = generateUniqueSlugCode(existingCodes);
        let pagePos = clampPositionToLayer(
          'page',
          snapToCanvasGrid({
            x: zones.browser.defaultX,
            y: 90 + countInType * 190,
          }),
          zones,
        );
        const pageContextId = findContainingPageContext(pagePos, proj.nodes);
        let inheritedAccess = createDefaultAccess();
        if (pageContextId) {
          const ctx = proj.nodes.find(
            (n): n is VcmNode<PageContextNodeData> =>
              n.id === pageContextId && n.type === 'page_context',
          );
          if (ctx) {
            const existingChildren = proj.nodes.filter(
              (n): n is VcmNode<PageNodeData> =>
                n.type === 'page' && n.data.pageContextId === ctx.id,
            );
            const slot = findNextFreePageContextSlot(ctx, existingChildren, 2);
            pagePos = clampPositionToLayer(
              'page',
              getPageContextSlotPosition(ctx.position, slot.col, slot.row),
              zones,
            );
            if (!isStaticStack(proj.prd) && ctx.data.defaultAccess) {
              inheritedAccess = {
                ...ctx.data.defaultAccess,
                roleIds: [...ctx.data.defaultAccess.roleIds],
              };
            }
          }
        }
        newNode = {
          id,
          type: 'page',
          position: pagePos,
          data: {
            kind: 'page',
            name: `Halaman ${countInType + 1}`,
            slugCode,
            pageContextId,
            description: '',
            sections: [],
            access: inheritedAccess,
            images: [],
            syncStatus: 'pending',
          },
        };
      } else if (type === 'page_context') {
        const size = { width: MIN_CONTEXT_WIDTH, height: MIN_CONTEXT_HEIGHT };
        const nonOverlapping = findNonOverlappingNewContextPosition(
          'page_context',
          {
            x: zones.browser.defaultX - 30,
            y: 80 + countInType * 300,
          },
          size,
          proj.nodes,
        );
        newNode = {
          id,
          type: 'page_context',
          position: clampPositionToLayer('page_context', nonOverlapping, zones),
          size,
          data: {
            kind: 'page_context',
            name: `Area ${countInType + 1}`,
            description: '',
            color: '#0369a1',
            defaultAccess: createDefaultAccess(),
            syncStatus: 'pending',
          },
        };
      } else if (type === 'bounded_context') {
        const size = { width: MIN_CONTEXT_WIDTH, height: MIN_CONTEXT_HEIGHT };
        const nonOverlapping = findNonOverlappingNewContextPosition(
          'bounded_context',
          {
            x: zones.server.defaultX - 40,
            y: 80 + countInType * 300,
          },
          size,
          proj.nodes,
        );
        newNode = {
          id,
          type: 'bounded_context',
          position: clampPositionToLayer('bounded_context', nonOverlapping, zones),
          size,
          data: {
            kind: 'bounded_context',
            name: `Bounded Context ${countInType + 1}`,
            description: '',
            color: '#4f46e5',
            defaultAccess: createDefaultAccess(),
            syncStatus: 'pending',
          },
        };
      } else if (type === 'endpoint') {
        let endpointPos = clampPositionToLayer(
          'endpoint',
          snapToCanvasGrid({
            x: zones.server.defaultX + 40,
            y: 140 + countInType * 160,
          }),
          zones,
        );
        const boundedContextId = findContainingBoundedContext(endpointPos, proj.nodes);
        let inheritedAccess = createDefaultAccess();
        if (boundedContextId) {
          const ctx = proj.nodes.find(
            (n): n is VcmNode<BoundedContextNodeData> =>
              n.id === boundedContextId && n.type === 'bounded_context',
          );
          if (ctx) {
            const existingChildren = proj.nodes.filter(
              (n): n is VcmNode<EndpointNodeData> =>
                n.type === 'endpoint' && n.data.boundedContextId === ctx.id,
            );
            const slot = findNextFreeContextSlot(ctx, existingChildren, 2);
            endpointPos = clampPositionToLayer(
              'endpoint',
              getContextSlotPosition(ctx.position, slot.col, slot.row),
              zones,
            );
            if (ctx.data.defaultAccess) {
              inheritedAccess = cloneAccessControl(ctx.data.defaultAccess);
            }
          }
        }
        newNode = {
          id,
          type: 'endpoint',
          position: endpointPos,
          data: {
            kind: 'endpoint',
            name: `Endpoint ${countInType + 1}`,
            boundedContextId,
            crud: ['read'],
            access: inheritedAccess,
            description: '',
            validationRules: '',
            expectedResult: '',
            syncStatus: 'pending',
          },
        };
      } else {
        newNode = {
          id,
          type: 'database',
          position: clampPositionToLayer(
            'database',
            snapToCanvasGrid({
              x: zones.database.defaultX,
              y: 90 + countInType * 200,
            }),
            zones,
          ),
          data: {
            kind: 'database',
            name: `tabel_${countInType + 1}`,
            description: '',
            columns: [
              {
                id: makeId('col'),
                name: 'name',
                type: 'text',
                required: true,
                notes: '',
              },
            ],
          },
        };
      }

      commitProject((prev) =>
        fitZoneToNodes(
          {
            ...prev,
            nodes: fitAllBoundedContextsToChildren(
              [...prev.nodes, newNode].map((n) => {
                if (
                  newNode.type === 'page' &&
                  newNode.data.pageContextId &&
                  n.id === newNode.data.pageContextId
                ) {
                  return withNodeSyncStatus(n, 'pending');
                }
                if (
                  newNode.type === 'endpoint' &&
                  newNode.data.boundedContextId &&
                  n.id === newNode.data.boundedContextId
                ) {
                  return withNodeSyncStatus(n, 'pending');
                }
                return n;
              }),
            ),
          },
          getZoneForNodeType(type),
        ),
      );
      set({ selectedNodeId: id, selectedNodeIds: [id], selectedEdgeId: null });
    },

    addPageToContext: (contextId) => {
      const proj = get().project;
      if (!proj) return;
      const ctx = proj.nodes.find(
        (n): n is VcmNode<PageContextNodeData> =>
          n.id === contextId && n.type === 'page_context',
      );
      if (!ctx) return;

      const zones = computeZoneMetrics(proj.layout?.zoneWidths);
      const existingChildren = proj.nodes.filter(
        (n): n is VcmNode<PageNodeData> =>
          n.type === 'page' && n.data.pageContextId === contextId,
      );
      const slot = findNextFreePageContextSlot(ctx, existingChildren, 2);
      const allPages = proj.nodes.filter((n): n is VcmNode<PageNodeData> => n.type === 'page');
      const slugCode = generateUniqueSlugCode(allPages.map((p) => p.data.slugCode));
      const id = makeId('page');

      const pagePos = clampPositionToLayer(
        'page',
        getPageContextSlotPosition(ctx.position, slot.col, slot.row),
        zones,
      );
      const inheritedAccess =
        !isStaticStack(proj.prd) && ctx.data.defaultAccess
          ? {
              ...ctx.data.defaultAccess,
              roleIds: [...ctx.data.defaultAccess.roleIds],
            }
          : createDefaultAccess();

      const newNode: VcmNode = {
        id,
        type: 'page',
        position: pagePos,
        data: {
          kind: 'page',
          name: `Halaman ${allPages.length + 1}`,
          slugCode,
          pageContextId: contextId,
          description: '',
          sections: [],
          access: inheritedAccess,
          images: [],
          syncStatus: 'pending',
        },
      };

      commitProject((prev) =>
        fitZoneToNodes(
          {
            ...prev,
            nodes: fitAllBoundedContextsToChildren(
              [...prev.nodes, newNode].map((n) =>
                n.id === contextId ? withNodeSyncStatus(n, 'pending') : n,
              ),
            ),
          },
          'browser',
        ),
      );
      set({ selectedNodeId: id, selectedNodeIds: [id], selectedEdgeId: null });
    },

    addEndpointToContext: (contextId) => {
      const proj = get().project;
      if (!proj) return;
      const ctx = proj.nodes.find(
        (n): n is VcmNode<BoundedContextNodeData> =>
          n.id === contextId && n.type === 'bounded_context',
      );
      if (!ctx) return;

      const zones = computeZoneMetrics(proj.layout?.zoneWidths);
      const existingChildren = proj.nodes.filter(
        (n): n is VcmNode<EndpointNodeData> =>
          n.type === 'endpoint' && n.data.boundedContextId === contextId,
      );
      const slot = findNextFreeContextSlot(ctx, existingChildren, 2);
      const totalEndpoints = proj.nodes.filter((n) => n.type === 'endpoint').length;
      const id = makeId('endpoint');

      const endpointPos = clampPositionToLayer(
        'endpoint',
        getContextSlotPosition(ctx.position, slot.col, slot.row),
        zones,
      );

      const inheritedAccess = ctx.data.defaultAccess
        ? cloneAccessControl(ctx.data.defaultAccess)
        : createDefaultAccess();

      const newNode: VcmNode = {
        id,
        type: 'endpoint',
        position: endpointPos,
        data: {
          kind: 'endpoint',
          name: `Endpoint ${totalEndpoints + 1}`,
          boundedContextId: contextId,
          crud: ['read'],
          access: inheritedAccess,
          description: '',
          validationRules: '',
          expectedResult: '',
          syncStatus: 'pending',
        },
      };

      commitProject((prev) =>
        fitZoneToNodes(
          {
            ...prev,
            nodes: fitAllBoundedContextsToChildren(
              [...prev.nodes, newNode].map((n) =>
                n.id === contextId ? withNodeSyncStatus(n, 'pending') : n,
              ),
            ),
          },
          'server',
        ),
      );
      set({ selectedNodeId: id, selectedNodeIds: [id], selectedEdgeId: null });
    },

    resizeZone: (zone, nextWidth) => {
      commitProject((prev) => applyZoneResize(prev, zone, nextWidth, true), false, false, {
        coalesceKey: `resize:${zone}`,
      });
    },

    updateNodePosition: (id, position, options) => {
      const isDragging = Boolean(options?.dragging);
      commitProject(
        (prev) => {
          const target = prev.nodes.find((n) => n.id === id);
          if (!target) return prev;
          const zones = computeZoneMetrics(prev.layout?.zoneWidths);
          const clamped = clampPositionToLayer(target.type, position, zones);
          if (clamped.x === target.position.x && clamped.y === target.position.y) {
            return prev;
          }

          const dx = clamped.x - target.position.x;
          const dy = clamped.y - target.position.y;

          const nextNodes = prev.nodes.map((node) => {
            if (node.id === id) {
              if (!isDragging && node.type === 'endpoint') {
                const boundedContextId = findContainingBoundedContext(clamped, prev.nodes);
                return {
                  ...node,
                  position: clamped,
                  data: {
                    ...node.data,
                    boundedContextId,
                  },
                };
              }
              if (!isDragging && node.type === 'page') {
                const pageContextId = findContainingPageContext(clamped, prev.nodes);
                return {
                  ...node,
                  position: clamped,
                  data: {
                    ...node.data,
                    pageContextId,
                  },
                };
              }
              return { ...node, position: clamped };
            }
            if (
              target.type === 'bounded_context' &&
              node.type === 'endpoint' &&
              node.data.boundedContextId === id
            ) {
              return {
                ...node,
                position: clampPositionToLayer(
                  'endpoint',
                  {
                    x: node.position.x + dx,
                    y: node.position.y + dy,
                  },
                  zones,
                ),
              };
            }
            if (
              target.type === 'page_context' &&
              node.type === 'page' &&
              node.data.pageContextId === id
            ) {
              return {
                ...node,
                position: clampPositionToLayer(
                  'page',
                  {
                    x: node.position.x + dx,
                    y: node.position.y + dy,
                  },
                  zones,
                ),
              };
            }
            return node;
          });

          const updated: VcmProject = {
            ...prev,
            nodes: isDragging ? nextNodes : fitAllBoundedContextsToChildren(nextNodes),
          };

          return fitZoneToNodes(updated, getZoneForNodeType(target.type));
        },
        false,
        isDragging,
      );
    },

    commitNodeDrop: (id, snapPosition, targetContextId) => {
      const preDrag = dragStartSnapshot;
      dragStartSnapshot = null;
      if (preDrag) {
        const nextHistory = pushHistorySnapshot(get().undoHistory, preDrag);
        set({
          undoHistory: nextHistory,
          canUndo: nextHistory.past.length > 0,
          canRedo: nextHistory.future.length > 0,
        });
      }
      commitProject(
        (prev) => {
          const target = prev.nodes.find((n) => n.id === id);
          if (!target) return prev;
          const zones = computeZoneMetrics(prev.layout?.zoneWidths);
          const clamped = clampPositionToLayer(target.type, snapPosition, zones);

          if (target.type === 'page_context' || target.type === 'bounded_context') {
            const containerSize = target.size ?? {
              width: MIN_CONTEXT_WIDTH,
              height: MIN_CONTEXT_HEIGHT,
            };
            if (
              isContextOverlappingOther(
                target.id,
                target.type,
                clamped,
                containerSize,
                prev.nodes,
                0,
              )
            ) {
              return prev;
            }
          }

          const dx = clamped.x - target.position.x;
          const dy = clamped.y - target.position.y;

          let cascadeTargetIds: Set<string> | null = null;
          let cascadeAccessTemplate: ReturnType<typeof createDefaultAccess> | null = null;
          const dirtyContextIds = new Set<string>();
          let membershipChanged = false;

          if (target.type === 'page') {
            const prevCtxId = target.data.pageContextId ?? null;
            const nextCtxId = targetContextId ?? null;
            if (nextCtxId !== prevCtxId) {
              membershipChanged = true;
              if (prevCtxId) dirtyContextIds.add(prevCtxId);
              if (nextCtxId) dirtyContextIds.add(nextCtxId);
            }
            if (!isStaticStack(prev.prd) && nextCtxId && nextCtxId !== prevCtxId) {
              const ctx = prev.nodes.find(
                (n): n is VcmNode<PageContextNodeData> =>
                  n.id === nextCtxId && n.type === 'page_context',
              );
              if (ctx) {
                cascadeAccessTemplate = ctx.data.defaultAccess
                  ? cloneAccessControl(ctx.data.defaultAccess)
                  : createDefaultAccess();
                cascadeTargetIds = collectPageDescendantIds(prev.nodes, [id]);
                cascadeTargetIds.add(id);
              }
            }
          } else if (target.type === 'endpoint') {
            const prevCtxId = target.data.boundedContextId ?? null;
            const nextCtxId = targetContextId ?? null;
            if (nextCtxId !== prevCtxId) {
              membershipChanged = true;
              if (prevCtxId) dirtyContextIds.add(prevCtxId);
              if (nextCtxId) dirtyContextIds.add(nextCtxId);
            }
            if (nextCtxId && nextCtxId !== prevCtxId) {
              const ctx = prev.nodes.find(
                (n): n is VcmNode<BoundedContextNodeData> =>
                  n.id === nextCtxId && n.type === 'bounded_context',
              );
              if (ctx) {
                cascadeAccessTemplate = ctx.data.defaultAccess
                  ? cloneAccessControl(ctx.data.defaultAccess)
                  : createDefaultAccess();
                cascadeTargetIds = collectEndpointDescendantIds(prev.nodes, [id]);
                cascadeTargetIds.add(id);
              }
            }
          }

          const nextNodes = prev.nodes.map((node) => {
            const shouldCascadeAccess =
              cascadeAccessTemplate !== null &&
              cascadeTargetIds !== null &&
              cascadeTargetIds.has(node.id) &&
              (node.type === 'page' || node.type === 'endpoint');

            if (node.id === id) {
              if (node.type === 'endpoint') {
                return {
                  ...node,
                  position: clamped,
                  data: {
                    ...node.data,
                    boundedContextId: targetContextId ?? null,
                    ...(membershipChanged ? { syncStatus: 'pending' as const } : {}),
                    ...(shouldCascadeAccess && cascadeAccessTemplate
                      ? { access: cloneAccessControl(cascadeAccessTemplate) }
                      : {}),
                  },
                };
              }
              if (node.type === 'page') {
                return {
                  ...node,
                  position: clamped,
                  data: {
                    ...node.data,
                    pageContextId: targetContextId ?? null,
                    ...(membershipChanged ? { syncStatus: 'pending' as const } : {}),
                    ...(shouldCascadeAccess && cascadeAccessTemplate
                      ? { access: cloneAccessControl(cascadeAccessTemplate) }
                      : {}),
                  },
                };
              }
              return { ...node, position: clamped };
            }
            if (dirtyContextIds.has(node.id)) {
              return withNodeSyncStatus(node, 'pending');
            }
            if (
              target.type === 'bounded_context' &&
              node.type === 'endpoint' &&
              node.data.boundedContextId === id
            ) {
              return {
                ...node,
                position: clampPositionToLayer(
                  'endpoint',
                  {
                    x: node.position.x + dx,
                    y: node.position.y + dy,
                  },
                  zones,
                ),
              };
            }
            if (
              target.type === 'page_context' &&
              node.type === 'page' &&
              node.data.pageContextId === id
            ) {
              return {
                ...node,
                position: clampPositionToLayer(
                  'page',
                  {
                    x: node.position.x + dx,
                    y: node.position.y + dy,
                  },
                  zones,
                ),
              };
            }
            if (shouldCascadeAccess && cascadeAccessTemplate) {
              return {
                ...node,
                data: {
                  ...node.data,
                  access: cloneAccessControl(cascadeAccessTemplate),
                  syncStatus: 'pending' as const,
                },
              } as VcmNode;
            }
            return node;
          });

          const nextEdges =
            target.type === 'page' && targetContextId
              ? prev.edges.filter(
                  (e) =>
                    !(
                      e.kind === 'page_to_page_context' &&
                      e.source === id &&
                      e.target === targetContextId
                    ),
                )
              : prev.edges;

          const updated: VcmProject = {
            ...prev,
            nodes: fitAllBoundedContextsToChildren(nextNodes),
            edges: nextEdges,
          };
          return fitZoneToNodes(updated, getZoneForNodeType(target.type));
        },
        false,
        false,
        { skipHistory: Boolean(preDrag) },
      );
    },

    updateNodeSize: (id, size) => {
      commitProject((prev) => {
        const target = prev.nodes.find((n) => n.id === id);
        if (!target || (target.type !== 'bounded_context' && target.type !== 'page_context')) {
          return prev;
        }
        let minChildW = MIN_CONTEXT_WIDTH;
        let minChildH = MIN_CONTEXT_HEIGHT;

        if (target.type === 'bounded_context') {
          const children = prev.nodes.filter(
            (n): n is VcmNode<EndpointNodeData> =>
              n.type === 'endpoint' && n.data.boundedContextId === id,
          );
          for (const ep of children) {
            minChildW = Math.max(
              minChildW,
              Math.ceil(ep.position.x + ENDPOINT_WIDTH - target.position.x + CTX_PAD_X),
            );
            minChildH = Math.max(
              minChildH,
              Math.ceil(ep.position.y + ENDPOINT_HEIGHT - target.position.y + CTX_PAD_BOTTOM),
            );
          }
        } else {
          const children = prev.nodes.filter(
            (n): n is VcmNode<PageNodeData> =>
              n.type === 'page' && n.data.pageContextId === id,
          );
          for (const pg of children) {
            const cardH = Math.max(PAGE_SLOT_HEIGHT, estimatePageCardHeight(pg.data));
            minChildW = Math.max(
              minChildW,
              Math.ceil(pg.position.x + PAGE_WIDTH - target.position.x + CTX_PAD_X),
            );
            minChildH = Math.max(
              minChildH,
              Math.ceil(pg.position.y + cardH - target.position.y + CTX_PAD_BOTTOM),
            );
          }
        }

        const proposedSize = {
          width: Math.max(minChildW, Math.round(size.width)),
          height: Math.max(minChildH, Math.round(size.height)),
        };
        const currentSize = target.size ?? {
          width: MIN_CONTEXT_WIDTH,
          height: MIN_CONTEXT_HEIGHT,
        };
        const { size: nextSize } = clampContextResizeAgainstSiblings(
          target.id,
          target.type,
          target.position,
          proposedSize,
          { width: minChildW, height: minChildH },
          currentSize,
          prev.nodes,
        );
        const updated: VcmProject = {
          ...prev,
          nodes: prev.nodes.map((node) => {
            if (
              node.id !== id ||
              (node.type !== 'bounded_context' && node.type !== 'page_context')
            ) {
              return node;
            }
            return {
              ...node,
              size: nextSize,
              manualSize: nextSize,
            };
          }),
        };
        return fitZoneToNodes(updated, getZoneForNodeType(target.type));
      });
    },

    updatePageData: async (id, partial) => {
      const { folderPath, project } = get();
      if (!project) return;
      const existing = project.nodes.find(
        (n): n is VcmNode<PageNodeData> => n.id === id && n.type === 'page',
      );
      if (!existing) return;

      let nextImages = existing.data.images;
      const nextName = partial.name ?? existing.data.name;

      if (partial.name !== undefined && partial.name !== existing.data.name && existing.data.images.length > 0) {
        const renamePairs: RenameImagePair[] = [];
        nextImages = existing.data.images.map((img) => {
          const newFilename = buildDesignFilename(nextName, existing.data.slugCode, img.order);
          if (newFilename !== img.filename) {
            renamePairs.push({ from: img.filename, to: newFilename });
          }
          return { ...img, filename: newFilename };
        });

        if (folderPath && window.vcmApi && renamePairs.length > 0) {
          await window.vcmApi.renameDesignImages(folderPath, renamePairs);
        }
      }

      const shouldSyncImmediately =
        partial.navigation !== undefined &&
        (partial.navigation.type !== existing.data.navigation?.type ||
          partial.navigation.items.length !== (existing.data.navigation?.items.length ?? 0));

      commitProject(
        (prev) => {
          const currentPage = prev.nodes.find(
            (n): n is VcmNode<PageNodeData> => n.id === id && n.type === 'page',
          );
          if (!currentPage) return prev;

          const zones = computeZoneMetrics(prev.layout?.zoneWidths);
          let nextPosition = currentPage.position;
          const prevCtxId = currentPage.data.pageContextId ?? null;
          const dirtyContextIds = new Set<string>();
          if (partial.pageContextId !== undefined && partial.pageContextId !== prevCtxId) {
            if (prevCtxId) dirtyContextIds.add(prevCtxId);
            if (partial.pageContextId) dirtyContextIds.add(partial.pageContextId);
          }

          if (partial.pageContextId) {
          const ctx = prev.nodes.find(
            (n): n is VcmNode<PageContextNodeData> =>
              n.id === partial.pageContextId && n.type === 'page_context',
          );
          if (ctx) {
            const ctxW = ctx.size?.width ?? MIN_CONTEXT_WIDTH;
            const ctxH = ctx.size?.height ?? MIN_CONTEXT_HEIGHT;
            const cx = currentPage.position.x + PAGE_WIDTH / 2;
            const cy = currentPage.position.y + PAGE_SLOT_HEIGHT / 2;
            const isInside =
              cx >= ctx.position.x &&
              cx <= ctx.position.x + ctxW &&
              cy >= ctx.position.y &&
              cy <= ctx.position.y + ctxH;

            if (!isInside) {
              const existingChildren = prev.nodes.filter(
                (n): n is VcmNode<PageNodeData> =>
                  n.type === 'page' &&
                  n.id !== id &&
                  n.data.pageContextId === ctx.id,
              );
              const slot = findNextFreePageContextSlot(ctx, existingChildren, 2);
              nextPosition = clampPositionToLayer(
                'page',
                getPageContextSlotPosition(ctx.position, slot.col, slot.row),
                zones,
              );
            }
          }
        }

        const nextParentPageId =
          partial.parentPageId === undefined
            ? currentPage.data.parentPageId
            : partial.parentPageId &&
                !wouldCreatePageCycle(prev.nodes, id, partial.parentPageId)
              ? partial.parentPageId
              : partial.parentPageId === null
                ? null
                : currentPage.data.parentPageId;

        let effectiveAccess: ReturnType<typeof createDefaultAccess> | null = null;
        if (partial.access !== undefined) {
          if (!areAccessControlsEqual(currentPage.data.access, partial.access)) {
            effectiveAccess = cloneAccessControl(partial.access);
          }
        } else if (!isStaticStack(prev.prd)) {
          const prevParentId = currentPage.data.parentPageId ?? null;
          const prevCtxId = currentPage.data.pageContextId ?? null;
          if (
            partial.parentPageId !== undefined &&
            nextParentPageId &&
            nextParentPageId !== prevParentId
          ) {
            const parentPage = prev.nodes.find(
              (n): n is VcmNode<PageNodeData> => n.id === nextParentPageId && n.type === 'page',
            );
            if (parentPage) {
              effectiveAccess = cloneAccessControl(parentPage.data.access);
            }
          } else if (
            partial.pageContextId !== undefined &&
            partial.pageContextId &&
            partial.pageContextId !== prevCtxId
          ) {
            const targetCtx = prev.nodes.find(
              (n): n is VcmNode<PageContextNodeData> =>
                n.id === partial.pageContextId && n.type === 'page_context',
            );
            if (targetCtx) {
              effectiveAccess = targetCtx.data.defaultAccess
                ? cloneAccessControl(targetCtx.data.defaultAccess)
                : createDefaultAccess();
            }
          }
        }

        const cascadeDescendantIds = effectiveAccess
          ? collectPageDescendantIds(prev.nodes, [id])
          : new Set<string>();

        const nextNodes = prev.nodes.map((node) => {
          if (node.id === id && node.type === 'page') {
            return {
              ...node,
              position: nextPosition,
              data: {
                ...node.data,
                ...partial,
                ...(partial.parentPageId !== undefined
                  ? { parentPageId: nextParentPageId }
                  : {}),
                ...(effectiveAccess
                  ? { access: cloneAccessControl(effectiveAccess) }
                  : {}),
                images: partial.images ?? nextImages,
                syncStatus: partial.syncStatus ?? ('pending' as const),
              },
            };
          }
          if (dirtyContextIds.has(node.id)) {
            return withNodeSyncStatus(node, 'pending');
          }
          if (effectiveAccess && node.type === 'page' && cascadeDescendantIds.has(node.id)) {
            return {
              ...node,
              data: {
                ...node.data,
                access: cloneAccessControl(effectiveAccess),
                syncStatus: 'pending' as const,
              },
            };
          }
          return node;
        });

        let nextEdges = partial.pageContextId
          ? prev.edges.filter(
              (e) =>
                !(
                  e.kind === 'page_to_page_context' &&
                  e.source === id &&
                  e.target === partial.pageContextId
                ),
            )
          : prev.edges;

        if (partial.parentPageId !== undefined) {
          if (nextParentPageId) {
            let foundMatch = false;
            nextEdges = nextEdges.map((e) => {
              if (e.kind !== 'page_to_page' || e.target !== id) return e;
              if (e.source === nextParentPageId) {
                foundMatch = true;
                return { ...e, isChildRoute: true };
              }
              if (e.isChildRoute) {
                const updated = { ...e };
                delete updated.isChildRoute;
                return updated;
              }
              return e;
            });
            if (!foundMatch) {
              nextEdges = [
                ...nextEdges,
                {
                  id: makeId('edge'),
                  source: nextParentPageId,
                  target: id,
                  kind: 'page_to_page',
                  isChildRoute: true,
                  label: '',
                },
              ];
            }
          } else {
            nextEdges = nextEdges.flatMap((e) => {
              if (e.kind === 'page_to_page' && e.target === id && e.isChildRoute) {
                if (!e.label?.trim()) return [];
                const updated = { ...e };
                delete updated.isChildRoute;
                return [updated];
              }
              return [e];
            });
          }
        }

        const shouldFitContainers =
          partial.pageContextId !== undefined ||
          partial.contentMode !== undefined ||
          partial.sections !== undefined ||
          partial.navigation !== undefined;
        if (!shouldFitContainers) {
          return { ...prev, nodes: nextNodes, edges: nextEdges };
        }

        return fitZoneToNodes(
          {
            ...prev,
            nodes: fitAllBoundedContextsToChildren(nextNodes),
            edges: nextEdges,
          },
          'browser',
        );
      }, shouldSyncImmediately, false, { coalesceKey: `page:${id}` });
    },

    updatePageContextData: (id, partial) => {
      const existingCtx = get().project?.nodes.find(
        (n): n is VcmNode<PageContextNodeData> =>
          n.id === id && n.type === 'page_context',
      );
      const shouldSyncImmediately =
        partial.navigation !== undefined &&
        (partial.navigation.type !== existingCtx?.data.navigation?.type ||
          partial.navigation.items.length !== (existingCtx?.data.navigation?.items.length ?? 0));

      commitProject(
        (prev) => {
          const directChildIds =
            partial.defaultAccess !== undefined
              ? prev.nodes
                  .filter((n) => n.type === 'page' && n.data.pageContextId === id)
                  .map((n) => n.id)
              : [];
          const targetIds =
            partial.defaultAccess !== undefined
              ? new Set([
                  ...directChildIds,
                  ...collectPageDescendantIds(prev.nodes, directChildIds),
                ])
              : null;
          const accessTemplate =
            partial.defaultAccess !== undefined
              ? cloneAccessControl(partial.defaultAccess)
              : null;

          return {
            ...prev,
            nodes: prev.nodes.map((node) => {
              if (node.id === id && node.type === 'page_context') {
                return {
                  ...node,
                  data: {
                    ...node.data,
                    ...partial,
                    ...(accessTemplate ? { defaultAccess: cloneAccessControl(accessTemplate) } : {}),
                    syncStatus: partial.syncStatus ?? ('pending' as const),
                  },
                };
              }
              if (accessTemplate && targetIds && node.type === 'page' && targetIds.has(node.id)) {
                return {
                  ...node,
                  data: {
                    ...node.data,
                    access: cloneAccessControl(accessTemplate),
                    syncStatus: 'pending' as const,
                  },
                };
              }
              return node;
            }),
          };
        },
        shouldSyncImmediately,
        false,
        { coalesceKey: `page_ctx:${id}` },
      );
    },

    applyPageContextAccessToChildren: (contextId) => {
      commitProject((prev) => {
        const ctx = prev.nodes.find(
          (n): n is VcmNode<PageContextNodeData> =>
            n.id === contextId && n.type === 'page_context',
        );
        if (!ctx) return prev;
        const accessTemplate = ctx.data.defaultAccess ?? createDefaultAccess();
        const directChildIds = prev.nodes
          .filter((n) => n.type === 'page' && n.data.pageContextId === contextId)
          .map((n) => n.id);
        const targetIds = new Set([
          ...directChildIds,
          ...collectPageDescendantIds(prev.nodes, directChildIds),
        ]);
        return {
          ...prev,
          nodes: prev.nodes.map((node) =>
            node.type === 'page' && targetIds.has(node.id)
              ? {
                  ...node,
                  data: {
                    ...node.data,
                    access: cloneAccessControl(accessTemplate),
                    syncStatus: 'pending' as const,
                  },
                }
              : node,
          ),
        };
      });
    },

    updateBoundedContextData: (id, partial) => {
      commitProject(
        (prev) => {
          const directChildIds =
            partial.defaultAccess !== undefined
              ? prev.nodes
                  .filter((n) => n.type === 'endpoint' && n.data.boundedContextId === id)
                  .map((n) => n.id)
              : [];
          const targetIds =
            partial.defaultAccess !== undefined
              ? new Set([
                  ...directChildIds,
                  ...collectEndpointDescendantIds(prev.nodes, directChildIds),
                ])
              : null;
          const accessTemplate =
            partial.defaultAccess !== undefined
              ? cloneAccessControl(partial.defaultAccess)
              : null;

          return {
            ...prev,
            nodes: prev.nodes.map((node) => {
              if (node.id === id && node.type === 'bounded_context') {
                return {
                  ...node,
                  data: {
                    ...node.data,
                    ...partial,
                    ...(accessTemplate ? { defaultAccess: cloneAccessControl(accessTemplate) } : {}),
                    syncStatus: partial.syncStatus ?? ('pending' as const),
                  },
                };
              }
              if (
                accessTemplate &&
                targetIds &&
                node.type === 'endpoint' &&
                targetIds.has(node.id)
              ) {
                return {
                  ...node,
                  data: {
                    ...node.data,
                    access: cloneAccessControl(accessTemplate),
                    syncStatus: 'pending' as const,
                  },
                };
              }
              return node;
            }),
          };
        },
        false,
        false,
        { coalesceKey: `ctx:${id}` },
      );
    },

    applyBoundedContextAccessToChildren: (contextId) => {
      commitProject((prev) => {
        const ctx = prev.nodes.find(
          (n): n is VcmNode<BoundedContextNodeData> =>
            n.id === contextId && n.type === 'bounded_context',
        );
        if (!ctx) return prev;
        const accessTemplate = ctx.data.defaultAccess ?? createDefaultAccess();
        const directChildIds = prev.nodes
          .filter((n) => n.type === 'endpoint' && n.data.boundedContextId === contextId)
          .map((n) => n.id);
        const targetIds = new Set([
          ...directChildIds,
          ...collectEndpointDescendantIds(prev.nodes, directChildIds),
        ]);
        return {
          ...prev,
          nodes: prev.nodes.map((node) =>
            node.type === 'endpoint' && targetIds.has(node.id)
              ? {
                  ...node,
                  data: {
                    ...node.data,
                    access: cloneAccessControl(accessTemplate),
                    syncStatus: 'pending' as const,
                  },
                }
              : node,
          ),
        };
      });
    },

    updateEndpointData: (id, partial) => {
      commitProject(
        (prev) => {
          const currentEp = prev.nodes.find(
            (n): n is VcmNode<EndpointNodeData> => n.id === id && n.type === 'endpoint',
          );
          if (!currentEp) return prev;

          const zones = computeZoneMetrics(prev.layout?.zoneWidths);
          let nextPosition = currentEp.position;
          const prevCtxId = currentEp.data.boundedContextId ?? null;
          const dirtyContextIds = new Set<string>();
          if (partial.boundedContextId !== undefined && partial.boundedContextId !== prevCtxId) {
            if (prevCtxId) dirtyContextIds.add(prevCtxId);
            if (partial.boundedContextId) dirtyContextIds.add(partial.boundedContextId);
          }

          if (partial.boundedContextId) {
          const ctx = prev.nodes.find(
            (n): n is VcmNode<BoundedContextNodeData> =>
              n.id === partial.boundedContextId && n.type === 'bounded_context',
          );
          if (ctx) {
            const ctxW = ctx.size?.width ?? MIN_CONTEXT_WIDTH;
            const ctxH = ctx.size?.height ?? MIN_CONTEXT_HEIGHT;
            const cx = currentEp.position.x + ENDPOINT_WIDTH / 2;
            const cy = currentEp.position.y + ENDPOINT_HEIGHT / 2;
            const isInside =
              cx >= ctx.position.x &&
              cx <= ctx.position.x + ctxW &&
              cy >= ctx.position.y &&
              cy <= ctx.position.y + ctxH;

            if (!isInside) {
              const existingChildren = prev.nodes.filter(
                (n): n is VcmNode<EndpointNodeData> =>
                  n.type === 'endpoint' &&
                  n.id !== id &&
                  n.data.boundedContextId === ctx.id,
              );
              const slot = findNextFreeContextSlot(ctx, existingChildren, 2);
              nextPosition = clampPositionToLayer(
                'endpoint',
                getContextSlotPosition(ctx.position, slot.col, slot.row),
                zones,
              );
            }
          }
        }

        const nextParentEndpointId =
          partial.parentEndpointId === undefined
            ? currentEp.data.parentEndpointId
            : partial.parentEndpointId &&
                !wouldCreateEndpointCycle(prev.nodes, id, partial.parentEndpointId)
              ? partial.parentEndpointId
              : partial.parentEndpointId === null
                ? null
                : currentEp.data.parentEndpointId;

        let effectiveAccess: ReturnType<typeof createDefaultAccess> | null = null;
        if (partial.access !== undefined) {
          if (!areAccessControlsEqual(currentEp.data.access, partial.access)) {
            effectiveAccess = cloneAccessControl(partial.access);
          }
        } else {
          const prevParentId = currentEp.data.parentEndpointId ?? null;
          const prevCtxId = currentEp.data.boundedContextId ?? null;
          if (
            partial.parentEndpointId !== undefined &&
            nextParentEndpointId &&
            nextParentEndpointId !== prevParentId
          ) {
            const parentEp = prev.nodes.find(
              (n): n is VcmNode<EndpointNodeData> =>
                n.id === nextParentEndpointId && n.type === 'endpoint',
            );
            if (parentEp) {
              effectiveAccess = cloneAccessControl(parentEp.data.access);
            }
          } else if (
            partial.boundedContextId !== undefined &&
            partial.boundedContextId &&
            partial.boundedContextId !== prevCtxId
          ) {
            const targetCtx = prev.nodes.find(
              (n): n is VcmNode<BoundedContextNodeData> =>
                n.id === partial.boundedContextId && n.type === 'bounded_context',
            );
            if (targetCtx) {
              effectiveAccess = targetCtx.data.defaultAccess
                ? cloneAccessControl(targetCtx.data.defaultAccess)
                : createDefaultAccess();
            }
          }
        }

        const cascadeDescendantIds = effectiveAccess
          ? collectEndpointDescendantIds(prev.nodes, [id])
          : new Set<string>();

        const nextNodes = prev.nodes.map((node) => {
          if (node.id === id && node.type === 'endpoint') {
            const nextCrud = partial.crud ?? node.data.crud;
            const hasPaginationPatch = Object.prototype.hasOwnProperty.call(partial, 'pagination');
            const nextPagination = !nextCrud.includes('read')
              ? undefined
              : hasPaginationPatch
                ? sanitizeEndpointPagination(partial.pagination)
                : node.data.pagination;
            const mergedData: EndpointNodeData = {
              ...node.data,
              ...partial,
              ...(partial.parentEndpointId !== undefined
                ? { parentEndpointId: nextParentEndpointId }
                : {}),
              ...(effectiveAccess
                ? { access: cloneAccessControl(effectiveAccess) }
                : {}),
              syncStatus: partial.syncStatus ?? ('pending' as const),
            };
            if (nextPagination) {
              mergedData.pagination = nextPagination;
            } else {
              delete mergedData.pagination;
            }
            return {
              ...node,
              position: nextPosition,
              data: mergedData,
            };
          }
          if (dirtyContextIds.has(node.id)) {
            return withNodeSyncStatus(node, 'pending');
          }
          if (
            effectiveAccess &&
            node.type === 'endpoint' &&
            cascadeDescendantIds.has(node.id)
          ) {
            return {
              ...node,
              data: {
                ...node.data,
                access: cloneAccessControl(effectiveAccess),
                syncStatus: 'pending' as const,
              },
            };
          }
          return node;
        });

        let nextEdges = prev.edges;
        if (partial.parentEndpointId !== undefined) {
          if (nextParentEndpointId) {
            let foundMatch = false;
            nextEdges = nextEdges.flatMap((e) => {
              if (e.kind !== 'endpoint_to_endpoint' || e.target !== id) return [e];
              if (e.source === nextParentEndpointId) {
                foundMatch = true;
                return [e];
              }
              return [];
            });
            if (!foundMatch) {
              nextEdges = [
                ...nextEdges,
                {
                  id: makeId('edge'),
                  source: nextParentEndpointId,
                  target: id,
                  kind: 'endpoint_to_endpoint',
                  label: '',
                },
              ];
            }
          } else {
            nextEdges = nextEdges.filter(
              (e) => !(e.kind === 'endpoint_to_endpoint' && e.target === id),
            );
          }
        }

        const updated: VcmProject = {
          ...prev,
          nodes: fitAllBoundedContextsToChildren(nextNodes),
          edges: nextEdges,
        };

        return fitZoneToNodes(updated, 'server');
      }, false, false, { coalesceKey: `ep:${id}` });
    },

    updateDatabaseData: (id, partial) => {
      commitProject((prev) => {
        const prevDb = prev.nodes.find(
          (n): n is VcmNode<DatabaseNodeData> => n.id === id && n.type === 'database',
        );
        if (!prevDb) return prev;

        const validDbIds = new Set(
          prev.nodes.filter((n) => n.type === 'database' && n.id !== id).map((n) => n.id),
        );

        const nextColumns =
          partial.columns !== undefined
            ? partial.columns.map((col) => {
                const normalized = normalizeDatabaseColumn(col);
                if (normalized.foreignKey && !validDbIds.has(normalized.foreignKey.targetTableId)) {
                  const withoutFk = { ...normalized };
                  delete withoutFk.foreignKey;
                  return withoutFk;
                }
                return normalized;
              })
            : prevDb.data.columns;

        const renamedColMap = new Map<string, string>();
        if (partial.columns !== undefined) {
          const prevByColId = new Map(prevDb.data.columns.map((c) => [c.id, c.name.trim()]));
          for (const col of nextColumns) {
            const oldName = prevByColId.get(col.id);
            const newName = col.name.trim();
            if (oldName && newName && oldName !== newName) {
              renamedColMap.set(oldName, newName);
            }
          }
        }

        const nextNodes = prev.nodes.map((node) => {
          if (node.id === id && node.type === 'database') {
            return {
              ...node,
              data: {
                ...node.data,
                ...partial,
                ...(partial.columns !== undefined ? { columns: nextColumns } : {}),
              },
            };
          }

          if (renamedColMap.size > 0 && node.type === 'database') {
            let changed = false;
            const updatedCols = node.data.columns.map((col) => {
              if (col.foreignKey?.targetTableId === id) {
                const mapped = renamedColMap.get(col.foreignKey.targetColumn.trim());
                if (mapped) {
                  changed = true;
                  return {
                    ...col,
                    foreignKey: {
                      ...col.foreignKey,
                      targetColumn: mapped,
                    },
                  };
                }
              }
              return col;
            });
            if (changed) {
              return { ...node, data: { ...node.data, columns: updatedCols } };
            }
          }

          return node;
        });

        let nextEdges = prev.edges;

        if (partial.columns !== undefined) {
          const activeFkCols = nextColumns.filter(
            (col): col is typeof col & { foreignKey: NonNullable<typeof col.foreignKey> } =>
              Boolean(col.foreignKey),
          );
          const activeFkColIds = new Set(activeFkCols.map((c) => c.id));

          // Drop edges owned by deleted columns or cleared FKs, and keep renamed source columns synced
          nextEdges = prev.edges
            .filter(
              (edge) =>
                !(
                  edge.kind === 'database_relation' &&
                  edge.target === id &&
                  edge.originColumnId &&
                  !activeFkColIds.has(edge.originColumnId)
                ),
            )
            .map((edge) => {
              if (
                renamedColMap.size > 0 &&
                edge.kind === 'database_relation' &&
                edge.source === id &&
                edge.sourceColumn
              ) {
                const mapped = renamedColMap.get(edge.sourceColumn.trim());
                if (mapped) {
                  return { ...edge, sourceColumn: mapped };
                }
              }
              return edge;
            });

          // Upsert FK-linked edges; adopt unowned edge between same pair before creating a new one
          const workingEdges = [...nextEdges];
          for (const col of activeFkCols) {
            const fk = col.foreignKey;
            const sourceId = fk.targetTableId;
            const targetId = id;
            const sourceColumn = fk.targetColumn.trim() || 'id';
            const targetColumn = col.name.trim() || col.id;

            const ownedIdx = workingEdges.findIndex(
              (e) => e.kind === 'database_relation' && e.originColumnId === col.id,
            );
            if (ownedIdx >= 0) {
              const existing = workingEdges[ownedIdx] as DatabaseRelationEdge;
              workingEdges[ownedIdx] = {
                ...existing,
                source: sourceId,
                target: targetId,
                cardinality: fk.cardinality,
                sourceColumn,
                targetColumn,
                onDelete: fk.onDelete,
                originColumnId: col.id,
              };
              continue;
            }

            const unownedIdx = workingEdges.findIndex(
              (e) =>
                e.kind === 'database_relation' &&
                !e.originColumnId &&
                ((e.source === sourceId && e.target === targetId) ||
                  (e.source === targetId && e.target === sourceId)),
            );
            if (unownedIdx >= 0) {
              const existing = workingEdges[unownedIdx] as DatabaseRelationEdge;
              workingEdges[unownedIdx] = {
                ...existing,
                source: sourceId,
                target: targetId,
                cardinality: fk.cardinality,
                sourceColumn,
                targetColumn,
                onDelete: fk.onDelete,
                originColumnId: col.id,
              };
              continue;
            }

            workingEdges.push({
              id: makeId('edge'),
              source: sourceId,
              target: targetId,
              kind: 'database_relation',
              cardinality: fk.cardinality,
              sourceColumn,
              targetColumn,
              onDelete: fk.onDelete,
              originColumnId: col.id,
            });
          }
          nextEdges = workingEdges;
        }

        return {
          ...prev,
          nodes: nextNodes,
          edges: nextEdges,
        };
      }, false, false, { coalesceKey: `db:${id}` });
    },

    deleteNode: async (id) => {
      await get().deleteNodes([id]);
    },

    deleteNodes: async (ids) => {
      const { folderPath, project } = get();
      if (!project || ids.length === 0) return;
      const deleteIdSet = new Set(ids);
      const targets = project.nodes.filter((n) => deleteIdSet.has(n.id));
      if (targets.length === 0) return;

      const deletedPageIds = new Set(
        targets.filter((n) => n.type === 'page').map((n) => n.id),
      );
      const deletedEndpointIds = new Set(
        targets.filter((n) => n.type === 'endpoint').map((n) => n.id),
      );
      const deletedPageCtxIds = new Set(
        targets.filter((n) => n.type === 'page_context').map((n) => n.id),
      );
      const deletedBoundedCtxIds = new Set(
        targets.filter((n) => n.type === 'bounded_context').map((n) => n.id),
      );
      const deletedDbIds = new Set(
        targets.filter((n) => n.type === 'database').map((n) => n.id),
      );

      if (folderPath && window.vcmApi) {
        for (const target of targets) {
          if (target.type === 'page') {
            for (const img of target.data.images) {
              await window.vcmApi.deleteDesignImage(folderPath, img.filename);
            }
          }
        }
      }

      const affectedZones = new Set<ZoneKey>(
        targets.map((target) => getZoneForNodeType(target.type)),
      );

      commitProject(
        (prev) => {
          const remaining = prev.nodes
            .filter((n) => !deleteIdSet.has(n.id))
            .map((n) => {
              let nextNode = n;

              if (
                deletedPageIds.size > 0 &&
                (nextNode.type === 'page_context' || nextNode.type === 'page') &&
                nextNode.data.navigation?.items.some(
                  (item) => item.targetPageId && deletedPageIds.has(item.targetPageId),
                )
              ) {
                const cleanedNav = {
                  ...nextNode.data.navigation,
                  items: nextNode.data.navigation.items.map((item) => {
                    if (!item.targetPageId || !deletedPageIds.has(item.targetPageId)) return item;
                    const cleaned = { ...item };
                    delete cleaned.targetPageId;
                    return cleaned;
                  }),
                };
                if (nextNode.type === 'page_context') {
                  nextNode = {
                    ...nextNode,
                    data: { ...nextNode.data, navigation: cleanedNav, syncStatus: 'pending' },
                  };
                } else {
                  nextNode = {
                    ...nextNode,
                    data: { ...nextNode.data, navigation: cleanedNav, syncStatus: 'pending' },
                  };
                }
              }

              if (
                nextNode.type === 'page' &&
                nextNode.data.parentPageId &&
                deletedPageIds.has(nextNode.data.parentPageId)
              ) {
                nextNode = {
                  ...nextNode,
                  data: { ...nextNode.data, parentPageId: null, syncStatus: 'pending' },
                };
              }

              if (
                nextNode.type === 'endpoint' &&
                nextNode.data.parentEndpointId &&
                deletedEndpointIds.has(nextNode.data.parentEndpointId)
              ) {
                nextNode = {
                  ...nextNode,
                  data: { ...nextNode.data, parentEndpointId: null, syncStatus: 'pending' },
                };
              }

              if (
                nextNode.type === 'page' &&
                nextNode.data.pageContextId &&
                deletedPageCtxIds.has(nextNode.data.pageContextId)
              ) {
                nextNode = {
                  ...nextNode,
                  data: { ...nextNode.data, pageContextId: null, syncStatus: 'pending' },
                };
              }

              if (
                nextNode.type === 'endpoint' &&
                nextNode.data.boundedContextId &&
                deletedBoundedCtxIds.has(nextNode.data.boundedContextId)
              ) {
                nextNode = {
                  ...nextNode,
                  data: { ...nextNode.data, boundedContextId: null, syncStatus: 'pending' },
                };
              }

              if (deletedDbIds.size > 0 && nextNode.type === 'database') {
                const hasDanglingFk = nextNode.data.columns.some(
                  (col) => col.foreignKey && deletedDbIds.has(col.foreignKey.targetTableId),
                );
                if (hasDanglingFk) {
                  nextNode = {
                    ...nextNode,
                    data: {
                      ...nextNode.data,
                      columns: nextNode.data.columns.map((col) => {
                        if (!col.foreignKey || !deletedDbIds.has(col.foreignKey.targetTableId)) {
                          return col;
                        }
                        const cleaned = { ...col };
                        delete cleaned.foreignKey;
                        return cleaned;
                      }),
                    },
                  };
                }
              }

              return nextNode;
            });

          const prunedNodes = fitAllBoundedContextsToChildren(remaining);
          const validPageIds = new Set(
            prunedNodes.filter((n) => n.type === 'page').map((n) => n.id),
          );
          const validEndpointIds = new Set(
            prunedNodes.filter((n) => n.type === 'endpoint').map((n) => n.id),
          );
          const validRoleIds = new Set(prev.prd.roles.map((r) => r.id));
          const nextBrowserSystem = prev.browserSystem
            ? pruneBrowserSystemReferences(
                prev.browserSystem,
                validPageIds,
                validRoleIds,
                validEndpointIds,
              )
            : undefined;

          let nextProject: VcmProject = {
            ...prev,
            ...(nextBrowserSystem ? { browserSystem: nextBrowserSystem } : {}),
            nodes: prunedNodes,
            edges: prev.edges.filter(
              (e) => !deleteIdSet.has(e.source) && !deleteIdSet.has(e.target),
            ),
          };
          for (const zone of affectedZones) {
            nextProject = fitZoneToNodes(nextProject, zone);
          }
          return nextProject;
        },
        deletedPageIds.size > 0,
      );

      const { selectedNodeId, selectedNodeIds, selectedEdgeId } = get();
      const nextSelectedNodeIds = selectedNodeIds.filter((sid) => !deleteIdSet.has(sid));
      const nextSelectedNodeId =
        nextSelectedNodeIds.length === 1
          ? nextSelectedNodeIds[0]
          : nextSelectedNodeIds.length === 0 &&
              selectedNodeId &&
              !deleteIdSet.has(selectedNodeId)
            ? selectedNodeId
            : null;
      const nextSelectedEdgeId =
        selectedEdgeId &&
        get().project?.edges.some((e) => e.id === selectedEdgeId)
          ? selectedEdgeId
          : null;
      set({
        selectedNodeId: nextSelectedNodeId,
        selectedNodeIds: nextSelectedNodeIds,
        selectedEdgeId: nextSelectedEdgeId,
      });
    },

    connectNodes: (sourceId, targetId) => {
      const proj = get().project;
      if (!proj) return { ok: false, reason: 'Proyek belum dimuat.' };
      const sourceNode = proj.nodes.find((n) => n.id === sourceId);
      const targetNode = proj.nodes.find((n) => n.id === targetId);

      const validation = isValidCanvasConnection(sourceNode, targetNode, proj.edges);
      if (!validation.valid) {
        return { ok: false, reason: validation.reason };
      }

      if (validation.kind === 'endpoint_to_endpoint') {
        if (wouldCreateEndpointCycle(proj.nodes, targetId, sourceId)) {
          return {
            ok: false,
            reason: 'Tidak bisa membuat hubungan melingkar (siklus) antar proses.',
          };
        }
      }

      const id = makeId('edge');
      let newEdge: VcmEdge;
      if (validation.kind === 'page_to_page') {
        newEdge = { id, source: sourceId, target: targetId, kind: 'page_to_page', label: '' };
      } else if (validation.kind === 'page_to_page_context') {
        newEdge = {
          id,
          source: sourceId,
          target: targetId,
          kind: 'page_to_page_context',
          label: '',
        };
      } else if (validation.kind === 'page_to_endpoint') {
        newEdge = { id, source: sourceId, target: targetId, kind: 'page_to_endpoint', status: 'todo' };
      } else if (validation.kind === 'page_to_context') {
        newEdge = { id, source: sourceId, target: targetId, kind: 'page_to_context', status: 'todo' };
      } else if (validation.kind === 'endpoint_to_endpoint') {
        newEdge = {
          id,
          source: sourceId,
          target: targetId,
          kind: 'endpoint_to_endpoint',
          label: '',
        };
      } else {
        newEdge = {
          id,
          source: sourceId,
          target: targetId,
          kind: 'database_relation',
          cardinality: 'one_to_many',
        };
      }

      commitProject((prev) => {
        if (validation.kind === 'endpoint_to_endpoint') {
          const sourceEp = prev.nodes.find(
            (n): n is VcmNode<EndpointNodeData> => n.id === sourceId && n.type === 'endpoint',
          );
          const inheritedAccess = sourceEp ? cloneAccessControl(sourceEp.data.access) : null;
          const cascadeIds = inheritedAccess
            ? new Set([targetId, ...collectEndpointDescendantIds(prev.nodes, [targetId])])
            : new Set<string>();
          return {
            ...prev,
            nodes: prev.nodes.map((n) => {
              if (n.type !== 'endpoint') return n;
              if (n.id === targetId) {
                return {
                  ...n,
                  data: {
                    ...n.data,
                    parentEndpointId: sourceId,
                    ...(inheritedAccess ? { access: cloneAccessControl(inheritedAccess) } : {}),
                  },
                };
              }
              if (inheritedAccess && cascadeIds.has(n.id)) {
                return {
                  ...n,
                  data: {
                    ...n.data,
                    access: cloneAccessControl(inheritedAccess),
                  },
                };
              }
              return n;
            }),
            edges: [
              ...prev.edges.filter(
                (e) => !(e.kind === 'endpoint_to_endpoint' && e.target === targetId),
              ),
              newEdge,
            ],
          };
        }
        return {
          ...prev,
          edges: [...prev.edges, newEdge],
        };
      });
      set({ selectedNodeId: null, selectedNodeIds: [], selectedEdgeId: id });
      return { ok: true };
    },

    updatePageLink: (edgeId, label) => {
      commitProject((prev) => ({
        ...prev,
        edges: prev.edges.map((e) =>
          e.id === edgeId &&
          (e.kind === 'page_to_page' || e.kind === 'page_to_page_context')
            ? { ...e, label }
            : e,
        ),
      }));
    },

    setPageLinkChildRoute: (edgeId, isChildRoute) => {
      const proj = get().project;
      if (!proj) return;
      const edge = proj.edges.find((e) => e.id === edgeId && e.kind === 'page_to_page');
      if (!edge) return;
      if (isChildRoute && wouldCreatePageCycle(proj.nodes, edge.target, edge.source)) {
        get().showToast('Tidak bisa membuat sub-halaman melingkar (siklus).');
        return;
      }

      commitProject((prev) => {
        const sourcePage =
          isChildRoute && !isStaticStack(prev.prd)
            ? prev.nodes.find(
                (n): n is VcmNode<PageNodeData> => n.id === edge.source && n.type === 'page',
              )
            : undefined;
        const inheritedAccess = sourcePage ? cloneAccessControl(sourcePage.data.access) : null;
        const cascadeIds = inheritedAccess
          ? new Set([edge.target, ...collectPageDescendantIds(prev.nodes, [edge.target])])
          : new Set<string>();

        return {
          ...prev,
          nodes: prev.nodes.map((n) => {
            if (n.type !== 'page') return n;
            if (n.id === edge.target) {
              if (isChildRoute) {
                return {
                  ...n,
                  data: {
                    ...n.data,
                    parentPageId: edge.source,
                    ...(inheritedAccess ? { access: cloneAccessControl(inheritedAccess) } : {}),
                  },
                };
              }
              if (n.data.parentPageId === edge.source) {
                return { ...n, data: { ...n.data, parentPageId: null } };
              }
              return n;
            }
            if (inheritedAccess && cascadeIds.has(n.id)) {
              return {
                ...n,
                data: {
                  ...n.data,
                  access: cloneAccessControl(inheritedAccess),
                },
              };
            }
            return n;
          }),
          edges: prev.edges.map((e) => {
            if (e.kind !== 'page_to_page') return e;
            if (e.id === edgeId) {
              if (isChildRoute) return { ...e, isChildRoute: true };
              const cleaned = { ...e };
              delete cleaned.isChildRoute;
              return cleaned;
            }
            if (isChildRoute && e.target === edge.target && e.isChildRoute) {
              const cleaned = { ...e };
              delete cleaned.isChildRoute;
              return cleaned;
            }
            return e;
          }),
        };
      });
    },

    updateEndpointLink: (edgeId, label) => {
      commitProject((prev) => ({
        ...prev,
        edges: prev.edges.map((e) =>
          e.id === edgeId && e.kind === 'endpoint_to_endpoint' ? { ...e, label } : e,
        ),
      }));
    },

    updateSliceStatus: (edgeId, status) => {
      commitProject((prev) => ({
        ...prev,
        edges: prev.edges.map((e) =>
          e.id === edgeId && (e.kind === 'page_to_endpoint' || e.kind === 'page_to_context')
            ? { ...e, status }
            : e,
        ),
      }));
    },

    updateDbRelation: (edgeId, partial) => {
      commitProject((prev) => {
        const existingEdge = prev.edges.find(
          (e): e is DatabaseRelationEdge => e.id === edgeId && e.kind === 'database_relation',
        );
        if (!existingEdge) return prev;

        const isFkOwned = Boolean(existingEdge.originColumnId);
        const allowSwap = Boolean(partial.swapDirection) && !isFkOwned;
        const nextSource = allowSwap ? existingEdge.target : existingEdge.source;
        const nextTarget = allowSwap ? existingEdge.source : existingEdge.target;
        const nextSourceColumn = allowSwap
          ? existingEdge.targetColumn
          : partial.sourceColumn !== undefined
            ? partial.sourceColumn.trim() || undefined
            : existingEdge.sourceColumn;
        const nextTargetColumn = allowSwap
          ? existingEdge.sourceColumn
          : partial.targetColumn !== undefined
            ? partial.targetColumn.trim() || undefined
            : existingEdge.targetColumn;
        const nextCardinality = partial.cardinality ?? existingEdge.cardinality;
        const nextOnDelete =
          partial.onDelete !== undefined ? partial.onDelete : existingEdge.onDelete;

        const nextEdges = prev.edges.map((e) => {
          if (e.id !== edgeId || e.kind !== 'database_relation') return e;
          const updated: DatabaseRelationEdge = {
            ...e,
            source: nextSource,
            target: nextTarget,
            cardinality: nextCardinality,
            label: partial.label !== undefined ? partial.label : e.label,
          };
          if (nextSourceColumn) {
            updated.sourceColumn = nextSourceColumn;
          } else {
            delete updated.sourceColumn;
          }
          if (nextTargetColumn) {
            updated.targetColumn = nextTargetColumn;
          } else {
            delete updated.targetColumn;
          }
          if (nextOnDelete) {
            updated.onDelete = nextOnDelete;
          } else {
            delete updated.onDelete;
          }
          return updated;
        });

        // Keep owning FK column in sync with relation edits from the edge inspector
        const nextNodes =
          isFkOwned && existingEdge.originColumnId
            ? prev.nodes.map((node) => {
                if (node.id !== existingEdge.target || node.type !== 'database') return node;
                return {
                  ...node,
                  data: {
                    ...node.data,
                    columns: node.data.columns.map((col) => {
                      if (col.id !== existingEdge.originColumnId || !col.foreignKey) return col;
                      return {
                        ...col,
                        foreignKey: {
                          ...col.foreignKey,
                          targetColumn: nextSourceColumn || col.foreignKey.targetColumn,
                          cardinality: nextCardinality,
                          onDelete: nextOnDelete ?? col.foreignKey.onDelete,
                        },
                      };
                    }),
                  },
                };
              })
            : prev.nodes;

        return {
          ...prev,
          nodes: nextNodes,
          edges: nextEdges,
        };
      });
    },

    deleteEdge: (edgeId) => {
      commitProject((prev) => {
        const targetEdge = prev.edges.find((e) => e.id === edgeId);
        const nextEdges = prev.edges.filter((e) => e.id !== edgeId);
        if (targetEdge?.kind === 'page_to_page' && targetEdge.isChildRoute) {
          return {
            ...prev,
            nodes: prev.nodes.map((node) =>
              node.id === targetEdge.target &&
              node.type === 'page' &&
              node.data.parentPageId === targetEdge.source
                ? { ...node, data: { ...node.data, parentPageId: null } }
                : node,
            ),
            edges: nextEdges,
          };
        }
        if (targetEdge?.kind === 'endpoint_to_endpoint') {
          return {
            ...prev,
            nodes: prev.nodes.map((node) =>
              node.id === targetEdge.target &&
              node.type === 'endpoint' &&
              node.data.parentEndpointId === targetEdge.source
                ? { ...node, data: { ...node.data, parentEndpointId: null } }
                : node,
            ),
            edges: nextEdges,
          };
        }
        if (targetEdge?.kind === 'database_relation' && targetEdge.originColumnId) {
          const nextNodes = prev.nodes.map((node) => {
            if (node.id !== targetEdge.target || node.type !== 'database') return node;
            return {
              ...node,
              data: {
                ...node.data,
                columns: node.data.columns.map((col) => {
                  if (col.id !== targetEdge.originColumnId) return col;
                  const cleaned = { ...col };
                  delete cleaned.foreignKey;
                  return cleaned;
                }),
              },
            };
          });
          return { ...prev, nodes: nextNodes, edges: nextEdges };
        }
        return { ...prev, edges: nextEdges };
      });
      if (get().selectedEdgeId === edgeId) {
        set({ selectedEdgeId: null });
      }
    },

    addPageImage: async (pageId, pngBase64) => {
      const { folderPath, project } = get();
      if (!folderPath || !project || !window.vcmApi) return;
      const page = project.nodes.find(
        (n): n is VcmNode<PageNodeData> => n.id === pageId && n.type === 'page',
      );
      if (!page) return;

      const nextOrder = page.data.images.length + 1;
      const filename = buildDesignFilename(page.data.name, page.data.slugCode, nextOrder);
      const saved = await window.vcmApi.saveDesignImage(folderPath, filename, pngBase64);
      if (!saved.ok) {
        get().showToast(saved.error ?? 'Gagal menyimpan gambar');
        return;
      }

      const newImage: PageDesignImage = {
        id: makeId('img'),
        filename,
        order: nextOrder,
      };

      commitProject(
        (prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id === pageId && n.type === 'page'
              ? {
                  ...n,
                  data: { ...n.data, images: [...n.data.images, newImage], syncStatus: 'pending' },
                }
              : n,
          ),
        }),
        true,
      );
    },

    reorderPageImage: async (pageId, fromIndex, toIndex) => {
      const { folderPath, project } = get();
      if (!folderPath || !project || !window.vcmApi) return;
      const page = project.nodes.find(
        (n): n is VcmNode<PageNodeData> => n.id === pageId && n.type === 'page',
      );
      if (!page) return;

      const sorted = [...page.data.images].sort((a, b) => a.order - b.order);
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= sorted.length ||
        toIndex >= sorted.length ||
        fromIndex === toIndex
      ) {
        return;
      }

      const [moved] = sorted.splice(fromIndex, 1);
      sorted.splice(toIndex, 0, moved);

      const renamePairs: RenameImagePair[] = [];
      const renumbered: PageDesignImage[] = sorted.map((img, idx) => {
        const nextOrder = idx + 1;
        const nextFilename = buildDesignFilename(page.data.name, page.data.slugCode, nextOrder);
        if (nextFilename !== img.filename) {
          renamePairs.push({ from: img.filename, to: nextFilename });
        }
        return { ...img, order: nextOrder, filename: nextFilename };
      });

      if (renamePairs.length > 0) {
        await window.vcmApi.renameDesignImages(folderPath, renamePairs);
      }

      commitProject(
        (prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id === pageId && n.type === 'page'
              ? { ...n, data: { ...n.data, images: renumbered, syncStatus: 'pending' } }
              : n,
          ),
        }),
        true,
      );
    },

    removePageImage: async (pageId, imageId) => {
      const { folderPath, project } = get();
      if (!folderPath || !project || !window.vcmApi) return;
      const page = project.nodes.find(
        (n): n is VcmNode<PageNodeData> => n.id === pageId && n.type === 'page',
      );
      if (!page) return;

      const targetImg = page.data.images.find((img) => img.id === imageId);
      if (!targetImg) return;

      await window.vcmApi.deleteDesignImage(folderPath, targetImg.filename);

      const remaining = [...page.data.images]
        .filter((img) => img.id !== imageId)
        .sort((a, b) => a.order - b.order);

      const renamePairs: RenameImagePair[] = [];
      const renumbered: PageDesignImage[] = remaining.map((img, idx) => {
        const nextOrder = idx + 1;
        const nextFilename = buildDesignFilename(page.data.name, page.data.slugCode, nextOrder);
        if (nextFilename !== img.filename) {
          renamePairs.push({ from: img.filename, to: nextFilename });
        }
        return { ...img, order: nextOrder, filename: nextFilename };
      });

      if (renamePairs.length > 0) {
        await window.vcmApi.renameDesignImages(folderPath, renamePairs);
      }

      commitProject(
        (prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id === pageId && n.type === 'page'
              ? { ...n, data: { ...n.data, images: renumbered, syncStatus: 'pending' } }
              : n,
          ),
        }),
        true,
      );
    },

    addPageSection: (pageId, options) => {
      const proj = get().project;
      if (!proj) return null;
      const page = proj.nodes.find(
        (n): n is VcmNode<PageNodeData> => n.id === pageId && n.type === 'page',
      );
      if (!page) return null;

      const sectionId = makeId('sec');
      const newSection: PageSection = {
        id: sectionId,
        title: options?.title ?? '',
        content: options?.content ?? '',
      };

      commitProject((prev) =>
        fitZoneToNodes(
          {
            ...prev,
            nodes: fitAllBoundedContextsToChildren(
              prev.nodes.map((n) => {
                if (n.id !== pageId || n.type !== 'page') return n;
                const current = getRawPageSections(n.data);
                const next = [...current];
                const insertIdx =
                  typeof options?.insertAt === 'number'
                    ? Math.max(0, Math.min(current.length, options.insertAt))
                    : current.length;
                next.splice(insertIdx, 0, newSection);
                return {
                  ...n,
                  data: {
                    ...n.data,
                    contentMode: 'sections',
                    sections: next,
                    syncStatus: 'pending',
                  },
                };
              }),
            ),
          },
          'browser',
        ),
      );

      if (options?.selectPage) {
        set({ selectedNodeId: pageId, selectedNodeIds: [pageId], selectedEdgeId: null });
      }

      return sectionId;
    },

    updatePageSection: (pageId, sectionId, partial) => {
      commitProject(
        (prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) => {
            if (n.id !== pageId || n.type !== 'page') return n;
            const current = getRawPageSections(n.data);
            return {
              ...n,
              data: {
                ...n.data,
                sections: current.map((sec) =>
                  sec.id === sectionId ? { ...sec, ...partial } : sec,
                ),
                syncStatus: 'pending',
              },
            };
          }),
        }),
        false,
        false,
        { coalesceKey: `page:${pageId}:sec:${sectionId}` },
      );
    },

    reorderPageSection: (pageId, fromIndex, toIndex) => {
      commitProject((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (n.id !== pageId || n.type !== 'page') return n;
          const current = [...getRawPageSections(n.data)];
          if (
            fromIndex < 0 ||
            toIndex < 0 ||
            fromIndex >= current.length ||
            toIndex >= current.length ||
            fromIndex === toIndex
          ) {
            return n;
          }
          const [moved] = current.splice(fromIndex, 1);
          current.splice(toIndex, 0, moved);
          return { ...n, data: { ...n.data, sections: current, syncStatus: 'pending' } };
        }),
      }));
    },

    removePageSection: (pageId, sectionId) => {
      commitProject((prev) =>
        fitZoneToNodes(
          {
            ...prev,
            nodes: fitAllBoundedContextsToChildren(
              prev.nodes.map((n) => {
                if (n.id !== pageId || n.type !== 'page') return n;
                const current = getRawPageSections(n.data);
                return {
                  ...n,
                  data: {
                    ...n.data,
                    sections: current.filter((sec) => sec.id !== sectionId),
                    syncStatus: 'pending',
                  },
                };
              }),
            ),
          },
          'browser',
        ),
      );
    },

    setPageSectionGrid: (pageId, sectionId, columns) => {
      commitProject((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (n.id !== pageId || n.type !== 'page') return n;
          const current = getRawPageSections(n.data);
          return {
            ...n,
            data: {
              ...n.data,
              sections: current.map((sec) => {
                if (sec.id !== sectionId) return sec;
                if (sec.grid) {
                  return { ...sec, grid: { ...sec.grid, columns } };
                }
                const starterCount = columns === 1 ? 2 : columns;
                const items: PageSectionGridItem[] = Array.from(
                  { length: starterCount },
                  () => ({
                    id: makeId('gitem'),
                    title: '',
                    content: '',
                  }),
                );
                return { ...sec, grid: { columns, items } };
              }),
              syncStatus: 'pending',
            },
          };
        }),
      }));
    },

    removePageSectionGrid: (pageId, sectionId) => {
      commitProject((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (n.id !== pageId || n.type !== 'page') return n;
          const current = getRawPageSections(n.data);
          return {
            ...n,
            data: {
              ...n.data,
              sections: current.map((sec) => {
                if (sec.id !== sectionId) return sec;
                const { grid: _removed, ...rest } = sec;
                return rest;
              }),
              syncStatus: 'pending',
            },
          };
        }),
      }));
    },

    addPageSectionGridItem: (pageId, sectionId) => {
      const proj = get().project;
      if (!proj) return null;
      const page = proj.nodes.find(
        (n): n is VcmNode<PageNodeData> => n.id === pageId && n.type === 'page',
      );
      if (!page) return null;
      const section = getRawPageSections(page.data).find((s) => s.id === sectionId);
      if (!section) return null;

      const itemId = makeId('gitem');
      const newItem: PageSectionGridItem = { id: itemId, title: '', content: '' };

      commitProject((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (n.id !== pageId || n.type !== 'page') return n;
          const current = getRawPageSections(n.data);
          return {
            ...n,
            data: {
              ...n.data,
              sections: current.map((sec) => {
                if (sec.id !== sectionId) return sec;
                const existingGrid = sec.grid ?? { columns: 2, items: [] };
                return {
                  ...sec,
                  grid: {
                    ...existingGrid,
                    items: [...existingGrid.items, newItem],
                  },
                };
              }),
              syncStatus: 'pending',
            },
          };
        }),
      }));

      return itemId;
    },

    updatePageSectionGridItem: (pageId, sectionId, itemId, partial) => {
      commitProject(
        (prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) => {
            if (n.id !== pageId || n.type !== 'page') return n;
            const current = getRawPageSections(n.data);
            return {
              ...n,
              data: {
                ...n.data,
                sections: current.map((sec) => {
                  if (sec.id !== sectionId || !sec.grid) return sec;
                  return {
                    ...sec,
                    grid: {
                      ...sec.grid,
                      items: sec.grid.items.map((item) =>
                        item.id === itemId ? { ...item, ...partial } : item,
                      ),
                    },
                  };
                }),
                syncStatus: 'pending',
              },
            };
          }),
        }),
        false,
        false,
        { coalesceKey: `page:${pageId}:sec:${sectionId}:item:${itemId}` },
      );
    },

    reorderPageSectionGridItem: (pageId, sectionId, fromIndex, toIndex) => {
      commitProject((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (n.id !== pageId || n.type !== 'page') return n;
          const current = getRawPageSections(n.data);
          return {
            ...n,
            data: {
              ...n.data,
              sections: current.map((sec) => {
                if (sec.id !== sectionId || !sec.grid) return sec;
                const items = [...sec.grid.items];
                if (
                  fromIndex < 0 ||
                  toIndex < 0 ||
                  fromIndex >= items.length ||
                  toIndex >= items.length ||
                  fromIndex === toIndex
                ) {
                  return sec;
                }
                const [moved] = items.splice(fromIndex, 1);
                items.splice(toIndex, 0, moved);
                return { ...sec, grid: { ...sec.grid, items } };
              }),
              syncStatus: 'pending',
            },
          };
        }),
      }));
    },

    removePageSectionGridItem: (pageId, sectionId, itemId) => {
      commitProject((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (n.id !== pageId || n.type !== 'page') return n;
          const current = getRawPageSections(n.data);
          return {
            ...n,
            data: {
              ...n.data,
              sections: current.map((sec) => {
                if (sec.id !== sectionId || !sec.grid) return sec;
                return {
                  ...sec,
                  grid: {
                    ...sec.grid,
                    items: sec.grid.items.filter((item) => item.id !== itemId),
                  },
                };
              }),
              syncStatus: 'pending',
            },
          };
        }),
      }));
    },
  };
});
