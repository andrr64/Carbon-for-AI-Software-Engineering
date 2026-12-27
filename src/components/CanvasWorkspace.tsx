import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  ViewportPortal,
  useReactFlow,
  useViewport,
  type Connection,
  type Edge,
  type Node,
  type NodeChange,
  type OnNodeDrag,
} from '@xyflow/react';
import {
  Bell,
  Box,
  Copy,
  Database,
  FolderKanban,
  GripVertical,
  Monitor,
  Plus,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import {
  formatBrowserAuthGateSummary,
  formatBrowserNotifierSummary,
  normalizeBrowserSystemConfig,
} from '@/shared/browserSystem';
import {
  ENDPOINT_HEIGHT,
  MIN_CONTEXT_HEIGHT,
  MIN_CONTEXT_WIDTH,
  NODE_DEFAULT_WIDTH,
  PAGE_SLOT_HEIGHT,
  computeDynamicContextSize,
  computeDynamicPageContextSize,
  estimatePageCardHeight,
  isContextOverlappingOther,
  resolveEndpointDragTarget,
  resolvePageDragTarget,
  snapToCanvasGrid,
} from '@/shared/canvasGrid';
import { computePendingDbMigration } from '@/shared/dbMigrations';
import { formatDbCardinalityTag } from '@/shared/dbTypes';
import type { ObstacleRect } from '@/shared/edgeRouting';
import {
  findDuplicateEndpointPaths,
  resolveEndpointHierarchy,
} from '@/shared/endpointRoutes';
import {
  buildPageContextMap,
  findDuplicatePageUrls,
  resolvePageContextPrefix,
  resolvePageHierarchy,
} from '@/shared/pageRoutes';
import {
  generateBuildEndpointPrompt,
  generateBuildPageContextPrompt,
  generateBuildPagePrompt,
  generateBuildServerContextPrompt,
  generateFeatureSlicePrompt,
  generatePageNavigationPrompt,
} from '@/shared/prompts';
import { isStaticStack } from '@/shared/stackMode';
import type {
  BoundedContextNodeData,
  DatabaseEngine,
  DbMigrationRecord,
  EndpointNodeData,
  PageNodeData,
  VcmEdge,
  VcmNode,
  VcmNodeType,
} from '@/shared/types';
import {
  checkContextRoleMismatch,
  checkRoleMismatch,
  formatDbRelationSentence,
  resolveVerticalSlice,
} from '@/shared/validation';
import {
  clampPositionToLayer,
  computeZoneMetrics,
  useProjectStore,
  type ZoneKey,
  type ZoneMetric,
} from '@/store/useProjectStore';
import { useThemeStore } from '@/store/useThemeStore';
import { BrowserNotifierModal } from './BrowserNotifierModal';
import { DbMigrationModal } from './DbMigrationModal';
import { EdgeRoutingContext } from './edges/EdgeRoutingContext';
import { OrthogonalEdge } from './edges/OrthogonalEdge';
import { SliceEdge } from './edges/SliceEdge';
import { InspectorPanel } from './inspector/InspectorPanel';
import { BoundedContextNode } from './nodes/BoundedContextNode';
import { DatabaseNode } from './nodes/DatabaseNode';
import { EndpointNode } from './nodes/EndpointNode';
import { PageContextNode } from './nodes/PageContextNode';
import { PageNode } from './nodes/PageNode';

const nodeTypes = {
  page: PageNode,
  page_context: PageContextNode,
  bounded_context: BoundedContextNode,
  endpoint: EndpointNode,
  database: DatabaseNode,
};

const edgeTypes = {
  orthogonal: OrthogonalEdge,
  slice: SliceEdge,
};

const FIT_VIEW_OPTIONS = { padding: 0.16 };
const PRO_OPTIONS = { hideAttribution: true };
const CONTEXT_TRANSITION_STYLE = { transition: 'width 150ms ease, height 150ms ease' };

function getMiniMapNodeColor(node: Node): string {
  if (node.type === 'page') return '#38bdf8';
  if (node.type === 'page_context') return '#0369a1';
  if (node.type === 'bounded_context') return '#6366f1';
  if (node.type === 'endpoint') return '#a78bfa';
  return '#34d399';
}

const EDGE_LABEL_COLORS = {
  page: { dark: '#7dd3fc', light: '#0369a1' },
  endpoint: { dark: '#c4b5fd', light: '#6d28d9' },
  database: { dark: '#99f6e4', light: '#0f766e' },
} as const;

const EDGE_LABEL_BG_COLORS = {
  dark: '#18181b',
  light: '#ffffff',
} as const;

interface DropPreviewSummary {
  activeSlot: { col: number; row: number };
  cols: number;
  rows: number;
}

interface CachedRfNodeEntry {
  x: number;
  y: number;
  nodeData: unknown;
  width: number;
  height: number;
  count: number;
  selected: boolean;
  highlighted: boolean;
  dimmed: boolean;
  snapping: boolean;
  isStatic: boolean;
  roles: unknown;
  language: string;
  resolvedUrl: string | undefined;
  contextPrefix: string | null | undefined;
  parentPageName: string | null | undefined;
  parentPrefixPath: string | undefined;
  hasDuplicateUrl: boolean;
  boundedContextName: string | null | undefined;
  resolvedPath: string | undefined;
  parentEndpointName: string | null | undefined;
  hasDuplicatePath: boolean;
  dropCol: number;
  dropRow: number;
  dropCols: number;
  dropRows: number;
  rfNode: Node;
}

interface CachedRfEdgeEntry {
  rawEdge: VcmEdge;
  selected: boolean;
  highlighted: boolean;
  dimmed: boolean;
  theme: string;
  language: string;
  label: string;
  mismatchReason: string | undefined;
  laneOffset: number;
  rfEdge: Edge;
}

interface CachedDbMigrationState {
  isStatic: boolean;
  dbMigrations: DbMigrationRecord[] | undefined;
  engine: DatabaseEngine | undefined;
  dbDataRefs: unknown[];
  dbEdgeRefs: VcmEdge[];
  value: ReturnType<typeof computePendingDbMigration> | null;
}

interface ZoneVisualStyle {
  laneClass: string;
  headerClass: string;
  iconClass: string;
  resizeHoverClass: string;
  Icon: LucideIcon;
}

const ZONE_VISUALS: Record<ZoneKey, ZoneVisualStyle> = {
  browser: {
    laneClass:
      'border-x border-sky-500/25 bg-sky-500/[0.09] dark:border-sky-400/20 dark:bg-sky-500/[0.09]',
    headerClass:
      'border-sky-300 bg-sky-100 text-sky-950 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-100',
    iconClass: 'text-sky-600 dark:text-sky-400',
    resizeHoverClass: 'group-hover:bg-sky-500/70 dark:group-hover:bg-sky-400/70',
    Icon: Monitor,
  },
  server: {
    laneClass:
      'border-x border-violet-500/25 bg-violet-500/[0.09] dark:border-violet-400/20 dark:bg-violet-500/[0.09]',
    headerClass:
      'border-violet-300 bg-violet-100 text-violet-950 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-100',
    iconClass: 'text-violet-600 dark:text-violet-400',
    resizeHoverClass: 'group-hover:bg-violet-500/70 dark:group-hover:bg-violet-400/70',
    Icon: Server,
  },
  database: {
    laneClass:
      'border-x border-emerald-500/25 bg-emerald-500/[0.09] dark:border-emerald-400/20 dark:bg-emerald-500/[0.09]',
    headerClass:
      'border-emerald-300 bg-emerald-100 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    resizeHoverClass: 'group-hover:bg-emerald-500/70 dark:group-hover:bg-emerald-400/70',
    Icon: Database,
  },
};

interface ZoneDescriptor {
  key: ZoneKey;
  label: string;
}

const ADD_NODE_BUTTON_CONFIG: Record<
  VcmNodeType,
  {
    label: string;
    title: string;
    Icon: LucideIcon;
    hoverClass: string;
    plusBadgeClass: string;
    iconClass: string;
  }
> = {
  page: {
    label: 'Halaman',
    title: 'Tambah halaman baru',
    Icon: Monitor,
    hoverClass: 'hover:border-sky-500/50 hover:bg-sky-500/[0.06]',
    plusBadgeClass:
      'bg-sky-500/12 text-sky-600 group-hover:bg-sky-500 group-hover:text-white dark:bg-sky-500/20 dark:text-sky-300',
    iconClass: 'text-sky-600 dark:text-sky-400',
  },
  page_context: {
    label: 'Konteks Halaman',
    title: 'Tambah grup halaman beserta awalan URL (mis. /admin, /karyawan)',
    Icon: FolderKanban,
    hoverClass: 'hover:border-sky-500/50 hover:bg-sky-500/[0.06]',
    plusBadgeClass:
      'bg-sky-500/12 text-sky-700 group-hover:bg-sky-600 group-hover:text-white dark:bg-sky-500/20 dark:text-sky-300',
    iconClass: 'text-sky-700 dark:text-sky-400',
  },
  endpoint: {
    label: 'Proses Server',
    title: 'Tambah proses server baru',
    Icon: Server,
    hoverClass: 'hover:border-violet-500/50 hover:bg-violet-500/[0.06]',
    plusBadgeClass:
      'bg-violet-500/12 text-violet-600 group-hover:bg-violet-500 group-hover:text-white dark:bg-violet-500/20 dark:text-violet-300',
    iconClass: 'text-violet-600 dark:text-violet-400',
  },
  bounded_context: {
    label: 'Konteks Server',
    title: 'Tambah grup proses server',
    Icon: Box,
    hoverClass: 'hover:border-indigo-500/50 hover:bg-indigo-500/[0.06]',
    plusBadgeClass:
      'bg-indigo-500/12 text-indigo-600 group-hover:bg-indigo-500 group-hover:text-white dark:bg-indigo-500/20 dark:text-indigo-300',
    iconClass: 'text-indigo-600 dark:text-indigo-400',
  },
  database: {
    label: 'Tabel Data',
    title: 'Tambah tabel database baru',
    Icon: Database,
    hoverClass: 'hover:border-emerald-500/50 hover:bg-emerald-500/[0.06]',
    plusBadgeClass:
      'bg-emerald-500/12 text-emerald-600 group-hover:bg-emerald-500 group-hover:text-white dark:bg-emerald-500/20 dark:text-emerald-300',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
  },
};

function AddNodeButton({
  type,
  onClick,
}: {
  type: VcmNodeType;
  onClick: () => void;
}) {
  const { label, title, Icon, hoverClass, plusBadgeClass, iconClass } =
    ADD_NODE_BUTTON_CONFIG[type];
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`group inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-card py-1 pl-1.5 pr-3 text-xs font-medium text-foreground shadow-2xs transition-all active:scale-[0.98] ${hoverClass}`}
    >
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors ${plusBadgeClass}`}
      >
        <Plus className="h-3 w-3" strokeWidth={2.5} />
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Icon className={`h-3.5 w-3.5 shrink-0 ${iconClass}`} />
        <span>{label}</span>
      </span>
    </button>
  );
}

const ZONE_QUICK_ADD: Record<ZoneKey, { type: VcmNodeType; label: string; title: string }> = {
  browser: { type: 'page', label: 'Halaman', title: 'Tambah Halaman baru di layer Browser' },
  server: { type: 'endpoint', label: 'Proses', title: 'Tambah Proses Server baru di layer Server' },
  database: { type: 'database', label: 'Tabel', title: 'Tambah Tabel Data baru di layer Database' },
};

interface StickyZoneHeadersProps {
  descriptors: ZoneDescriptor[];
  zones: Record<ZoneKey, ZoneMetric>;
  onStartResize: (zoneKey: ZoneKey, e: React.PointerEvent<HTMLDivElement>) => void;
  onAddNode: (type: VcmNodeType) => void;
}

function StickyZoneHeaders({
  descriptors,
  zones,
  onStartResize,
  onAddNode,
}: StickyZoneHeadersProps) {
  const { x: viewportX, zoom } = useViewport();

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-10 overflow-hidden select-none">
      <div
        className="relative h-full"
        style={{ transform: `translateX(${viewportX}px)` }}
      >
        {descriptors.map((item) => {
          const metric = zones[item.key];
          const visual = ZONE_VISUALS[item.key];
          const Icon = visual.Icon;
          const quickAdd = ZONE_QUICK_ADD[item.key];
          const scaledWidth = metric.width * zoom;
          const showWidthHandle = scaledWidth >= 150;
          const showQuickAdd = scaledWidth >= 230;

          return (
            <div
              key={item.key}
              style={{
                position: 'absolute',
                left: (metric.minX - 10) * zoom,
                top: 0,
                width: scaledWidth,
                height: 40,
              }}
              className={`flex items-center justify-between gap-2 border-x border-b px-3.5 ${visual.headerClass}`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <Icon className={`h-3.5 w-3.5 shrink-0 ${visual.iconClass}`} />
                <span className="truncate text-xs font-semibold tracking-wide">
                  {item.label}
                </span>
              </span>

              {(showQuickAdd || showWidthHandle) && (
                <div className="flex shrink-0 items-center gap-1.5">
                  {showQuickAdd && (
                    <button
                      type="button"
                      onClick={() => onAddNode(quickAdd.type)}
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      title={quickAdd.title}
                      className="pointer-events-auto inline-flex cursor-pointer items-center gap-1 rounded-md border border-border/80 bg-card/90 px-2 py-0.5 text-[11px] font-medium text-foreground shadow-2xs transition-colors hover:bg-card"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{quickAdd.label}</span>
                    </button>
                  )}

                  {showWidthHandle && (
                    <div
                      role="separator"
                      aria-orientation="vertical"
                      title="Seret untuk memperlebar atau mempersempit layer"
                      onPointerDown={(e) => onStartResize(item.key, e)}
                      onMouseDown={(e) => e.stopPropagation()}
                      className="pointer-events-auto flex shrink-0 cursor-col-resize items-center gap-1 rounded px-1.5 py-1 font-mono text-[10px] opacity-75 transition hover:bg-background/40 hover:opacity-100"
                    >
                      <span>{metric.width}px</span>
                      <GripVertical className="h-3 w-3" />
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

interface DragPreviewState {
  nodeId: string;
  nodeType: VcmNodeType;
  snapPosition: { x: number; y: number };
  width: number;
  height: number;
  targetContextId: string | null;
  previewContextSize?: { width: number; height: number };
  previewGrid?: { cols: number; rows: number };
  activeSlot?: { col: number; row: number };
  isInvalidOverlap?: boolean;
}

const GHOST_PREVIEW_CLASSES: Record<VcmNodeType, { box: string; pill: string }> = {
  page: {
    box: 'border-sky-500/80 bg-sky-500/12',
    pill: 'bg-sky-600/90 text-white',
  },
  page_context: {
    box: 'border-sky-500/80 bg-sky-500/12',
    pill: 'bg-sky-700 text-white',
  },
  bounded_context: {
    box: 'border-indigo-500/80 bg-indigo-500/12',
    pill: 'bg-indigo-600/90 text-white',
  },
  endpoint: {
    box: 'border-violet-500/80 bg-violet-500/12',
    pill: 'bg-violet-600/90 text-white',
  },
  database: {
    box: 'border-emerald-500/80 bg-emerald-500/12',
    pill: 'bg-emerald-600/90 text-white',
  },
};

function isSameDragPreview(
  a: DragPreviewState | null,
  b: DragPreviewState | null,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.nodeId === b.nodeId &&
    a.nodeType === b.nodeType &&
    a.snapPosition.x === b.snapPosition.x &&
    a.snapPosition.y === b.snapPosition.y &&
    a.width === b.width &&
    a.height === b.height &&
    a.targetContextId === b.targetContextId &&
    a.previewContextSize?.width === b.previewContextSize?.width &&
    a.previewContextSize?.height === b.previewContextSize?.height &&
    a.activeSlot?.col === b.activeSlot?.col &&
    a.activeSlot?.row === b.activeSlot?.row &&
    a.isInvalidOverlap === b.isInvalidOverlap
  );
}

interface CanvasContextMenuState {
  kind: 'edge' | 'node';
  id: string;
  x: number;
  y: number;
  title: string;
  deleteLabel: string;
  promptText?: string;
  promptLabel?: string;
}

const NODE_DELETE_LABELS: Record<VcmNodeType, string> = {
  page: 'Hapus Halaman',
  page_context: 'Hapus Konteks Halaman',
  endpoint: 'Hapus Proses',
  bounded_context: 'Hapus Konteks Server',
  database: 'Hapus Tabel',
};

function CanvasInner() {
  const { getZoom } = useReactFlow();
  const theme = useThemeStore((s) => s.theme);
  const [dragPreview, setDragPreview] = useState<DragPreviewState | null>(null);
  const [isDraggingNode, setIsDraggingNode] = useState(false);
  const [snappingNodeId, setSnappingNodeId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<CanvasContextMenuState | null>(null);
  const [dbMigrationOpen, setDbMigrationOpen] = useState(false);
  const [notifierModalOpen, setNotifierModalOpen] = useState(false);
  const snapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasDraggedRef = useRef(false);
  const dragStartNodePosRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const {
    project,
    selectedNodeId,
    selectedNodeIds,
    selectedEdgeId,
    selectedSystemComponent,
    pendingDelete,
    setSelection,
    setSelectedSystemComponent,
    toggleNodeSelection,
    addNode,
    resizeZone,
    beginDragHistoryCapture,
    clearDragHistoryCapture,
    updateNodePosition,
    commitNodeDrop,
    deleteNode,
    deleteNodes,
    deleteEdge,
    requestDelete,
    connectNodes,
    showToast,
  } = useProjectStore(
    useShallow((s) => ({
      project: s.project,
      selectedNodeId: s.selectedNodeId,
      selectedNodeIds: s.selectedNodeIds,
      selectedEdgeId: s.selectedEdgeId,
      selectedSystemComponent: s.selectedSystemComponent,
      pendingDelete: s.pendingDelete,
      setSelection: s.setSelection,
      setSelectedSystemComponent: s.setSelectedSystemComponent,
      toggleNodeSelection: s.toggleNodeSelection,
      addNode: s.addNode,
      resizeZone: s.resizeZone,
      beginDragHistoryCapture: s.beginDragHistoryCapture,
      clearDragHistoryCapture: s.clearDragHistoryCapture,
      updateNodePosition: s.updateNodePosition,
      commitNodeDrop: s.commitNodeDrop,
      deleteNode: s.deleteNode,
      deleteNodes: s.deleteNodes,
      deleteEdge: s.deleteEdge,
      requestDelete: s.requestDelete,
      connectNodes: s.connectNodes,
      showToast: s.showToast,
    })),
  );
  const rfNodeCacheRef = useRef<Map<string, CachedRfNodeEntry>>(new Map());
  const rfEdgeCacheRef = useRef<Map<string, CachedRfEdgeEntry>>(new Map());
  const dbMigrationCacheRef = useRef<CachedDbMigrationState | null>(null);
  const prevObstaclesRef = useRef<ObstacleRect[]>([]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (pendingDelete || isEditableElement(e.target)) return;
      if (e.key === 'Escape') {
        if (contextMenu) {
          setContextMenu(null);
          return;
        }
        if (
          selectedNodeId ||
          selectedNodeIds.length > 0 ||
          selectedEdgeId ||
          selectedSystemComponent
        ) {
          setSelection(null, null);
        }
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (!project) return;
        if (selectedNodeIds.length > 1) {
          e.preventDefault();
          const ids = [...selectedNodeIds];
          requestDelete({
            title: `Hapus ${ids.length} elemen terpilih?`,
            description: `${ids.length} elemen yang dipilih beserta garis penghubungnya akan dihapus sekaligus.`,
            confirmLabel: 'Ya, Hapus',
            onConfirm: async () => {
              await deleteNodes(ids);
              showToast(`${ids.length} elemen dihapus`);
            },
          });
        } else if (selectedNodeId) {
          const target = project.nodes.find((n) => n.id === selectedNodeId);
          if (!target) return;
          e.preventDefault();
          requestDelete({
            title: `Hapus "${target.data.name || 'Elemen'}"?`,
            description: 'Elemen ini beserta garis penghubungnya akan dihapus dari kanvas.',
            confirmLabel: 'Ya, Hapus',
            onConfirm: async () => {
              await deleteNode(target.id);
              showToast('Elemen dihapus');
            },
          });
        } else if (selectedEdgeId) {
          e.preventDefault();
          const edgeId = selectedEdgeId;
          requestDelete({
            title: 'Hapus garis penghubung ini?',
            description: 'Hubungan antar elemen pada garis ini akan dilepas.',
            confirmLabel: 'Ya, Hapus',
            onConfirm: () => {
              deleteEdge(edgeId);
              showToast('Garis dihapus');
            },
          });
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    contextMenu,
    pendingDelete,
    project,
    selectedNodeId,
    selectedNodeIds,
    selectedEdgeId,
    setSelection,
    requestDelete,
    deleteNode,
    deleteNodes,
    deleteEdge,
    showToast,
  ]);

  useEffect(() => {
    if (!contextMenu) return;
    const closeMenu = () => setContextMenu(null);
    window.addEventListener('pointerdown', closeMenu);
    window.addEventListener('blur', closeMenu);
    return () => {
      window.removeEventListener('pointerdown', closeMenu);
      window.removeEventListener('blur', closeMenu);
    };
  }, [contextMenu]);

  useEffect(() => {
    return () => {
      if (snapTimerRef.current) {
        clearTimeout(snapTimerRef.current);
      }
    };
  }, []);

  const isStatic = isStaticStack(project?.prd);

  const activeSlice = useMemo(() => {
    if (!project || !selectedEdgeId || isStatic) return null;
    return resolveVerticalSlice(project, selectedEdgeId);
  }, [project, selectedEdgeId, isStatic]);

  const highlightedNodeIds = useMemo(() => {
    if (!activeSlice) return null;
    if (activeSlice.kind === 'page_to_endpoint') {
      const set = new Set<string>([activeSlice.page.id, activeSlice.endpoint.id]);
      if (activeSlice.boundedContext) set.add(activeSlice.boundedContext.id);
      return set;
    }
    const set = new Set<string>([activeSlice.page.id, activeSlice.boundedContext.id]);
    for (const ep of activeSlice.childEndpoints) set.add(ep.id);
    return set;
  }, [activeSlice]);

  const highlightedEdgeIds = useMemo(() => {
    if (!activeSlice) return null;
    return new Set<string>([activeSlice.edge.id]);
  }, [activeSlice]);

  const selectedNodeIdSet = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds]);

  const childEndpointsByCtxId = useMemo(() => {
    const map = new Map<string, Array<Extract<VcmNode, { type: 'endpoint' }>>>();
    if (!project) return map;
    for (const node of project.nodes) {
      if (node.type === 'endpoint' && node.data.boundedContextId) {
        let list = map.get(node.data.boundedContextId);
        if (!list) {
          list = [];
          map.set(node.data.boundedContextId, list);
        }
        list.push(node);
      }
    }
    return map;
  }, [project?.nodes]);

  const rfNodes: Node[] = useMemo(() => {
    if (!project) {
      rfNodeCacheRef.current.clear();
      return [];
    }
    const sourceNodes = isStatic
      ? project.nodes.filter((n) => n.type === 'page' || n.type === 'page_context')
      : project.nodes;

    const contextMap = new Map<string, string>();
    const childPagesByCtxId = new Map<string, VcmNode[]>();
    for (const node of sourceNodes) {
      if (node.type === 'bounded_context') {
        contextMap.set(node.id, (node.data as BoundedContextNodeData).name);
      } else if (node.type === 'page' && node.data.pageContextId) {
        let list = childPagesByCtxId.get(node.data.pageContextId);
        if (!list) {
          list = [];
          childPagesByCtxId.set(node.data.pageContextId, list);
        }
        list.push(node);
      }
    }

    const pageContextMap = buildPageContextMap(sourceNodes);
    const pageRouteMap = resolvePageHierarchy(sourceNodes);
    const endpointRouteMap = resolveEndpointHierarchy(sourceNodes);
    const duplicatePageUrls = findDuplicatePageUrls(sourceNodes);
    const duplicateEndpointPaths = findDuplicateEndpointPaths(sourceNodes);

    const sorted = [...sourceNodes].sort((a, b) => {
      const aIsContainer = a.type === 'bounded_context' || a.type === 'page_context';
      const bIsContainer = b.type === 'bounded_context' || b.type === 'page_context';
      if (aIsContainer && !bIsContainer) return -1;
      if (!aIsContainer && bIsContainer) return 1;
      return 0;
    });

    const prevCache = rfNodeCacheRef.current;
    const nextCache = new Map<string, CachedRfNodeEntry>();
    const roles = project.prd.roles;
    const language = project.prd.language;

    const result = sorted.map((node) => {
      const isSelected = selectedNodeIdSet.has(node.id);
      const isHighlighted = highlightedNodeIds ? highlightedNodeIds.has(node.id) : false;
      const isDimmed = highlightedNodeIds ? !isHighlighted : false;
      const isSnapping = snappingNodeId === node.id;
      const cached = prevCache.get(node.id);

      if (node.type === 'page_context') {
        const childPages = childPagesByCtxId.get(node.id) ?? [];
        const pageCount = childPages.length;
        let width = node.size?.width ?? MIN_CONTEXT_WIDTH;
        let height = node.size?.height ?? MIN_CONTEXT_HEIGHT;
        let dropPreview: DropPreviewSummary | null = null;

        if (
          dragPreview?.nodeType === 'page' &&
          dragPreview.targetContextId === node.id &&
          dragPreview.previewContextSize &&
          dragPreview.previewGrid &&
          dragPreview.activeSlot
        ) {
          width = dragPreview.previewContextSize.width;
          height = dragPreview.previewContextSize.height;
          dropPreview = {
            activeSlot: dragPreview.activeSlot,
            cols: dragPreview.previewGrid.cols,
            rows: dragPreview.previewGrid.rows,
          };
        } else if (
          dragPreview?.nodeType === 'page' &&
          dragPreview.targetContextId !== node.id &&
          childPages.some((pg) => pg.id === dragPreview.nodeId)
        ) {
          const remaining = childPages.filter((pg) => pg.id !== dragPreview.nodeId);
          const shrunk = computeDynamicPageContextSize(
            node,
            remaining.map((pg) => ({
              position: pg.position,
              data: pg.type === 'page' ? pg.data : undefined,
            })),
          );
          width = shrunk.width;
          height = shrunk.height;
        }

        const dropCol = dropPreview ? dropPreview.activeSlot.col : -1;
        const dropRow = dropPreview ? dropPreview.activeSlot.row : -1;
        const dropCols = dropPreview ? dropPreview.cols : -1;
        const dropRows = dropPreview ? dropPreview.rows : -1;

        if (
          cached &&
          cached.x === node.position.x &&
          cached.y === node.position.y &&
          cached.nodeData === node.data &&
          cached.width === width &&
          cached.height === height &&
          cached.count === pageCount &&
          cached.selected === isSelected &&
          cached.highlighted === isHighlighted &&
          cached.dimmed === isDimmed &&
          cached.snapping === isSnapping &&
          cached.isStatic === isStatic &&
          cached.roles === roles &&
          cached.language === language &&
          cached.dropCol === dropCol &&
          cached.dropRow === dropRow &&
          cached.dropCols === dropCols &&
          cached.dropRows === dropRows
        ) {
          nextCache.set(node.id, cached);
          return cached.rfNode;
        }

        const rfNode: Node = {
          id: node.id,
          type: 'page_context',
          position: node.position,
          zIndex: 1,
          selected: isSelected,
          className: isSnapping ? 'is-snapping' : undefined,
          style: isSelected
            ? { width, height }
            : { width, height, ...CONTEXT_TRANSITION_STYLE },
          data: {
            nodeData: node.data,
            pageCount,
            roles,
            language,
            isStatic,
            highlighted: isHighlighted,
            dimmed: isDimmed,
            dropPreview,
          },
        };
        nextCache.set(node.id, {
          x: node.position.x,
          y: node.position.y,
          nodeData: node.data,
          width,
          height,
          count: pageCount,
          selected: isSelected,
          highlighted: isHighlighted,
          dimmed: isDimmed,
          snapping: isSnapping,
          isStatic,
          roles,
          language,
          resolvedUrl: undefined,
          contextPrefix: undefined,
          parentPageName: undefined,
          parentPrefixPath: undefined,
          hasDuplicateUrl: false,
          boundedContextName: undefined,
          resolvedPath: undefined,
          parentEndpointName: undefined,
          hasDuplicatePath: false,
          dropCol,
          dropRow,
          dropCols,
          dropRows,
          rfNode,
        });
        return rfNode;
      }

      if (node.type === 'bounded_context') {
        const childEndpoints = childEndpointsByCtxId.get(node.id) ?? [];
        const endpointCount = childEndpoints.length;
        let width = node.size?.width ?? MIN_CONTEXT_WIDTH;
        let height = node.size?.height ?? MIN_CONTEXT_HEIGHT;
        let dropPreview: DropPreviewSummary | null = null;

        if (
          dragPreview?.nodeType === 'endpoint' &&
          dragPreview.targetContextId === node.id &&
          dragPreview.previewContextSize &&
          dragPreview.previewGrid &&
          dragPreview.activeSlot
        ) {
          width = dragPreview.previewContextSize.width;
          height = dragPreview.previewContextSize.height;
          dropPreview = {
            activeSlot: dragPreview.activeSlot,
            cols: dragPreview.previewGrid.cols,
            rows: dragPreview.previewGrid.rows,
          };
        } else if (
          dragPreview?.nodeType === 'endpoint' &&
          dragPreview.targetContextId !== node.id &&
          childEndpoints.some((ep) => ep.id === dragPreview.nodeId)
        ) {
          const remaining = childEndpoints.filter((ep) => ep.id !== dragPreview.nodeId);
          const shrunk = computeDynamicContextSize(node, remaining);
          width = shrunk.width;
          height = shrunk.height;
        }

        const dropCol = dropPreview ? dropPreview.activeSlot.col : -1;
        const dropRow = dropPreview ? dropPreview.activeSlot.row : -1;
        const dropCols = dropPreview ? dropPreview.cols : -1;
        const dropRows = dropPreview ? dropPreview.rows : -1;

        if (
          cached &&
          cached.x === node.position.x &&
          cached.y === node.position.y &&
          cached.nodeData === node.data &&
          cached.width === width &&
          cached.height === height &&
          cached.count === endpointCount &&
          cached.selected === isSelected &&
          cached.highlighted === isHighlighted &&
          cached.dimmed === isDimmed &&
          cached.snapping === isSnapping &&
          cached.roles === roles &&
          cached.language === language &&
          cached.dropCol === dropCol &&
          cached.dropRow === dropRow &&
          cached.dropCols === dropCols &&
          cached.dropRows === dropRows
        ) {
          nextCache.set(node.id, cached);
          return cached.rfNode;
        }

        const rfNode: Node = {
          id: node.id,
          type: 'bounded_context',
          position: node.position,
          zIndex: 1,
          selected: isSelected,
          className: isSnapping ? 'is-snapping' : undefined,
          style: isSelected
            ? { width, height }
            : { width, height, ...CONTEXT_TRANSITION_STYLE },
          data: {
            nodeData: node.data,
            endpointCount,
            roles,
            language,
            highlighted: isHighlighted,
            dimmed: isDimmed,
            dropPreview,
          },
        };
        nextCache.set(node.id, {
          x: node.position.x,
          y: node.position.y,
          nodeData: node.data,
          width,
          height,
          count: endpointCount,
          selected: isSelected,
          highlighted: isHighlighted,
          dimmed: isDimmed,
          snapping: isSnapping,
          isStatic,
          roles,
          language,
          resolvedUrl: undefined,
          contextPrefix: undefined,
          parentPageName: undefined,
          parentPrefixPath: undefined,
          hasDuplicateUrl: false,
          boundedContextName: undefined,
          resolvedPath: undefined,
          parentEndpointName: undefined,
          hasDuplicatePath: false,
          dropCol,
          dropRow,
          dropCols,
          dropRows,
          rfNode,
        });
        return rfNode;
      }

      if (node.type === 'endpoint') {
        const epData = node.data as EndpointNodeData;
        const epRoute = endpointRouteMap.get(node.id);
        const resolvedPath = epRoute?.fullPath;
        const boundedContextName = epData.boundedContextId
          ? (contextMap.get(epData.boundedContextId) ?? null)
          : null;
        const parentPrefixPath = epRoute?.parentPrefixPath;
        const parentEndpointName = epRoute?.parentEndpointName ?? null;
        const hasDuplicatePath = resolvedPath
          ? duplicateEndpointPaths.has(resolvedPath) &&
            (duplicateEndpointPaths.get(resolvedPath)?.includes(node.id) ?? false)
          : false;

        if (
          cached &&
          cached.x === node.position.x &&
          cached.y === node.position.y &&
          cached.nodeData === epData &&
          cached.boundedContextName === boundedContextName &&
          cached.roles === roles &&
          cached.language === language &&
          cached.resolvedPath === resolvedPath &&
          cached.parentPrefixPath === parentPrefixPath &&
          cached.parentEndpointName === parentEndpointName &&
          cached.hasDuplicatePath === hasDuplicatePath &&
          cached.selected === isSelected &&
          cached.highlighted === isHighlighted &&
          cached.dimmed === isDimmed &&
          cached.snapping === isSnapping
        ) {
          nextCache.set(node.id, cached);
          return cached.rfNode;
        }

        const rfNode: Node = {
          id: node.id,
          type: 'endpoint',
          position: node.position,
          zIndex: 20,
          selected: isSelected,
          className: isSnapping ? 'is-snapping' : undefined,
          data: {
            nodeData: epData,
            boundedContextName,
            roles,
            language,
            resolvedPath,
            parentPrefixPath,
            parentEndpointName,
            hasDuplicatePath,
            highlighted: isHighlighted,
            dimmed: isDimmed,
          },
        };
        nextCache.set(node.id, {
          x: node.position.x,
          y: node.position.y,
          nodeData: epData,
          width: 0,
          height: 0,
          count: 0,
          selected: isSelected,
          highlighted: isHighlighted,
          dimmed: isDimmed,
          snapping: isSnapping,
          isStatic,
          roles,
          language,
          resolvedUrl: undefined,
          contextPrefix: undefined,
          parentPageName: undefined,
          parentPrefixPath,
          hasDuplicateUrl: false,
          boundedContextName,
          resolvedPath,
          parentEndpointName,
          hasDuplicatePath,
          dropCol: -1,
          dropRow: -1,
          dropCols: -1,
          dropRows: -1,
          rfNode,
        });
        return rfNode;
      }

      if (node.type === 'page') {
        const pageData = node.data as PageNodeData;
        const pageCtx = pageData.pageContextId
          ? pageContextMap.get(pageData.pageContextId)
          : undefined;
        const contextPrefix = pageCtx ? resolvePageContextPrefix(pageCtx.data) : null;
        const pageRoute = pageRouteMap.get(node.id);
        const resolvedUrl = pageRoute?.fullUrl ?? '/';
        const parentPageName = pageRoute?.parentPageName ?? null;
        const parentPrefixPath = pageRoute?.parentPrefixPath;
        const hasDuplicateUrl = duplicatePageUrls.has(resolvedUrl);

        if (
          cached &&
          cached.x === node.position.x &&
          cached.y === node.position.y &&
          cached.nodeData === pageData &&
          cached.roles === roles &&
          cached.language === language &&
          cached.resolvedUrl === resolvedUrl &&
          cached.contextPrefix === contextPrefix &&
          cached.parentPageName === parentPageName &&
          cached.parentPrefixPath === parentPrefixPath &&
          cached.hasDuplicateUrl === hasDuplicateUrl &&
          cached.isStatic === isStatic &&
          cached.selected === isSelected &&
          cached.highlighted === isHighlighted &&
          cached.dimmed === isDimmed &&
          cached.snapping === isSnapping
        ) {
          nextCache.set(node.id, cached);
          return cached.rfNode;
        }

        const rfNode: Node = {
          id: node.id,
          type: 'page',
          position: node.position,
          zIndex: 20,
          selected: isSelected,
          className: isSnapping ? 'is-snapping' : undefined,
          data: {
            nodeData: pageData,
            roles,
            language,
            resolvedUrl,
            contextPrefix,
            parentPageName,
            parentPrefixPath,
            hasDuplicateUrl,
            isStatic,
            highlighted: isHighlighted,
            dimmed: isDimmed,
          },
        };
        nextCache.set(node.id, {
          x: node.position.x,
          y: node.position.y,
          nodeData: pageData,
          width: 0,
          height: 0,
          count: 0,
          selected: isSelected,
          highlighted: isHighlighted,
          dimmed: isDimmed,
          snapping: isSnapping,
          isStatic,
          roles,
          language,
          resolvedUrl,
          contextPrefix,
          parentPageName,
          parentPrefixPath,
          hasDuplicateUrl,
          boundedContextName: undefined,
          resolvedPath: undefined,
          parentEndpointName: undefined,
          hasDuplicatePath: false,
          dropCol: -1,
          dropRow: -1,
          dropCols: -1,
          dropRows: -1,
          rfNode,
        });
        return rfNode;
      }

      if (
        cached &&
        cached.x === node.position.x &&
        cached.y === node.position.y &&
        cached.nodeData === node.data &&
        cached.roles === roles &&
        cached.language === language &&
        cached.isStatic === isStatic &&
        cached.selected === isSelected &&
        cached.highlighted === isHighlighted &&
        cached.dimmed === isDimmed &&
        cached.snapping === isSnapping
      ) {
        nextCache.set(node.id, cached);
        return cached.rfNode;
      }

      const rfNode: Node = {
        id: node.id,
        type: node.type,
        position: node.position,
        zIndex: 20,
        selected: isSelected,
        className: isSnapping ? 'is-snapping' : undefined,
        data: {
          nodeData: node.data,
          roles,
          language,
          isStatic,
          highlighted: isHighlighted,
          dimmed: isDimmed,
        },
      };
      nextCache.set(node.id, {
        x: node.position.x,
        y: node.position.y,
        nodeData: node.data,
        width: 0,
        height: 0,
        count: 0,
        selected: isSelected,
        highlighted: isHighlighted,
        dimmed: isDimmed,
        snapping: isSnapping,
        isStatic,
        roles,
        language,
        resolvedUrl: undefined,
        contextPrefix: undefined,
        parentPageName: undefined,
        parentPrefixPath: undefined,
        hasDuplicateUrl: false,
        boundedContextName: undefined,
        resolvedPath: undefined,
        parentEndpointName: undefined,
        hasDuplicatePath: false,
        dropCol: -1,
        dropRow: -1,
        dropCols: -1,
        dropRows: -1,
        rfNode,
      });
      return rfNode;
    });

    rfNodeCacheRef.current = nextCache;
    return result;
  }, [
    project,
    isStatic,
    selectedNodeIdSet,
    highlightedNodeIds,
    dragPreview,
    snappingNodeId,
    childEndpointsByCtxId,
  ]);

  const rfEdges: Edge[] = useMemo(() => {
    if (!project) {
      rfEdgeCacheRef.current.clear();
      return [];
    }
    const nodeMap = new Map(project.nodes.map((n) => [n.id, n]));
    const visibleEdges = isStatic
      ? project.edges.filter(
          (edge) =>
            edge.kind === 'page_to_page' || edge.kind === 'page_to_page_context',
        )
      : project.edges;

    const prevCache = rfEdgeCacheRef.current;
    const nextCache = new Map<string, CachedRfEdgeEntry>();
    const themeKey = theme === 'dark' ? 'dark' : 'light';
    const language = project.prd.language;
    const roles = project.prd.roles;
    const labelBgColor = EDGE_LABEL_BG_COLORS[themeKey];

    // Group edges sharing the same target handle to spread parallel routes cleanly.
    const incomingGroups = new Map<string, VcmEdge[]>();
    for (const edge of visibleEdges) {
      const targetHandle =
        edge.kind === 'page_to_page'
          ? 'page-in'
          : edge.kind === 'endpoint_to_endpoint' || edge.kind === 'page_to_endpoint'
            ? 'endpoint-in'
            : edge.kind === 'page_to_page_context'
              ? 'page-context-in'
              : edge.kind === 'page_to_context'
                ? 'context-in'
                : 'db-rel-in';
      const groupKey = `${edge.target}:${targetHandle}`;
      let group = incomingGroups.get(groupKey);
      if (!group) {
        group = [];
        incomingGroups.set(groupKey, group);
      }
      group.push(edge);
    }
    const laneOffsetByEdgeId = new Map<string, number>();
    for (const group of incomingGroups.values()) {
      if (group.length <= 1) continue;
      group.sort((a, b) => {
        const ay = nodeMap.get(a.source)?.position.y ?? 0;
        const by = nodeMap.get(b.source)?.position.y ?? 0;
        if (ay !== by) return ay - by;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      });
      for (let i = 0; i < group.length; i += 1) {
        const rawOffset = (i - (group.length - 1) / 2) * 18;
        laneOffsetByEdgeId.set(group[i].id, Math.max(-36, Math.min(36, rawOffset)));
      }
    }

    const result = visibleEdges.map((edge) => {
      const isSelected = selectedEdgeId === edge.id;
      const isHighlighted = highlightedEdgeIds ? highlightedEdgeIds.has(edge.id) : false;
      const isDimmed = highlightedEdgeIds ? !isHighlighted : false;
      const laneOffset = laneOffsetByEdgeId.get(edge.id) ?? 0;
      const cached = prevCache.get(edge.id);

      if (edge.kind === 'page_to_page') {
        const isChild = Boolean(edge.isChildRoute);
        const label =
          edge.label?.trim() ||
          (isChild
            ? language === 'id'
              ? 'Sub-halaman'
              : 'Child Route'
            : language === 'id'
              ? 'Navigasi'
              : 'Link');

        if (
          cached &&
          cached.rawEdge === edge &&
          cached.selected === isSelected &&
          cached.highlighted === isHighlighted &&
          cached.dimmed === isDimmed &&
          cached.theme === themeKey &&
          cached.language === language &&
          cached.label === label &&
          cached.laneOffset === laneOffset
        ) {
          nextCache.set(edge.id, cached);
          return cached.rfEdge;
        }

        const labelZIndex = isSelected || isHighlighted ? 16 : 11;
        const rfEdge: Edge = {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          sourceHandle: 'page-out',
          targetHandle: 'page-in',
          type: 'orthogonal',
          zIndex: isSelected || isHighlighted ? 15 : 10,
          interactionWidth: 24,
          selected: isSelected,
          data: {
            label,
            stroke: isChild ? '#0284c7' : '#0ea5e9',
            strokeDasharray: isChild ? '6 3' : undefined,
            strokeWidth: isSelected ? 3 : 2,
            opacity: isDimmed ? 0.2 : 1,
            labelColor: EDGE_LABEL_COLORS.page[themeKey],
            labelBgColor,
            laneOffset,
            labelZIndex,
          },
        };
        nextCache.set(edge.id, {
          rawEdge: edge,
          selected: isSelected,
          highlighted: isHighlighted,
          dimmed: isDimmed,
          theme: themeKey,
          language,
          label,
          mismatchReason: undefined,
          laneOffset,
          rfEdge,
        });
        return rfEdge;
      }

      if (edge.kind === 'endpoint_to_endpoint') {
        const label =
          edge.label?.trim() || (language === 'id' ? 'Sub-proses' : 'Sub-route');

        if (
          cached &&
          cached.rawEdge === edge &&
          cached.selected === isSelected &&
          cached.highlighted === isHighlighted &&
          cached.dimmed === isDimmed &&
          cached.theme === themeKey &&
          cached.language === language &&
          cached.label === label &&
          cached.laneOffset === laneOffset
        ) {
          nextCache.set(edge.id, cached);
          return cached.rfEdge;
        }

        const labelZIndex = isSelected || isHighlighted ? 16 : 11;
        const rfEdge: Edge = {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          sourceHandle: 'endpoint-out',
          targetHandle: 'endpoint-in',
          type: 'orthogonal',
          zIndex: isSelected || isHighlighted ? 15 : 10,
          interactionWidth: 24,
          selected: isSelected,
          data: {
            label,
            stroke: '#8b5cf6',
            strokeDasharray: '6 3',
            strokeWidth: isSelected ? 3 : 2,
            opacity: isDimmed ? 0.2 : 1,
            labelColor: EDGE_LABEL_COLORS.endpoint[themeKey],
            labelBgColor,
            laneOffset,
            labelZIndex,
          },
        };
        nextCache.set(edge.id, {
          rawEdge: edge,
          selected: isSelected,
          highlighted: isHighlighted,
          dimmed: isDimmed,
          theme: themeKey,
          language,
          label,
          mismatchReason: undefined,
          laneOffset,
          rfEdge,
        });
        return rfEdge;
      }

      if (edge.kind === 'page_to_page_context') {
        const label =
          edge.label?.trim() || (language === 'id' ? 'Masuk Area' : 'Enter Area');

        if (
          cached &&
          cached.rawEdge === edge &&
          cached.selected === isSelected &&
          cached.highlighted === isHighlighted &&
          cached.dimmed === isDimmed &&
          cached.theme === themeKey &&
          cached.language === language &&
          cached.label === label &&
          cached.laneOffset === laneOffset
        ) {
          nextCache.set(edge.id, cached);
          return cached.rfEdge;
        }

        const labelZIndex = isSelected || isHighlighted ? 16 : 11;
        const rfEdge: Edge = {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          sourceHandle: 'page-out',
          targetHandle: 'page-context-in',
          type: 'orthogonal',
          zIndex: isSelected || isHighlighted ? 15 : 10,
          interactionWidth: 24,
          selected: isSelected,
          data: {
            label,
            stroke: '#0ea5e9',
            strokeWidth: isSelected ? 3 : 2,
            opacity: isDimmed ? 0.2 : 1,
            labelColor: EDGE_LABEL_COLORS.page[themeKey],
            labelBgColor,
            laneOffset,
            labelZIndex,
          },
        };
        nextCache.set(edge.id, {
          rawEdge: edge,
          selected: isSelected,
          highlighted: isHighlighted,
          dimmed: isDimmed,
          theme: themeKey,
          language,
          label,
          mismatchReason: undefined,
          laneOffset,
          rfEdge,
        });
        return rfEdge;
      }

      if (edge.kind === 'page_to_endpoint') {
        const page = nodeMap.get(edge.source);
        const endpoint = nodeMap.get(edge.target);
        const mismatch =
          page?.type === 'page' && endpoint?.type === 'endpoint'
            ? checkRoleMismatch(
                (page.data as PageNodeData).access,
                (endpoint.data as EndpointNodeData).access,
                roles,
                language,
              )
            : { hasWarning: false };
        const mismatchReason = mismatch.hasWarning ? mismatch.reason : undefined;

        if (
          cached &&
          cached.rawEdge === edge &&
          cached.selected === isSelected &&
          cached.highlighted === isHighlighted &&
          cached.dimmed === isDimmed &&
          cached.mismatchReason === mismatchReason &&
          cached.laneOffset === laneOffset
        ) {
          nextCache.set(edge.id, cached);
          return cached.rfEdge;
        }

        const rfEdge: Edge = {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: 'slice',
          zIndex: isSelected || isHighlighted ? 15 : 10,
          selected: isSelected,
          data: {
            status: edge.status,
            mismatchReason,
            highlighted: isHighlighted,
            dimmed: isDimmed,
            laneOffset,
          },
        };
        nextCache.set(edge.id, {
          rawEdge: edge,
          selected: isSelected,
          highlighted: isHighlighted,
          dimmed: isDimmed,
          theme: themeKey,
          language,
          label: '',
          mismatchReason,
          laneOffset,
          rfEdge,
        });
        return rfEdge;
      }

      if (edge.kind === 'page_to_context') {
        const page = nodeMap.get(edge.source);
        const childEps = childEndpointsByCtxId.get(edge.target) ?? [];
        const mismatch =
          page?.type === 'page'
            ? checkContextRoleMismatch(
                (page.data as PageNodeData).access,
                childEps,
                roles,
                language,
              )
            : { hasWarning: false };
        const mismatchReason = mismatch.hasWarning ? mismatch.reason : undefined;

        if (
          cached &&
          cached.rawEdge === edge &&
          cached.selected === isSelected &&
          cached.highlighted === isHighlighted &&
          cached.dimmed === isDimmed &&
          cached.mismatchReason === mismatchReason &&
          cached.laneOffset === laneOffset
        ) {
          nextCache.set(edge.id, cached);
          return cached.rfEdge;
        }

        const rfEdge: Edge = {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          targetHandle: 'context-in',
          type: 'slice',
          zIndex: isSelected || isHighlighted ? 15 : 10,
          selected: isSelected,
          data: {
            status: edge.status,
            mismatchReason,
            highlighted: isHighlighted,
            dimmed: isDimmed,
            laneOffset,
          },
        };
        nextCache.set(edge.id, {
          rawEdge: edge,
          selected: isSelected,
          highlighted: isHighlighted,
          dimmed: isDimmed,
          theme: themeKey,
          language,
          label: '',
          mismatchReason,
          laneOffset,
          rfEdge,
        });
        return rfEdge;
      }

      const src = nodeMap.get(edge.source);
      const tgt = nodeMap.get(edge.target);
      const autoLabel =
        edge.sourceColumn && edge.targetColumn
          ? `${formatDbCardinalityTag(edge.cardinality)} · ${edge.sourceColumn} → ${edge.targetColumn}`
          : formatDbRelationSentence(
              src?.data.name ?? 'A',
              tgt?.data.name ?? 'B',
              edge.cardinality,
              language,
            );
      const label = edge.label?.trim() || autoLabel;

      if (
        cached &&
        cached.rawEdge === edge &&
        cached.selected === isSelected &&
        cached.highlighted === isHighlighted &&
        cached.dimmed === isDimmed &&
        cached.theme === themeKey &&
        cached.language === language &&
        cached.label === label &&
        cached.laneOffset === laneOffset
      ) {
        nextCache.set(edge.id, cached);
        return cached.rfEdge;
      }

      const labelZIndex = isSelected || isHighlighted ? 16 : 11;
      const rfEdge: Edge = {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle: 'db-rel-out',
        targetHandle: 'db-rel-in',
        type: 'orthogonal',
        zIndex: isSelected || isHighlighted ? 15 : 10,
        interactionWidth: 24,
        selected: isSelected,
        data: {
          label,
          stroke: '#14b8a6',
          strokeDasharray: '5 4',
          strokeWidth: isSelected ? 3 : 2,
          opacity: isDimmed ? 0.2 : 1,
          labelColor: EDGE_LABEL_COLORS.database[themeKey],
          labelBgColor,
          laneOffset,
          labelZIndex,
        },
      };
      nextCache.set(edge.id, {
        rawEdge: edge,
        selected: isSelected,
        highlighted: isHighlighted,
        dimmed: isDimmed,
        theme: themeKey,
        language,
        label,
        mismatchReason: undefined,
        laneOffset,
        rfEdge,
      });
      return rfEdge;
    });

    rfEdgeCacheRef.current = nextCache;
    return result;
  }, [project, isStatic, selectedEdgeId, highlightedEdgeIds, theme, childEndpointsByCtxId]);

  const routingObstacles = useMemo<ObstacleRect[]>(() => {
    if (isDraggingNode) {
      return prevObstaclesRef.current;
    }
    if (!project) {
      prevObstaclesRef.current = [];
      return [];
    }
    const sourceNodes = isStatic
      ? project.nodes.filter((n) => n.type === 'page' || n.type === 'page_context')
      : project.nodes;

    const next: ObstacleRect[] = sourceNodes.map((node) => {
      if (node.type === 'page') {
        return {
          id: node.id,
          x: node.position.x,
          y: node.position.y,
          width: NODE_DEFAULT_WIDTH,
          height: estimatePageCardHeight(node.data),
          isContainer: false,
          parentContextId: node.data.pageContextId ?? null,
        };
      }
      if (node.type === 'endpoint') {
        return {
          id: node.id,
          x: node.position.x,
          y: node.position.y,
          width: NODE_DEFAULT_WIDTH,
          height: ENDPOINT_HEIGHT,
          isContainer: false,
          parentContextId: node.data.boundedContextId ?? null,
        };
      }
      if (node.type === 'database') {
        const colCount = node.data.columns.length;
        return {
          id: node.id,
          x: node.position.x,
          y: node.position.y,
          width: 256,
          height: 112 + Math.min(5, colCount) * 22 + (colCount > 5 ? 18 : 0),
          isContainer: false,
          parentContextId: null,
        };
      }
      return {
        id: node.id,
        x: node.position.x,
        y: node.position.y,
        width: node.size?.width ?? MIN_CONTEXT_WIDTH,
        height: node.size?.height ?? MIN_CONTEXT_HEIGHT,
        isContainer: true,
        parentContextId: null,
      };
    });

    const prev = prevObstaclesRef.current;
    if (
      prev.length === next.length &&
      prev.every((p, i) => {
        const n = next[i];
        return (
          p.id === n.id &&
          p.x === n.x &&
          p.y === n.y &&
          p.width === n.width &&
          p.height === n.height &&
          p.isContainer === n.isContainer &&
          p.parentContextId === n.parentContextId
        );
      })
    ) {
      return prev;
    }

    prevObstaclesRef.current = next;
    return next;
  }, [project, isStatic, isDraggingNode]);

  const edgeRoutingValue = useMemo(
    () => ({ obstacles: routingObstacles, isDragging: isDraggingNode }),
    [routingObstacles, isDraggingNode],
  );

  const pendingDbMigration = useMemo(() => {
    if (!project || isStatic) {
      dbMigrationCacheRef.current = null;
      return null;
    }
    const dbDataRefs: unknown[] = [];
    for (const node of project.nodes) {
      if (node.type === 'database') dbDataRefs.push(node.data);
    }
    const dbEdgeRefs: VcmEdge[] = [];
    for (const edge of project.edges) {
      if (edge.kind === 'database_relation') dbEdgeRefs.push(edge);
    }
    const dbMigrations = project.dbMigrations;
    const engine = project.prd.databaseConfig?.engine;
    const hasDbTablesOrMigrations =
      dbDataRefs.length > 0 || (dbMigrations?.length ?? 0) > 0;

    if (!hasDbTablesOrMigrations) {
      dbMigrationCacheRef.current = null;
      return null;
    }

    const prev = dbMigrationCacheRef.current;
    if (
      prev &&
      prev.isStatic === isStatic &&
      prev.dbMigrations === dbMigrations &&
      prev.engine === engine &&
      prev.dbDataRefs.length === dbDataRefs.length &&
      prev.dbEdgeRefs.length === dbEdgeRefs.length &&
      prev.dbDataRefs.every((ref, idx) => ref === dbDataRefs[idx]) &&
      prev.dbEdgeRefs.every((ref, idx) => ref === dbEdgeRefs[idx])
    ) {
      return prev.value;
    }

    const value = computePendingDbMigration(project);
    dbMigrationCacheRef.current = {
      isStatic,
      dbMigrations,
      engine,
      dbDataRefs,
      dbEdgeRefs,
      value,
    };
    return value;
  }, [project, isStatic]);

  const handleNodeClick = useCallback(
    (e: React.MouseEvent, node: Node) => {
      setContextMenu(null);
      if (e.shiftKey) {
        toggleNodeSelection(node.id);
      } else {
        setSelection(node.id, null);
      }
    },
    [setSelection, toggleNodeSelection],
  );

  const handleEdgeClick = useCallback(
    (_e: React.MouseEvent, edge: Edge) => {
      setContextMenu(null);
      setSelection(null, edge.id);
    },
    [setSelection],
  );

  const handleMoveStart = useCallback(() => {
    setContextMenu(null);
  }, []);

  const handlePaneClick = useCallback(() => {
    setContextMenu(null);
    setSelection(null, null);
  }, [setSelection]);

  const zones = useMemo(
    () => computeZoneMetrics(project?.layout?.zoneWidths),
    [project?.layout?.zoneWidths],
  );

  const zoneHeight = useMemo(() => {
    if (!project || project.nodes.length === 0) return 2600;
    let maxBottom = 0;
    for (const node of project.nodes) {
      const h = node.size?.height ?? 200;
      const bottom = node.position.y + h + 600;
      if (bottom > maxBottom) maxBottom = bottom;
    }
    return Math.max(2600, maxBottom);
  }, [project]);

  if (!project) return null;

  const lang = project.prd.language;
  const hasSelection = Boolean(
    selectedNodeIds.length > 0 || selectedEdgeId || selectedSystemComponent,
  );
  const browserSystem = normalizeBrowserSystemConfig(project.browserSystem);
  const notifierSummary = formatBrowserNotifierSummary(browserSystem.notifier, lang);
  const authGateSummary = formatBrowserAuthGateSummary(project);

  const zoneDescriptors: ZoneDescriptor[] = isStatic
    ? [
        {
          key: 'browser',
          label: lang === 'id' ? zones.browser.labelId : zones.browser.labelEn,
        },
      ]
    : [
        {
          key: 'browser',
          label: lang === 'id' ? zones.browser.labelId : zones.browser.labelEn,
        },
        {
          key: 'server',
          label: lang === 'id' ? zones.server.labelId : zones.server.labelEn,
        },
        {
          key: 'database',
          label: lang === 'id' ? zones.database.labelId : zones.database.labelEn,
        },
      ];

  const handleStartZoneResize = (
    zoneKey: ZoneKey,
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = zones[zoneKey].width;
    const zoom = getZoom() || 1;

    const onPointerMove = (moveEvt: PointerEvent) => {
      const deltaCanvasX = (moveEvt.clientX - startX) / zoom;
      resizeZone(zoneKey, startWidth + deltaCanvasX);
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  const handleNodesChange = (changes: NodeChange[]) => {
    for (const change of changes) {
      if (change.type === 'position' && change.position) {
        updateNodePosition(change.id, change.position, {
          dragging: Boolean(change.dragging),
        });
      }
    }
  };

  const computeDragPreview = (rfNode: Node): DragPreviewState | null => {
    const storeNode = project.nodes.find((n) => n.id === rfNode.id);
    if (!storeNode) return null;

    if (storeNode.type === 'page') {
      const res = resolvePageDragTarget(
        storeNode.id,
        rfNode.position,
        storeNode.data.pageContextId ?? null,
        project.nodes,
      );
      return {
        nodeId: storeNode.id,
        nodeType: 'page',
        snapPosition: clampPositionToLayer('page', res.snapPosition, zones),
        width: rfNode.measured?.width ?? NODE_DEFAULT_WIDTH,
        height: rfNode.measured?.height ?? PAGE_SLOT_HEIGHT,
        targetContextId: res.targetContextId,
        previewContextSize: res.previewContextSize,
        previewGrid: res.previewGrid,
        activeSlot: res.activeSlot,
      };
    }

    if (storeNode.type === 'endpoint') {
      const res = resolveEndpointDragTarget(
        storeNode.id,
        rfNode.position,
        storeNode.data.boundedContextId,
        project.nodes,
      );
      return {
        nodeId: storeNode.id,
        nodeType: 'endpoint',
        snapPosition: clampPositionToLayer('endpoint', res.snapPosition, zones),
        width: rfNode.measured?.width ?? NODE_DEFAULT_WIDTH,
        height: rfNode.measured?.height ?? 136,
        targetContextId: res.targetContextId,
        previewContextSize: res.previewContextSize,
        previewGrid: res.previewGrid,
        activeSlot: res.activeSlot,
      };
    }

    const snapPosition = clampPositionToLayer(
      storeNode.type,
      snapToCanvasGrid(rfNode.position),
      zones,
    );
    const width =
      storeNode.type === 'bounded_context' || storeNode.type === 'page_context'
        ? (storeNode.size?.width ?? MIN_CONTEXT_WIDTH)
        : (rfNode.measured?.width ?? NODE_DEFAULT_WIDTH);
    const height =
      storeNode.type === 'bounded_context' || storeNode.type === 'page_context'
        ? (storeNode.size?.height ?? MIN_CONTEXT_HEIGHT)
        : (rfNode.measured?.height ?? 140);
    const isInvalidOverlap =
      storeNode.type === 'bounded_context' || storeNode.type === 'page_context'
        ? isContextOverlappingOther(
            storeNode.id,
            storeNode.type,
            snapPosition,
            { width, height },
            project.nodes,
            0,
          )
        : false;

    return {
      nodeId: storeNode.id,
      nodeType: storeNode.type,
      snapPosition,
      width,
      height,
      targetContextId: null,
      isInvalidOverlap,
    };
  };

  const handleNodeDragStart: OnNodeDrag = (_e, rfNode) => {
    hasDraggedRef.current = false;
    setIsDraggingNode(true);
    const storeNode = project.nodes.find((n) => n.id === rfNode.id);
    dragStartNodePosRef.current = {
      id: rfNode.id,
      x: storeNode?.position.x ?? rfNode.position.x,
      y: storeNode?.position.y ?? rfNode.position.y,
    };
    beginDragHistoryCapture();
    if (snapTimerRef.current) {
      clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
    setSnappingNodeId(null);
  };

  const handleNodeDrag: OnNodeDrag = (_e, rfNode) => {
    hasDraggedRef.current = true;
    const next = computeDragPreview(rfNode);
    setDragPreview((prev) => (isSameDragPreview(prev, next) ? prev : next));
  };

  const handleNodeDragStop: OnNodeDrag = (_e, rfNode) => {
    const didDrag = hasDraggedRef.current;
    const startPos = dragStartNodePosRef.current;
    hasDraggedRef.current = false;
    dragStartNodePosRef.current = null;
    setIsDraggingNode(false);
    setDragPreview(null);
    if (!didDrag) {
      clearDragHistoryCapture();
      return;
    }
    const finalTarget = computeDragPreview(rfNode);
    if (!finalTarget) {
      clearDragHistoryCapture();
      return;
    }
    if (
      finalTarget.isInvalidOverlap &&
      (finalTarget.nodeType === 'page_context' || finalTarget.nodeType === 'bounded_context')
    ) {
      clearDragHistoryCapture();
      if (startPos && startPos.id === rfNode.id) {
        updateNodePosition(rfNode.id, { x: startPos.x, y: startPos.y }, { dragging: true });
      }
      showToast('Konteks tidak bisa diletakkan di dalam konteks lain');
      return;
    }
    setSnappingNodeId(rfNode.id);
    if (snapTimerRef.current) {
      clearTimeout(snapTimerRef.current);
    }
    snapTimerRef.current = setTimeout(() => {
      setSnappingNodeId((curr) => (curr === rfNode.id ? null : curr));
      snapTimerRef.current = null;
    }, 190);
    commitNodeDrop(rfNode.id, finalTarget.snapPosition, finalTarget.targetContextId);
  };

  const handleConnect = (connection: Connection) => {
    if (!connection.source || !connection.target) return;
    const isReverseContainerDrag =
      connection.sourceHandle === 'page-context-in' ||
      connection.sourceHandle === 'context-in';
    const sourceId = isReverseContainerDrag ? connection.target : connection.source;
    const targetId = isReverseContainerDrag ? connection.source : connection.target;
    const res = connectNodes(sourceId, targetId);
    if (!res.ok && res.reason) {
      showToast(res.reason);
    }
  };

  const handleEdgeContextMenu = (e: React.MouseEvent, edge: Edge) => {
    e.preventDefault();
    const srcName = project.nodes.find((n) => n.id === edge.source)?.data.name ?? 'Asal';
    const tgtName = project.nodes.find((n) => n.id === edge.target)?.data.name ?? 'Tujuan';
    const storeEdge = project.edges.find((item) => item.id === edge.id);

    let promptText: string | undefined;
    let promptLabel: string | undefined;
    if (
      storeEdge?.kind === 'page_to_page' ||
      storeEdge?.kind === 'page_to_page_context'
    ) {
      promptText = generatePageNavigationPrompt(project, edge.id);
      promptLabel = 'Salin Prompt Alur Halaman';
    } else if (
      storeEdge?.kind === 'page_to_endpoint' ||
      storeEdge?.kind === 'page_to_context'
    ) {
      promptText = generateFeatureSlicePrompt(project, edge.id);
      promptLabel = 'Salin Prompt Fitur';
    }

    setSelection(null, edge.id);
    setContextMenu({
      kind: 'edge',
      id: edge.id,
      x: Math.min(e.clientX, window.innerWidth - 230),
      y: Math.min(e.clientY, window.innerHeight - 165),
      title: `${srcName} → ${tgtName}`,
      deleteLabel: 'Hapus Garis',
      promptText,
      promptLabel,
    });
  };

  const handleNodeContextMenu = (e: React.MouseEvent, node: Node) => {
    e.preventDefault();
    const storeNode = project.nodes.find((n) => n.id === node.id);
    const nodeName = storeNode?.data.name ?? 'Elemen';

    let promptText: string | undefined;
    let promptLabel: string | undefined;
    if (storeNode?.type === 'page') {
      promptText = generateBuildPagePrompt(project, node.id);
      promptLabel = 'Salin Prompt Build Halaman';
    } else if (storeNode?.type === 'page_context') {
      promptText = generateBuildPageContextPrompt(project, node.id);
      promptLabel = 'Salin Prompt Grup Halaman';
    } else if (storeNode?.type === 'bounded_context') {
      promptText = generateBuildServerContextPrompt(project, node.id);
      promptLabel = 'Salin Prompt Grup Server';
    } else if (storeNode?.type === 'endpoint') {
      promptText = generateBuildEndpointPrompt(project, node.id);
      promptLabel = 'Salin Prompt Proses Server';
    }

    setSelection(node.id, null);
    setContextMenu({
      kind: 'node',
      id: node.id,
      x: Math.min(e.clientX, window.innerWidth - 230),
      y: Math.min(e.clientY, window.innerHeight - 165),
      title: nodeName,
      deleteLabel: storeNode ? NODE_DELETE_LABELS[storeNode.type] : 'Hapus Elemen',
      promptText,
      promptLabel,
    });
  };

  return (
    <div className="flex h-full w-full overflow-hidden">
      <div className="flex h-full min-w-0 flex-1 flex-col bg-background">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="hidden text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:inline">
              Tambah:
            </span>
            <AddNodeButton type="page" onClick={() => addNode('page')} />
            <AddNodeButton type="page_context" onClick={() => addNode('page_context')} />
            {!isStatic && (
              <>
                <AddNodeButton type="endpoint" onClick={() => addNode('endpoint')} />
                <AddNodeButton
                  type="bounded_context"
                  onClick={() => addNode('bounded_context')}
                />
                <AddNodeButton type="database" onClick={() => addNode('database')} />
              </>
            )}
          </div>
          {isStatic ? (
            <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300">
              Mode Static · 1 Layer
            </span>
          ) : (
            pendingDbMigration && (
              <button
                type="button"
                onClick={() => setDbMigrationOpen(true)}
                title="Kelola status migrasi database Prisma (Applied vs Pending)"
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  pendingDbMigration.hasChanges
                    ? 'border-amber-500/45 bg-amber-500/10 text-amber-900 hover:bg-amber-500/15 dark:text-amber-200'
                    : 'border-border bg-background text-muted-foreground hover:border-ring hover:text-foreground'
                }`}
              >
                <Database className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {pendingDbMigration.hasChanges
                    ? `Migrasi DB (${pendingDbMigration.suggestedMigrationId} Pending)`
                    : 'Migrasi DB (Sinkron)'}
                </span>
              </button>
            )
          )}
        </div>

        <div className="relative min-h-0 flex-1 overflow-hidden">
          {rfNodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-6">
              <div className="pointer-events-auto max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-xl">
                <p className="text-sm font-semibold text-foreground">Kanvas masih kosong</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {isStatic
                    ? 'Mode Static (HTML + CSS + JS) aktif. Tambahkan Halaman untuk mulai merancang tampilan dan prompt statis.'
                    : 'Mulai rancang alur aplikasi dari kiri ke kanan: buat Halaman, Proses Server, dan Tabel Data.'}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <AddNodeButton type="page" onClick={() => addNode('page')} />
                  <AddNodeButton
                    type="page_context"
                    onClick={() => addNode('page_context')}
                  />
                  {!isStatic && (
                    <>
                      <AddNodeButton type="endpoint" onClick={() => addNode('endpoint')} />
                      <AddNodeButton type="database" onClick={() => addNode('database')} />
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {rfNodes.length > 0 && !hasSelection && (
            <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-[11px] text-muted-foreground shadow sm:flex">
              <span>
                {isStatic
                  ? 'Klik halaman atau garis untuk buka Panel Properti'
                  : 'Klik elemen atau garis untuk buka Panel Properti'}
              </span>
              <span className="opacity-40">•</span>
              <span>Shift+Klik pilih banyak</span>
              <span className="opacity-40">•</span>
              <span>Klik kanan untuk menu</span>
              <span className="opacity-40">•</span>
              <span>Del untuk hapus</span>
              <span className="opacity-40">•</span>
              <span>Esc batal pilih</span>
            </div>
          )}

          <StickyZoneHeaders
            descriptors={zoneDescriptors}
            zones={zones}
            onStartResize={handleStartZoneResize}
            onAddNode={addNode}
          />

          {!isStatic && (
            <div
              aria-label="Komponen sistem wajib layer Browser"
              className="pointer-events-none absolute top-12 left-3 z-20 flex flex-wrap items-center gap-2 select-none"
            >
              <button
                type="button"
                onClick={() => setNotifierModalOpen(true)}
                title="Klik untuk membuka preview kondisi Notifier API dan prompt AI kustom desain"
                className="pointer-events-auto flex max-w-[205px] cursor-pointer items-center gap-2 rounded-lg border border-sky-500/35 bg-card/95 px-2.5 py-1.5 text-left shadow-sm backdrop-blur-[2px] transition-colors hover:border-sky-500/70 hover:bg-sky-500/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-sky-500/12 text-sky-700 dark:text-sky-300">
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[11px] font-semibold leading-tight text-foreground">
                    Notifier API
                  </span>
                  <span className="block truncate text-[10px] leading-tight text-muted-foreground">
                    {notifierSummary}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedSystemComponent('auth_gate')}
                aria-pressed={selectedSystemComponent === 'auth_gate'}
                title="Klik untuk mengatur halaman Gate (Login) dan auto-redirect berdasarkan Role"
                className={`pointer-events-auto flex max-w-[215px] cursor-pointer items-center gap-2 rounded-lg border bg-card/95 px-2.5 py-1.5 text-left shadow-sm backdrop-blur-[2px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  selectedSystemComponent === 'auth_gate'
                    ? 'border-amber-500 ring-2 ring-amber-500/30'
                    : authGateSummary.needsGateWarning
                      ? 'border-amber-500/55 hover:border-amber-500'
                      : 'border-border hover:border-amber-500/60 hover:bg-amber-500/[0.05]'
                }`}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[11px] font-semibold leading-tight text-foreground">
                    Auth Gate
                  </span>
                  <span
                    className={`block truncate text-[10px] leading-tight ${
                      authGateSummary.needsGateWarning
                        ? 'font-medium text-amber-700 dark:text-amber-300'
                        : 'text-muted-foreground'
                    }`}
                  >
                    {authGateSummary.label}
                  </span>
                </span>
              </button>
            </div>
          )}

          <EdgeRoutingContext.Provider value={edgeRoutingValue}>
            <ReactFlow
            nodes={rfNodes}
            edges={rfEdges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            connectionMode={ConnectionMode.Loose}
            elevateNodesOnSelect={false}
            fitView
            fitViewOptions={FIT_VIEW_OPTIONS}
            minZoom={0.35}
            maxZoom={1.6}
            onNodesChange={handleNodesChange}
            onNodeDragStart={handleNodeDragStart}
            onNodeDrag={handleNodeDrag}
            onNodeDragStop={handleNodeDragStop}
            onConnect={handleConnect}
            onNodeClick={handleNodeClick}
            onEdgeClick={handleEdgeClick}
            onNodeContextMenu={handleNodeContextMenu}
            onEdgeContextMenu={handleEdgeContextMenu}
            onMoveStart={handleMoveStart}
            onPaneClick={handlePaneClick}
            proOptions={PRO_OPTIONS}
          >
            <ViewportPortal>
              <div className="pointer-events-none flex select-none" style={{ zIndex: 0 }}>
                {zoneDescriptors.map((item) => {
                  const metric = zones[item.key];
                  const visual = ZONE_VISUALS[item.key];
                  return (
                    <div
                      key={item.key}
                      style={{
                        position: 'absolute',
                        left: metric.minX - 10,
                        top: -20000,
                        width: metric.width,
                        height: Math.max(45000, zoneHeight + 25000),
                      }}
                      className={visual.laneClass}
                    >
                      <div
                        role="separator"
                        aria-orientation="vertical"
                        title="Seret untuk memperlebar atau mempersempit layer"
                        onPointerDown={(e) => handleStartZoneResize(item.key, e)}
                        onMouseDown={(e) => e.stopPropagation()}
                        className="nopan nodrag group pointer-events-auto absolute top-0 right-[-7px] z-30 flex h-full w-3.5 cursor-col-resize items-stretch justify-center"
                      >
                        <div className={`h-full w-1 rounded-full bg-transparent transition ${visual.resizeHoverClass}`} />
                      </div>
                    </div>
                  );
                })}
              </div>
              {dragPreview && !dragPreview.targetContextId && (
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    transform: `translate3d(${dragPreview.snapPosition.x}px, ${dragPreview.snapPosition.y}px, 0)`,
                    width: dragPreview.width,
                    height: dragPreview.height,
                    zIndex: 25,
                  }}
                  className={`pointer-events-none flex items-center justify-center rounded-2xl border-2 border-dashed shadow-sm transition-transform duration-150 ease-out will-change-transform select-none ${
                    dragPreview.isInvalidOverlap
                      ? 'border-rose-500/85 bg-rose-500/12'
                      : GHOST_PREVIEW_CLASSES[dragPreview.nodeType].box
                  }`}
                >
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold shadow-sm ${
                      dragPreview.isInvalidOverlap
                        ? 'bg-rose-600 text-white'
                        : GHOST_PREVIEW_CLASSES[dragPreview.nodeType].pill
                    }`}
                  >
                    {dragPreview.isInvalidOverlap
                      ? 'Tidak bisa di dalam konteks lain'
                      : 'Lepas di sini'}
                  </span>
                </div>
              )}
            </ViewportPortal>

            <Background
              variant={BackgroundVariant.Dots}
              gap={24}
              size={1}
              color={theme === 'dark' ? '#27272a' : '#d4d4d8'}
            />
            <Controls />
            <MiniMap
              pannable
              zoomable
              nodeColor={getMiniMapNodeColor}
            />
            </ReactFlow>
          </EdgeRoutingContext.Provider>
        </div>
      </div>

      {hasSelection && <InspectorPanel />}

      {dbMigrationOpen && (
        <DbMigrationModal open={dbMigrationOpen} onClose={() => setDbMigrationOpen(false)} />
      )}

      {notifierModalOpen && (
        <BrowserNotifierModal
          open={notifierModalOpen}
          onClose={() => setNotifierModalOpen(false)}
        />
      )}

      {contextMenu && (
        <div
          role="menu"
          aria-label={`Menu aksi untuk ${contextMenu.title}`}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed z-50 min-w-[190px] max-w-[240px] rounded-xl border border-border bg-popover p-1.5 text-xs text-popover-foreground shadow-xl"
        >
          <div className="truncate border-b border-border px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground">
            {contextMenu.title}
          </div>
          <div className="mt-1 space-y-0.5">
            {contextMenu.promptText && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const text = contextMenu.promptText;
                  setContextMenu(null);
                  if (text) {
                    void window.vcmApi.copyText(text);
                    showToast('Prompt tersalin ke clipboard');
                  }
                }}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-medium text-sky-700 transition hover:bg-sky-500/10 dark:text-sky-300"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{contextMenu.promptLabel ?? 'Salin Prompt'}</span>
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                if (contextMenu.kind === 'edge') {
                  setSelection(null, contextMenu.id);
                } else {
                  setSelection(contextMenu.id, null);
                }
                setContextMenu(null);
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-medium text-foreground transition hover:bg-accent"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              <span>Buka Properti</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const { kind, id, title, deleteLabel } = contextMenu;
                setContextMenu(null);
                requestDelete({
                  title: `${deleteLabel} "${title}"?`,
                  description:
                    kind === 'edge'
                      ? 'Hubungan antar elemen pada garis ini akan dilepas.'
                      : 'Elemen ini beserta garis penghubungnya akan dihapus dari kanvas.',
                  confirmLabel: 'Ya, Hapus',
                  onConfirm: async () => {
                    if (kind === 'edge') {
                      deleteEdge(id);
                      showToast('Garis dihapus');
                    } else {
                      await deleteNode(id);
                      showToast('Elemen dihapus');
                    }
                  },
                });
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-medium text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{contextMenu.deleteLabel}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function CanvasWorkspace() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  );
}
