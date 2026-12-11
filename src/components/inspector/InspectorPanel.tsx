import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useProjectStore } from '../../store/useProjectStore';
import { BoundedContextInspector } from './BoundedContextInspector';
import { DatabaseInspector } from './DatabaseInspector';
import { DbRelationInspector } from './DbRelationInspector';
import { EndpointInspector } from './EndpointInspector';
import { PageInspector } from './PageInspector';
import { PageLinkInspector } from './PageLinkInspector';
import { SliceEdgeInspector } from './SliceEdgeInspector';

export function InspectorPanel() {
  const { project, selectedNodeId, selectedEdgeId, setSelection } =
    useProjectStore();
  if (!project) return null;

  const selectedNode = selectedNodeId
    ? project.nodes.find((n) => n.id === selectedNodeId)
    : null;
  const selectedEdge = selectedEdgeId
    ? project.edges.find((e) => e.id === selectedEdgeId)
    : null;

  if (!selectedNode && !selectedEdge) return null;

  return (
    <aside className="flex h-full w-[420px] shrink-0 flex-col border-l border-border bg-card">
      <div className="flex items-center justify-between px-4 py-2.5">
        <span className="text-xs font-semibold text-foreground">
          Panel Properti
        </span>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => setSelection(null, null)}
          title="Tutup Panel Properti (Esc)"
        >
          <span>Tutup</span>
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
      <Separator />

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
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
      </div>
    </aside>
  );
}
