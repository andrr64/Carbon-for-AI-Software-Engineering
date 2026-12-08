import { Handle, NodeResizer, Position, type NodeProps } from '@xyflow/react';
import { Box, Plus } from 'lucide-react';
import type { BoundedContextNodeData } from '../../shared/types';
import { useProjectStore } from '../../store/useProjectStore';

export interface BoundedContextRenderData extends Record<string, unknown> {
  nodeData: BoundedContextNodeData;
  endpointCount?: number;
  dimmed?: boolean;
  highlighted?: boolean;
}

export function BoundedContextNode({ id, data, selected }: NodeProps) {
  const {
    nodeData,
    endpointCount = 0,
    dimmed,
    highlighted,
  } = data as BoundedContextRenderData;
  const updateNodeSize = useProjectStore((s) => s.updateNodeSize);
  const addEndpointToContext = useProjectStore((s) => s.addEndpointToContext);

  return (
    <div
      className={`relative flex h-full w-full flex-col rounded-2xl border-2 border-dashed bg-muted/40 p-3 transition ${
        dimmed ? 'opacity-35' : 'opacity-100'
      } ${
        selected || highlighted
          ? 'border-indigo-500/80 bg-muted/60'
          : 'border-border'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="context-in"
        className="!h-3.5 !w-3.5 !border-2 !border-card !bg-indigo-500 dark:!bg-indigo-400"
      />

      <NodeResizer
        minWidth={280}
        minHeight={200}
        isVisible={selected}
        lineClassName="!border-indigo-500"
        handleClassName="!h-2.5 !w-2.5 !rounded !bg-indigo-500 !border-card"
        onResizeEnd={(_event, params) => {
          updateNodeSize(id, { width: params.width, height: params.height });
        }}
      />

      <div className="flex items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-white shadow-sm"
          style={{ backgroundColor: nodeData.color || '#6366f1' }}
        >
          <Box className="h-3.5 w-3.5" />
          <span className="truncate">{nodeData.name}</span>
        </span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            addEndpointToContext(id);
          }}
          className="nodrag nopan inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-medium text-foreground shadow-xs transition hover:bg-accent"
          title="Tambahkan Endpoint ke dalam Bounded Context ini"
        >
          <Plus className="h-3 w-3 text-violet-500 dark:text-violet-400" />
          <span>Endpoint</span>
        </button>
      </div>

      {nodeData.description.trim() && (
        <p className="mt-1.5 max-w-md truncate text-[11px] text-muted-foreground">
          {nodeData.description}
        </p>
      )}

      {endpointCount === 0 && (
        <div className="pointer-events-none flex flex-1 items-center justify-center p-4 text-center">
          <p className="text-[11px] text-muted-foreground">
            Klik <span className="font-medium text-foreground">+ Endpoint</span> atau geser Endpoint ke dalam kotak ini
          </p>
        </div>
      )}
    </div>
  );
}
