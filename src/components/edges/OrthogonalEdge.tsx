import { memo, useMemo } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  Position,
  getSmoothStepPath,
  type EdgeProps,
} from '@xyflow/react';
import { computeOrthogonalEdgePath, type HandleSide } from '@/shared/edgeRouting';
import { useEdgeRouting } from './EdgeRoutingContext';

export interface OrthogonalEdgeRenderData extends Record<string, unknown> {
  label?: string;
  stroke: string;
  strokeDasharray?: string;
  strokeWidth: number;
  opacity: number;
  labelColor: string;
  labelBgColor: string;
  laneOffset?: number;
  labelZIndex?: number;
}

function toHandleSide(pos: Position): HandleSide {
  if (pos === Position.Left) return 'left';
  if (pos === Position.Right) return 'right';
  if (pos === Position.Top) return 'top';
  return 'bottom';
}

export const OrthogonalEdge = memo(function OrthogonalEdge({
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
}: EdgeProps) {
  const edgeData = (data ?? {
    stroke: '#0ea5e9',
    strokeWidth: 2,
    opacity: 1,
    labelColor: '#0369a1',
    labelBgColor: '#ffffff',
  }) as OrthogonalEdgeRenderData;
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
        interactionWidth={24}
        style={{
          stroke: edgeData.stroke,
          strokeDasharray: edgeData.strokeDasharray,
          strokeWidth: edgeData.strokeWidth,
          opacity: edgeData.opacity,
        }}
      />
      {edgeData.label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'none',
              color: edgeData.labelColor,
              backgroundColor: edgeData.labelBgColor,
              opacity: Math.min(0.94, edgeData.opacity),
              zIndex: edgeData.labelZIndex ?? 11,
            }}
            className="rounded px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap shadow-xs"
          >
            {edgeData.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});
