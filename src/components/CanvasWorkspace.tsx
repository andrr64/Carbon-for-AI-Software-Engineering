import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
  ViewportPortal,
  type Connection,
  type Edge,
  type Node,
  type NodeChange,
  type OnNodeDrag,
} from '@xyflow/react';
import {
  Database,
  GripVertical,
  Monitor,
  Plus,
  Server,
  type LucideIcon,
} from 'lucide-react';
import {
  MIN_CONTEXT_HEIGHT,
  MIN_CONTEXT_WIDTH,
  NODE_DEFAULT_WIDTH,
  computeDynamicContextSize,
  resolveEndpointDragTarget,
  snapToCanvasGrid,
} from '../shared/canvasGrid';
import type {
  BoundedContextNodeData,
  EndpointNodeData,
  PageNodeData,
  VcmNodeType,
} from '../shared/types';
import {
  checkContextRoleMismatch,
  checkRoleMismatch,
  formatDbRelationSentence,
  resolveVerticalSlice,
} from '../shared/validation';
import {
  clampPositionToLayer,
  computeZoneMetrics,
  useProjectStore,
  type ZoneKey,
  type ZoneMetric,
} from '../store/useProjectStore';
import { useThemeStore } from '../store/useThemeStore';
import { SliceEdge } from './edges/SliceEdge';
import { InspectorPanel } from './inspector/InspectorPanel';
import { BoundedContextNode } from './nodes/BoundedContextNode';
import { DatabaseNode } from './nodes/DatabaseNode';
import { EndpointNode } from './nodes/EndpointNode';
import { PageNode } from './nodes/PageNode';

const nodeTypes = {
  page: PageNode,
  bounded_context: BoundedContextNode,
  endpoint: EndpointNode,
  database: DatabaseNode,
};

const edgeTypes = {
  slice: SliceEdge,
};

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
      'border-sky-300/80 bg-sky-100/95 text-sky-950 dark:border-sky-800/70 dark:bg-sky-950/90 dark:text-sky-100',
    iconClass: 'text-sky-600 dark:text-sky-400',
    resizeHoverClass: 'group-hover:bg-sky-500/70 dark:group-hover:bg-sky-400/70',
    Icon: Monitor,
  },
  server: {
    laneClass:
      'border-x border-violet-500/25 bg-violet-500/[0.09] dark:border-violet-400/20 dark:bg-violet-500/[0.09]',
    headerClass:
      'border-violet-300/80 bg-violet-100/95 text-violet-950 dark:border-violet-800/70 dark:bg-violet-950/90 dark:text-violet-100',
    iconClass: 'text-violet-600 dark:text-violet-400',
    resizeHoverClass: 'group-hover:bg-violet-500/70 dark:group-hover:bg-violet-400/70',
    Icon: Server,
  },
  database: {
    laneClass:
      'border-x border-emerald-500/25 bg-emerald-500/[0.09] dark:border-emerald-400/20 dark:bg-emerald-500/[0.09]',
    headerClass:
      'border-emerald-300/80 bg-emerald-100/95 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/90 dark:text-emerald-100',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    resizeHoverClass: 'group-hover:bg-emerald-500/70 dark:group-hover:bg-emerald-400/70',
    Icon: Database,
  },
};

interface ZoneDescriptor {
  key: ZoneKey;
  label: string;
}

interface StickyZoneHeadersProps {
  descriptors: ZoneDescriptor[];
  zones: Record<ZoneKey, ZoneMetric>;
  onStartResize: (zoneKey: ZoneKey, e: React.PointerEvent<HTMLDivElement>) => void;
}

