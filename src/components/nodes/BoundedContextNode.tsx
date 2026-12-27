import { memo } from 'react';
import { Handle, NodeResizer, Position, type NodeProps } from '@xyflow/react';
import { Box, CheckCircle2, Clock, Globe, Lock, Plus } from 'lucide-react';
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
import { resolveBoundedContextPrefix } from '@/shared/endpointRoutes';
import type {
  BoundedContextNodeData,
  ProjectLanguage,
  ProjectRole,
} from '@/shared/types';
import { createDefaultAccess, formatAccessSummary } from '@/shared/validation';
import { useProjectStore } from '@/store/useProjectStore';

export interface BoundedContextDropPreview {
  activeSlot: { col: number; row: number };
  cols: number;
  rows: number;
}

export interface BoundedContextRenderData extends Record<string, unknown> {
  nodeData: BoundedContextNodeData;
  endpointCount?: number;
  roles?: ProjectRole[];
  language?: ProjectLanguage;
  dimmed?: boolean;
  highlighted?: boolean;
  dropPreview?: BoundedContextDropPreview | null;
}

export const BoundedContextNode = memo(function BoundedContextNode({ id, data, selected }: NodeProps) {
  const {
    nodeData,
    endpointCount = 0,
    roles = [],
    language = 'id',
    dimmed,
    highlighted,
    dropPreview,
  } = data as BoundedContextRenderData;
  const updateNodeSize = useProjectStore((s) => s.updateNodeSize);
  const addEndpointToContext = useProjectStore((s) => s.addEndpointToContext);

  const isDroppingHere = Boolean(dropPreview);
  const headerBgColor = nodeData.color || '#4f46e5';
  const headerTextColor = getContrastTextColor(headerBgColor);
  const apiPrefix = resolveBoundedContextPrefix(nodeData);
  const effectiveAccess = nodeData.defaultAccess ?? createDefaultAccess();
  const isPublic = effectiveAccess.visibility === 'public';
  const accessLabel = formatAccessSummary(effectiveAccess, roles, language);
  const isSynced = nodeData.syncStatus === 'synced';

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
          className="inline-flex min-w-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold shadow-sm"
          style={{ backgroundColor: headerBgColor, color: headerTextColor }}
          title={`${nodeData.name} (/api/${apiPrefix})`}
        >
          <Box className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{nodeData.name}</span>
          <span className="shrink-0 font-mono text-[10px] font-normal opacity-90">
            /api/{apiPrefix}
          </span>
        </span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            addEndpointToContext(id);
          }}
          className="nodrag nopan inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-medium text-foreground shadow-xs transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title="Tambah proses ke konteks ini"
        >
          <Plus className="h-3 w-3 text-violet-600 dark:text-violet-400" aria-hidden="true" />
          <span>Proses</span>
        </button>
      </div>

      <div className="mt-1.5 flex min-w-0 items-center gap-1.5">
        <span
          className={`inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-tight ${
            isSynced
              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
          }`}
          title={isSynced ? 'Sudah di-update (OK)' : 'Perubahan belum di-update ke kode'}
        >
          {isSynced ? (
            <CheckCircle2 className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
          ) : (
            <Clock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
          )}
          <span>{isSynced ? 'OK' : 'Perlu update'}</span>
        </span>
        <span
          className={`inline-flex max-w-[120px] shrink-0 items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[10px] font-medium leading-tight ${
            isPublic
              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-500/12 text-amber-800 dark:text-amber-300'
          }`}
          title={`Akses bawaan: ${accessLabel}`}
        >
          {isPublic ? (
            <Globe className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
          ) : (
            <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">
            {isPublic ? 'Public' : accessLabel.replace(/^Private \(|\)$/g, '')}
          </span>
        </span>
        {nodeData.description.trim() && (
          <p className="min-w-0 flex-1 truncate text-[11px] leading-tight text-muted-foreground">
            {nodeData.description}
          </p>
        )}
      </div>

      {endpointCount === 0 && !isDroppingHere && (
        <div className="pointer-events-none flex flex-1 items-center justify-center p-4 text-center">
          <p className="text-[11px] text-muted-foreground">
            Klik <span className="font-medium text-foreground">+ Proses</span> atau tarik proses ke sini
          </p>
        </div>
      )}
    </div>
  );
});
