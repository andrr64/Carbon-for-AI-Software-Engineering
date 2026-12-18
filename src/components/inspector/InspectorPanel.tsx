import { useProjectStore } from '@/store/useProjectStore';
import { BoundedContextInspector } from './BoundedContextInspector';
import { DatabaseInspector } from './DatabaseInspector';
import { DbRelationInspector } from './DbRelationInspector';
import { EndpointInspector } from './EndpointInspector';
import { PageInspector } from './PageInspector';
import { PageLinkInspector } from './PageLinkInspector';
import { SliceEdgeInspector } from './SliceEdgeInspector';

export function InspectorPanel() {
  const { project, selectedNodeId, selectedEdgeId } = useProjectStore();
  if (!project) return null;

  const selectedNode = selectedNodeId
    ? project.nodes.find((n) => n.id === selectedNodeId)
    : null;
  const selectedEdge = selectedEdgeId
    ? project.edges.find((e) => e.id === selectedEdgeId)
    : null;

  if (!selectedNode && !selectedEdge) return null;

  return (
    <aside className="flex h-full w-[400px] shrink-0 flex-col overflow-hidden border-l border-border bg-card">
      {selectedNode?.type === 'page' && <PageInspector node={selectedNode} />}
      {selectedNode?.type === 'bounded_context' && (
        <BoundedContextInspector node={selectedNode} />
      )}
      {selectedNode?.type === 'endpoint' && <EndpointInspector node={selectedNode} />}
      {selectedNode?.type === 'database' && <DatabaseInspector node={selectedNode} />}

      {selectedEdge?.kind === 'page_to_page' && (
        <PageLinkInspector edge={selectedEdge} />
      )}
      {(selectedEdge?.kind === 'page_to_endpoint' ||
        selectedEdge?.kind === 'page_to_context') && (
        <SliceEdgeInspector edgeId={selectedEdge.id} />
      )}
      {selectedEdge?.kind === 'database_relation' && (
        <DbRelationInspector edge={selectedEdge} />
      )}
    </aside>
  );
}
