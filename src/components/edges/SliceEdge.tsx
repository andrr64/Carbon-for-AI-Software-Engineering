import { memo, useMemo } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  Position,
  getSmoothStepPath,
  type EdgeProps,
} from '@xyflow/react';
import { AlertTriangle } from 'lucide-react';
import { computeOrthogonalEdgePath, type HandleSide } from '@/shared/edgeRouting';
import type { SliceStatus } from '@/shared/types';
import { useEdgeRouting } from './EdgeRoutingContext';

export interface SliceEdgeRenderData extends Record<string, unknown> {
  status: SliceStatus;
  mismatchReason?: string;
  dimmed?: boolean;
  highlighted?: boolean;
  laneOffset?: number;
}

function toHandleSide(pos: Position): HandleSide {
  if (pos === Position.Left) return 'left';
  if (pos === Position.Right) return 'right';
  if (pos === Position.Top) return 'top';
  return 'bottom';
}

const STATUS_STYLE: Record<
  SliceStatus,
  { stroke: string; badgeClass: string; label: string }
> = {
  todo: {
    stroke: '#71717a',
    badgeClass: 'border-border bg-card text-foreground',
    label: 'Belum Mulai',
  },
  in_progress: {
    stroke: '#f59e0b',
    badgeClass: 'border-amber-500/50 bg-amber-50 text-amber-800 dark:bg-amber-950/90 dark:text-amber-200',
    label: 'Dikerjakan',
  },
  done: {
    stroke: '#10b981',
    badgeClass: 'border-emerald-500/50 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/90 dark:text-emerald-200',
    label: 'Selesai',
  },
};

export const SliceEdge = memo(function SliceEdge({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps) {
  const edgeData = (data ?? { status: 'todo' }) as SliceEdgeRenderData;
  const styleCfg = STATUS_STYLE[edgeData.status ?? 'todo'];
  const { obstacles, isDragging } = useEdgeRouting();

  const { edgePath, labelX, labelY } = useMemo(() => {
    if (isDragging) {
      const [path, lx, ly] = getSmoothStepPath({
        sourceX,
        sourceY,
        sourcePosition,
        targetX,
        targetY,
        targetPosition,
        borderRadius: 10,
        offset: 24,
      });
      return { edgePath: path, labelX: lx, labelY: ly };
    }
    const routed = computeOrthogonalEdgePath({
      sourceId: source,
      targetId: target,
      sourceX,
      sourceY,
      targetX,
      targetY,
      sourcePosition: toHandleSide(sourcePosition),
      targetPosition: toHandleSide(targetPosition),
      obstacles,
      laneOffset: edgeData.laneOffset ?? 0,
    });
    return { edgePath: routed.path, labelX: routed.labelX, labelY: routed.labelY };
  }, [
    isDragging,
    source,
    target,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    obstacles,
    edgeData.laneOffset,
  ]);

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: selected || edgeData.highlighted ? '#0ea5e9' : styleCfg.stroke,
          strokeWidth: selected || edgeData.highlighted ? 3.2 : 2,
          opacity: edgeData.dimmed ? 0.2 : 1,
        }}
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
            opacity: edgeData.dimmed ? 0.25 : 1,
            zIndex: selected || edgeData.highlighted ? 16 : 11,
          }}
          className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium shadow-sm ${styleCfg.badgeClass} ${
            selected ? 'ring-2 ring-sky-500/80' : ''
          }`}
        >
          <span>{styleCfg.label}</span>
          {edgeData.mismatchReason && (
            <span title={edgeData.mismatchReason} className="text-amber-500 dark:text-amber-400">
              <AlertTriangle className="h-3 w-3" />
            </span>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
});
