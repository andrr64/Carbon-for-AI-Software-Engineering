import { useEffect, useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  ViewportPortal,
  type Connection,
  type Edge,
  type Node,
  type NodeChange,
} from '@xyflow/react';
import { Database, GripVertical, Monitor, Plus, Server } from 'lucide-react';
import type {
  BoundedContextNodeData,
  EndpointNodeData,
  PageNodeData,
} from '../shared/types';
import {
  checkContextRoleMismatch,
  checkRoleMismatch,
  formatDbRelationSentence,
  resolveVerticalSlice,
} from '../shared/validation';
import {
  computeZoneMetrics,
  useProjectStore,
  type ZoneKey,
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

function CanvasInner() {
  const { getZoom } = useReactFlow();
  const theme = useThemeStore((s) => s.theme);
  const {
    project,
    selectedNodeId,
    selectedEdgeId,
    setSelection,
    addNode,
    resizeZone,
    updateNodePosition,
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
        const endpointCount = project.nodes.filter(
          (n) => n.type === 'endpoint' && n.data.boundedContextId === node.id,
        ).length;
        return {
          id: node.id,
          type: 'bounded_context',
          position: node.position,
          zIndex: 0,
          selected: selectedNodeId === node.id,
          style: {
            width: node.size?.width ?? 460,
            height: node.size?.height ?? 340,
          },
          data: {
            nodeData: node.data,
            endpointCount,
            highlighted: isHighlighted,
            dimmed: isDimmed,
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
  }, [project, selectedNodeId, highlightedNodeIds]);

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

  const zoneDescriptors: Array<{ key: ZoneKey; label: string; dotClass: string }> = [
    {
      key: 'browser',
      label: lang === 'id' ? zones.browser.labelId : zones.browser.labelEn,
      dotClass: 'bg-sky-400',
    },
    {
      key: 'server',
      label: lang === 'id' ? zones.server.labelId : zones.server.labelEn,
      dotClass: 'bg-violet-400',
    },
    {
      key: 'database',
      label: lang === 'id' ? zones.database.labelId : zones.database.labelEn,
      dotClass: 'bg-emerald-400',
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
        updateNodePosition(change.id, change.position);
      }
    }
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
      <div className="relative h-full min-w-0 flex-1 bg-background">
        <div className="pointer-events-none absolute top-4 left-4 z-20 flex flex-wrap items-center gap-2">
          <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card/95 p-1 shadow-lg backdrop-blur">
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

        {project.nodes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6">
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

        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          connectionMode={ConnectionMode.Loose}
          elevateNodesOnSelect={false}
          fitView
          minZoom={0.35}
          maxZoom={1.6}
          onNodesChange={handleNodesChange}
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
                return (
                  <div
                    key={item.key}
                    style={{
                      position: 'absolute',
                      left: metric.minX - 10,
                      top: 0,
                      width: metric.width,
                      height: zoneHeight,
                    }}
                    className="rounded-2xl border border-border bg-muted/25"
                  >
                    <div className="flex items-center justify-between border-b border-border bg-muted/50 px-4 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      <span className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${item.dotClass}`} />
                        {item.label}
                      </span>
                      <span className="flex items-center gap-1 font-mono text-[10px] font-normal text-muted-foreground">
                        {metric.width}px
                        <GripVertical className="h-3 w-3 opacity-60" />
                      </span>
                    </div>

                    <div
                      role="separator"
                      aria-orientation="vertical"
                      title="Seret untuk memperlebar atau mempersempit layer"
                      onPointerDown={(e) => handleStartZoneResize(item.key, e)}
                      onMouseDown={(e) => e.stopPropagation()}
                      className="nopan nodrag group pointer-events-auto absolute top-0 right-[-7px] z-30 flex h-full w-3.5 cursor-col-resize items-start justify-center pt-14"
                    >
                      <div className="h-24 w-1 rounded-full bg-border transition group-hover:bg-ring" />
                    </div>
                  </div>
                );
              })}
            </div>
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