function StickyZoneHeaders({
  descriptors,
  zones,
  onStartResize,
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
          const scaledWidth = metric.width * zoom;
          const showWidthHandle = scaledWidth >= 150;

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
              className={`flex items-center justify-between border-x border-b px-3.5 backdrop-blur-sm ${visual.headerClass}`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <Icon className={`h-3.5 w-3.5 shrink-0 ${visual.iconClass}`} />
                <span className="truncate text-xs font-semibold tracking-wide">
                  {item.label}
                </span>
              </span>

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
}

const GHOST_PREVIEW_CLASSES: Record<VcmNodeType, { box: string; pill: string }> = {
  page: {
    box: 'border-sky-500/80 bg-sky-500/12',
    pill: 'bg-sky-600/90 text-white',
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

function CanvasInner() {
  const { getZoom } = useReactFlow();
  const theme = useThemeStore((s) => s.theme);
  const [dragPreview, setDragPreview] = useState<DragPreviewState | null>(null);
  const hasDraggedRef = useRef(false);
  const {
    project,
    selectedNodeId,
    selectedEdgeId,
    setSelection,
    addNode,
    resizeZone,
    updateNodePosition,
    commitNodeDrop,
    deleteNode,
    deleteEdge,
    connectNodes,
    showToast,
  } = useProjectStore();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;
      if (e.key === 'Escape') {
        if (selectedNodeId || selectedEdgeId) {
          setSelection(null, null);
        }
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedNodeId) {
          e.preventDefault();
          void deleteNode(selectedNodeId);
        } else if (selectedEdgeId) {
          e.preventDefault();
          deleteEdge(selectedEdgeId);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedNodeId, selectedEdgeId, setSelection, deleteNode, deleteEdge]);

  const activeSlice = useMemo(() => {
    if (!project || !selectedEdgeId) return null;
    return resolveVerticalSlice(project, selectedEdgeId);
  }, [project, selectedEdgeId]);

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

  const rfNodes: Node[] = useMemo(() => {
    if (!project) return [];
    const contextMap = new Map(
      project.nodes
        .filter((n) => n.type === 'bounded_context')
        .map((n) => [n.id, (n.data as BoundedContextNodeData).name]),
    );

    const sorted = [...project.nodes].sort((a, b) => {
      if (a.type === 'bounded_context' && b.type !== 'bounded_context') return -1;
      if (a.type !== 'bounded_context' && b.type === 'bounded_context') return 1;
      return 0;
    });

    return sorted.map((node) => {
      const isHighlighted = highlightedNodeIds ? highlightedNodeIds.has(node.id) : false;
      const isDimmed = highlightedNodeIds ? !isHighlighted : false;

      if (node.type === 'bounded_context') {
        const childEndpoints = project.nodes.filter(
          (n) => n.type === 'endpoint' && n.data.boundedContextId === node.id,
        );
        const endpointCount = childEndpoints.length;
        let width = node.size?.width ?? MIN_CONTEXT_WIDTH;
        let height = node.size?.height ?? MIN_CONTEXT_HEIGHT;
        let dropPreview: {
          activeSlot: { col: number; row: number };
          cols: number;
          rows: number;
        } | null = null;

        if (
          dragPreview?.targetContextId === node.id &&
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

        return {
          id: node.id,
          type: 'bounded_context',
          position: node.position,
          zIndex: 0,
          selected: selectedNodeId === node.id,
          style: {
            width,
            height,
            ...(selectedNodeId === node.id
              ? {}
              : { transition: 'width 150ms ease, height 150ms ease' }),
          },
          data: {
            nodeData: node.data,
            endpointCount,
            highlighted: isHighlighted,
            dimmed: isDimmed,
            dropPreview,
          },
        };
      }

      if (node.type === 'endpoint') {
        const epData = node.data as EndpointNodeData;
        return {
          id: node.id,
          type: 'endpoint',
          position: node.position,
          zIndex: 20,
          selected: selectedNodeId === node.id,
          data: {
            nodeData: epData,
            boundedContextName: epData.boundedContextId
              ? (contextMap.get(epData.boundedContextId) ?? null)
              : null,
            roles: project.prd.roles,
            language: project.prd.language,
            highlighted: isHighlighted,
            dimmed: isDimmed,
          },
        };
      }

      return {
        id: node.id,
        type: node.type,
        position: node.position,
        zIndex: 20,
        selected: selectedNodeId === node.id,
        data: {
          nodeData: node.data,
          roles: project.prd.roles,
          language: project.prd.language,
          highlighted: isHighlighted,
          dimmed: isDimmed,
        },
      };
    });
  }, [project, selectedNodeId, highlightedNodeIds, dragPreview]);

  const rfEdges: Edge[] = useMemo(() => {
    if (!project) return [];
    const nodeMap = new Map(project.nodes.map((n) => [n.id, n]));

    return project.edges.map((edge) => {
      const isHighlighted = highlightedEdgeIds ? highlightedEdgeIds.has(edge.id) : false;
      const isDimmed = highlightedEdgeIds ? !isHighlighted : false;

      if (edge.kind === 'page_to_endpoint') {
        const page = nodeMap.get(edge.source);
        const endpoint = nodeMap.get(edge.target);
        const mismatch =
          page?.type === 'page' && endpoint?.type === 'endpoint'
            ? checkRoleMismatch(
                (page.data as PageNodeData).access,
                (endpoint.data as EndpointNodeData).access,
                project.prd.roles,
                project.prd.language,
              )
            : { hasWarning: false };

        return {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: 'slice',
          selected: selectedEdgeId === edge.id,
          data: {
            status: edge.status,
            mismatchReason: mismatch.hasWarning ? mismatch.reason : undefined,
            highlighted: isHighlighted,
            dimmed: isDimmed,
          },
        };
      }

      if (edge.kind === 'page_to_context') {
        const page = nodeMap.get(edge.source);
        const childEps = project.nodes.filter(
          (n): n is Extract<typeof n, { type: 'endpoint' }> =>
            n.type === 'endpoint' && n.data.boundedContextId === edge.target,
        );
        const mismatch =
          page?.type === 'page'
            ? checkContextRoleMismatch(
                (page.data as PageNodeData).access,
                childEps,
                project.prd.roles,
                project.prd.language,
              )
            : { hasWarning: false };

        return {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          targetHandle: 'context-in',
          type: 'slice',
          selected: selectedEdgeId === edge.id,
          data: {
            status: edge.status,
            mismatchReason: mismatch.hasWarning ? mismatch.reason : undefined,
            highlighted: isHighlighted,
            dimmed: isDimmed,
          },
        };
      }

      const src = nodeMap.get(edge.source);
      const tgt = nodeMap.get(edge.target);
      const label =
        edge.label?.trim() ||
        formatDbRelationSentence(
          src?.data.name ?? 'A',
          tgt?.data.name ?? 'B',
          edge.cardinality,
          project.prd.language,
        );

      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle: 'db-rel-out',
        targetHandle: 'db-rel-in',
        selected: selectedEdgeId === edge.id,
        label,
        labelStyle: {
          fill: theme === 'dark' ? '#99f6e4' : '#0f766e',
          fontSize: 11,
          fontWeight: 600,
        },
        labelBgStyle: {
          fill: theme === 'dark' ? '#18181b' : '#ffffff',
          fillOpacity: 0.94,
        },
        style: {
          stroke: '#14b8a6',
          strokeDasharray: '5 4',
          strokeWidth: selectedEdgeId === edge.id ? 3 : 2,
          opacity: isDimmed ? 0.2 : 1,
        },
      };
    });
  }, [project, selectedEdgeId, highlightedEdgeIds, theme]);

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
  const hasSelection = Boolean(selectedNodeId || selectedEdgeId);

  const zoneDescriptors: ZoneDescriptor[] = [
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
      storeNode.type === 'bounded_context'
        ? (storeNode.size?.width ?? MIN_CONTEXT_WIDTH)
        : (rfNode.measured?.width ?? NODE_DEFAULT_WIDTH);
    const height =
      storeNode.type === 'bounded_context'
        ? (storeNode.size?.height ?? MIN_CONTEXT_HEIGHT)
        : (rfNode.measured?.height ?? 140);

    return {
      nodeId: storeNode.id,
      nodeType: storeNode.type,
      snapPosition,
      width,
      height,
      targetContextId: null,
    };
  };

  const handleNodeDragStart = () => {
    hasDraggedRef.current = false;
  };

  const handleNodeDrag: OnNodeDrag = (_e, rfNode) => {
    hasDraggedRef.current = true;
    setDragPreview(computeDragPreview(rfNode));
  };

  const handleNodeDragStop: OnNodeDrag = (_e, rfNode) => {
    const didDrag = hasDraggedRef.current;
    hasDraggedRef.current = false;
    setDragPreview(null);
    if (!didDrag) return;
    const finalTarget = computeDragPreview(rfNode);
    if (!finalTarget) return;
    commitNodeDrop(rfNode.id, finalTarget.snapPosition, finalTarget.targetContextId);
  };

  const handleConnect = (connection: Connection) => {
    if (!connection.source || !connection.target) return;
    const res = connectNodes(connection.source, connection.target);
    if (!res.ok && res.reason) {
      showToast(res.reason);
    }
  };

  return (
    <div className="flex h-full w-full overflow-hidden">
      <div className="flex h-full min-w-0 flex-1 flex-col bg-background">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-card/95 px-4 py-2">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => addNode('page')}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-foreground transition hover:bg-accent"
            >
              <span className="h-2 w-2 rounded-full bg-sky-500 dark:bg-sky-400" />
              <Plus className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Page</span>
            </button>
            <button
              type="button"
              onClick={() => addNode('bounded_context')}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-foreground transition hover:bg-accent"
            >
              <span className="h-2 w-2 rounded-full bg-indigo-500 dark:bg-indigo-400" />
              <Plus className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Bounded Context</span>
            </button>
            <button
              type="button"
              onClick={() => addNode('endpoint')}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-foreground transition hover:bg-accent"
            >
              <span className="h-2 w-2 rounded-full bg-violet-500 dark:bg-violet-400" />
              <Plus className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Endpoint</span>
            </button>
            <button
              type="button"
              onClick={() => addNode('database')}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-foreground transition hover:bg-accent"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500 dark:bg-emerald-400" />
              <Plus className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Database</span>
            </button>
          </div>
        </div>

        <div className="relative min-h-0 flex-1 overflow-hidden">
          {project.nodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-6">
              <div className="pointer-events-auto max-w-md rounded-2xl border border-border bg-card/95 p-6 text-center shadow-xl backdrop-blur">
                <p className="text-sm font-semibold text-foreground">Kanvas masih kosong</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Mulai rancang alur aplikasi dari kiri ke kanan: buat halaman Browser, Endpoint Server, dan tabel Database.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => addNode('page')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-secondary px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
                  >
                    <Monitor className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
                    <span>+ Page</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addNode('endpoint')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-secondary px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
                  >
                    <Server className="h-3.5 w-3.5 text-violet-500 dark:text-violet-400" />
                    <span>+ Endpoint</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addNode('database')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-secondary px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
                  >
                    <Database className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400" />
                    <span>+ Database</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {project.nodes.length > 0 && !hasSelection && (
            <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-card/95 px-3.5 py-1.5 text-[11px] text-muted-foreground shadow backdrop-blur sm:flex">
              <span>Klik kotak atau garis untuk buka Panel Properti</span>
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
          />

          <ReactFlow
            nodes={rfNodes}
            edges={rfEdges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            connectionMode={ConnectionMode.Loose}
            elevateNodesOnSelect={false}
            fitView
            fitViewOptions={{ padding: 0.16 }}
            minZoom={0.35}
            maxZoom={1.6}
            onNodesChange={handleNodesChange}
            onNodeDragStart={handleNodeDragStart}
            onNodeDrag={handleNodeDrag}
            onNodeDragStop={handleNodeDragStop}
            onConnect={handleConnect}
            onNodeClick={(_e, node) => setSelection(node.id, null)}
            onEdgeClick={(_e, edge) => setSelection(null, edge.id)}
            onPaneClick={() => setSelection(null, null)}
            proOptions={{ hideAttribution: true }}
          >
            <ViewportPortal>
              <div className="pointer-events-none flex select-none">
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
                    left: dragPreview.snapPosition.x,
                    top: dragPreview.snapPosition.y,
                    width: dragPreview.width,
                    height: dragPreview.height,
                  }}
                  className={`pointer-events-none flex items-center justify-center rounded-2xl border-2 border-dashed shadow-sm transition-all duration-75 select-none ${
                    GHOST_PREVIEW_CLASSES[dragPreview.nodeType].box
                  }`}
                >
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold shadow-sm ${
                      GHOST_PREVIEW_CLASSES[dragPreview.nodeType].pill
                    }`}
                  >
                    Lepas di sini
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
              nodeColor={(n) => {
                if (n.type === 'page') return '#38bdf8';
                if (n.type === 'bounded_context') return '#6366f1';
                if (n.type === 'endpoint') return '#a78bfa';
                return '#34d399';
              }}
            />
          </ReactFlow>
        </div>
      </div>

      {hasSelection && <InspectorPanel />}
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
