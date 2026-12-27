import { useShallow } from 'zustand/react/shallow';
import { useProjectStore } from '@/store/useProjectStore';
import { BoundedContextInspector } from './BoundedContextInspector';
import { BrowserAuthGateInspector } from './BrowserAuthGateInspector';
import { DatabaseInspector } from './DatabaseInspector';
import { DbRelationInspector } from './DbRelationInspector';
import { EndpointInspector } from './EndpointInspector';
import { EndpointLinkInspector } from './EndpointLinkInspector';
import { MultiSelectionInspector } from './MultiSelectionInspector';
import { PageContextInspector } from './PageContextInspector';
import { PageInspector } from './PageInspector';
import { PageLinkInspector } from './PageLinkInspector';
import { SliceEdgeInspector } from './SliceEdgeInspector';

export function InspectorPanel() {
  const { project, selectedNodeId, selectedNodeIds, selectedEdgeId, selectedSystemComponent } =
    useProjectStore(
      useShallow((s) => ({
        project: s.project,
        selectedNodeId: s.selectedNodeId,
        selectedNodeIds: s.selectedNodeIds,
        selectedEdgeId: s.selectedEdgeId,
        selectedSystemComponent: s.selectedSystemComponent,
      })),
    );
  if (!project) return null;

  if (selectedSystemComponent === 'auth_gate') {
    return (
      <aside className="flex h-full w-[432px] shrink-0 flex-col overflow-hidden border-l border-border bg-card">
        <BrowserAuthGateInspector />
      </aside>
    );
  }

  if (selectedNodeIds.length >= 2) {
    return (
      <aside className="flex h-full w-[432px] shrink-0 flex-col overflow-hidden border-l border-border bg-card">
        <MultiSelectionInspector nodeIds={selectedNodeIds} />
      </aside>
    );
  }

  const selectedNode = selectedNodeId
    ? project.nodes.find((n) => n.id === selectedNodeId)
    : null;
  const selectedEdge = selectedEdgeId
    ? project.edges.find((e) => e.id === selectedEdgeId)
    : null;

  if (!selectedNode && !selectedEdge) return null;

  return (
    <aside className="flex h-full w-[432px] shrink-0 flex-col overflow-hidden border-l border-border bg-card">
      {selectedNode?.type === 'page' && <PageInspector node={selectedNode} />}
      {selectedNode?.type === 'page_context' && (
        <PageContextInspector node={selectedNode} />
      )}
      {selectedNode?.type === 'bounded_context' && (
        <BoundedContextInspector node={selectedNode} />
      )}
      {selectedNode?.type === 'endpoint' && <EndpointInspector node={selectedNode} />}
      {selectedNode?.type === 'database' && <DatabaseInspector node={selectedNode} />}

      {(selectedEdge?.kind === 'page_to_page' ||
        selectedEdge?.kind === 'page_to_page_context') && (
        <PageLinkInspector edge={selectedEdge} />
      )}
      {(selectedEdge?.kind === 'page_to_endpoint' ||
        selectedEdge?.kind === 'page_to_context') && (
        <SliceEdgeInspector edgeId={selectedEdge.id} />
      )}
      {selectedEdge?.kind === 'endpoint_to_endpoint' && (
        <EndpointLinkInspector edge={selectedEdge} />
      )}
      {selectedEdge?.kind === 'database_relation' && (
        <DbRelationInspector edge={selectedEdge} />
      )}
    </aside>
  );
}
