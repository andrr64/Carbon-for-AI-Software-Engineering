import { memo } from 'react';
import { Handle, NodeResizer, Position, type NodeProps } from '@xyflow/react';
import { Box, Plus } from 'lucide-react';
import {
  CTX_COL_PITCH,
  CTX_HEADER_H,
  CTX_PAD_X,
  CTX_ROW_PITCH,
  ENDPOINT_HEIGHT,
  ENDPOINT_WIDTH,
  MIN_CONTEXT_HEIGHT,
  MIN_CONTEXT_WIDTH,
} from '@/shared/canvasGrid';
import { getContrastTextColor } from '@/shared/designSystem';
import type { BoundedContextNodeData } from '@/shared/types';
import { useProjectStore } from '@/store/useProjectStore';

export interface BoundedContextDropPreview {
  activeSlot: { col: number; row: number };
  cols: number;
  rows: number;
}

export interface BoundedContextRenderData extends Record<string, unknown> {
  nodeData: BoundedContextNodeData;
  endpointCount?: number;
  dimmed?: boolean;
  highlighted?: boolean;
  dropPreview?: BoundedContextDropPreview | null;
}

export const BoundedContextNode = memo(function BoundedContextNode({ id, data, selected }: NodeProps) {
  const {
    nodeData,
    endpointCount = 0,
    dimmed,
    highlighted,
    dropPreview,
  } = data as BoundedContextRenderData;
  const updateNodeSize = useProjectStore((s) => s.updateNodeSize);
  const addEndpointToContext = useProjectStore((s) => s.addEndpointToContext);

  const isDroppingHere = Boolean(dropPreview);
  const headerBgColor = nodeData.color || '#4f46e5';
  const headerTextColor = getContrastTextColor(headerBgColor);

  const gridCells: Array<{ col: number; row: number; isActive: boolean }> = [];
  if (dropPreview) {
    for (let r = 0; r < dropPreview.rows; r += 1) {
      for (let c = 0; c < dropPreview.cols; c += 1) {
        gridCells.push({
          col: c,
          row: r,
          isActive: c === dropPreview.activeSlot.col && r === dropPreview.activeSlot.row,
        });
      }
    }
  }

  return (
    <div
      className={`relative flex h-full w-full flex-col rounded-2xl border-2 border-dashed bg-[radial-gradient(rgb(99_102_241/0.14)_1px,transparent_1px)] [background-size:16px_16px] p-3 transition ${
        dimmed ? 'opacity-35' : 'opacity-100'
      } ${
        isDroppingHere
          ? 'border-indigo-500 bg-indigo-500/[0.08] ring-2 ring-indigo-500/30'
          : selected || highlighted
            ? 'border-indigo-500/80 bg-card/80 dark:bg-card/60'
            : 'border-violet-400/50 bg-card/65 dark:border-violet-500/40 dark:bg-card/45'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="context-in"
        className="!h-3.5 !w-3.5 !border-2 !border-card !bg-indigo-500 dark:!bg-indigo-400"
      />

      <NodeResizer
        minWidth={MIN_CONTEXT_WIDTH}
        minHeight={MIN_CONTEXT_HEIGHT}
        isVisible={selected}
        lineClassName="!border-indigo-500"
        handleClassName="!h-2.5 !w-2.5 !rounded !bg-indigo-500 !border-card"
        onResizeEnd={(_event, params) => {
          updateNodeSize(id, { width: params.width, height: params.height });
        }}
      />

      {gridCells.map((cell) => (
        <div
          key={`${cell.col}:${cell.row}`}
          style={{
            left: CTX_PAD_X + cell.col * CTX_COL_PITCH,
            top: CTX_HEADER_H + cell.row * CTX_ROW_PITCH,
            width: ENDPOINT_WIDTH,
            height: ENDPOINT_HEIGHT,
          }}
          className={`pointer-events-none absolute flex items-center justify-center rounded-xl transition ${
            cell.isActive
              ? 'border-2 border-dashed border-violet-500 bg-violet-500/15 shadow-inner'
              : 'border border-dashed border-indigo-400/35 bg-indigo-500/[0.03]'
          }`}
        >
          {cell.isActive && (
            <span className="rounded-full bg-violet-600/90 px-2.5 py-0.5 text-[10px] font-semibold text-white shadow-sm">
              Lepas di sini
            </span>
          )}
        </div>
      ))}

      <div className="flex items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold shadow-sm"
          style={{ backgroundColor: headerBgColor, color: headerTextColor }}
        >
          <Box className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="truncate">{nodeData.name}</span>
        </span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            addEndpointToContext(id);
          }}
          className="nodrag nopan inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-medium text-foreground shadow-xs transition hover:bg-accent"
          title="Tambah Proses Server ke dalam Kelompok ini"
        >
          <Plus className="h-3 w-3 text-violet-600 dark:text-violet-400" aria-hidden="true" />
          <span>Proses</span>
        </button>
      </div>

      {nodeData.description.trim() && (
        <p className="mt-1.5 max-w-md truncate text-[11px] text-muted-foreground">
          {nodeData.description}
        </p>
      )}

      {endpointCount === 0 && !isDroppingHere && (
        <div className="pointer-events-none flex flex-1 items-center justify-center p-4 text-center">
          <p className="text-[11px] text-muted-foreground">
            Klik <span className="font-medium text-foreground">+ Proses</span> atau geser kotak Proses ke dalam kelompok ini
          </p>
        </div>
      )}
    </div>
  );
});
